import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { config } from './config.js';
import { createMemoryStore } from './memoryStore.js';
import {
  publicStackView,
  publicTrackView,
  sanitizeMcqForClient,
  seedTechStacks,
  seedTracks,
  seedV2McqBanks,
  seedV2MultiPartTasks,
} from './v2Catalog.js';

export { publicStackView, publicTrackView, sanitizeMcqForClient };

export function userView(user) {
  if (!user) return null;
  const { password, profile, ...safe } = user;
  return {
    ...safe,
    ...profile,
    id: user.id,
    user_id: undefined,
    visible: Boolean(profile?.visible),
    specializations: Array.isArray(profile?.specializations) ? profile.specializations : [],
    selected_track_id: profile?.selected_track_id ?? null,
    selected_stack_ids: Array.isArray(profile?.selected_stack_ids) ? profile.selected_stack_ids : [],
  };
}

export function publicSpecializationView(spec) {
  if (!spec) return null;
  return {
    id: spec.id,
    name_ar: spec.name_ar,
    name_en: spec.name_en,
    description: spec.description,
    icon: spec.icon,
    color: spec.color || 'blue',
    task_format: spec.task_format,
    is_active: Boolean(spec.is_active),
    sort_order: spec.sort_order,
  };
}

/**
 * Public-safe attempt serializer.
 * CRITICAL: Never exposes `correct_index` from `mcq_questions_json` to the client.
 */
export function attemptView(row) {
  if (!row) return null;
  const isV2 = Boolean(row.stack_id || row.scores_breakdown || row.task_payload?.part1_debugging);
  return {
    id: row.id,
    user_id: row.user_id,
    specialization_id: row.specialization_id,
    track_id: row.track_id ?? null,
    stack_id: row.stack_id ?? null,
    competency_tags: Array.isArray(row.competency_tags) ? row.competency_tags : [],
    is_v2_multipart: isV2,
    task_payload: row.task_payload,
    part1_task_payload: row.part1_task_payload ?? row.task_payload?.part1_debugging ?? null,
    part2_task_payload: row.part2_task_payload ?? row.task_payload?.part2_implementation ?? null,
    topic_tag: row.topic_tag,
    source: row.source,
    status: row.status,
    started_at: row.started_at,
    submitted_at: row.submitted_at,
    defense_started_at: row.defense_started_at,
    defense_submitted_at: row.defense_submitted_at,
    created_at: row.created_at,
    mcq_questions: sanitizeMcqForClient(row.mcq_questions_json),
    mcq_answers_json: Array.isArray(row.mcq_answers_json) ? row.mcq_answers_json : [],
    mcq_correct_count: row.mcq_correct_count ?? null,
    mcq_score: row.mcq_score ?? null,
    part1_submitted_code: row.part1_submitted_code ?? '',
    part1_explanation: row.part1_explanation ?? '',
    part2_submitted_code: row.part2_submitted_code ?? '',
    submitted_solution: row.submitted_solution,
    paste_attempts_blocked: row.paste_attempts_blocked,
    tab_switches_count: row.tab_switches_count,
    integrity_level: row.integrity_level,
    targeted_part_for_defense: row.targeted_part_for_defense ?? null,
    defense_question: row.defense_question,
    targeted_logic_hint: row.targeted_logic_hint,
    defense_answer: row.defense_answer,
    defense_time_used_sec: row.defense_time_used_sec,
    skill_score: row.skill_score,
    scores_breakdown: row.scores_breakdown ?? null,
    strengths: row.strengths || [],
    gaps: row.gaps || [],
    code_review_notes: row.code_review_notes,
    defense_assessment: row.defense_assessment,
    remedial_plan: row.remedial_plan ?? null,
    remedial_days: row.remedial_days ?? 0,
    locked_until: row.locked_until ?? null,
    evaluation_duration_sec: row.evaluation_duration_sec ?? null,
    ai_fit_summary: row.ai_fit_summary ?? null,
    recommended_interview_focus: row.recommended_interview_focus ?? null,
  };
}

function isSchemaNotMigratedError(err) {
  const code = String(err?.code || '');
  const msg = String(err?.message || '').toLowerCase();
  return (
    ['42P01', '42703', 'PGRST204', 'PGRST205', '23514'].includes(code) ||
    msg.includes('could not find the table') ||
    msg.includes('could not find the') ||
    msg.includes('schema cache') ||
    msg.includes('does not exist')
  );
}

export function createStore({ url = config.supabaseUrl, key = config.supabaseKey } = {}) {
  const normalizedUrl = typeof url === 'string' ? url.trim() : '';
  const normalizedKey = typeof key === 'string' ? key.trim() : '';
  if (!/^https?:\/\/.+/i.test(normalizedUrl) || !normalizedKey) {
    console.warn('[AI Studio] Supabase not configured — using seeded in-memory store');
    return createMemoryStore();
  }

  const client = createClient(normalizedUrl, normalizedKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

  // Graceful in-process v2 catalog & attempt overlay used seamlessly if the remote Supabase
  // project has not yet applied 202612010001_jisr_v2_tracks_stacks_multipart.sql.
  const overlayTracks = new Map(seedTracks().map((t) => [t.id, t]));
  const overlayStacks = new Map(seedTechStacks().map((s) => [s.id, s]));
  const overlayAttempts = new Map();
  const overlayProfiles = new Map(); // userId -> { selected_track_id, selected_stack_ids }
  const v2FallbackTasks = seedV2MultiPartTasks();
  const v2FallbackMcq = seedV2McqBanks();

  async function run(query) {
    const { data, error } = await query;
    if (error) {
      const err = new Error(error.message);
      err.code = error.code;
      err.status = error.code?.startsWith('PT')
        ? Number(error.code.slice(2))
        : error.code === '23505'
          ? 409
          : undefined;
      throw err;
    }
    return data;
  }

  const table = (name) => client.from(`jisr_${name}`);
  const userSelect = '*,profile:jisr_profiles(*)';

  function mergeProfileOverlay(user) {
    if (!user) return user;
    const extra = overlayProfiles.get(user.id);
    if (!extra) return user;
    return {
      ...user,
      profile: {
        ...(user.profile || {}),
        selected_track_id: user.profile?.selected_track_id ?? extra.selected_track_id ?? null,
        selected_stack_ids:
          Array.isArray(user.profile?.selected_stack_ids) && user.profile.selected_stack_ids.length > 0
            ? user.profile.selected_stack_ids
            : extra.selected_stack_ids || [],
      },
    };
  }

  return {
    mode: 'supabase',
    client,

    async health() {
      await run(table('schema_migrations').select('version').eq('version', '202611270003').single());
      await run(table('specializations').select('id').limit(1));
      return true;
    },

    async getUser(id) {
      const u = await run(table('users').select(userSelect).eq('id', id).maybeSingle());
      return mergeProfileOverlay(u);
    },
    async getUserByEmail(email) {
      const u = await run(table('users').select(userSelect).eq('email', email).maybeSingle());
      return mergeProfileOverlay(u);
    },

    async getSession(tokenHash) {
      const s = await run(
        table('sessions')
          .select(`user:jisr_users(${userSelect})`)
          .eq('token', tokenHash)
          .gt('expires', Date.now())
          .maybeSingle()
      );
      return mergeProfileOverlay(s?.user || null);
    },

    async setSession(tokenHash, userId, expires) {
      await run(table('sessions').delete().lt('expires', Date.now()));
      await run(table('sessions').insert({ token: tokenHash, user_id: userId, expires }));
    },

    deleteSession: (tokenHash) => run(table('sessions').delete().eq('token', tokenHash)),

    async register(data) {
      const { p_selected_track_id, p_selected_stack_ids, ...rpcArgs } = data;
      if (rpcArgs.p_role === 'graduate') {
        if (!rpcArgs.p_major) rpcArgs.p_major = 'غير محدد';
        if (!Array.isArray(rpcArgs.p_specializations) || rpcArgs.p_specializations.length === 0) {
          const activeSpecs = await this.listSpecializations({ activeOnly: true });
          if (activeSpecs.length > 0) {
            rpcArgs.p_specializations = [activeSpecs[0].id];
          }
        }
      }
      await run(client.rpc('jisr_register_account', rpcArgs));
      if (p_selected_track_id || (Array.isArray(p_selected_stack_ids) && p_selected_stack_ids.length)) {
        overlayProfiles.set(data.p_id, {
          selected_track_id: p_selected_track_id || null,
          selected_stack_ids: Array.isArray(p_selected_stack_ids) ? p_selected_stack_ids : [],
        });
        try {
          await run(
            table('profiles')
              .update({
                selected_track_id: p_selected_track_id || null,
                selected_stack_ids: Array.isArray(p_selected_stack_ids) ? p_selected_stack_ids : [],
              })
              .eq('user_id', data.p_id)
          );
        } catch (err) {
          if (!isSchemaNotMigratedError(err)) throw err;
        }
      }
      return this.getUser(data.p_id);
    },

    async updateProfile(data) {
      const { p_selected_track_id, p_selected_stack_ids, ...rpcArgs } = data;
      await run(client.rpc('jisr_update_profile', rpcArgs));
      if (p_selected_track_id !== undefined || p_selected_stack_ids !== undefined) {
        const prev = overlayProfiles.get(data.p_user_id) || {};
        const nextOverlay = {
          selected_track_id: p_selected_track_id !== undefined ? p_selected_track_id : prev.selected_track_id || null,
          selected_stack_ids: Array.isArray(p_selected_stack_ids)
            ? p_selected_stack_ids
            : prev.selected_stack_ids || [],
        };
        overlayProfiles.set(data.p_user_id, nextOverlay);
        try {
          await run(
            table('profiles')
              .update(nextOverlay)
              .eq('user_id', data.p_user_id)
          );
        } catch (err) {
          if (!isSchemaNotMigratedError(err)) throw err;
        }
      }
      return this.getUser(data.p_user_id);
    },

    async hasAdminUser() {
      const rows = await run(table('users').select('id').eq('role', 'admin').limit(1));
      return Array.isArray(rows) && rows.length > 0;
    },

    async updateUserRole(userId, newRole) {
      await run(table('users').update({ role: newRole }).eq('id', userId).select('id').maybeSingle());
      return this.getUser(userId);
    },

    async listUsersForAdmin({ role = 'all', q = '' } = {}) {
      const [rawUsers, rawAttempts, rawApps, allTracks, allStacks] = await Promise.all([
        run(table('users').select(userSelect).order('created_at', { ascending: false })),
        run(
          table('attempts')
            .select('id,user_id,specialization_id,skill_score,status,created_at,task_payload')
            .order('created_at', { ascending: false })
        ),
        run(table('applications').select('id,user_id')),
        this.listTracks({ activeOnly: false }),
        this.listStacks({ activeOnly: false }),
      ]);

      // Merge any v2 overlayAttempts with DB attempts
      const attemptById = new Map((rawAttempts || []).map((a) => [a.id, a]));
      for (const oa of overlayAttempts.values()) {
        attemptById.set(oa.id, oa);
      }
      const allAttempts = [...attemptById.values()];

      const attemptsByUser = new Map();
      for (const a of allAttempts) {
        if (!attemptsByUser.has(a.user_id)) attemptsByUser.set(a.user_id, []);
        attemptsByUser.get(a.user_id).push(a);
      }

      const appsCountByUser = new Map();
      for (const ap of rawApps || []) {
        appsCountByUser.set(ap.user_id, (appsCountByUser.get(ap.user_id) || 0) + 1);
      }

      const needle = String(q || '').trim().toLowerCase();
      const allSafeUsers = (rawUsers || []).map((rawUser) => {
        const u = mergeProfileOverlay(rawUser);
        const userAttempts = (attemptsByUser.get(u.id) || [])
          .slice()
          .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
        const passed = userAttempts.filter((a) => a.status === 'passed');
        const failed = userAttempts.filter((a) => a.status === 'failed');
        const inProgress = userAttempts.filter((a) =>
          ['mcq_in_progress', 'in_progress', 'awaiting_defense'].includes(a.status)
        );
        const scored = userAttempts
          .map((a) => a.skill_score)
          .filter((s) => typeof s === 'number');
        const bestScore = scored.length ? Math.max(...scored) : null;
        const latest = userAttempts[0] || null;

        return {
          id: u.id,
          name: u.name,
          email: u.email,
          role: u.role,
          created_at: u.created_at,
          major: u.profile?.major || '',
          city: u.profile?.city || '',
          company: u.profile?.company || '',
          bio: u.profile?.bio || '',
          specializations: Array.isArray(u.profile?.specializations) ? u.profile.specializations : [],
          selected_track_id: u.profile?.selected_track_id || null,
          selected_stack_ids: Array.isArray(u.profile?.selected_stack_ids) ? u.profile.selected_stack_ids : [],
          visible: Boolean(u.profile?.visible),
          stats: {
            attempts_count: userAttempts.length,
            passed_count: passed.length,
            failed_count: failed.length,
            in_progress_count: inProgress.length,
            best_score: bestScore,
            latest_attempt_at: latest?.created_at || null,
            latest_status: latest?.status || null,
            applications_count: appsCountByUser.get(u.id) || 0,
          },
          recent_attempts: userAttempts.slice(0, 6).map((a) => ({
            id: a.id,
            stack_id: a.stack_id || a.task_payload?.stack_id || null,
            track_id: a.track_id || a.task_payload?.track_id || null,
            specialization_id: a.specialization_id || null,
            skill_score: a.skill_score ?? null,
            status: a.status,
            created_at: a.created_at,
          })),
        };
      });

      const filtered = allSafeUsers.filter((u) => {
        if (role && role !== 'all' && u.role !== role) return false;
        if (!needle) return true;
        const hay = [u.name, u.email, u.company, u.major, u.city, u.selected_track_id || '']
          .join(' ')
          .toLowerCase();
        return hay.includes(needle);
      });

      const finished = allAttempts.filter((a) => a.status === 'passed' || a.status === 'failed');
      const passedTotal = finished.filter((a) => a.status === 'passed').length;

      return {
        users: filtered,
        summary: {
          total_users: allSafeUsers.length,
          graduates_count: allSafeUsers.filter((u) => u.role === 'graduate').length,
          companies_count: allSafeUsers.filter((u) => u.role === 'company').length,
          admins_count: allSafeUsers.filter((u) => u.role === 'admin').length,
          total_attempts: allAttempts.length,
          passed_attempts: passedTotal,
          pass_rate: finished.length ? Math.round((passedTotal / finished.length) * 100) : 0,
          active_tracks: allTracks.filter((t) => t.is_active).length,
          active_stacks: allStacks.filter((s) => s.is_active).length,
        },
      };
    },

    // --- Specializations & Tasks Bank (v1 compatible) ---
    listSpecializations: ({ activeOnly = false } = {}) => {
      let q = table('specializations').select('*').order('sort_order').order('created_at');
      if (activeOnly) q = q.eq('is_active', true);
      return run(q);
    },

    getSpecializationById: (id) => run(table('specializations').select('*').eq('id', id).maybeSingle()),

    createSpecialization: (spec) => run(table('specializations').insert(spec).select('*').single()),

    updateSpecialization: (id, patch) =>
      run(
        table('specializations')
          .update({ ...patch, updated_at: new Date().toISOString() })
          .eq('id', id)
          .select('*')
          .maybeSingle()
      ),

    getFallbackTasks: (specializationId) =>
      run(
        table('tasks_bank')
          .select('*')
          .eq('specialization_id', specializationId)
          .eq('is_fallback', true)
          .order('created_at')
      ),

    // --- v2.0 Hierarchical Tracks & Tech Stacks ---
    async listTracks({ activeOnly = false } = {}) {
      try {
        let q = table('tracks').select('*').order('sort_order').order('created_at');
        if (activeOnly) q = q.eq('is_active', true);
        const rows = await run(q);
        if (rows?.length) return rows;
      } catch (err) {
        if (!isSchemaNotMigratedError(err)) throw err;
      }
      const list = [...overlayTracks.values()].sort((a, b) => (a.sort_order ?? 100) - (b.sort_order ?? 100));
      return activeOnly ? list.filter((t) => t.is_active) : list;
    },

    async getTrackById(id) {
      try {
        const row = await run(table('tracks').select('*').eq('id', id).maybeSingle());
        if (row) return row;
      } catch (err) {
        if (!isSchemaNotMigratedError(err)) throw err;
      }
      return overlayTracks.get(id) || null;
    },

    async createTrack(track) {
      try {
        return await run(table('tracks').insert(track).select('*').single());
      } catch (err) {
        if (!isSchemaNotMigratedError(err)) throw err;
        if (overlayTracks.has(track.id)) {
          const dup = new Error('duplicate track');
          dup.code = '23505';
          dup.status = 409;
          throw dup;
        }
        const now = new Date().toISOString();
        const created = { ...track, created_at: now, updated_at: now };
        overlayTracks.set(created.id, created);
        return created;
      }
    },

    async updateTrack(id, patch) {
      try {
        return await run(
          table('tracks')
            .update({ ...patch, updated_at: new Date().toISOString() })
            .eq('id', id)
            .select('*')
            .maybeSingle()
        );
      } catch (err) {
        if (!isSchemaNotMigratedError(err)) throw err;
        const existing = overlayTracks.get(id);
        if (!existing) return null;
        const updated = { ...existing, ...patch, updated_at: new Date().toISOString() };
        overlayTracks.set(id, updated);
        return updated;
      }
    },

    async listStacks({ activeOnly = false, trackId = '' } = {}) {
      try {
        let q = table('tech_stacks').select('*').order('sort_order').order('created_at');
        if (activeOnly) q = q.eq('is_active', true);
        if (trackId) q = q.eq('track_id', trackId);
        const rows = await run(q);
        if (rows?.length) return rows;
      } catch (err) {
        if (!isSchemaNotMigratedError(err)) throw err;
      }
      let list = [...overlayStacks.values()].sort((a, b) => (a.sort_order ?? 100) - (b.sort_order ?? 100));
      if (activeOnly) list = list.filter((s) => s.is_active);
      if (trackId) list = list.filter((s) => s.track_id === trackId);
      return list;
    },

    async getStackById(id) {
      try {
        const row = await run(table('tech_stacks').select('*').eq('id', id).maybeSingle());
        if (row) return row;
      } catch (err) {
        if (!isSchemaNotMigratedError(err)) throw err;
      }
      return overlayStacks.get(id) || null;
    },

    async createStack(stack) {
      const payload = {
        ...stack,
        rubric_weights: stack.rubric_weights || { mcq: 20, debugging: 25, implementation: 40, defense: 15 },
        competency_pool: Array.isArray(stack.competency_pool) ? stack.competency_pool : [],
      };
      try {
        return await run(table('tech_stacks').insert(payload).select('*').single());
      } catch (err) {
        if (!isSchemaNotMigratedError(err)) throw err;
        if (overlayStacks.has(payload.id)) {
          const dup = new Error('duplicate stack');
          dup.code = '23505';
          dup.status = 409;
          throw dup;
        }
        const now = new Date().toISOString();
        const created = { ...payload, created_at: now, updated_at: now };
        overlayStacks.set(created.id, created);
        return created;
      }
    },

    async updateStack(id, patch) {
      try {
        return await run(
          table('tech_stacks')
            .update({ ...patch, updated_at: new Date().toISOString() })
            .eq('id', id)
            .select('*')
            .maybeSingle()
        );
      } catch (err) {
        if (!isSchemaNotMigratedError(err)) throw err;
        const existing = overlayStacks.get(id);
        if (!existing) return null;
        const updated = { ...existing, ...patch, updated_at: new Date().toISOString() };
        overlayStacks.set(id, updated);
        return updated;
      }
    },

    async getMultiPartFallbackTasks(stackId) {
      return v2FallbackTasks[stackId] || [];
    },

    async getFallbackMcqBank(stackId) {
      return v2FallbackMcq[stackId] || [];
    },

    // --- Opportunities & Graduate Workspace ---
    async opportunities() {
      const rows = await run(
        table('opportunities')
          .select('*')
          .order('demo')
          .order('created_at', { ascending: false })
          .order('id')
      );
      return rows.map((o) => ({ ...o, companyEn: o.company_en, logo: o.logo || o.company[0] }));
    },

    async me(userId) {
      const [dbAttempts, bookmarks, applications] = await Promise.all([
        run(table('attempts').select('*').eq('user_id', userId).order('created_at', { ascending: false })),
        run(table('bookmarks').select('opportunity_id').eq('user_id', userId)),
        run(table('applications').select('*').eq('user_id', userId).order('created_at', { ascending: false })),
      ]);
      const byId = new Map(dbAttempts.map((a) => [a.id, a]));
      for (const oa of overlayAttempts.values()) {
        if (oa.user_id === userId) {
          byId.set(oa.id, oa);
        }
      }
      const mergedAttempts = [...byId.values()].sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
      return {
        attempts: mergedAttempts,
        bookmarks: bookmarks.map((b) => b.opportunity_id),
        applications,
      };
    },

    // --- Practical Attempts Lifecycle (v1) ---
    activeAttempt: (userId, specializationId) =>
      run(
        table('attempts')
          .select('*')
          .eq('user_id', userId)
          .eq('specialization_id', specializationId)
          .in('status', ['in_progress', 'awaiting_defense'])
          .maybeSingle()
      ),

    async listUserAttemptsForSpecialization(userId, specializationId) {
      return await run(
        table('attempts')
          .select('*')
          .eq('user_id', userId)
          .eq('specialization_id', specializationId)
          .order('created_at', { ascending: false })
      );
    },

    openAttempt: (params) => run(client.rpc('jisr_open_attempt', params)),

    async ownAttempt(userId, attemptId) {
      const overlay = overlayAttempts.get(attemptId);
      if (overlay && overlay.user_id === userId) return overlay;
      return run(table('attempts').select('*').eq('user_id', userId).eq('id', attemptId).maybeSingle());
    },

    async saveDraft(userId, attemptId, { submittedSolution, pasteAttemptsBlocked, tabSwitchesCount, integrityLevel }) {
      const overlay = overlayAttempts.get(attemptId);
      if (overlay && overlay.user_id === userId) {
        if (!['in_progress', 'mcq_in_progress'].includes(overlay.status)) return false;
        overlay.submitted_solution = submittedSolution;
        overlay.paste_attempts_blocked = pasteAttemptsBlocked;
        overlay.tab_switches_count = tabSwitchesCount;
        overlay.integrity_level = integrityLevel;
        return true;
      }
      return Boolean(
        await run(
          table('attempts')
            .update({
              submitted_solution: submittedSolution,
              paste_attempts_blocked: pasteAttemptsBlocked,
              tab_switches_count: tabSwitchesCount,
              integrity_level: integrityLevel,
            })
            .eq('user_id', userId)
            .eq('id', attemptId)
            .eq('status', 'in_progress')
            .select('id')
            .maybeSingle()
        )
      );
    },

    startDefense: (params) => run(client.rpc('jisr_start_defense', params)),

    async saveDefenseAnswer(userId, attemptId, { defenseAnswer, defenseTimeUsedSec }) {
      const overlay = overlayAttempts.get(attemptId);
      if (overlay && overlay.user_id === userId) {
        if (overlay.status !== 'awaiting_defense') return false;
        overlay.defense_answer = defenseAnswer;
        overlay.defense_time_used_sec = Math.max(0, defenseTimeUsedSec);
        return true;
      }
      return Boolean(
        await run(
          table('attempts')
            .update({
              defense_answer: defenseAnswer,
              defense_time_used_sec: Math.max(0, defenseTimeUsedSec),
            })
            .eq('user_id', userId)
            .eq('id', attemptId)
            .eq('status', 'awaiting_defense')
            .select('id')
            .maybeSingle()
        )
      );
    },

    completeAttempt: (params) => run(client.rpc('jisr_complete_attempt', params)),

    // --- v2.0 Multi-Part + MCQ Assessment Lifecycle (Supabase + seamless unmigrated overlay) ---
    async activeStackAttempt(userId, stackId) {
      const inOverlay = [...overlayAttempts.values()].find(
        (a) =>
          a.user_id === userId &&
          a.stack_id === stackId &&
          ['mcq_in_progress', 'in_progress', 'awaiting_defense'].includes(a.status)
      );
      if (inOverlay) return inOverlay;
      try {
        return await run(
          table('attempts')
            .select('*')
            .eq('user_id', userId)
            .eq('stack_id', stackId)
            .in('status', ['mcq_in_progress', 'in_progress', 'awaiting_defense'])
            .maybeSingle()
        );
      } catch (err) {
        if (isSchemaNotMigratedError(err)) return null;
        throw err;
      }
    },

    async listUserAttemptsForStack(userId, stackId) {
      const overlayRows = [...overlayAttempts.values()].filter(
        (a) => a.user_id === userId && a.stack_id === stackId
      );
      try {
        const dbRows = await run(
          table('attempts')
            .select('*')
            .eq('user_id', userId)
            .eq('stack_id', stackId)
            .order('created_at', { ascending: false })
        );
        const byId = new Map((dbRows || []).map((a) => [a.id, a]));
        for (const r of overlayRows) byId.set(r.id, r);
        return [...byId.values()].sort(
          (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        );
      } catch (err) {
        if (isSchemaNotMigratedError(err)) {
          return overlayRows.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
        }
        throw err;
      }
    },

    async openMultiPartAttempt({
      userId,
      trackId,
      stackId,
      specializationId,
      competencyTags = [],
      mcqQuestions = [],
      mcqSource = 'ai',
    }) {
      const existing = await this.activeStackAttempt(userId, stackId);
      if (existing) return { attempt: existing, resumed: true };

      const id = randomUUID();
      const now = new Date().toISOString();
      const row = {
        id,
        user_id: userId,
        specialization_id: specializationId || 'web',
        track_id: trackId,
        stack_id: stackId,
        competency_tags: competencyTags,
        task_payload: {
          stack_id: stackId,
          title: 'جارٍ تجهيز الأجزاء العملية...',
          part1_debugging: null,
          part2_implementation: null,
        },
        topic_tag: competencyTags.join('_') || `${stackId}_v2`,
        source: mcqSource,
        status: 'mcq_in_progress',
        started_at: now,
        submitted_at: null,
        defense_started_at: null,
        defense_submitted_at: null,
        created_at: now,
        mcq_questions_json: mcqQuestions,
        mcq_answers_json: [],
        mcq_correct_count: null,
        mcq_score: null,
        part1_submitted_code: '',
        part1_explanation: '',
        part2_submitted_code: '',
        submitted_solution: '',
        paste_attempts_blocked: 0,
        tab_switches_count: 0,
        integrity_level: 'عالية',
        targeted_part_for_defense: null,
        defense_question: null,
        targeted_logic_hint: null,
        defense_answer: null,
        defense_time_used_sec: null,
        skill_score: null,
        scores_breakdown: null,
        strengths: [],
        gaps: [],
        code_review_notes: null,
        defense_assessment: null,
        remedial_plan: null,
        remedial_days: 0,
        locked_until: null,
        evaluation_duration_sec: null,
        ai_fit_summary: null,
        recommended_interview_focus: null,
      };

      try {
        const inserted = await run(table('attempts').insert(row).select('*').single());
        return { attempt: inserted, resumed: false };
      } catch (err) {
        if (!isSchemaNotMigratedError(err)) throw err;
        overlayAttempts.set(row.id, row);
        return { attempt: row, resumed: false };
      }
    },

    async attachPracticalTasks(attemptId, { taskPayload, topicTag, source, competencyTags }) {
      const overlay = overlayAttempts.get(attemptId);
      if (overlay) {
        overlay.task_payload = taskPayload;
        if (topicTag) overlay.topic_tag = topicTag;
        if (source) overlay.source = source;
        if (Array.isArray(competencyTags) && competencyTags.length > 0) {
          overlay.competency_tags = competencyTags;
        }
        if (!overlay.part1_submitted_code && taskPayload?.part1_debugging?.buggy_code) {
          overlay.part1_submitted_code = taskPayload.part1_debugging.buggy_code;
        }
        if (!overlay.part2_submitted_code && taskPayload?.part2_implementation?.starter_code) {
          overlay.part2_submitted_code = taskPayload.part2_implementation.starter_code;
        }
        return overlay;
      }

      const patch = {
        task_payload: taskPayload,
        ...(topicTag ? { topic_tag: topicTag } : {}),
        ...(source ? { source } : {}),
        ...(Array.isArray(competencyTags) && competencyTags.length ? { competency_tags: competencyTags } : {}),
        ...(taskPayload?.part1_debugging?.buggy_code
          ? { part1_submitted_code: taskPayload.part1_debugging.buggy_code }
          : {}),
        ...(taskPayload?.part2_implementation?.starter_code
          ? { part2_submitted_code: taskPayload.part2_implementation.starter_code }
          : {}),
      };
      return run(table('attempts').update(patch).eq('id', attemptId).select('*').maybeSingle());
    },

    async submitMcqStage(
      userId,
      attemptId,
      { mcqAnswers, mcqCorrectCount, mcqScore, pasteAttemptsBlocked, tabSwitchesCount, integrityLevel }
    ) {
      const now = new Date().toISOString();
      const overlay = overlayAttempts.get(attemptId);
      if (overlay && overlay.user_id === userId) {
        if (overlay.status !== 'mcq_in_progress') return overlay;
        overlay.mcq_answers_json = mcqAnswers;
        overlay.mcq_correct_count = mcqCorrectCount;
        overlay.mcq_score = mcqScore;
        overlay.paste_attempts_blocked = Math.max(overlay.paste_attempts_blocked || 0, pasteAttemptsBlocked || 0);
        overlay.tab_switches_count = Math.max(overlay.tab_switches_count || 0, tabSwitchesCount || 0);
        overlay.integrity_level = integrityLevel || overlay.integrity_level;
        overlay.started_at = now;
        overlay.status = 'in_progress';
        if (!overlay.part1_submitted_code && overlay.task_payload?.part1_debugging?.buggy_code) {
          overlay.part1_submitted_code = overlay.task_payload.part1_debugging.buggy_code;
        }
        if (!overlay.part2_submitted_code && overlay.task_payload?.part2_implementation?.starter_code) {
          overlay.part2_submitted_code = overlay.task_payload.part2_implementation.starter_code;
        }
        return overlay;
      }

      return run(
        table('attempts')
          .update({
            mcq_answers_json: mcqAnswers,
            mcq_correct_count: mcqCorrectCount,
            mcq_score: mcqScore,
            paste_attempts_blocked: pasteAttemptsBlocked,
            tab_switches_count: tabSwitchesCount,
            integrity_level: integrityLevel,
            started_at: now,
            status: 'in_progress',
          })
          .eq('user_id', userId)
          .eq('id', attemptId)
          .select('*')
          .maybeSingle()
      );
    },

    async saveMultiPartDraft(
      userId,
      attemptId,
      {
        part1SubmittedCode,
        part1Explanation,
        part2SubmittedCode,
        pasteAttemptsBlocked,
        tabSwitchesCount,
        integrityLevel,
      }
    ) {
      const overlay = overlayAttempts.get(attemptId);
      if (overlay && overlay.user_id === userId) {
        if (!['mcq_in_progress', 'in_progress'].includes(overlay.status)) return false;
        if (typeof part1SubmittedCode === 'string') overlay.part1_submitted_code = part1SubmittedCode;
        if (typeof part1Explanation === 'string') overlay.part1_explanation = part1Explanation;
        if (typeof part2SubmittedCode === 'string') overlay.part2_submitted_code = part2SubmittedCode;
        overlay.submitted_solution = `${overlay.part1_submitted_code || ''}\n\n${overlay.part2_submitted_code || ''}`.trim();
        overlay.paste_attempts_blocked = pasteAttemptsBlocked;
        overlay.tab_switches_count = tabSwitchesCount;
        overlay.integrity_level = integrityLevel;
        return true;
      }

      const patch = {
        paste_attempts_blocked: pasteAttemptsBlocked,
        tab_switches_count: tabSwitchesCount,
        integrity_level: integrityLevel,
      };
      if (typeof part1SubmittedCode === 'string') patch.part1_submitted_code = part1SubmittedCode;
      if (typeof part1Explanation === 'string') patch.part1_explanation = part1Explanation;
      if (typeof part2SubmittedCode === 'string') patch.part2_submitted_code = part2SubmittedCode;
      if (typeof part1SubmittedCode === 'string' || typeof part2SubmittedCode === 'string') {
        patch.submitted_solution = `${part1SubmittedCode || ''}\n\n${part2SubmittedCode || ''}`.trim();
      }
      return Boolean(
        await run(
          table('attempts')
            .update(patch)
            .eq('user_id', userId)
            .eq('id', attemptId)
            .in('status', ['mcq_in_progress', 'in_progress'])
            .select('id')
            .maybeSingle()
        )
      );
    },

    async startMultiPartDefense({
      userId,
      attemptId,
      part1Code,
      part1Explanation,
      part2Code,
      pasteAttemptsBlocked,
      tabSwitchesCount,
      integrityLevel,
      targetedPart,
      defenseQuestion,
      targetedHint,
    }) {
      const now = new Date().toISOString();
      const combinedSolution = `// === الجزء الأول: التشخيص والإصلاح ===\n${part1Code}\n\n// === الجزء الثاني: البناء العملي ===\n${part2Code}`;
      const overlay = overlayAttempts.get(attemptId);
      if (overlay && overlay.user_id === userId) {
        if (overlay.status === 'awaiting_defense') return overlay;
        Object.assign(overlay, {
          part1_submitted_code: part1Code,
          part1_explanation: part1Explanation || '',
          part2_submitted_code: part2Code,
          submitted_solution: combinedSolution,
          paste_attempts_blocked: pasteAttemptsBlocked,
          tab_switches_count: tabSwitchesCount,
          integrity_level: integrityLevel,
          targeted_part_for_defense: targetedPart || 'part2',
          defense_question: defenseQuestion,
          targeted_logic_hint: targetedHint || '',
          submitted_at: now,
          defense_started_at: now,
          status: 'awaiting_defense',
        });
        return overlay;
      }

      return run(
        table('attempts')
          .update({
            part1_submitted_code: part1Code,
            part1_explanation: part1Explanation || '',
            part2_submitted_code: part2Code,
            submitted_solution: combinedSolution,
            paste_attempts_blocked: pasteAttemptsBlocked,
            tab_switches_count: tabSwitchesCount,
            integrity_level: integrityLevel,
            targeted_part_for_defense: targetedPart || 'part2',
            defense_question: defenseQuestion,
            targeted_logic_hint: targetedHint || '',
            submitted_at: now,
            defense_started_at: now,
            status: 'awaiting_defense',
          })
          .eq('user_id', userId)
          .eq('id', attemptId)
          .select('*')
          .single()
      );
    },

    async completeMultiPartAttempt({
      userId,
      attemptId,
      defenseAnswer,
      defenseTimeUsedSec,
      skillScore,
      scoresBreakdown,
      status,
      strengths,
      gaps,
      codeReviewNotes,
      defenseAssessment,
      remedialPlan,
      remedialDays,
      lockedUntil,
      evaluationDurationSec,
    }) {
      const now = new Date().toISOString();
      const overlay = overlayAttempts.get(attemptId);
      if (overlay && overlay.user_id === userId) {
        Object.assign(overlay, {
          defense_answer: defenseAnswer,
          defense_time_used_sec: Math.max(0, defenseTimeUsedSec),
          defense_submitted_at: now,
          skill_score: skillScore,
          scores_breakdown: scoresBreakdown,
          status,
          strengths,
          gaps,
          code_review_notes: codeReviewNotes,
          defense_assessment: defenseAssessment,
          remedial_plan: status === 'passed' ? null : remedialPlan,
          remedial_days: status === 'passed' ? 0 : remedialDays,
          locked_until: status === 'passed' ? null : lockedUntil,
          evaluation_duration_sec: Math.max(1, evaluationDurationSec || 1),
        });
        // Best-effort mirror to v1 Supabase attempts table so legacy company queries/applications also see it
        try {
          await run(
            table('attempts').upsert({
              id: overlay.id,
              user_id: overlay.user_id,
              specialization_id: overlay.specialization_id || 'web',
              task_payload: overlay.task_payload,
              topic_tag: overlay.topic_tag,
              source: overlay.source,
              status: overlay.status,
              started_at: overlay.started_at,
              submitted_at: overlay.submitted_at,
              defense_started_at: overlay.defense_started_at,
              defense_submitted_at: overlay.defense_submitted_at,
              created_at: overlay.created_at,
              submitted_solution: overlay.submitted_solution,
              paste_attempts_blocked: overlay.paste_attempts_blocked,
              tab_switches_count: overlay.tab_switches_count,
              integrity_level: overlay.integrity_level,
              defense_question: overlay.defense_question,
              targeted_logic_hint: overlay.targeted_logic_hint,
              defense_answer: overlay.defense_answer,
              defense_time_used_sec: overlay.defense_time_used_sec,
              skill_score: overlay.skill_score,
              strengths: overlay.strengths,
              gaps: overlay.gaps,
              code_review_notes: overlay.code_review_notes,
              defense_assessment: overlay.defense_assessment,
              remedial_plan: overlay.remedial_plan,
              remedial_days: overlay.remedial_days,
              locked_until: overlay.locked_until,
              evaluation_duration_sec: overlay.evaluation_duration_sec,
            })
          );
        } catch {
          // Overlay remains authoritative for the current process
        }
        return overlay;
      }

      return run(
        table('attempts')
          .update({
            defense_answer: defenseAnswer,
            defense_time_used_sec: Math.max(0, defenseTimeUsedSec),
            defense_submitted_at: now,
            skill_score: skillScore,
            scores_breakdown: scoresBreakdown,
            status,
            strengths,
            gaps,
            code_review_notes: codeReviewNotes,
            defense_assessment: defenseAssessment,
            remedial_plan: status === 'passed' ? null : remedialPlan,
            remedial_days: status === 'passed' ? 0 : remedialDays,
            locked_until: status === 'passed' ? null : lockedUntil,
            evaluation_duration_sec: Math.max(1, evaluationDurationSec || 1),
          })
          .eq('user_id', userId)
          .eq('id', attemptId)
          .select('*')
          .single()
      );
    },

    // --- Marketplace & Applications ---
    toggleBookmark: (userId, opportunityId) =>
      run(client.rpc('jisr_toggle_bookmark', { p_user_id: userId, p_opportunity_id: opportunityId })),

    apply: (userId, opportunityId, note) =>
      run(client.rpc('jisr_apply', { p_user_id: userId, p_opportunity_id: opportunityId, p_note: note })),

    // --- Company Portal ---
    async candidates({
      p_company_id,
      p_specialization_id = '',
      p_track_id = '',
      p_stack_id = '',
      p_q = '',
      p_min = 70,
    }) {
      const baseRows = await run(
        client.rpc('jisr_candidates', {
          p_company_id,
          p_specialization_id: p_specialization_id || '',
          p_q: p_q || '',
          p_min: Math.max(70, Number(p_min) || 70),
        })
      );
      if (!p_track_id && !p_stack_id && overlayAttempts.size === 0) {
        return baseRows || [];
      }

      // Enrich rows with track_id / stack_id / scores_breakdown if available
      const allStacks = await this.listStacks({ activeOnly: false });
      const allTracks = await this.listTracks({ activeOnly: false });
      const stackMap = new Map(allStacks.map((s) => [s.id, s]));
      const trackMap = new Map(allTracks.map((t) => [t.id, t]));

      let attemptMetaMap = new Map();
      try {
        const ids = (baseRows || []).map((r) => r.attempt_id).filter(Boolean);
        if (ids.length) {
          const metaRows = await run(
            table('attempts')
              .select('id,track_id,stack_id,mcq_correct_count,mcq_score,scores_breakdown')
              .in('id', ids)
          );
          for (const m of metaRows || []) attemptMetaMap.set(m.id, m);
        }
      } catch (err) {
        if (!isSchemaNotMigratedError(err)) throw err;
      }

      const enriched = (baseRows || []).map((r) => {
        const meta = overlayAttempts.get(r.attempt_id) || attemptMetaMap.get(r.attempt_id) || {};
        const stackObj = meta.stack_id ? stackMap.get(meta.stack_id) : null;
        const trackObj = meta.track_id ? trackMap.get(meta.track_id) : null;
        return {
          ...r,
          track_id: meta.track_id || null,
          track_name_ar: trackObj?.name_ar || null,
          stack_id: meta.stack_id || null,
          stack_name_ar: stackObj?.name_ar || null,
          mcq_correct_count: meta.mcq_correct_count ?? null,
          mcq_score: meta.mcq_score ?? null,
          scores_breakdown: meta.scores_breakdown ?? null,
        };
      });

      return enriched.filter((r) => {
        if (p_track_id && r.track_id !== p_track_id) return false;
        if (p_stack_id && r.stack_id !== p_stack_id) return false;
        return true;
      });
    },

    async getCandidateProof(companyId, graduateId, attemptId) {
      const graduate = await this.getUser(graduateId);
      if (!graduate || graduate.role !== 'graduate' || !graduate.profile?.visible) {
        return null;
      }
      const overlay = overlayAttempts.get(attemptId);
      const attempt =
        overlay && overlay.user_id === graduateId && overlay.status === 'passed' && overlay.skill_score >= 70
          ? overlay
          : await run(
              table('attempts')
                .select('*')
                .eq('id', attemptId)
                .eq('user_id', graduateId)
                .eq('status', 'passed')
                .gte('skill_score', 70)
                .maybeSingle()
            );
      if (!attempt) return null;

      const shortlist = await run(
        table('shortlists')
          .select('graduate_id')
          .eq('company_id', companyId)
          .eq('graduate_id', graduateId)
          .eq('specialization_id', attempt.specialization_id)
          .maybeSingle()
      );

      return {
        candidate: {
          id: graduate.id,
          name: graduate.name,
          major: graduate.profile?.major || '',
          city: graduate.profile?.city || '',
          bio: graduate.profile?.bio || '',
        },
        attempt: attemptView(attempt),
        shortlisted: Boolean(shortlist),
      };
    },

    async saveAttemptFitSummary(attemptId, { fitSummary, interviewFocus }) {
      const overlay = overlayAttempts.get(attemptId);
      if (overlay) {
        overlay.ai_fit_summary = fitSummary;
        overlay.recommended_interview_focus = interviewFocus;
      }
      try {
        return await run(
          table('attempts')
            .update({
              ai_fit_summary: fitSummary,
              recommended_interview_focus: interviewFocus,
            })
            .eq('id', attemptId)
            .select('*')
            .maybeSingle()
        );
      } catch (err) {
        if (overlay) return overlay;
        throw err;
      }
    },

    toggleShortlist: (companyId, graduateId, specializationId) =>
      run(
        client.rpc('jisr_toggle_shortlist', {
          p_company_id: companyId,
          p_graduate_id: graduateId,
          p_specialization_id: specializationId,
        })
      ),

    async company(userId) {
      const opportunities = await run(
        table('opportunities').select('*').eq('company_id', userId).order('created_at', { ascending: false })
      );
      if (!opportunities.length) return { opportunities, applications: [] };

      const applications = await run(
        table('applications')
          .select('*,user:jisr_users(name,profile:jisr_profiles(major,city))')
          .in(
            'opportunity_id',
            opportunities.map((o) => o.id)
          )
          .order('created_at', { ascending: false })
      );

      return {
        opportunities,
        applications: applications.map(({ user, ...a }) => ({
          ...a,
          name: user?.name,
          major: user?.profile?.major,
          city: user?.profile?.city,
        })),
      };
    },

    createOpportunity: (opportunity) => run(table('opportunities').insert(opportunity)),

    updateApplication: (companyId, applicationId, status) =>
      run(
        client.rpc('jisr_update_application', {
          p_company_id: companyId,
          p_application_id: applicationId,
          p_status: status,
        })
      ),
  };
}
