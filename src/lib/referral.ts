/**
 * lib/referral.ts
 * Helpers pour le système de référencement ServAI.
 * Taux de commission = 20 % de l'abonnement mensuel du filleul.
 *
 * IMPORTANT : Ce fichier ne doit PAS importer depuis @/lib/stripe/client
 * car il est utilisé dans le middleware (Edge runtime).
 */

export const COMMISSION_RATE = 0.20 // 20 %
export const REFERRAL_COOKIE_NAME = 'servai_ref'
export const REFERRAL_COOKIE_DAYS = 30

// Prix mensuels par plan (en dollars) — dupliqués ici pour éviter l'import Stripe en Edge
const PLAN_MONTHLY_PRICES: Record<string, number> = {
  founder:    49,      // 49 $/mois — prix fondateur garanti à vie
  pro:        79,      // 79 $/mois
  pro_annual: 65.83,   // 790 $/an = 65,83 $/mois
  trial:      0,
}

/**
 * Calcule le montant de commission mensuel en cents
 * selon le plan d'abonnement du filleul.
 */
export function calcCommissionCents(plan: string): number {
  const price = PLAN_MONTHLY_PRICES[plan] ?? 0
  return Math.round(price * COMMISSION_RATE * 100) // en cents
}

/**
 * Formate un montant en cents vers un affichage lisible (ex: 9,80 $)
 */
export function formatCents(cents: number): string {
  return (cents / 100).toFixed(2).replace('.', ',') + ' $'
}

/**
 * Génère l'URL de référence complète
 */
export function buildReferralUrl(code: string): string {
  const base = process.env.NEXT_PUBLIC_APP_URL ?? 'https://servai-neon.vercel.app'
  return `${base}/register?ref=${code}`
}

/**
 * Date du 1er du mois courant (pour l'index des commissions)
 */
export function currentCommissionMonth(): Date {
  const d = new Date()
  return new Date(d.getFullYear(), d.getMonth(), 1)
}

/**
 * Date du 1er du mois précédent
 */
export function previousCommissionMonth(): Date {
  const d = new Date()
  return new Date(d.getFullYear(), d.getMonth() - 1, 1)
}
