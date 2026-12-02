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
    company: trimmedString(120).optional().default(''),
  })
  .superRefine((data, ctx) => {
    if (data.role === 'graduate') {
      if (!data.major) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['major'], message: 'حدّد تخصصك الجامعي.' });
      }
      if (!data.specializations.length) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['specializations'],
          message: 'يرجى اختيار تخصص تقني واحد على الأقل قبل إنشاء الحساب.',
        });
      }
    }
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
  visible: z.boolean().optional().default(false),
  company: trimmedString(120).optional().default(''),
});

// Zero Prompt Injection: strictly accepts specializationId ONLY — never prompts or rubrics.
export const openAttemptSchema = z
  .object({
    specializationId: specializationIdSchema,
  })
  .strict();

export const draftAttemptSchema = z
  .object({
    submittedSolution: z.string().max(SOLUTION_MAX_LENGTH),
    pasteAttemptsBlocked: z.number().int().min(0).max(1000).optional().default(0),
    tabSwitchesCount: z.number().int().min(0).max(1000).optional().default(0),
  })
  .strict();

export const defenseQuestionRequestSchema = z
  .object({
    submittedSolution: z.string().max(SOLUTION_MAX_LENGTH),
    pasteAttemptsBlocked: z.number().int().min(0).max(1000).optional().default(0),
    tabSwitchesCount: z.number().int().min(0).max(1000).optional().default(0),
  })
  .strict();

export const submitAttemptSchema = z
  .object({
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
  q: z.string().trim().max(100).optional().default(''),
  min: z.coerce.number().int().min(70).max(100).catch(70).default(70),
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
