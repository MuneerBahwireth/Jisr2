import { z } from 'zod';
import { SOLUTION_MAX_LENGTH } from './rulesEngine.js';

export const uuidSchema = z.string().uuid('معرّف غير صالح.');

export const specializationIdSchema = z
  .string()
  .trim()
  .regex(/^[a-z0-9_]{2,64}$/, 'معرّف التخصص غير صالح.');

const trimmedString = (max, min = 0) =>
  z
    .string()
    .transform((s) => s.trim())
    .refine((s) => s.length >= min, { message: `يجب إدخال ${min} أحرف على الأقل.` })
    .refine((s) => s.length <= max, { message: `الحد الأقصى المسموح ${max} حرف.` });

export const trackIdSchema = z
  .string()
  .trim()
  .regex(/^[a-z0-9_]{2,64}$/, 'معرّف المسار غير صالح.');

export const stackIdSchema = z
  .string()
  .trim()
  .regex(/^[a-z0-9_]{2,64}$/, 'معرّف التقنية غير صالح.');

export const registerSchema = z
  .object({
    name: trimmedString(80, 2),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .max(160)
      .email('أدخل بريداً إلكترونياً صحيحاً.'),
    password: z.string().min(8, 'كلمة المرور يجب أن لا تقل عن 8 أحرف.').max(128),
    role: z.enum(['graduate', 'company'], {
      errorMap: () => ({ message: 'نوع الحساب يجب أن يكون خريجاً أو شركة.' }),
    }),
    major: trimmedString(120).optional().default(''),
    city: trimmedString(80).optional().default(''),
    specializations: z.array(specializationIdSchema).max(20).optional().default([]),
    selected_track_id: trackIdSchema.optional().nullable().default(null),
    selected_stack_ids: z.array(stackIdSchema).max(20).optional().default([]),
    company: trimmedString(120).optional().default(''),
  })
  .superRefine((data, ctx) => {
    if (data.role === 'company' && !data.company) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['company'], message: 'أدخل اسم الشركة.' });
    }
  });

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().max(160).email('البريد الإلكتروني غير صالح.'),
  password: z.string().min(1, 'يرجى إدخال كلمة المرور.').max(128),
});

export const claimAdminSchema = z
  .object({
    password: z.string().min(8, 'كلمة مرور المشرف يجب أن لا تقل عن 8 أحرف.').max(128),
  })
  .strict();

export const profileSchema = z.object({
  name: trimmedString(80, 2),
  major: trimmedString(120).optional().default(''),
  city: trimmedString(80).optional().default(''),
  bio: trimmedString(1200).optional().default(''),
  specializations: z.array(specializationIdSchema).max(20).optional().default([]),
  selected_track_id: trackIdSchema.optional().nullable().default(null),
  selected_stack_ids: z.array(stackIdSchema).max(20).optional().default([]),
  visible: z.boolean().optional().default(false),
  company: trimmedString(120).optional().default(''),
});

// Zero Prompt Injection: strictly accepts specializationId ONLY — never prompts or rubrics.
export const openAttemptSchema = z
  .object({
    specializationId: specializationIdSchema,
  })
  .strict();

// v2.0 Start Assessment: strictly accepts stack_id ONLY.
export const startAssessmentSchema = z
  .object({
    stack_id: stackIdSchema,
  })
  .strict();

export const submitMcqSchema = z
  .object({
    answers: z
      .array(
        z.object({
          question_id: z.string().trim().min(1).max(80),
          selected_index: z.number().int().min(-1).max(3).nullable(),
          time_spent_sec: z.number().int().min(0).max(60).optional().default(0),
        })
      )
      .min(1)
      .max(20),
    tabSwitchesCount: z.number().int().min(0).max(1000).optional().default(0),
    pasteAttemptsBlocked: z.number().int().min(0).max(1000).optional().default(0),
  })
  .strict();

export const draftAttemptSchema = z
  .object({
    submittedSolution: z.string().max(SOLUTION_MAX_LENGTH).optional(),
    part1_submitted_code: z.string().max(SOLUTION_MAX_LENGTH).optional(),
    part1_explanation: z.string().max(2000).optional(),
    part2_submitted_code: z.string().max(SOLUTION_MAX_LENGTH).optional(),
    pasteAttemptsBlocked: z.number().int().min(0).max(1000).optional().default(0),
    tabSwitchesCount: z.number().int().min(0).max(1000).optional().default(0),
  })
  .strict();

export const defenseQuestionRequestSchema = z
  .object({
    attempt_id: uuidSchema.optional(),
    submittedSolution: z.string().max(SOLUTION_MAX_LENGTH).optional(),
    part1_submitted_code: z.string().max(SOLUTION_MAX_LENGTH).optional(),
    part1_explanation: z.string().max(2000).optional().default(''),
    part2_submitted_code: z.string().max(SOLUTION_MAX_LENGTH).optional(),
    pasteAttemptsBlocked: z.number().int().min(0).max(1000).optional().default(0),
    tabSwitchesCount: z.number().int().min(0).max(1000).optional().default(0),
  })
  .strict();

export const submitAttemptSchema = z
  .object({
    attempt_id: uuidSchema.optional(),
    defenseAnswer: z.string().max(2000).optional().default(''),
    wasAutoSubmitted: z.boolean().optional().default(false),
  })
  .strict();

export const applySchema = z
  .object({
    opportunityId: trimmedString(80, 1),
    note: trimmedString(1200).optional().default(''),
  })
  .strict();

export const shortlistSchema = z
  .object({
    graduateId: uuidSchema,
    specializationId: specializationIdSchema,
  })
  .strict();

export const candidatesQuerySchema = z.object({
  specializationId: z
    .string()
    .trim()
    .max(64)
    .optional()
    .default('')
    .transform((v) => (v === 'all' ? '' : v)),
  track_id: z
    .string()
    .trim()
    .max(64)
    .optional()
    .default('')
    .transform((v) => (v === 'all' ? '' : v)),
  stack_id: z
    .string()
    .trim()
    .max(64)
    .optional()
    .default('')
    .transform((v) => (v === 'all' ? '' : v)),
  q: z.string().trim().max(100).optional().default(''),
  search: z.string().trim().max(100).optional().default(''),
  min: z.coerce.number().int().min(70).max(100).catch(70).default(70),
  min_score: z.coerce.number().int().min(70).max(100).optional(),
});

export const fitSummaryRequestSchema = z
  .object({
    attemptId: uuidSchema,
    roleNeed: trimmedString(300).optional().default(''),
  })
  .strict();

export const createOpportunitySchema = z
  .object({
    title: trimmedString(120, 3),
    specializationId: specializationIdSchema,
    type: z.enum(['تدريب تعاوني', 'مشروع عملي', 'تدريب مهني', 'وظيفة مبتدئة']),
    location: trimmedString(80, 2),
    mode: z.enum(['حضوري', 'هجين', 'عن بُعد']),
    duration: trimmedString(80, 2),
    description: trimmedString(2500, 10),
    requirements: z
      .union([z.string().max(1200), z.array(trimmedString(200, 1)).max(10)])
      .optional()
      .default([]),
    tags: z.array(trimmedString(40, 1)).max(8).optional().default([]),
  })
  .strict();

export const updateApplicationStatusSchema = z
  .object({
    status: z.enum(['pending', 'shortlisted', 'accepted', 'rejected']),
  })
  .strict();

export const createSpecializationSchema = z
  .object({
    id: specializationIdSchema.optional(),
    name_ar: trimmedString(140, 3),
    name_en: trimmedString(140, 2),
    description: trimmedString(1000, 10),
    icon: z
      .enum([
        'Code2',
        'ChartNoAxesCombined',
        'PenTool',
        'Megaphone',
        'code',
        'layout',
        'cpu',
        'database',
        'shield',
        'layers',
      ])
      .optional()
      .default('Code2'),
    color: z.enum(['blue', 'purple', 'orange', 'green']).optional().default('blue'),
    task_format: z.enum([
      'code',
      'data_analysis',
      'design_spec',
      'marketing_strategy',
      'ai_architecture',
    ]),
    system_prompt: trimmedString(8000, 30),
    rubric_criteria: trimmedString(4000, 20),
    is_active: z.boolean().optional().default(true),
    sort_order: z.number().int().min(0).max(1000).optional().default(100),
  })
  .strict();

export const updateSpecializationSchema = createSpecializationSchema.omit({ id: true });

export const competencyItemSchema = z.object({
  id: z
    .string()
    .trim()
    .min(2)
    .max(64)
    .optional(),
  title_ar: trimmedString(160, 2),
  tag: z
    .string()
    .trim()
    .regex(/^[a-z0-9_]{2,64}$/, 'وسم الكفاءة يجب أن يكون بأحرف إنجليزية صغيرة وشرطة سفلية فقط (snake_case).'),
});

export const createStackSchema = z
  .object({
    id: stackIdSchema.optional(),
    track_id: trackIdSchema,
    legacy_specialization_id: specializationIdSchema.optional().default('web'),
    name_ar: trimmedString(140, 2),
    name_en: trimmedString(140, 2),
    description: trimmedString(1000, 10),
    language_mode: z.enum(['php', 'javascript', 'typescript', 'python', 'sql', 'design', 'marketing']),
    task_format: z
      .enum(['code', 'data_analysis', 'design_spec', 'marketing_strategy', 'ai_architecture'])
      .optional(),
    icon: z
      .enum([
        'Code2',
        'ChartNoAxesCombined',
        'PenTool',
        'Megaphone',
        'code',
        'layout',
        'cpu',
        'database',
        'shield',
        'layers',
      ])
      .optional()
      .default('Code2'),
    color: z.enum(['blue', 'purple', 'orange', 'green']).optional().default('blue'),
    system_prompt: trimmedString(8000, 25),
    rubric_criteria: trimmedString(4000, 15),
    competency_pool: z.array(competencyItemSchema).min(2, 'أضف كفاءتين تقنيتين على الأقل في مصفوفة الكفاءات.').max(20),
    is_active: z.boolean().optional().default(true),
    sort_order: z.number().int().min(0).max(1000).optional().default(100),
  })
  .strict();

export const updateStackSchema = createStackSchema.omit({ id: true });

export const adminAuthorizeSchema = z
  .object({
    accessKey: z.string().min(8, 'مفتاح التفويض الإداري يجب أن لا يقل عن 8 أحرف.').max(128),
  })
  .strict();

export const adminUsersQuerySchema = z.object({
  role: z.enum(['all', 'graduate', 'company', 'admin']).optional().default('all'),
  q: z.string().trim().max(100).optional().default(''),
});

export const updateUserRoleSchema = z
  .object({
    role: z.enum(['graduate', 'company', 'admin']),
  })
  .strict();

export const createTrackSchema = z
  .object({
    id: trackIdSchema.optional(),
    name_ar: trimmedString(120, 2),
    name_en: trimmedString(120, 2),
    description: trimmedString(600, 5).optional().default(''),
    icon: z
      .enum(['Code2', 'Layout', 'Server', 'Database', 'PenTool', 'Layers', 'Cpu', 'Shield'])
      .optional()
      .default('Layers'),
    is_active: z.boolean().optional().default(true),
    sort_order: z.number().int().min(0).max(1000).optional().default(50),
  })
  .strict();

export const updateTrackSchema = createTrackSchema.omit({ id: true });

export function parsePayload(schema, payload) {
  const result = schema.safeParse(payload);
  if (result.success) {
    return { ok: true, data: result.data };
  }
  const firstIssue = result.error.issues[0];
  return {
    ok: false,
    error: firstIssue?.message || 'بيانات الطلب غير صالحة.',
    details: result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
  };
}
