import {
  ChartNoAxesCombined,
  Code2,
  Cpu,
  Database,
  Layers,
  Layout,
  Megaphone,
  PenTool,
  ShieldCheck,
} from 'lucide-react';

export const STATUS_NAMES = {
  pending: 'قيد المراجعة',
  shortlisted: 'قائمة مختصرة',
  accepted: 'مقبول',
  rejected: 'غير مقبول',
  demo: 'طلب تجريبي',
};

export const TASK_FORMAT_LABELS = {
  code: 'محرر كود برمجي (Frontend / JS)',
  data_analysis: 'محرر تحليل بيانات وSQL',
  design_spec: 'مواصفة تصميم وتدفق مستخدم (UI / UX)',
  marketing_strategy: 'خطة تسويق رقمي ومؤشرات أداء',
  ai_architecture: 'معمارية ذكاء اصطناعي وبيانات',
};

export const TASK_FORMAT_FILENAMES = {
  code: 'solution.js',
  data_analysis: 'analysis.sql',
  design_spec: 'design-spec.md',
  marketing_strategy: 'campaign-plan.md',
  ai_architecture: 'ai-pipeline.ts',
};

export const LANGUAGE_MODE_LABELS = {
  php: 'PHP / Laravel',
  javascript: 'JavaScript / React / Node.js',
  typescript: 'TypeScript',
  python: 'Python',
  sql: 'SQL / Data',
  design: 'مواصفات تصميم UI/UX',
  marketing: 'خطة تسويق ونمو',
};

export const LANGUAGE_MODE_FILENAMES = {
  php: { part1: 'debug_fix.php', part2: 'feature.php' },
  javascript: { part1: 'debug_fix.jsx', part2: 'feature.js' },
  typescript: { part1: 'debug_fix.ts', part2: 'feature.ts' },
  python: { part1: 'debug_fix.py', part2: 'feature.py' },
  sql: { part1: 'debug_fix.sql', part2: 'query.sql' },
  design: { part1: 'audit_fix.md', part2: 'design_system.md' },
  marketing: { part1: 'audit_fix.md', part2: 'growth_plan.md' },
};

export const TASK_FORMAT_COLORS = {
  code: 'blue',
  data_analysis: 'purple',
  design_spec: 'orange',
  marketing_strategy: 'green',
  ai_architecture: 'green',
};

export const SPEC_ICONS = {
  Code2,
  ChartNoAxesCombined,
  PenTool,
  Megaphone,
  code: Code2,
  layout: Layout,
  cpu: Cpu,
  database: Database,
  shield: ShieldCheck,
  layers: Layers,
};

export function getSpecIcon(iconKey) {
  return SPEC_ICONS[iconKey] || Code2;
}

export function getSpecColor(spec) {
  return spec?.color || TASK_FORMAT_COLORS[spec?.task_format] || 'blue';
}

export function specializationName(id, specializations = []) {
  return specializations.find((s) => s.id === id)?.name_ar || id;
}

export function trackName(trackId, tracks = []) {
  if (!trackId) return '';
  return tracks.find((t) => t.id === trackId)?.name_ar || trackId;
}

export function stackName(stackId, stacks = [], fallbackSpecId = '', specializations = []) {
  if (stackId) {
    const found = stacks.find((s) => s.id === stackId);
    if (found) return found.name_ar;
  }
  if (fallbackSpecId) {
    return specializationName(fallbackSpecId, specializations);
  }
  return stackId || '';
}

export function calculateIntegrityLevel(tabSwitches = 0, pasteAttempts = 0) {
  const tabs = Math.max(0, Number(tabSwitches) || 0);
  const pastes = Math.max(0, Number(pasteAttempts) || 0);
  if (tabs === 0 && pastes === 0) return 'عالية';
  if (tabs <= 2 && pastes <= 2) return 'متوسطة';
  return 'تتطلب مراجعة';
}

export function getIntegrityBadgeClass(level) {
  if (level === 'عالية') return 'success';
  if (level === 'متوسطة') return 'warning';
  return 'danger';
}

export function formatCountdown(remainingMs) {
  const totalSec = Math.max(0, Math.floor(remainingMs / 1000));
  const days = Math.floor(totalSec / 86_400);
  const hours = Math.floor((totalSec % 86_400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  return { days, hours, minutes, seconds };
}

export function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('ar-SA', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date);
}

export function getSpecializationAttemptSummary(attempts = [], specializationId, nowMs = Date.now()) {
  const relevant = attempts
    .filter((a) => a.specialization_id === specializationId)
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  const active =
    relevant.find(
      (a) => a.status === 'mcq_in_progress' || a.status === 'in_progress' || a.status === 'awaiting_defense'
    ) || null;
  const passed =
    relevant
      .filter((a) => a.status === 'passed')
      .sort((a, b) => (b.skill_score || 0) - (a.skill_score || 0))[0] || null;
  const latest = relevant[0] || null;

  let isLocked = false;
  let remainingMs = 0;
  let lockedUntil = null;
  if (!active && latest && latest.status === 'failed' && latest.locked_until) {
    remainingMs = Math.max(0, new Date(latest.locked_until).getTime() - nowMs);
    if (remainingMs > 0) {
      isLocked = true;
      lockedUntil = latest.locked_until;
    }
  }

  return {
    attempts: relevant,
    active,
    passed,
    latest,
    isLocked,
    remainingMs,
    lockedUntil,
  };
}

export function getStackAttemptSummary(attempts = [], stackId, nowMs = Date.now()) {
  const relevant = attempts
    .filter((a) => a.stack_id === stackId)
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  const active =
    relevant.find(
      (a) => a.status === 'mcq_in_progress' || a.status === 'in_progress' || a.status === 'awaiting_defense'
    ) || null;
  const passed =
    relevant
      .filter((a) => a.status === 'passed')
      .sort((a, b) => (b.skill_score || 0) - (a.skill_score || 0))[0] || null;
  const latest = relevant[0] || null;

  let isLocked = false;
  let remainingMs = 0;
  let lockedUntil = null;
  if (!active && latest && latest.status === 'failed' && latest.locked_until) {
    remainingMs = Math.max(0, new Date(latest.locked_until).getTime() - nowMs);
    if (remainingMs > 0) {
      isLocked = true;
      lockedUntil = latest.locked_until;
    }
  }

  return {
    attempts: relevant,
    active,
    passed,
    latest,
    isLocked,
    remainingMs,
    lockedUntil,
  };
}

export const SOLUTION_MIN_DELTA = 20;
export const PART1_MIN_DELTA = 10;
export const PART2_MIN_DELTA = 20;
export const UNMODIFIED_STARTER_ERROR =
  'لم تقم بتعديل الكود الابتدائي بعد؛ أضف حلك العملي أولاً (20 حرفاً إضافية على الأقل)';
export const PART1_UNMODIFIED_ERROR =
  'لم تقم بإصلاح الكود المعطوب في الجزء الأول بعد؛ عدّل الكود لإصلاح الخلل أولاً (10 أحرف فعلية على الأقل).';
export const PART2_UNMODIFIED_ERROR =
  'لم تقم ببناء الميزة المطلوبة في الجزء الثاني بعد؛ أضف حلك العملي أولاً (20 حرفاً إضافية على الأقل).';

function normalizeForDiff(text) {
  return String(text || '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n+/g, '\n')
    .trim();
}

export function computeSolutionDelta(solution, starterCode = '') {
  const normSol = normalizeForDiff(solution);
  const normStarter = normalizeForDiff(starterCode);

  if (!normStarter) {
    return normSol.replace(/\s+/g, '').length;
  }
  if (normSol === normStarter) return 0;

  const solCompact = normSol.replace(/\s+/g, '');
  const startCompact = normStarter.replace(/\s+/g, '');
  if (solCompact === startCompact) return 0;

  const starterLines = new Map();
  for (const line of normStarter.split('\n')) {
    const key = line.replace(/\s+/g, '');
    if (!key) continue;
    starterLines.set(key, (starterLines.get(key) || 0) + 1);
  }

  let addedOrModifiedChars = 0;
  for (const line of normSol.split('\n')) {
    const key = line.replace(/\s+/g, '');
    if (!key) continue;
    const count = starterLines.get(key) || 0;
    if (count > 0) {
      starterLines.set(key, count - 1);
    } else {
      addedOrModifiedChars += key.length;
    }
  }

  let prefix = 0;
  const minLen = Math.min(solCompact.length, startCompact.length);
  while (prefix < minLen && solCompact[prefix] === startCompact[prefix]) {
    prefix++;
  }
  let suffix = 0;
  while (
    suffix < minLen - prefix &&
    solCompact[solCompact.length - 1 - suffix] === startCompact[startCompact.length - 1 - suffix]
  ) {
    suffix++;
  }

  const spanChanged = Math.max(
    solCompact.length - prefix - suffix,
    startCompact.length - prefix - suffix
  );

  return Math.min(addedOrModifiedChars, spanChanged);
}

