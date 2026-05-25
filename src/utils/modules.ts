import type { EntrepreneurModule } from '@/types/database'

export function isModuleActive(
  modules: EntrepreneurModule[],
  slug: string
): boolean {
  return modules.some((m) => m.module_slug === slug && m.is_active)
}

export function getModuleConfig<T = Record<string, unknown>>(
  modules: EntrepreneurModule[],
  slug: string
): T {
  const mod = modules.find((m) => m.module_slug === slug)
  return (mod?.config ?? {}) as T
}

export const MODULE_SLUGS = {
  VOICE_AGENT: 'voice_agent',
  APPOINTMENT_BOOKING: 'appointment_booking',
  REMINDERS: 'reminders',
  SATISFACTION_SURVEY: 'satisfaction_survey',
  GOOGLE_REVIEW: 'google_review',
  FAQ: 'faq',
  MULTICHANNEL: 'multichannel',
  CHECKLIST: 'checklist',
  TABLET_APP: 'tablet_app',
  PROGRESS_TRACKING: 'progress_tracking',
  QUOTE_APPROVAL: 'quote_approval',
  ENTREPRENEUR_APPROVAL: 'entrepreneur_approval',
  MULTI_EMPLOYEE: 'multi_employee',
  PRODUCTIVITY_STATS: 'productivity_stats',
  OUTBOUND_CALLS: 'outbound_calls',
} as const

export type ModuleSlug = typeof MODULE_SLUGS[keyof typeof MODULE_SLUGS]
