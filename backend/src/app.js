import express from 'express';
import rateLimit from 'express-rate-limit';
import { createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import { parseTrustProxy } from './config.js';
import { deploymentAccess } from './deployment.js';
import { attemptView, publicSpecializationView, userView } from './store.js';
import * as defaultAi from './ai.js';
import {
  DEFENSE_DURATION_SEC,
  DEFENSE_GRACE_SEC,
  calculateIntegrityLevel,
  calculateLockedUntil,
  clampScore,
  computeElapsedSeconds,
  determinePassStatus,
  getRetakeLockStatus,
  normalizeRemedialDays,
  validateDefenseAnswer,
  validateSolutionSubmission,
} from './rulesEngine.js';
import {
  applySchema,
  candidatesQuerySchema,
  claimAdminSchema,
  createOpportunitySchema,
  createSpecializationSchema,
  defenseQuestionRequestSchema,
  draftAttemptSchema,
  fitSummaryRequestSchema,
  loginSchema,
  openAttemptSchema,
  parsePayload,
  profileSchema,
  registerSchema,
  shortlistSchema,
  specializationIdSchema,
  submitAttemptSchema,
  updateApplicationStatusSchema,
  updateSpecializationSchema,
  uuidSchema,
} from './validators.js';

const DEMO_ADMIN_EMAIL = 'admin@jisr.app';

function matchesEnvAdminPassword(candidatePassword, envPassword) {
  if (typeof candidatePassword !== 'string' || typeof envPassword !== 'string') return false;
  const expected = envPassword.trim();
  if (expected.length < 8) return false;
  const a = createHash('sha256').update(candidatePassword).digest();
  const b = createHash('sha256').update(expected).digest();
  return timingSafeEqual(a, b);
}

const digest = (s) => createHash('sha256').update(s).digest('hex');

const DUMMY_SALT = '00000000000000000000000000000000';
const DUMMY_DERIVED_HEX = scryptSync('dummy-password-for-constant-time', DUMMY_SALT, 64).toString('hex');

/**
 * Constant-time password verification guarded against malformed stored hashes
 * and mismatched Buffer lengths (prevents RangeError in timingSafeEqual).
 */
export function verifyPassword(password, storedPassword) {
  if (typeof password !== 'string' || password.length === 0 || password.length > 128) {
    scryptSync('invalid', DUMMY_SALT, 64);
    return false;
  }

  if (typeof storedPassword !== 'string') {
    scryptSync(password, DUMMY_SALT, 64);
    return false;
  }

  const parts = storedPassword.split(':');
  if (parts.length !== 2 || !parts[0] || !/^[0-9a-f]+$/i.test(parts[1]) || parts[1].length % 2 !== 0) {
    scryptSync(password, DUMMY_SALT, 64);
    return false;
  }

  const [salt, hashHex] = parts;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = scryptSync(password, salt, 64);

  if (expected.length !== actual.length) {
    timingSafeEqual(Buffer.from(DUMMY_DERIVED_HEX, 'hex'), actual);
    return false;
  }

  return timingSafeEqual(expected, actual);
}

export function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

const COLOR_BY_FORMAT = {
  code: 'blue',
  data_analysis: 'purple',
  design_spec: 'orange',
  marketing_strategy: 'green',
  ai_architecture: 'green',
};

function generateSpecializationSlug(nameEn) {
  const base = nameEn
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return `${base || 'domain'}_${randomBytes(2).toString('hex')}`;
}

export function createApp({ store, ai = defaultAi, env = process.env }) {
  const access = deploymentAccess(env);
  const rawSameSite = (env.SESSION_COOKIE_SAME_SITE || '').trim().toLowerCase();
  if (rawSameSite && !['lax', 'strict', 'none'].includes(rawSameSite)) {
    throw new Error('SESSION_COOKIE_SAME_SITE must be lax, strict, or none');
  }

  const sessionCookie = (req) => {
    const forwardedProto = String(req.get('x-forwarded-proto') || '').toLowerCase();
    const originIsHttps = String(req.get('origin') || '').startsWith('https://');
    const appUrlIsHttps = Boolean(env.APP_URL && String(env.APP_URL).startsWith('https://'));
    const isHttps = req.secure || forwardedProto.includes('https') || originIsHttps || appUrlIsHttps;
    const effectiveSameSite = rawSameSite || (isHttps ? 'none' : 'lax');
    const isSecure = effectiveSameSite === 'none' || isHttps;
    return {
      httpOnly: true,
      sameSite: effectiveSameSite,
      secure: isSecure,
      ...(effectiveSameSite === 'none' && isSecure ? { partitioned: true } : {}),
      path: '/',
    };
  };

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', parseTrustProxy(env.TRUST_PROXY, env));

  // Host guard, security headers, and strict CORS allowlist (from env only)
  app.use((req, res, next) => {
    const host = req.hostname?.toLowerCase();
    const isCloudRunHost = Boolean(env.APP_URL) && Boolean(host && host.endsWith('.run.app'));
    if (!host || (!access.hosts.has(host) && !isCloudRunHost)) {
      return res.status(403).json({ error: 'Host not allowed' });
    }

    res.set({
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Cache-Control': 'no-store',
    });

    const origin = req.get('origin');
    if (origin) {
      try {
        const originHost = new URL(origin).host.toLowerCase();
        const requestHost = (req.get('host') || '').toLowerCase();
        const forwardedHost = req.app.get('trust proxy')
          ? (req.get('x-forwarded-host') || '').split(',')[0].trim().toLowerCase()
          : '';
        const isSameHost =
          originHost === requestHost || (Boolean(forwardedHost) && originHost === forwardedHost);
        if (!isSameHost && !access.origins.has(origin)) {
          return res.status(403).json({ error: 'مصدر الطلب غير مسموح.' });
        }
        if (access.origins.has(origin)) {
          res.set({
            'Access-Control-Allow-Origin': origin,
            'Access-Control-Allow-Credentials': 'true',
            Vary: 'Origin',
          });
        }
      } catch {
        return res.status(403).json({ error: 'مصدر غير صالح.' });
      }
    }

    if (req.method === 'OPTIONS') {
      res.set({
        'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Requested-With',
      });
      return res.sendStatus(204);
    }

    next();
  });

  app.use(express.json({ limit: '64kb' }));

  // --- Health ---
  app.get('/api/health', async (req, res) => {
    const storageMode = store.mode || 'supabase';
    try {
      await store.health();
      res.json({
        status: 'ok',
        app: 'Jisr Unified',
        storage: storageMode,
        ai: {
          provider: 'gemini',
          connected: ai.isGeminiConfigured(),
          model: ai.getGeminiModel(),
        },
      });
    } catch (error) {
      console.error('Database health unavailable', { code: error.code || error.name });
      res.status(503).json({
        status: 'unavailable',
        app: 'Jisr Unified',
        storage: storageMode,
        error: 'تعذّر الوصول إلى جداول البيانات. تحقق من الاتصال وتشغيل الترحيلات.',
      });
    }
  });

  // --- Session Extraction (Authorization Bearer or HttpOnly cookie) ---
  function sessionToken(req) {
    const authHeader = String(req.headers.authorization || '').trim();
    if (authHeader.toLowerCase().startsWith('bearer ')) {
      const bearer = authHeader.slice(7).trim();
      if (bearer) return bearer;
    }
    return (req.headers.cookie || '')
      .split(';')
      .map((s) => s.trim())
      .find((s) => s.startsWith('jisr_session='))
      ?.split('=')[1];
  }

  app.use('/api', async (req, res, next) => {
    try {
      const token = sessionToken(req);
      if (token && /^[0-9a-f]{64}$/.test(token)) {
        req.user = await store.getSession(digest(token));
      }
      next();
    } catch (e) {
      next(e);
    }
  });

  // --- Auth & RBAC Middlewares ---
  const auth = (req, res, next) => (req.user ? next() : res.status(401).json({ error: 'سجّل الدخول للمتابعة.' }));

  const requireRole = (...allowedRoles) => (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'سجّل الدخول للمتابعة.' });
    if (!allowedRoles.includes(req.user.role)) {
      const roleLabels = { graduate: 'الخريجين', company: 'الشركات', admin: 'المشرفين' };
      const label = allowedRoles.map((r) => roleLabels[r] || r).join(' أو ');
      return res.status(403).json({ error: `هذه العملية مخصصة لحسابات ${label}.` });
    }
    next();
  };

  // --- Rate Limiters ---
  const authLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'محاولات كثيرة. أعد المحاولة بعد قليل.' },
  });

  const aiUserLimit = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 20,
    keyGenerator: (req) => req.user?.id || 'anon',
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'وصلت للحد المسموح من طلبات التقييم الذكي في الساعة. حاول لاحقاً.' },
  });

  async function setSession(req, res, userId) {
    const token = randomBytes(32).toString('hex');
    await store.setSession(digest(token), userId, Date.now() + 7 * 86_400_000);
    res.cookie('jisr_session', token, { ...sessionCookie(req), maxAge: 7 * 86_400_000 });
    return token;
  }

  // --- Bootstrap (loads active specializations from DB — never static JS) ---
  app.get('/api/bootstrap', async (req, res, next) => {
    try {
      const [specs, opportunities] = await Promise.all([
        store.listSpecializations({ activeOnly: true }),
        store.opportunities(),
      ]);
      const specializations = specs.map(publicSpecializationView);
      const hasEnvAdminPassword =
        typeof env.ADMIN_DEMO_PASSWORD === 'string' && env.ADMIN_DEMO_PASSWORD.trim().length >= 8;
      const existingAdmin =
        store.mode === 'memory' ? await store.getUserByEmail(DEMO_ADMIN_EMAIL) : null;
      const adminDemo =
        store.mode === 'memory' || hasEnvAdminPassword
          ? {
              email: DEMO_ADMIN_EMAIL,
              claimRequired: store.mode === 'memory' && !hasEnvAdminPassword && !existingAdmin,
            }
          : null;

      res.json({
        specializations,
        opportunities,
        user: userView(req.user),
        adminDemo,
        stats: {
          specializations: specializations.length,
          opportunities: opportunities.length,
          companies: new Set(opportunities.map((o) => o.company)).size,
        },
        ai: {
          provider: 'gemini',
          connected: ai.isGeminiConfigured(),
          model: ai.getGeminiModel(),
        },
      });
    } catch (e) {
      next(e);
    }
  });

  // --- Auth & Profile ---
  app.post('/api/auth/register', authLimit, async (req, res, next) => {
    try {
      const parsed = parsePayload(registerSchema, req.body);
      if (!parsed.ok) return res.status(400).json({ error: parsed.error, details: parsed.details });

      const { name, email, password, role, major, city, specializations, company } = parsed.data;
      if (store.mode === 'memory' && email === DEMO_ADMIN_EMAIL) {
        return res.status(409).json({
          error: 'هذا البريد محجوز لحساب المشرف التجريبي. يمكنك الدخول عبر بوابة المشرف.',
        });
      }

      let validGraduateSpecs = [];
      if (role === 'graduate') {
        const activeSpecs = await store.listSpecializations({ activeOnly: true });
        const activeIds = new Set(activeSpecs.map((s) => s.id));
        validGraduateSpecs = [...new Set(specializations)].filter((specId) => activeIds.has(specId));
        if (validGraduateSpecs.length === 0) {
          return res.status(400).json({
            error: 'يرجى اختيار تخصص تقني واحد على الأقل قبل إنشاء الحساب.',
          });
        }
      }

      const id = randomUUID();
      const hashedPassword = hashPassword(password);

      let user;
      try {
        user = await store.register({
          p_id: id,
          p_name: name,
          p_email: email,
          p_password: hashedPassword,
          p_role: role,
          p_major: major,
          p_city: city,
          p_specializations: role === 'graduate' ? validGraduateSpecs : [],
          p_company: role === 'company' ? company : '',
        });
      } catch (e) {
        if (e.code === '23505') {
          return res.status(409).json({ error: 'هذا البريد مسجّل بالفعل. يمكنك تسجيل الدخول.' });
        }
        throw e;
      }

      const token = await setSession(req, res, id);
      res.status(201).json({ user: userView(user), sessionToken: token });
    } catch (e) {
      next(e);
    }
  });

  app.post('/api/auth/claim-admin', authLimit, async (req, res, next) => {
    try {
      if (store.mode !== 'memory') {
        return res.status(403).json({
          error: 'تفعيل حساب المشرف التجريبي متاح فقط في وضع التشغيل التجريبي المحلي.',
        });
      }
      if (typeof env.ADMIN_DEMO_PASSWORD === 'string' && env.ADMIN_DEMO_PASSWORD.trim().length >= 8) {
        return res.status(403).json({
          error: 'تم ضبط كلمة مرور المشرف مسبقاً عبر إعدادات البيئة. سجّل الدخول مباشرة.',
        });
      }

      const existing = await store.getUserByEmail(DEMO_ADMIN_EMAIL);
      if (existing) {
        return res.status(409).json({
          error: 'تم تفعيل حساب المشرف مسبقاً. يمكنك تسجيل الدخول مباشرة.',
        });
      }

      const parsed = parsePayload(claimAdminSchema, req.body);
      if (!parsed.ok) return res.status(400).json({ error: parsed.error, details: parsed.details });

      const id = randomUUID();
      const adminUser = await store.register({
        p_id: id,
        p_name: 'مشرف منصة جِسر',
        p_email: DEMO_ADMIN_EMAIL,
        p_password: hashPassword(parsed.data.password),
        p_role: 'admin',
        p_major: '',
        p_city: 'الرياض',
        p_specializations: [],
        p_company: '',
      });

      const token = await setSession(req, res, id);
      res.status(201).json({ user: userView(adminUser), sessionToken: token });
    } catch (e) {
      if (e.code === '23505') {
        return res.status(409).json({
          error: 'تم تفعيل حساب المشرف مسبقاً. يمكنك تسجيل الدخول مباشرة.',
        });
      }
      next(e);
    }
  });

  app.post('/api/auth/login', authLimit, async (req, res, next) => {
    try {
      const parsed = parsePayload(loginSchema, req.body);
      if (!parsed.ok) return res.status(400).json({ error: 'البريد الإلكتروني أو كلمة المرور غير صالحة.' });

      const hasEnvAdminPassword =
        typeof env.ADMIN_DEMO_PASSWORD === 'string' && env.ADMIN_DEMO_PASSWORD.trim().length >= 8;

      if (parsed.data.email === DEMO_ADMIN_EMAIL && hasEnvAdminPassword) {
        if (!matchesEnvAdminPassword(parsed.data.password, env.ADMIN_DEMO_PASSWORD)) {
          return res.status(401).json({ error: 'البريد الإلكتروني أو كلمة المرور غير صحيحة.' });
        }
        let adminUser = await store.getUserByEmail(DEMO_ADMIN_EMAIL);
        if (!adminUser) {
          adminUser = await store.register({
            p_id: randomUUID(),
            p_name: 'مشرف منصة جِسر',
            p_email: DEMO_ADMIN_EMAIL,
            p_password: hashPassword(env.ADMIN_DEMO_PASSWORD.trim()),
            p_role: 'admin',
            p_major: '',
            p_city: 'الرياض',
            p_specializations: [],
            p_company: '',
          });
        }
        const token = await setSession(req, res, adminUser.id);
        return res.json({ user: userView(adminUser), sessionToken: token });
      }

      const user = await store.getUserByEmail(parsed.data.email);
      const valid = verifyPassword(parsed.data.password, user?.password);
      if (!valid) {
        return res.status(401).json({ error: 'البريد الإلكتروني أو كلمة المرور غير صحيحة.' });
      }

      const token = await setSession(req, res, user.id);
      res.json({ user: userView(user), sessionToken: token });
    } catch (e) {
      next(e);
    }
  });

  app.post('/api/auth/logout', async (req, res, next) => {
    try {
      const token = sessionToken(req);
      if (token && /^[0-9a-f]{64}$/.test(token)) {
        await store.deleteSession(digest(token));
      }
      res.clearCookie('jisr_session', sessionCookie(req));
      res.json({ ok: true });
    } catch (e) {
      next(e);
    }
  });

  app.get('/api/me', auth, async (req, res, next) => {
    try {
      const me = await store.me(req.user.id);
      res.json({
        ...me,
        user: userView(req.user),
        attempts: me.attempts.map(attemptView),
      });
    } catch (e) {
      next(e);
    }
  });

  app.put('/api/profile', auth, async (req, res, next) => {
    try {
      const parsed = parsePayload(profileSchema, req.body);
      if (!parsed.ok) return res.status(400).json({ error: parsed.error, details: parsed.details });

      const { name, major, city, bio, specializations, visible, company } = parsed.data;
      const uniqueSpecs = [...new Set(specializations)];

      if (req.user.role === 'graduate' && (!major || !uniqueSpecs.length)) {
        return res.status(400).json({ error: 'أكمل التخصص الجامعي واختر تخصصاً تقنياً واحداً على الأقل.' });
      }
      if (req.user.role === 'company' && !company) {
        return res.status(400).json({ error: 'أدخل اسم الشركة.' });
      }

      const updated = await store.updateProfile({
        p_user_id: req.user.id,
        p_name: name,
        p_major: req.user.role === 'graduate' ? major : '',
        p_city: city,
        p_bio: bio,
        p_specializations: req.user.role === 'graduate' ? uniqueSpecs : [],
        p_visible: req.user.role === 'graduate' ? visible === true : false,
        p_company: req.user.role === 'company' ? company : '',
      });

      res.json({ user: userView(updated) });
    } catch (e) {
      next(e);
    }
  });

  // --- Practical Assessment Flow (graduate only) ---
  async function loadOwnAttempt(req, res) {
    const idCheck = uuidSchema.safeParse(req.params.id);
    if (!idCheck.success) {
      res.status(404).json({ error: 'التقييم غير موجود.' });
      return null;
    }
    const attempt = await store.ownAttempt(req.user.id, idCheck.data);
    if (!attempt) {
      res.status(404).json({ error: 'التقييم غير موجود.' });
      return null;
    }
    return attempt;
  }

  // 1. Open or Resume Practical Attempt (enforces retake lock + DB-loaded prompts)
  app.post('/api/attempts', auth, requireRole('graduate'), aiUserLimit, async (req, res, next) => {
    try {
      const parsed = parsePayload(openAttemptSchema, req.body);
      if (!parsed.ok) return res.status(400).json({ error: parsed.error, details: parsed.details });

      const { specializationId } = parsed.data;
      const specialization = await store.getSpecializationById(specializationId);
      if (!specialization || !specialization.is_active) {
        return res.status(400).json({ error: 'التخصص غير موجود أو غير مفعّل حالياً.' });
      }

      // Resume active attempt immediately if one exists
      const active = await store.activeAttempt(req.user.id, specializationId);
      if (active) {
        return res.json({ attempt: attemptView(active), resumed: true });
      }

      // Check retake lock before calling Gemini
      const previousAttempts = await store.listUserAttemptsForSpecialization(req.user.id, specializationId);
      const lockStatus = getRetakeLockStatus(previousAttempts, req.user.id, specializationId);
      if (lockStatus.isLocked) {
        return res.status(423).json({
          error: 'إعادة الاختبار مقفلة مؤقتاً خلال فترة المسار العلاجي.',
          locked_until: lockStatus.lockedUntil,
          countdown: lockStatus.countdown,
        });
      }

      const previousTopicTags = [...new Set(previousAttempts.map((a) => a.topic_tag).filter(Boolean))];
      const fallbackTasks = await store.getFallbackTasks(specializationId);

      // Authoritative specialization from DB (Zero Prompt Injection)
      const generated = await ai.generateTask(specialization, previousTopicTags, fallbackTasks, {
        disableAI: env.DISABLE_AI === '1',
        seed: `${req.user.id}:${specializationId}:${previousAttempts.length}`,
      });

      const opened = await store.openAttempt({
        p_user_id: req.user.id,
        p_specialization_id: specializationId,
        p_task_payload: generated.data,
        p_topic_tag: generated.data.topic_tag,
        p_source: generated.source,
        p_starter_code: generated.data.starter_code || '',
      });

      res.status(opened.resumed ? 200 : 201).json({
        attempt: attemptView(opened.attempt),
        resumed: Boolean(opened.resumed),
        usedFallback: generated.usedFallback,
      });
    } catch (e) {
      next(e);
    }
  });

  // 2. Auto-save Draft Solution + Integrity Telemetry
  app.patch('/api/attempts/:id/draft', auth, requireRole('graduate'), async (req, res, next) => {
    try {
      const attempt = await loadOwnAttempt(req, res);
      if (!attempt) return;
      if (attempt.status !== 'in_progress') {
        return res.status(409).json({ error: 'لا يمكن تعديل المسودة بعد تسليم الحل العملي.' });
      }

      const parsed = parsePayload(draftAttemptSchema, req.body);
      if (!parsed.ok) return res.status(400).json({ error: parsed.error, details: parsed.details });

      // Never allow client to decrease already-recorded anti-cheat counters
      const pasteAttemptsBlocked = Math.max(attempt.paste_attempts_blocked || 0, parsed.data.pasteAttemptsBlocked);
      const tabSwitchesCount = Math.max(attempt.tab_switches_count || 0, parsed.data.tabSwitchesCount);
      const integrityLevel = calculateIntegrityLevel(tabSwitchesCount, pasteAttemptsBlocked);

      const saved = await store.saveDraft(req.user.id, attempt.id, {
        submittedSolution: parsed.data.submittedSolution,
        pasteAttemptsBlocked,
        tabSwitchesCount,
        integrityLevel,
      });

      if (!saved) {
        return res.status(409).json({ error: 'تعذّر حفظ المسودة لأن حالة التقييم تغيّرت.' });
      }

      res.json({ saved: true, integrity_level: integrityLevel });
    } catch (e) {
      next(e);
    }
  });

  // 3. Lock Practical Solution & Generate Tailored 60-Second Defense Question
  app.post('/api/attempts/:id/defense-question', auth, requireRole('graduate'), aiUserLimit, async (req, res, next) => {
    try {
      const attempt = await loadOwnAttempt(req, res);
      if (!attempt) return;

      if (attempt.status === 'awaiting_defense') {
        return res.json({ attempt: attemptView(attempt), reused: true });
      }
      if (attempt.status !== 'in_progress') {
        return res.status(409).json({ error: 'تم تسليم هذا التقييم مسبقاً.' });
      }

      const parsed = parsePayload(defenseQuestionRequestSchema, req.body);
      if (!parsed.ok) return res.status(400).json({ error: parsed.error, details: parsed.details });

      const solutionCheck = validateSolutionSubmission(
        parsed.data.submittedSolution,
        attempt.task_payload?.starter_code || ''
      );
      if (!solutionCheck.isValid) {
        return res.status(400).json({ error: solutionCheck.error });
      }

      const specialization = await store.getSpecializationById(attempt.specialization_id);
      if (!specialization) {
        return res.status(404).json({ error: 'التخصص المرتبط بالتقييم غير موجود.' });
      }

      const pasteAttemptsBlocked = Math.max(attempt.paste_attempts_blocked || 0, parsed.data.pasteAttemptsBlocked);
      const tabSwitchesCount = Math.max(attempt.tab_switches_count || 0, parsed.data.tabSwitchesCount);
      const integrityLevel = calculateIntegrityLevel(tabSwitchesCount, pasteAttemptsBlocked);

      const defense = await ai.generateDefenseQuestion(
        specialization,
        attempt.task_payload,
        parsed.data.submittedSolution,
        { disableAI: env.DISABLE_AI === '1' }
      );

      const updated = await store.startDefense({
        p_user_id: req.user.id,
        p_attempt_id: attempt.id,
        p_solution: parsed.data.submittedSolution,
        p_paste_attempts: pasteAttemptsBlocked,
        p_tab_switches: tabSwitchesCount,
        p_integrity_level: integrityLevel,
        p_defense_question: defense.data.defense_question,
        p_targeted_hint: defense.data.targeted_logic_hint,
      });

      res.json({
        attempt: attemptView(updated),
        usedFallback: defense.usedFallback,
      });
    } catch (e) {
      next(e);
    }
  });

  // 4. Submit 60-Second Defense Answer, Evaluate via Gemini Rubric + Deterministic RulesEngine
  app.post('/api/attempts/:id/submit', auth, requireRole('graduate'), aiUserLimit, async (req, res, next) => {
    const evaluationStartedAtMs = Date.now();
    try {
      const attempt = await loadOwnAttempt(req, res);
      if (!attempt) return;

      if (attempt.status === 'passed' || attempt.status === 'failed') {
        return res.json({ result: attemptView(attempt), idempotent: true });
      }
      if (attempt.status !== 'awaiting_defense') {
        return res.status(409).json({ error: 'يجب تسليم الحل العملي وتوليد سؤال الدفاع قبل التقييم النهائي.' });
      }

      const parsed = parsePayload(submitAttemptSchema, req.body);
      if (!parsed.ok) return res.status(400).json({ error: parsed.error, details: parsed.details });

      // Preserve original defense timing & answer on retry after a transient 503 AI outage
      const hasSavedDefense =
        typeof attempt.defense_answer === 'string' &&
        attempt.defense_answer.length > 0 &&
        attempt.defense_time_used_sec !== null &&
        attempt.defense_time_used_sec !== undefined;

      let normalizedAnswer;
      let defenseTimeUsedSec;

      if (hasSavedDefense) {
        normalizedAnswer = attempt.defense_answer;
        defenseTimeUsedSec = attempt.defense_time_used_sec;
      } else {
        const elapsedSec = computeElapsedSeconds(attempt.defense_started_at);
        const exceededWindow = elapsedSec > DEFENSE_DURATION_SEC + DEFENSE_GRACE_SEC;
        const effectiveAutoSubmit = parsed.data.wasAutoSubmitted || exceededWindow;
        const defenseCheck = validateDefenseAnswer(parsed.data.defenseAnswer, effectiveAutoSubmit);
        if (!defenseCheck.isValid) {
          return res.status(400).json({ error: defenseCheck.error });
        }
        normalizedAnswer = defenseCheck.normalizedAnswer;
        defenseTimeUsedSec = Math.min(DEFENSE_DURATION_SEC, elapsedSec);

        // Persist candidate defense answer & elapsed time BEFORE calling Gemini so work is never lost
        await store.saveDefenseAnswer(req.user.id, attempt.id, {
          defenseAnswer: normalizedAnswer,
          defenseTimeUsedSec,
        });
      }

      const specialization = await store.getSpecializationById(attempt.specialization_id);
      if (!specialization) {
        return res.status(404).json({ error: 'التخصص المرتبط بالتقييم غير موجود.' });
      }

      let evaluation;
      try {
        evaluation = await ai.evaluateAttempt(
          specialization,
          attempt.task_payload,
          attempt.submitted_solution,
          attempt.defense_question,
          normalizedAnswer,
          { disableAI: env.DISABLE_AI === '1' }
        );
      } catch (evalErr) {
        // NEVER fabricate a fake score or apply locked_until when Gemini fails/disconnects
        return res.status(503).json({
          error:
            'تعذر الاتصال بمحرك التقييم حالياً. تم حفظ إجابتك ويمكنك إعادة محاولة التقييم دون فقدان عملك.',
          code: 'AI_EVALUATION_UNAVAILABLE',
          retryable: true,
          saved: true,
        });
      }

      // Deterministic server-side enforcement of pass threshold, remedial days, and retake lock
      const skillScore = clampScore(evaluation.data.skill_score);
      const status = determinePassStatus(skillScore);
      const remedialDays = normalizeRemedialDays(status, evaluation.data.remedial_days);
      const lockedUntil = calculateLockedUntil(status, remedialDays);
      const evaluationDurationSec = Math.max(1, Math.round((Date.now() - evaluationStartedAtMs) / 1000));

      const completed = await store.completeAttempt({
        p_user_id: req.user.id,
        p_attempt_id: attempt.id,
        p_defense_answer: normalizedAnswer,
        p_defense_time_used_sec: defenseTimeUsedSec,
        p_skill_score: skillScore,
        p_status: status,
        p_strengths: evaluation.data.strengths,
        p_gaps: evaluation.data.gaps,
        p_code_review_notes: evaluation.data.code_review_notes,
        p_defense_assessment: evaluation.data.defense_assessment,
        p_remedial_plan: status === 'passed' ? null : evaluation.data.remedial_plan,
        p_remedial_days: remedialDays,
        p_locked_until: lockedUntil,
        p_evaluation_duration_sec: evaluationDurationSec,
      });

      res.json({
        result: attemptView(completed),
      });
    } catch (e) {
      next(e);
    }
  });

  // 5. Get Completed Attempt Result (owner only)
  app.get('/api/attempts/:id/result', auth, requireRole('graduate'), async (req, res, next) => {
    try {
      const attempt = await loadOwnAttempt(req, res);
      if (!attempt) return;
      if (attempt.status !== 'passed' && attempt.status !== 'failed') {
        return res.status(409).json({ error: 'التقييم لم يُكتمل بعد.' });
      }
      res.json({ result: attemptView(attempt) });
    } catch (e) {
      next(e);
    }
  });

  // --- Graduate Marketplace ---
  app.post('/api/bookmarks/:id', auth, requireRole('graduate'), async (req, res, next) => {
    try {
      const opportunityId = String(req.params.id || '').trim().slice(0, 80);
      if (!opportunityId) return res.status(400).json({ error: 'معرّف الفرصة غير صالح.' });
      res.json({ saved: await store.toggleBookmark(req.user.id, opportunityId) });
    } catch (e) {
      next(e);
    }
  });

  app.post('/api/applications', auth, requireRole('graduate'), async (req, res, next) => {
    try {
      const parsed = parsePayload(applySchema, req.body);
      if (!parsed.ok) return res.status(400).json({ error: parsed.error, details: parsed.details });
      try {
        const applied = await store.apply(req.user.id, parsed.data.opportunityId, parsed.data.note);
        res.status(201).json(applied);
      } catch (e) {
        if (e.code === '23505') return res.status(409).json({ error: 'سبق أن تقدّمت لهذه الفرصة.' });
        throw e;
      }
    } catch (e) {
      next(e);
    }
  });

  // --- Company Portal ---
  app.get('/api/candidates', auth, requireRole('company'), async (req, res, next) => {
    try {
      const parsed = parsePayload(candidatesQuerySchema, req.query);
      if (!parsed.ok) return res.status(400).json({ error: parsed.error });
      const candidates = await store.candidates({
        p_company_id: req.user.id,
        p_specialization_id: parsed.data.specializationId,
        p_q: parsed.data.q,
        p_min: parsed.data.min,
      });
      res.json({ candidates });
    } catch (e) {
      next(e);
    }
  });

  app.get('/api/candidates/:graduateId/proof/:attemptId', auth, requireRole('company'), async (req, res, next) => {
    try {
      const gradId = uuidSchema.safeParse(req.params.graduateId);
      const attId = uuidSchema.safeParse(req.params.attemptId);
      if (!gradId.success || !attId.success) {
        return res.status(404).json({ error: 'ملف إثبات الكفاءة غير موجود.' });
      }

      const proof = await store.getCandidateProof(req.user.id, gradId.data, attId.data);
      if (!proof) {
        return res.status(404).json({ error: 'ملف إثبات الكفاءة غير متاح أو غير مؤهل.' });
      }
      res.json(proof);
    } catch (e) {
      next(e);
    }
  });

  app.post('/api/candidates/:graduateId/fit-summary', auth, requireRole('company'), aiUserLimit, async (req, res, next) => {
    try {
      const gradId = uuidSchema.safeParse(req.params.graduateId);
      if (!gradId.success) return res.status(400).json({ error: 'معرّف المرشح غير صالح.' });

      const parsed = parsePayload(fitSummaryRequestSchema, req.body);
      if (!parsed.ok) return res.status(400).json({ error: parsed.error, details: parsed.details });

      const proof = await store.getCandidateProof(req.user.id, gradId.data, parsed.data.attemptId);
      if (!proof) {
        return res.status(404).json({ error: 'ملف المرشح غير متاح أو غير مؤهل.' });
      }

      const specialization = await store.getSpecializationById(proof.attempt.specialization_id);
      if (!specialization) {
        return res.status(404).json({ error: 'التخصص غير موجود.' });
      }

      const fit = await ai.generateFitSummary(
        specialization,
        proof.candidate.name,
        proof.attempt,
        parsed.data.roleNeed,
        { disableAI: env.DISABLE_AI === '1' }
      );

      await store.saveAttemptFitSummary(proof.attempt.id, {
        fitSummary: fit.data.fit_summary,
        interviewFocus: fit.data.recommended_interview_focus,
      });

      res.json({
        fit_summary: fit.data.fit_summary,
        recommended_interview_focus: fit.data.recommended_interview_focus,
        usedFallback: fit.usedFallback,
      });
    } catch (e) {
      next(e);
    }
  });

  app.post('/api/shortlist', auth, requireRole('company'), async (req, res, next) => {
    try {
      const parsed = parsePayload(shortlistSchema, req.body);
      if (!parsed.ok) return res.status(400).json({ error: parsed.error, details: parsed.details });

      const shortlisted = await store.toggleShortlist(
        req.user.id,
        parsed.data.graduateId,
        parsed.data.specializationId
      );
      res.json({ shortlisted });
    } catch (e) {
      next(e);
    }
  });

  app.get('/api/company', auth, requireRole('company'), async (req, res, next) => {
    try {
      res.json(await store.company(req.user.id));
    } catch (e) {
      next(e);
    }
  });

  app.post('/api/opportunities', auth, requireRole('company'), async (req, res, next) => {
    try {
      const parsed = parsePayload(createOpportunitySchema, req.body);
      if (!parsed.ok) return res.status(400).json({ error: parsed.error, details: parsed.details });

      const specialization = await store.getSpecializationById(parsed.data.specializationId);
      if (!specialization) {
        return res.status(400).json({ error: 'التخصص المحدد غير موجود.' });
      }

      const requirements = Array.isArray(parsed.data.requirements)
        ? parsed.data.requirements
        : parsed.data.requirements
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean)
            .slice(0, 10);

      const id = randomUUID();
      await store.createOpportunity({
        id,
        company_id: req.user.id,
        title: parsed.data.title,
        company: userView(req.user).company,
        specialization_id: specialization.id,
        type: parsed.data.type,
        location: parsed.data.location,
        mode: parsed.data.mode,
        duration: parsed.data.duration,
        description: parsed.data.description,
        requirements,
        tags: parsed.data.tags,
        color: specialization.color || COLOR_BY_FORMAT[specialization.task_format] || 'blue',
        demo: false,
      });

      res.status(201).json({ id });
    } catch (e) {
      next(e);
    }
  });

  app.patch('/api/company/applications/:id', auth, requireRole('company'), async (req, res, next) => {
    try {
      const idCheck = uuidSchema.safeParse(req.params.id);
      if (!idCheck.success) return res.status(404).json({ error: 'الطلب غير موجود.' });

      const parsed = parsePayload(updateApplicationStatusSchema, req.body);
      if (!parsed.ok) return res.status(400).json({ error: parsed.error, details: parsed.details });

      const updated = await store.updateApplication(req.user.id, idCheck.data, parsed.data.status);
      if (!updated) return res.status(404).json({ error: 'الطلب غير موجود.' });

      res.json({ ok: true });
    } catch (e) {
      next(e);
    }
  });

  // --- Admin Panel (admin role strictly enforced) ---
  app.get('/api/admin/specializations', auth, requireRole('admin'), async (req, res, next) => {
    try {
      const specializations = await store.listSpecializations({ activeOnly: false });
      res.json({ specializations });
    } catch (e) {
      next(e);
    }
  });

  app.post('/api/admin/specializations', auth, requireRole('admin'), async (req, res, next) => {
    try {
      const parsed = parsePayload(createSpecializationSchema, req.body);
      if (!parsed.ok) return res.status(400).json({ error: parsed.error, details: parsed.details });

      const id = parsed.data.id || generateSpecializationSlug(parsed.data.name_en);
      try {
        const created = await store.createSpecialization({
          ...parsed.data,
          id,
        });
        res.status(201).json({ specialization: created });
      } catch (e) {
        if (e.code === '23505') {
          return res.status(409).json({ error: 'معرّف التخصص مستخدم بالفعل.' });
        }
        throw e;
      }
    } catch (e) {
      next(e);
    }
  });

  app.put('/api/admin/specializations/:id', auth, requireRole('admin'), async (req, res, next) => {
    try {
      const idCheck = specializationIdSchema.safeParse(req.params.id);
      if (!idCheck.success) return res.status(400).json({ error: 'معرّف التخصص غير صالح.' });

      const parsed = parsePayload(updateSpecializationSchema, req.body);
      if (!parsed.ok) return res.status(400).json({ error: parsed.error, details: parsed.details });

      const existing = await store.getSpecializationById(idCheck.data);
      if (!existing) return res.status(404).json({ error: 'التخصص غير موجود.' });

      // Prevent disabling the last active specialization
      if (existing.is_active && parsed.data.is_active === false) {
        const activeSpecs = await store.listSpecializations({ activeOnly: true });
        if (activeSpecs.length <= 1) {
          return res.status(409).json({ error: 'يجب إبقاء تخصص واحد مفعّل على الأقل.' });
        }
      }

      const updated = await store.updateSpecialization(idCheck.data, parsed.data);
      res.json({ specialization: updated });
    } catch (e) {
      next(e);
    }
  });

  app.patch('/api/admin/specializations/:id/toggle', auth, requireRole('admin'), async (req, res, next) => {
    try {
      const idCheck = specializationIdSchema.safeParse(req.params.id);
      if (!idCheck.success) return res.status(400).json({ error: 'معرّف التخصص غير صالح.' });

      const existing = await store.getSpecializationById(idCheck.data);
      if (!existing) return res.status(404).json({ error: 'التخصص غير موجود.' });

      if (existing.is_active) {
        const activeSpecs = await store.listSpecializations({ activeOnly: true });
        if (activeSpecs.length <= 1) {
          return res.status(409).json({ error: 'يجب إبقاء تخصص واحد مفعّل على الأقل.' });
        }
      }

      const updated = await store.updateSpecialization(idCheck.data, {
        is_active: !existing.is_active,
      });
      res.json({ specialization: updated });
    } catch (e) {
      next(e);
    }
  });

  // --- 404 & Error Handler ---
  app.use((req, res) => res.status(404).json({ error: 'المسار غير موجود.' }));

  app.use((err, req, res, next) => {
    const status = err.status >= 400 && err.status < 500 ? err.status : 500;
    if (status >= 500) {
      console.error('Request failed', { method: req.method, path: req.path, code: err.code || err.type || err.name });
    }
    res.status(status).json({
      error: err.code?.startsWith('PT')
        ? err.message
        : status === 409
          ? 'تعارض في البيانات. أعد تحميل الصفحة.'
          : status === 400
            ? 'بيانات الطلب غير صالحة.'
            : 'تعذّر إكمال العملية. حاول مرة أخرى.',
    });
  });

  return app;
}
