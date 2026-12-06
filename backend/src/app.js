import express from 'express';
import rateLimit from 'express-rate-limit';
import { createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseTrustProxy } from './config.js';
import { deploymentAccess } from './deployment.js';
import {
  attemptView,
  publicSpecializationView,
  publicStackView,
  publicTrackView,
  userView,
} from './store.js';
import * as defaultAi from './ai.js';
import {
  DEFENSE_DURATION_SEC,
  DEFENSE_GRACE_SEC,
  MCQ_QUESTION_COUNT,
  calculateIntegrityLevel,
  calculateLockedUntil,
  clampScore,
  computeElapsedSeconds,
  computeWeightedSkillScore,
  determinePassStatus,
  getRetakeLockStatus,
  gradeMcqAnswers,
  normalizeRemedialDays,
  selectNextCompetencies,
  validateDefenseAnswer,
  validateMultiPartSubmission,
  validateSolutionSubmission,
} from './rulesEngine.js';
import {
  adminAuthorizeSchema,
  adminUsersQuerySchema,
  applySchema,
  candidatesQuerySchema,
  claimAdminSchema,
  createOpportunitySchema,
  createSpecializationSchema,
  createStackSchema,
  createTrackSchema,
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
  stackIdSchema,
  startAssessmentSchema,
  submitAttemptSchema,
  submitMcqSchema,
  trackIdSchema,
  updateApplicationStatusSchema,
  updateSpecializationSchema,
  updateStackSchema,
  updateTrackSchema,
  updateUserRoleSchema,
  uuidSchema,
} from './validators.js';

const DEMO_ADMIN_EMAIL = 'admin@jisr.app';

function parseAdminEmailsAllowlist(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return new Set();
  return new Set(
    raw
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  );
}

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

export function createApp({ store, ai = defaultAi, env = process.env, staticDir = null } = {}) {
  // Tracks in-flight background generation of Part 1 & Part 2 while graduate answers Stage 1 MCQs
  const pendingPracticalJobs = new Map();

  const access = deploymentAccess(env);
  const rawSameSite = (env.SESSION_COOKIE_SAME_SITE || '').trim().toLowerCase();
  const validSameSite = ['lax', 'strict', 'none'].includes(rawSameSite) ? rawSameSite : '';
  if (rawSameSite && !validSameSite) {
    console.warn('Ignoring invalid SESSION_COOKIE_SAME_SITE value; falling back to default');
  }

  const sessionCookie = (req) => {
    const forwardedProto = String(req.get('x-forwarded-proto') || '').toLowerCase();
    const originIsHttps = String(req.get('origin') || '').startsWith('https://');
    const appUrlIsHttps = Boolean(env.APP_URL && String(env.APP_URL).startsWith('https://'));
    const isHttps = req.secure || forwardedProto.includes('https') || originIsHttps || appUrlIsHttps;
    const effectiveSameSite = validSameSite || (isHttps ? 'none' : 'lax');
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

  // Container liveness endpoint (always fast 200 regardless of Host header)
  app.get('/healthz', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  // Host guard, security headers, and strict CORS allowlist (from env only)
  app.use((req, res, next) => {
    const host = req.hostname?.toLowerCase();
    const isCloudRunEnv = Boolean(env.K_SERVICE || env.K_REVISION);
    const isCloudRunHost =
      (Boolean(env.APP_URL) || isCloudRunEnv) && Boolean(host && host.endsWith('.run.app'));
    const isInternalHealthProbe =
      isCloudRunEnv &&
      !req.get('origin') &&
      (req.path === '/api/health' || (req.method === 'GET' && req.path === '/'));
    if (!isInternalHealthProbe && (!host || (!access.hosts.has(host) && !isCloudRunHost))) {
      return res.status(403).json({ error: 'Host not allowed' });
    }

    res.set({
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      ...(req.path.startsWith('/api') ? { 'Cache-Control': 'no-store' } : {}),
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

  // --- v2.0 Hierarchical Catalog (Tracks -> Active Tech Stacks, zero prompt leakage) ---
  app.get('/api/catalog', async (req, res, next) => {
    try {
      const [tracksRaw, stacksRaw] = await Promise.all([
        store.listTracks({ activeOnly: true }),
        store.listStacks({ activeOnly: true }),
      ]);
      const publicStacks = stacksRaw.map(publicStackView);
      const tracks = tracksRaw.map((t) => ({
        ...publicTrackView(t),
        stacks: publicStacks.filter((s) => s.track_id === t.id),
      }));
      res.json({ tracks, stacks: publicStacks });
    } catch (e) {
      next(e);
    }
  });

  // --- Bootstrap (loads active specializations, tracks, stacks, and opportunities from DB) ---
  app.get('/api/bootstrap', async (req, res, next) => {
    try {
      const [specs, opportunities, tracksRaw, stacksRaw] = await Promise.all([
        store.listSpecializations({ activeOnly: true }),
        store.opportunities(),
        store.listTracks ? store.listTracks({ activeOnly: true }) : Promise.resolve([]),
        store.listStacks ? store.listStacks({ activeOnly: true }) : Promise.resolve([]),
      ]);
      const specializations = specs.map(publicSpecializationView);
      const publicStacks = stacksRaw.map(publicStackView);
      const tracks = tracksRaw.map((t) => ({
        ...publicTrackView(t),
        stacks: publicStacks.filter((s) => s.track_id === t.id),
      }));
      const hasEnvAdminPassword =
        typeof env.ADMIN_DEMO_PASSWORD === 'string' && env.ADMIN_DEMO_PASSWORD.trim().length >= 8;
      const hasEnvAdminAccessKey =
        typeof env.ADMIN_ACCESS_KEY === 'string' && env.ADMIN_ACCESS_KEY.trim().length >= 8;
      const hasAnyAdmin = store.hasAdminUser
        ? await store.hasAdminUser()
        : Boolean(await store.getUserByEmail(DEMO_ADMIN_EMAIL));
      const existingDemoAdmin = await store.getUserByEmail(DEMO_ADMIN_EMAIL);

      const adminPortal = {
        adminExists: hasAnyAdmin,
        demoEmail: existingDemoAdmin || !hasAnyAdmin || hasEnvAdminPassword ? DEMO_ADMIN_EMAIL : null,
        claimRequired: !hasEnvAdminPassword && !hasAnyAdmin,
        accessKeyConfigured: hasEnvAdminAccessKey,
      };
      const adminDemo =
        store.mode === 'memory' || hasEnvAdminPassword || !hasAnyAdmin
          ? {
              email: DEMO_ADMIN_EMAIL,
              claimRequired: !hasEnvAdminPassword && !hasAnyAdmin,
            }
          : null;

      res.json({
        specializations,
        tracks,
        stacks: publicStacks,
        opportunities,
        user: userView(req.user),
        adminDemo,
        adminPortal,
        stats: {
          specializations: specializations.length,
          tracks: tracks.length,
          stacks: publicStacks.length,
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

      const {
        name,
        email,
        password,
        role,
        major,
        city,
        specializations,
        selected_track_id,
        selected_stack_ids,
        company,
      } = parsed.data;
      if (store.mode === 'memory' && email === DEMO_ADMIN_EMAIL) {
        return res.status(409).json({
          error: 'هذا البريد محجوز لحساب المشرف التجريبي. يمكنك الدخول عبر بوابة المشرف.',
        });
      }

      let validGraduateSpecs = [];
      let validStackIds = [];
      let resolvedTrackId = selected_track_id || null;
      if (role === 'graduate') {
        const [activeSpecs, activeStacks] = await Promise.all([
          store.listSpecializations({ activeOnly: true }),
          store.listStacks ? store.listStacks({ activeOnly: true }) : Promise.resolve([]),
        ]);
        const activeIds = new Set(activeSpecs.map((s) => s.id));
        const activeStackMap = new Map(activeStacks.map((s) => [s.id, s]));

        validStackIds = [...new Set(selected_stack_ids || [])].filter((id) => activeStackMap.has(id));
        validGraduateSpecs = [...new Set(specializations || [])].filter((specId) => activeIds.has(specId));

        // Automatically derive legacy specialization IDs from selected stacks for marketplace compatibility
        if (validStackIds.length > 0) {
          for (const sid of validStackIds) {
            const st = activeStackMap.get(sid);
            if (st?.legacy_specialization_id && activeIds.has(st.legacy_specialization_id)) {
              if (!validGraduateSpecs.includes(st.legacy_specialization_id)) {
                validGraduateSpecs.push(st.legacy_specialization_id);
              }
            }
            if (!resolvedTrackId && st?.track_id) resolvedTrackId = st.track_id;
          }
        }

        if (validGraduateSpecs.length === 0 && activeSpecs.length > 0 && validStackIds.length > 0) {
          validGraduateSpecs = [activeSpecs[0].id];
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
          p_selected_track_id: role === 'graduate' ? resolvedTrackId : null,
          p_selected_stack_ids: role === 'graduate' ? validStackIds : [],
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
      if (typeof env.ADMIN_DEMO_PASSWORD === 'string' && env.ADMIN_DEMO_PASSWORD.trim().length >= 8) {
        return res.status(403).json({
          error: 'تم ضبط كلمة مرور المشرف مسبقاً عبر إعدادات البيئة. سجّل الدخول مباشرة.',
        });
      }

      const hasAnyAdmin = store.hasAdminUser ? await store.hasAdminUser() : false;
      const existing = await store.getUserByEmail(DEMO_ADMIN_EMAIL);
      if (existing || hasAnyAdmin) {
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

      const {
        name,
        major,
        city,
        bio,
        specializations,
        selected_track_id,
        selected_stack_ids,
        visible,
        company,
      } = parsed.data;
      let uniqueSpecs = [...new Set(specializations || [])];
      const uniqueStacks = [...new Set(selected_stack_ids || [])];

      if (req.user.role === 'graduate' && uniqueStacks.length > 0 && store.listStacks) {
        const allStacks = await store.listStacks({ activeOnly: false });
        const stackMap = new Map(allStacks.map((s) => [s.id, s]));
        for (const sid of uniqueStacks) {
          const st = stackMap.get(sid);
          if (st?.legacy_specialization_id && !uniqueSpecs.includes(st.legacy_specialization_id)) {
            uniqueSpecs.push(st.legacy_specialization_id);
          }
        }
      }

      if (req.user.role === 'graduate' && (!major || (!uniqueSpecs.length && !uniqueStacks.length))) {
        return res.status(400).json({ error: 'أكمل التخصص الجامعي واختر تقنية أو تخصصاً تقنياً واحداً على الأقل.' });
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
        p_selected_track_id: req.user.role === 'graduate' ? selected_track_id ?? null : null,
        p_selected_stack_ids: req.user.role === 'graduate' ? uniqueStacks : [],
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

  // --- v2.0 4-Stage Assessment Flow (10 MCQs -> Debugging + Implementation -> 60s Defense -> Weighted Evaluation) ---
  function launchBackgroundPracticalPrep({ attemptId, stack, selectedCompetencies, previousTags, fallbackTasks, seed }) {
    const job = (async () => {
      const generated = await ai.generateMultiPartAssessment(
        stack,
        selectedCompetencies,
        previousTags,
        fallbackTasks,
        {
          disableAI: env.DISABLE_AI === '1',
          seed,
        }
      );
      await store.attachPracticalTasks(attemptId, {
        taskPayload: generated.data,
        topicTag: generated.data.topic_tag,
        source: generated.source,
        competencyTags: selectedCompetencies.map((c) => c.tag),
      });
      return generated;
    })().catch((err) => {
      console.warn('Background practical prep warning:', err?.message || err);
      return null;
    });

    pendingPracticalJobs.set(attemptId, job);
    job.finally(() => {
      setTimeout(() => {
        if (pendingPracticalJobs.get(attemptId) === job) {
          pendingPracticalJobs.delete(attemptId);
        }
      }, 60_000);
    });
    return job;
  }

  // v2.0 Step 1: Start Assessment for a specific Tech Stack (Stage 1: 10 MCQs + Parallel Background Practical Prep)
  app.post('/api/assessment/start', auth, requireRole('graduate'), aiUserLimit, async (req, res, next) => {
    try {
      const parsed = parsePayload(startAssessmentSchema, req.body);
      if (!parsed.ok) return res.status(400).json({ error: parsed.error, details: parsed.details });

      const { stack_id } = parsed.data;
      const stack = await store.getStackById(stack_id);
      if (!stack || !stack.is_active) {
        return res.status(400).json({ error: 'التقنية المحددة غير موجودة أو غير مفعّلة حالياً.' });
      }

      // Resume active v2 attempt if one exists
      const active = await store.activeStackAttempt(req.user.id, stack_id);
      if (active) {
        return res.json({ attempt: attemptView(active), resumed: true });
      }

      // Enforce retake lock per (user, stack_id)
      const previousAttempts = await store.listUserAttemptsForStack(req.user.id, stack_id);
      const lockStatus = getRetakeLockStatus(previousAttempts, req.user.id, stack_id);
      if (lockStatus.isLocked) {
        return res.status(423).json({
          error: 'إعادة الاختبار لهذه التقنية مقفلة مؤقتاً خلال فترة المسار العلاجي.',
          locked_until: lockStatus.lockedUntil,
          countdown: lockStatus.countdown,
        });
      }

      const previousCompetencyTags = previousAttempts.flatMap((a) =>
        Array.isArray(a.competency_tags) ? a.competency_tags : []
      );
      const previousTopicTags = [...new Set(previousAttempts.map((a) => a.topic_tag).filter(Boolean))];
      const seed = `${req.user.id}:${stack_id}:${previousAttempts.length}`;

      const selectedCompetencies = selectNextCompetencies(
        stack.competency_pool || [],
        previousCompetencyTags,
        2,
        seed
      );

      const [fallbackMcqBank, fallbackTasks] = await Promise.all([
        store.getFallbackMcqBank(stack_id),
        store.getMultiPartFallbackTasks(stack_id),
      ]);

      // Generate Stage 1 MCQs immediately (fast)
      const mcqResult = await ai.generateMcqQuestions(stack, selectedCompetencies, fallbackMcqBank, {
        disableAI: env.DISABLE_AI === '1',
        seed,
      });

      const opened = await store.openMultiPartAttempt({
        userId: req.user.id,
        trackId: stack.track_id,
        stackId: stack.id,
        specializationId: stack.legacy_specialization_id || 'web',
        competencyTags: selectedCompetencies.map((c) => c.tag),
        mcqQuestions: mcqResult.questions,
        mcqSource: mcqResult.source,
      });

      // Kick off PARALLEL zero-wait background generation of Part 1 (Debugging) & Part 2 (Implementation)
      if (!opened.resumed) {
        launchBackgroundPracticalPrep({
          attemptId: opened.attempt.id,
          stack,
          selectedCompetencies,
          previousTags: previousTopicTags,
          fallbackTasks,
          seed,
        });
      }

      res.status(opened.resumed ? 200 : 201).json({
        attempt: attemptView(opened.attempt),
        resumed: Boolean(opened.resumed),
        usedFallback: mcqResult.usedFallback,
      });
    } catch (e) {
      next(e);
    }
  });

  // v2.0 Step 2: Submit 10 MCQ answers -> deterministic server grading -> instant transition into Part 1 & Part 2
  app.post('/api/assessment/:id/mcq-submit', auth, requireRole('graduate'), async (req, res, next) => {
    try {
      const attempt = await loadOwnAttempt(req, res);
      if (!attempt) return;

      if (attempt.status === 'in_progress' || attempt.status === 'awaiting_defense') {
        const correctCount = attempt.mcq_correct_count ?? 0;
        const totalCount = Array.isArray(attempt.mcq_questions_json)
          ? attempt.mcq_questions_json.length
          : MCQ_QUESTION_COUNT;
        const mcqScore = attempt.mcq_score ?? 0;
        return res.json({
          attempt: attemptView(attempt),
          mcq_correct_count: correctCount,
          mcq_total: totalCount,
          mcq_score: mcqScore,
          mcq_summary: {
            correct_count: correctCount,
            total_count: totalCount,
            mcq_score: mcqScore,
          },
          idempotent: true,
        });
      }
      if (attempt.status !== 'mcq_in_progress') {
        return res.status(409).json({ error: 'تم إغلاق مرحلة الأسئلة التطبيقية لهذا التقييم مسبقاً.' });
      }

      const parsed = parsePayload(submitMcqSchema, req.body);
      if (!parsed.ok) return res.status(400).json({ error: parsed.error, details: parsed.details });

      // Ensure background practical tasks (Part 1 & Part 2) are ready before entering workspace
      const pendingJob = pendingPracticalJobs.get(attempt.id);
      if (pendingJob) {
        await pendingJob;
      }

      let freshAttempt = (await store.ownAttempt(req.user.id, attempt.id)) || attempt;
      if (!freshAttempt.task_payload?.part1_debugging || !freshAttempt.task_payload?.part2_implementation) {
        const stack = await store.getStackById(freshAttempt.stack_id);
        const fallbackTasks = stack ? await store.getMultiPartFallbackTasks(stack.id) : [];
        const selectedComps = (stack?.competency_pool || []).filter((c) =>
          (freshAttempt.competency_tags || []).includes(c.tag)
        );
        const generated = await ai.generateMultiPartAssessment(
          stack || { id: freshAttempt.stack_id, name_ar: freshAttempt.stack_id, name_en: freshAttempt.stack_id, language_mode: 'javascript', system_prompt: '', rubric_criteria: '' },
          selectedComps,
          [],
          fallbackTasks,
          { disableAI: env.DISABLE_AI === '1', seed: freshAttempt.id }
        );
        freshAttempt =
          (await store.attachPracticalTasks(freshAttempt.id, {
            taskPayload: generated.data,
            topicTag: generated.data.topic_tag,
            source: generated.source,
            competencyTags: freshAttempt.competency_tags,
          })) || freshAttempt;
      }

      const graded = gradeMcqAnswers(freshAttempt.mcq_questions_json || [], parsed.data.answers);
      const pasteAttemptsBlocked = Math.max(freshAttempt.paste_attempts_blocked || 0, parsed.data.pasteAttemptsBlocked);
      const tabSwitchesCount = Math.max(freshAttempt.tab_switches_count || 0, parsed.data.tabSwitchesCount);
      const integrityLevel = calculateIntegrityLevel(tabSwitchesCount, pasteAttemptsBlocked);

      const updated = await store.submitMcqStage(req.user.id, freshAttempt.id, {
        mcqAnswers: graded.perQuestionResults,
        mcqCorrectCount: graded.correctCount,
        mcqScore: graded.mcqScore,
        pasteAttemptsBlocked,
        tabSwitchesCount,
        integrityLevel,
      });

      res.json({
        attempt: attemptView(updated),
        mcq_correct_count: graded.correctCount,
        mcq_total: graded.totalCount,
        mcq_score: graded.mcqScore,
        mcq_summary: {
          correct_count: graded.correctCount,
          total_count: graded.totalCount,
          mcq_score: graded.mcqScore,
        },
      });
    } catch (e) {
      next(e);
    }
  });

  // 2. Auto-save Draft Solution (supports both v1 single-part AND v2 multi-part) + Integrity Telemetry
  app.patch('/api/attempts/:id/draft', auth, requireRole('graduate'), async (req, res, next) => {
    try {
      const attempt = await loadOwnAttempt(req, res);
      if (!attempt) return;
      if (!['in_progress', 'mcq_in_progress'].includes(attempt.status)) {
        return res.status(409).json({ error: 'لا يمكن تعديل المسودة بعد تسليم الحل العملي.' });
      }

      const parsed = parsePayload(draftAttemptSchema, req.body);
      if (!parsed.ok) return res.status(400).json({ error: parsed.error, details: parsed.details });

      // Never allow client to decrease already-recorded anti-cheat counters
      const pasteAttemptsBlocked = Math.max(attempt.paste_attempts_blocked || 0, parsed.data.pasteAttemptsBlocked);
      const tabSwitchesCount = Math.max(attempt.tab_switches_count || 0, parsed.data.tabSwitchesCount);
      const integrityLevel = calculateIntegrityLevel(tabSwitchesCount, pasteAttemptsBlocked);

      const isV2 = Boolean(attempt.stack_id || attempt.task_payload?.part1_debugging);
      let saved = false;
      if (isV2 && store.saveMultiPartDraft) {
        saved = await store.saveMultiPartDraft(req.user.id, attempt.id, {
          part1SubmittedCode: parsed.data.part1_submitted_code,
          part1Explanation: parsed.data.part1_explanation,
          part2SubmittedCode: parsed.data.part2_submitted_code,
          pasteAttemptsBlocked,
          tabSwitchesCount,
          integrityLevel,
        });
      } else {
        saved = await store.saveDraft(req.user.id, attempt.id, {
          submittedSolution: parsed.data.submittedSolution ?? attempt.submitted_solution ?? '',
          pasteAttemptsBlocked,
          tabSwitchesCount,
          integrityLevel,
        });
      }

      if (!saved) {
        return res.status(409).json({ error: 'تعذّر حفظ المسودة لأن حالة التقييم تغيّرت.' });
      }

      res.json({ saved: true, integrity_level: integrityLevel });
    } catch (e) {
      next(e);
    }
  });

  // Shared handler for Defense Question Generation (supports BOTH v2 multi-part and v1 single-part)
  async function handleDefenseRequest(req, res, next, attemptIdParam) {
    try {
      const idCheck = uuidSchema.safeParse(attemptIdParam);
      if (!idCheck.success) return res.status(404).json({ error: 'التقييم غير موجود.' });
      const attempt = await store.ownAttempt(req.user.id, idCheck.data);
      if (!attempt) return res.status(404).json({ error: 'التقييم غير موجود.' });

      if (attempt.status === 'awaiting_defense') {
        return res.json({ attempt: attemptView(attempt), reused: true });
      }
      if (attempt.status !== 'in_progress') {
        return res.status(409).json({ error: 'تم تسليم هذا التقييم مسبقاً أو لم تنتهِ المرحلة الأولى.' });
      }

      const parsed = parsePayload(defenseQuestionRequestSchema, req.body);
      if (!parsed.ok) return res.status(400).json({ error: parsed.error, details: parsed.details });

      const pasteAttemptsBlocked = Math.max(attempt.paste_attempts_blocked || 0, parsed.data.pasteAttemptsBlocked);
      const tabSwitchesCount = Math.max(attempt.tab_switches_count || 0, parsed.data.tabSwitchesCount);
      const integrityLevel = calculateIntegrityLevel(tabSwitchesCount, pasteAttemptsBlocked);

      const isV2 = Boolean(attempt.stack_id && attempt.task_payload?.part1_debugging);

      if (isV2) {
        const part1Code = parsed.data.part1_submitted_code ?? attempt.part1_submitted_code ?? '';
        const part1Explanation = parsed.data.part1_explanation ?? attempt.part1_explanation ?? '';
        const part2Code = parsed.data.part2_submitted_code ?? attempt.part2_submitted_code ?? '';

        const multiCheck = validateMultiPartSubmission({
          part1Code,
          part1BuggyCode: attempt.task_payload?.part1_debugging?.buggy_code || '',
          part2Code,
          part2StarterCode: attempt.task_payload?.part2_implementation?.starter_code || '',
        });
        if (!multiCheck.isValid) {
          return res.status(400).json({ error: multiCheck.error, part: multiCheck.part });
        }

        const stack = await store.getStackById(attempt.stack_id);
        if (!stack) return res.status(404).json({ error: 'التقنية المرتبطة بالتقييم غير موجودة.' });

        const defense = await ai.generateMultiPartDefenseQuestion(
          stack,
          attempt.task_payload,
          { part1Code, part1Explanation, part2Code },
          { disableAI: env.DISABLE_AI === '1' }
        );

        const updated = await store.startMultiPartDefense({
          userId: req.user.id,
          attemptId: attempt.id,
          part1Code,
          part1Explanation,
          part2Code,
          pasteAttemptsBlocked,
          tabSwitchesCount,
          integrityLevel,
          targetedPart: defense.data.targeted_part_for_defense,
          defenseQuestion: defense.data.defense_question,
          targetedHint: defense.data.targeted_logic_hint,
        });

        return res.json({
          attempt: attemptView(updated),
          usedFallback: defense.usedFallback,
        });
      }

      // Legacy v1 single-part flow
      const submittedSol = parsed.data.submittedSolution ?? '';
      const solutionCheck = validateSolutionSubmission(
        submittedSol,
        attempt.task_payload?.starter_code || ''
      );
      if (!solutionCheck.isValid) {
        return res.status(400).json({ error: solutionCheck.error });
      }

      const specialization = await store.getSpecializationById(attempt.specialization_id);
      if (!specialization) {
        return res.status(404).json({ error: 'التخصص المرتبط بالتقييم غير موجود.' });
      }

      const defense = await ai.generateDefenseQuestion(
        specialization,
        attempt.task_payload,
        submittedSol,
        { disableAI: env.DISABLE_AI === '1' }
      );

      const updated = await store.startDefense({
        p_user_id: req.user.id,
        p_attempt_id: attempt.id,
        p_solution: submittedSol,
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
  }

  // 3a. Legacy + v2 Defense Route by :id
  app.post('/api/attempts/:id/defense-question', auth, requireRole('graduate'), aiUserLimit, (req, res, next) =>
    handleDefenseRequest(req, res, next, req.params.id)
  );

  // 3b. v2.0 Blueprint Defense Route (/api/assessment/defense)
  app.post('/api/assessment/defense', auth, requireRole('graduate'), aiUserLimit, (req, res, next) =>
    handleDefenseRequest(req, res, next, req.body?.attempt_id)
  );

  // Shared handler for Final Evaluation (supports BOTH v2 4-axis weighted scoring AND legacy v1)
  async function handleEvaluateRequest(req, res, next, attemptIdParam) {
    const evaluationStartedAtMs = Date.now();
    try {
      const idCheck = uuidSchema.safeParse(attemptIdParam);
      if (!idCheck.success) return res.status(404).json({ error: 'التقييم غير موجود.' });
      const attempt = await store.ownAttempt(req.user.id, idCheck.data);
      if (!attempt) return res.status(404).json({ error: 'التقييم غير موجود.' });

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

      const isV2 = Boolean(attempt.stack_id && attempt.task_payload?.part1_debugging);

      if (isV2) {
        const stack = await store.getStackById(attempt.stack_id);
        if (!stack) return res.status(404).json({ error: 'التقنية المرتبطة بالتقييم غير موجودة.' });

        let evalRes;
        try {
          evalRes = await ai.evaluateMultiPartAttempt(
            stack,
            attempt.task_payload,
            {
              part1Code: attempt.part1_submitted_code || '',
              part1Explanation: attempt.part1_explanation || '',
              part2Code: attempt.part2_submitted_code || '',
              defenseQuestion: attempt.defense_question || '',
              defenseAnswer: normalizedAnswer,
              targetedPart: attempt.targeted_part_for_defense || 'part2',
              mcqCorrectCount: attempt.mcq_correct_count ?? 0,
              mcqScore: attempt.mcq_score ?? 0,
            },
            { disableAI: env.DISABLE_AI === '1' }
          );
        } catch {
          return res.status(503).json({
            error:
              'تعذر الاتصال بمحرك التقييم حالياً. تم حفظ إجابتك ويمكنك إعادة محاولة التقييم دون فقدان عملك.',
            code: 'AI_EVALUATION_UNAVAILABLE',
            retryable: true,
            saved: true,
          });
        }

        // Deterministic 4-Axis Weighted Calculation (Zero AI Arithmetic)
        const mcqTotal = Array.isArray(attempt.mcq_questions_json) && attempt.mcq_questions_json.length > 0
          ? attempt.mcq_questions_json.length
          : MCQ_QUESTION_COUNT;
        const { skillScore, scoresBreakdown } = computeWeightedSkillScore({
          mcqScore: attempt.mcq_score ?? 0,
          mcqCorrectCount: attempt.mcq_correct_count ?? 0,
          mcqTotalCount: mcqTotal,
          debuggingRaw: evalRes.data.debugging_raw,
          implementationRaw: evalRes.data.implementation_raw,
          defenseRaw: evalRes.data.defense_raw,
        });

        const status = determinePassStatus(skillScore);
        const remedialDays = normalizeRemedialDays(status, evalRes.data.remedial_days);
        const lockedUntil = calculateLockedUntil(status, remedialDays);
        const evaluationDurationSec = Math.max(1, Math.round((Date.now() - evaluationStartedAtMs) / 1000));

        const completed = await store.completeMultiPartAttempt({
          userId: req.user.id,
          attemptId: attempt.id,
          defenseAnswer: normalizedAnswer,
          defenseTimeUsedSec,
          skillScore,
          scoresBreakdown,
          status,
          strengths: evalRes.data.strengths,
          gaps: evalRes.data.gaps,
          codeReviewNotes: evalRes.data.code_review_notes,
          defenseAssessment: evalRes.data.defense_assessment,
          remedialPlan: status === 'passed' ? null : evalRes.data.remedial_plan,
          remedialDays,
          lockedUntil,
          evaluationDurationSec,
        });

        return res.json({ result: attemptView(completed) });
      }

      // Legacy v1 single-part evaluation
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
      } catch {
        return res.status(503).json({
          error:
            'تعذر الاتصال بمحرك التقييم حالياً. تم حفظ إجابتك ويمكنك إعادة محاولة التقييم دون فقدان عملك.',
          code: 'AI_EVALUATION_UNAVAILABLE',
          retryable: true,
          saved: true,
        });
      }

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

      res.json({ result: attemptView(completed) });
    } catch (e) {
      next(e);
    }
  }

  // 4a. Legacy + v2 Evaluate Route by :id
  app.post('/api/attempts/:id/submit', auth, requireRole('graduate'), aiUserLimit, (req, res, next) =>
    handleEvaluateRequest(req, res, next, req.params.id)
  );

  // 4b. v2.0 Blueprint Evaluate Route (/api/assessment/evaluate)
  app.post('/api/assessment/evaluate', auth, requireRole('graduate'), aiUserLimit, (req, res, next) =>
    handleEvaluateRequest(req, res, next, req.body?.attempt_id)
  );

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

  // --- Company Portal (v1 + v2 Cascaded Track/Stack Filtering) ---
  async function handleCandidatesSearch(req, res, next) {
    try {
      const parsed = parsePayload(candidatesQuerySchema, req.query);
      if (!parsed.ok) return res.status(400).json({ error: parsed.error });
      const candidates = await store.candidates({
        p_company_id: req.user.id,
        p_specialization_id: parsed.data.specializationId,
        p_track_id: parsed.data.track_id,
        p_stack_id: parsed.data.stack_id,
        p_q: parsed.data.search || parsed.data.q,
        p_min: parsed.data.min_score ?? parsed.data.min,
      });
      res.json({ candidates });
    } catch (e) {
      next(e);
    }
  }

  app.get('/api/candidates', auth, requireRole('company'), handleCandidatesSearch);
  app.get('/api/company/candidates', auth, requireRole('company'), handleCandidatesSearch);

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

  // --- v2.0 Admin Tech Stacks CRUD (Dynamic Tracks & Competency Pool Management) ---
  const LANGUAGE_TO_TASK_FORMAT = {
    php: 'code',
    javascript: 'code',
    typescript: 'code',
    python: 'code',
    sql: 'data_analysis',
    design: 'design_spec',
    marketing: 'marketing_strategy',
  };

  app.get('/api/admin/stacks', auth, requireRole('admin'), async (req, res, next) => {
    try {
      const [tracks, stacks] = await Promise.all([
        store.listTracks({ activeOnly: false }),
        store.listStacks({ activeOnly: false }),
      ]);
      res.json({ tracks, stacks });
    } catch (e) {
      next(e);
    }
  });

  app.post('/api/admin/stacks', auth, requireRole('admin'), async (req, res, next) => {
    try {
      const parsed = parsePayload(createStackSchema, req.body);
      if (!parsed.ok) return res.status(400).json({ error: parsed.error, details: parsed.details });

      const track = await store.getTrackById(parsed.data.track_id);
      if (!track) return res.status(400).json({ error: 'المسار الرئيسي المحدد غير موجود.' });

      const id = parsed.data.id || `stack_${generateSpecializationSlug(parsed.data.name_en)}`;
      const competencyPool = parsed.data.competency_pool.map((c, idx) => ({
        id: c.id || `${id}_comp_${idx + 1}`,
        title_ar: c.title_ar,
        tag: c.tag,
      }));

      try {
        const created = await store.createStack({
          ...parsed.data,
          id,
          task_format: parsed.data.task_format || LANGUAGE_TO_TASK_FORMAT[parsed.data.language_mode] || 'code',
          competency_pool: competencyPool,
        });
        res.status(201).json({ stack: created });
      } catch (e) {
        if (e.code === '23505') {
          return res.status(409).json({ error: 'معرّف التقنية مستخدم بالفعل.' });
        }
        throw e;
      }
    } catch (e) {
      next(e);
    }
  });

  app.put('/api/admin/stacks/:id', auth, requireRole('admin'), async (req, res, next) => {
    try {
      const idCheck = stackIdSchema.safeParse(req.params.id);
      if (!idCheck.success) return res.status(400).json({ error: 'معرّف التقنية غير صالح.' });

      const parsed = parsePayload(updateStackSchema, req.body);
      if (!parsed.ok) return res.status(400).json({ error: parsed.error, details: parsed.details });

      const existing = await store.getStackById(idCheck.data);
      if (!existing) return res.status(404).json({ error: 'التقنية غير موجودة.' });

      if (existing.is_active && parsed.data.is_active === false) {
        const activeStacks = await store.listStacks({ activeOnly: true });
        if (activeStacks.length <= 1) {
          return res.status(409).json({ error: 'يجب إبقاء تقنية واحدة مفعّلة على الأقل.' });
        }
      }

      const competencyPool = parsed.data.competency_pool.map((c, idx) => ({
        id: c.id || `${idCheck.data}_comp_${idx + 1}`,
        title_ar: c.title_ar,
        tag: c.tag,
      }));

      const updated = await store.updateStack(idCheck.data, {
        ...parsed.data,
        task_format: parsed.data.task_format || LANGUAGE_TO_TASK_FORMAT[parsed.data.language_mode] || 'code',
        competency_pool: competencyPool,
      });
      res.json({ stack: updated });
    } catch (e) {
      next(e);
    }
  });

  app.patch('/api/admin/stacks/:id/toggle', auth, requireRole('admin'), async (req, res, next) => {
    try {
      const idCheck = stackIdSchema.safeParse(req.params.id);
      if (!idCheck.success) return res.status(400).json({ error: 'معرّف التقنية غير صالح.' });

      const existing = await store.getStackById(idCheck.data);
      if (!existing) return res.status(404).json({ error: 'التقنية غير موجودة.' });

      if (existing.is_active) {
        const activeStacks = await store.listStacks({ activeOnly: true });
        if (activeStacks.length <= 1) {
          return res.status(409).json({ error: 'يجب إبقاء تقنية واحدة مفعّلة على الأقل.' });
        }
      }

      const updated = await store.updateStack(idCheck.data, { is_active: !existing.is_active });
      res.json({ stack: updated });
    } catch (e) {
      next(e);
    }
  });

  // --- Admin Authorization Gate (Key + Optional Email Allowlist) ---
  app.post('/api/admin/authorize', auth, authLimit, async (req, res, next) => {
    try {
      const hasAccessKey =
        typeof env.ADMIN_ACCESS_KEY === 'string' && env.ADMIN_ACCESS_KEY.trim().length >= 8;
      if (!hasAccessKey) {
        return res.status(403).json({
          error: 'التفويض بمفتاح الإدارة غير مفعّل في إعدادات الخادم.',
        });
      }

      const allowlist = parseAdminEmailsAllowlist(env.ADMIN_EMAILS);
      if (allowlist.size > 0 && !allowlist.has(String(req.user.email || '').toLowerCase())) {
        return res.status(403).json({
          error: 'بريدك الإلكتروني غير مدرج ضمن قائمة المصرح لهم بصلاحيات الإدارة.',
        });
      }

      const parsed = parsePayload(adminAuthorizeSchema, req.body);
      if (!parsed.ok) return res.status(400).json({ error: parsed.error, details: parsed.details });

      if (!matchesEnvAdminPassword(parsed.data.accessKey, env.ADMIN_ACCESS_KEY)) {
        return res.status(403).json({ error: 'مفتاح التفويض الإداري غير صحيح.' });
      }

      const updated =
        req.user.role === 'admin'
          ? req.user
          : await store.updateUserRole(req.user.id, 'admin');
      res.json({ user: userView(updated) });
    } catch (e) {
      next(e);
    }
  });

  // --- Admin Users & Role Management ---
  app.get('/api/admin/users', auth, requireRole('admin'), async (req, res, next) => {
    try {
      const parsed = parsePayload(adminUsersQuerySchema, req.query);
      if (!parsed.ok) return res.status(400).json({ error: parsed.error, details: parsed.details });
      const data = await store.listUsersForAdmin(parsed.data);
      res.json(data);
    } catch (e) {
      next(e);
    }
  });

  app.patch('/api/admin/users/:id/role', auth, requireRole('admin'), async (req, res, next) => {
    try {
      const idCheck = uuidSchema.safeParse(req.params.id);
      if (!idCheck.success) return res.status(404).json({ error: 'المستخدم غير موجود.' });

      const parsed = parsePayload(updateUserRoleSchema, req.body);
      if (!parsed.ok) return res.status(400).json({ error: parsed.error, details: parsed.details });

      const target = await store.getUser(idCheck.data);
      if (!target) return res.status(404).json({ error: 'المستخدم غير موجود.' });

      if (target.id === req.user.id && parsed.data.role !== 'admin') {
        return res.status(409).json({
          error: 'لا يمكنك إزالة صلاحية الإدارة عن حسابك الحالي أثناء الجلسة.',
        });
      }

      const updated = await store.updateUserRole(target.id, parsed.data.role);
      res.json({ user: userView(updated) });
    } catch (e) {
      next(e);
    }
  });

  // --- Admin Main Tracks CRUD ---
  app.post('/api/admin/tracks', auth, requireRole('admin'), async (req, res, next) => {
    try {
      const parsed = parsePayload(createTrackSchema, req.body);
      if (!parsed.ok) return res.status(400).json({ error: parsed.error, details: parsed.details });

      const id = parsed.data.id || `track_${generateSpecializationSlug(parsed.data.name_en)}`;
      try {
        const created = await store.createTrack({ ...parsed.data, id });
        res.status(201).json({ track: created });
      } catch (e) {
        if (e.code === '23505') {
          return res.status(409).json({ error: 'معرّف المسار الرئيسي مستخدم بالفعل.' });
        }
        throw e;
      }
    } catch (e) {
      next(e);
    }
  });

  app.put('/api/admin/tracks/:id', auth, requireRole('admin'), async (req, res, next) => {
    try {
      const idCheck = trackIdSchema.safeParse(req.params.id);
      if (!idCheck.success) return res.status(400).json({ error: 'معرّف المسار غير صالح.' });

      const parsed = parsePayload(updateTrackSchema, req.body);
      if (!parsed.ok) return res.status(400).json({ error: parsed.error, details: parsed.details });

      const existing = await store.getTrackById(idCheck.data);
      if (!existing) return res.status(404).json({ error: 'المسار غير موجود.' });

      if (existing.is_active && parsed.data.is_active === false) {
        const activeTracks = await store.listTracks({ activeOnly: true });
        if (activeTracks.length <= 1) {
          return res.status(409).json({ error: 'يجب إبقاء مسار رئيسي واحد مفعّل على الأقل.' });
        }
      }

      const updated = await store.updateTrack(idCheck.data, parsed.data);
      res.json({ track: updated });
    } catch (e) {
      next(e);
    }
  });

  app.patch('/api/admin/tracks/:id/toggle', auth, requireRole('admin'), async (req, res, next) => {
    try {
      const idCheck = trackIdSchema.safeParse(req.params.id);
      if (!idCheck.success) return res.status(400).json({ error: 'معرّف المسار غير صالح.' });

      const existing = await store.getTrackById(idCheck.data);
      if (!existing) return res.status(404).json({ error: 'المسار غير موجود.' });

      if (existing.is_active) {
        const activeTracks = await store.listTracks({ activeOnly: true });
        if (activeTracks.length <= 1) {
          return res.status(409).json({ error: 'يجب إبقاء مسار رئيسي واحد مفعّل على الأقل.' });
        }
      }

      const updated = await store.updateTrack(idCheck.data, { is_active: !existing.is_active });
      res.json({ track: updated });
    } catch (e) {
      next(e);
    }
  });

  // --- Optional Static Frontend (Single-Process Unified Production Server) ---
  if (staticDir && existsSync(staticDir)) {
    app.use('/assets', express.static(resolve(staticDir, 'assets'), { immutable: true, maxAge: '1y' }));
    app.use(express.static(staticDir, { index: false, maxAge: '1h' }));
    const indexHtmlPath = resolve(staticDir, 'index.html');
    if (existsSync(indexHtmlPath)) {
      app.get(/^\/(?!api(?:\/|$)).*/, (_req, res) => {
        res.set('Cache-Control', 'no-cache');
        res.sendFile(indexHtmlPath);
      });
    }
  }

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
