import Stripe from 'stripe'

// Lazy init — Next.js charge les modules au build même sans env vars.
// On passe une valeur de repli non-vide pour éviter le crash à l'import ;
// les vrais appels API échoueront correctement si la clé est absente au runtime.
export const stripe = new Stripe(
  process.env.STRIPE_SECRET_KEY ?? 'sk_not_configured',
  { apiVersion: '2026-04-22.dahlia' }
)

export const FOUNDER_MAX_SPOTS = parseInt(process.env.FOUNDER_MAX_SPOTS ?? '20')

export const PLAN_FEATURES: Record<string, string[]> = {
  fr: [
    'Agent vocal IA 24/7 (FR, EN, ES)',
    'Prise de rendez-vous automatique',
    'Rappels SMS & email automatiques',
    'Sondages de satisfaction',
    'Google Calendar sync',
    'CRM clients complet',
    'App tablette technicien',
    'Équipe illimitée',
    'Support prioritaire',
  ],
  en: [
    'AI voice agent 24/7 (EN, FR, ES)',
    'Automatic appointment booking',
    'Automated SMS & email reminders',
    'Customer satisfaction surveys',
    'Google Calendar sync',
    'Full client CRM',
    'Technician tablet app',
    'Unlimited team members',
    'Priority support',
  ],
  es: [
    'Agente de voz IA 24/7 (ES, FR, EN)',
    'Reserva automática de citas',
    'Recordatorios automáticos por SMS y correo',
    'Encuestas de satisfacción',
    'Sincronización con Google Calendar',
    'CRM de clientes completo',
    'App para tableta del técnico',
    'Equipo ilimitado',
    'Soporte prioritario',
  ],
}

export const PLANS = {
  founder: {
    key: 'founder' as const,
    name: 'Fondateur',
    priceId: process.env.STRIPE_PRICE_ID_FOUNDER ?? null,
    monthlyDisplay: 49,
    billedAs: '49 $/mois — prix garanti à vie',
    interval: 'month' as const,
    badge: '🏅 Prix fondateur',
    description: 'Réservé aux premiers clients. Prix verrouillé à vie.',
    cta: 'Réserver ma place',
  },
  pro: {
    key: 'pro' as const,
    name: 'Pro',
    priceId: process.env.STRIPE_PRICE_ID_MONTHLY ?? null,
    monthlyDisplay: 79,
    billedAs: '79 $/mois, sans engagement',
    interval: 'month' as const,
    badge: null,
    description: 'Accès complet à toutes les fonctionnalités.',
    cta: 'Commencer',
  },
  pro_annual: {
    key: 'pro_annual' as const,
    name: 'Pro Annuel',
    priceId: process.env.STRIPE_PRICE_ID_ANNUAL ?? null,
    monthlyDisplay: 65.83,
    billedAs: '790 $/an — 2 mois gratuits',
    interval: 'year' as const,
    badge: '2 mois gratuits',
    description: 'Même accès que Pro, facturé annuellement.',
    cta: 'Commencer',
  },
} as const

export type PlanKey = keyof typeof PLANS
