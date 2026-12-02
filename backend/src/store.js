import { createClient } from '@supabase/supabase-js';
import { config } from './config.js';
import { createMemoryStore } from './memoryStore.js';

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

export function attemptView(row) {
  if (!row) return null;
  return {
    id: row.id,
    user_id: row.user_id,
    specialization_id: row.specialization_id,
    task_payload: row.task_payload,
    topic_tag: row.topic_tag,
    source: row.source,
    status: row.status,
    started_at: row.started_at,
    submitted_at: row.submitted_at,
    defense_started_at: row.defense_started_at,
    defense_submitted_at: row.defense_submitted_at,
    created_at: row.created_at,
    submitted_solution: row.submitted_solution,
    paste_attempts_blocked: row.paste_attempts_blocked,
    tab_switches_count: row.tab_switches_count,
    integrity_level: row.integrity_level,
    defense_question: row.defense_question,
    targeted_logic_hint: row.targeted_logic_hint,
    defense_answer: row.defense_answer,
    defense_time_used_sec: row.defense_time_used_sec,
    skill_score: row.skill_score,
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

export function createStore({ url = config.supabaseUrl, key = config.supabaseKey } = {}) {
  if (!url || !key) {
    console.warn('[AI Studio] Supabase not configured — using seeded in-memory store');
    return createMemoryStore();
  }

  const client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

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

  return {
    mode: 'supabase',
    client,

    async health() {
      await run(table('schema_migrations').select('version').eq('version', '202611270003').single());
      await run(table('specializations').select('id').limit(1));
      return true;
    },

    getUser: (id) => run(table('users').select(userSelect).eq('id', id).maybeSingle()),
    getUserByEmail: (email) => run(table('users').select(userSelect).eq('email', email).maybeSingle()),

    async getSession(tokenHash) {
      const s = await run(
        table('sessions')
          .select(`user:jisr_users(${userSelect})`)
          .eq('token', tokenHash)
          .gt('expires', Date.now())
          .maybeSingle()
      );
      return s?.user || null;
    },

    async setSession(tokenHash, userId, expires) {
      await run(table('sessions').delete().lt('expires', Date.now()));
      await run(table('sessions').insert({ token: tokenHash, user_id: userId, expires }));
    },

    deleteSession: (tokenHash) => run(table('sessions').delete().eq('token', tokenHash)),

    async register(data) {
      await run(client.rpc('jisr_register_account', data));
      return this.getUser(data.p_id);
    },

    async updateProfile(data) {
      await run(client.rpc('jisr_update_profile', data));
      return this.getUser(data.p_user_id);
    },

    // --- Specializations & Tasks Bank ---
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
      const [attempts, bookmarks, applications] = await Promise.all([
        run(table('attempts').select('*').eq('user_id', userId).order('created_at', { ascending: false })),
        run(table('bookmarks').select('opportunity_id').eq('user_id', userId)),
        run(table('applications').select('*').eq('user_id', userId).order('created_at', { ascending: false })),
      ]);
      return {
        attempts,
        bookmarks: bookmarks.map((b) => b.opportunity_id),
        applications,
      };
    },

    // --- Practical Attempts Lifecycle ---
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

    ownAttempt: (userId, attemptId) =>
      run(table('attempts').select('*').eq('user_id', userId).eq('id', attemptId).maybeSingle()),

    async saveDraft(userId, attemptId, { submittedSolution, pasteAttemptsBlocked, tabSwitchesCount, integrityLevel }) {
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

    // --- Marketplace & Applications ---
    toggleBookmark: (userId, opportunityId) =>
      run(client.rpc('jisr_toggle_bookmark', { p_user_id: userId, p_opportunity_id: opportunityId })),

    apply: (userId, opportunityId, note) =>
      run(client.rpc('jisr_apply', { p_user_id: userId, p_opportunity_id: opportunityId, p_note: note })),

    // --- Company Portal ---
    candidates: (params) => run(client.rpc('jisr_candidates', params)),

    async getCandidateProof(companyId, graduateId, attemptId) {
      const graduate = await this.getUser(graduateId);
      if (!graduate || graduate.role !== 'graduate' || !graduate.profile?.visible) {
        return null;
      }
      const attempt = await run(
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

    saveAttemptFitSummary: (attemptId, { fitSummary, interviewFocus }) =>
      run(
        table('attempts')
          .update({
            ai_fit_summary: fitSummary,
            recommended_interview_focus: interviewFocus,
          })
          .eq('id', attemptId)
          .select('*')
          .maybeSingle()
      ),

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
