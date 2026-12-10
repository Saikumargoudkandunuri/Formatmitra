import type { ToolCategory } from '../data/tools';

export interface CategoryTheme {
  /** Soft icon background & crisp icon stroke */
  iconBg: string;
  iconText: string;
  iconHoverBg: string;
  iconHoverText: string;
  /** Card border hover & title accent */
  cardHoverBorder: string;
  titleHoverText: string;
  /** Subtle accent text for kickers / numbers */
  accentText: string;
  /** Active category tab button */
  tabActiveBg: string;
  tabActiveBorder: string;
  /** Soft top tint for subtle surface differentiation */
  softSurface: string;
  softBorder: string;
}

export const CATEGORY_THEMES: Record<ToolCategory, CategoryTheme> = {
  'organize-pdf': {
    iconBg: 'bg-rose-50 dark:bg-rose-950/50',
    iconText: 'text-rose-600 dark:text-rose-400',
    iconHoverBg: 'group-hover:bg-rose-600',
    iconHoverText: 'group-hover:text-white',
    cardHoverBorder: 'hover:border-rose-400 dark:hover:border-rose-500/70',
    titleHoverText: 'group-hover:text-rose-700 dark:group-hover:text-rose-300',
    accentText: 'text-rose-600 dark:text-rose-400',
    tabActiveBg: 'bg-rose-600 text-white',
    tabActiveBorder: 'border-rose-600',
    softSurface: 'bg-rose-50/60 dark:bg-rose-950/30',
    softBorder: 'border-rose-200 dark:border-rose-900',
  },
  'optimize-pdf': {
    iconBg: 'bg-emerald-50 dark:bg-emerald-950/50',
    iconText: 'text-emerald-700 dark:text-emerald-400',
    iconHoverBg: 'group-hover:bg-emerald-600',
    iconHoverText: 'group-hover:text-white',
    cardHoverBorder: 'hover:border-emerald-400 dark:hover:border-emerald-500/70',
    titleHoverText: 'group-hover:text-emerald-700 dark:group-hover:text-emerald-300',
    accentText: 'text-emerald-700 dark:text-emerald-400',
    tabActiveBg: 'bg-emerald-600 text-white',
    tabActiveBorder: 'border-emerald-600',
    softSurface: 'bg-emerald-50/60 dark:bg-emerald-950/30',
    softBorder: 'border-emerald-200 dark:border-emerald-900',
  },
  'convert-from-pdf': {
    iconBg: 'bg-blue-50 dark:bg-blue-950/50',
    iconText: 'text-blue-600 dark:text-blue-400',
    iconHoverBg: 'group-hover:bg-blue-600',
    iconHoverText: 'group-hover:text-white',
    cardHoverBorder: 'hover:border-blue-400 dark:hover:border-blue-500/70',
    titleHoverText: 'group-hover:text-blue-700 dark:group-hover:text-blue-300',
    accentText: 'text-blue-600 dark:text-blue-400',
    tabActiveBg: 'bg-blue-600 text-white',
    tabActiveBorder: 'border-blue-600',
    softSurface: 'bg-blue-50/60 dark:bg-blue-950/30',
    softBorder: 'border-blue-200 dark:border-blue-900',
  },
  'convert-to-pdf': {
    iconBg: 'bg-amber-50 dark:bg-amber-950/50',
    iconText: 'text-amber-700 dark:text-amber-400',
    iconHoverBg: 'group-hover:bg-amber-600',
    iconHoverText: 'group-hover:text-white',
    cardHoverBorder: 'hover:border-amber-400 dark:hover:border-amber-500/70',
    titleHoverText: 'group-hover:text-amber-700 dark:group-hover:text-amber-300',
    accentText: 'text-amber-700 dark:text-amber-400',
    tabActiveBg: 'bg-amber-600 text-white',
    tabActiveBorder: 'border-amber-600',
    softSurface: 'bg-amber-50/60 dark:bg-amber-950/30',
    softBorder: 'border-amber-200 dark:border-amber-900',
  },
  'edit-pdf': {
    iconBg: 'bg-violet-50 dark:bg-violet-950/50',
    iconText: 'text-violet-600 dark:text-violet-400',
    iconHoverBg: 'group-hover:bg-violet-600',
    iconHoverText: 'group-hover:text-white',
    cardHoverBorder: 'hover:border-violet-400 dark:hover:border-violet-500/70',
    titleHoverText: 'group-hover:text-violet-700 dark:group-hover:text-violet-300',
    accentText: 'text-violet-600 dark:text-violet-400',
    tabActiveBg: 'bg-violet-600 text-white',
    tabActiveBorder: 'border-violet-600',
    softSurface: 'bg-violet-50/60 dark:bg-violet-950/30',
    softBorder: 'border-violet-200 dark:border-violet-900',
  },
  'security-forms': {
    iconBg: 'bg-teal-50 dark:bg-teal-950/50',
    iconText: 'text-teal-700 dark:text-teal-400',
    iconHoverBg: 'group-hover:bg-teal-600',
    iconHoverText: 'group-hover:text-white',
    cardHoverBorder: 'hover:border-teal-400 dark:hover:border-teal-500/70',
    titleHoverText: 'group-hover:text-teal-700 dark:group-hover:text-teal-300',
    accentText: 'text-teal-700 dark:text-teal-400',
    tabActiveBg: 'bg-teal-600 text-white',
    tabActiveBorder: 'border-teal-600',
    softSurface: 'bg-teal-50/60 dark:bg-teal-950/30',
    softBorder: 'border-teal-200 dark:border-teal-900',
  },
  'image-exam': {
    iconBg: 'bg-pink-50 dark:bg-pink-950/50',
    iconText: 'text-pink-600 dark:text-pink-400',
    iconHoverBg: 'group-hover:bg-pink-600',
    iconHoverText: 'group-hover:text-white',
    cardHoverBorder: 'hover:border-pink-400 dark:hover:border-pink-500/70',
    titleHoverText: 'group-hover:text-pink-700 dark:group-hover:text-pink-300',
    accentText: 'text-pink-600 dark:text-pink-400',
    tabActiveBg: 'bg-pink-600 text-white',
    tabActiveBorder: 'border-pink-600',
    softSurface: 'bg-pink-50/60 dark:bg-pink-950/30',
    softBorder: 'border-pink-200 dark:border-pink-900',
  },
  'builders-ocr': {
    iconBg: 'bg-indigo-50 dark:bg-indigo-950/50',
    iconText: 'text-indigo-600 dark:text-indigo-400',
    iconHoverBg: 'group-hover:bg-indigo-600',
    iconHoverText: 'group-hover:text-white',
    cardHoverBorder: 'hover:border-indigo-400 dark:hover:border-indigo-500/70',
    titleHoverText: 'group-hover:text-indigo-700 dark:group-hover:text-indigo-300',
    accentText: 'text-indigo-600 dark:text-indigo-400',
    tabActiveBg: 'bg-indigo-600 text-white',
    tabActiveBorder: 'border-indigo-600',
    softSurface: 'bg-indigo-50/60 dark:bg-indigo-950/30',
    softBorder: 'border-indigo-200 dark:border-indigo-900',
  },
  'bulk-batch': {
    iconBg: 'bg-cyan-50 dark:bg-cyan-950/50',
    iconText: 'text-cyan-700 dark:text-cyan-400',
    iconHoverBg: 'group-hover:bg-cyan-600',
    iconHoverText: 'group-hover:text-white',
    cardHoverBorder: 'hover:border-cyan-400 dark:hover:border-cyan-500/70',
    titleHoverText: 'group-hover:text-cyan-700 dark:group-hover:text-cyan-300',
    accentText: 'text-cyan-700 dark:text-cyan-400',
    tabActiveBg: 'bg-cyan-600 text-white',
    tabActiveBorder: 'border-cyan-600',
    softSurface: 'bg-cyan-50/60 dark:bg-cyan-950/30',
    softBorder: 'border-cyan-200 dark:border-cyan-900',
  },
  'data-convert': {
    iconBg: 'bg-sky-50 dark:bg-sky-950/50',
    iconText: 'text-sky-700 dark:text-sky-400',
    iconHoverBg: 'group-hover:bg-sky-600',
    iconHoverText: 'group-hover:text-white',
    cardHoverBorder: 'hover:border-sky-400 dark:hover:border-sky-500/70',
    titleHoverText: 'group-hover:text-sky-700 dark:group-hover:text-sky-300',
    accentText: 'text-sky-700 dark:text-sky-400',
    tabActiveBg: 'bg-sky-600 text-white',
    tabActiveBorder: 'border-sky-600',
    softSurface: 'bg-sky-50/60 dark:bg-sky-950/30',
    softBorder: 'border-sky-200 dark:border-sky-900',
  },
  'audio-video': {
    iconBg: 'bg-orange-50 dark:bg-orange-950/50',
    iconText: 'text-orange-600 dark:text-orange-400',
    iconHoverBg: 'group-hover:bg-orange-600',
    iconHoverText: 'group-hover:text-white',
    cardHoverBorder: 'hover:border-orange-400 dark:hover:border-orange-500/70',
    titleHoverText: 'group-hover:text-orange-700 dark:group-hover:text-orange-300',
    accentText: 'text-orange-600 dark:text-orange-400',
    tabActiveBg: 'bg-orange-600 text-white',
    tabActiveBorder: 'border-orange-600',
    softSurface: 'bg-orange-50/60 dark:bg-orange-950/30',
    softBorder: 'border-orange-200 dark:border-orange-900',
  },
};

export function getCategoryTheme(category: ToolCategory): CategoryTheme {
  return CATEGORY_THEMES[category] ?? CATEGORY_THEMES['organize-pdf'];
}
