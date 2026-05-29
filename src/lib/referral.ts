/**
 * lib/referral.ts
 * Helpers pour le système de référencement ServAI.
 * Taux de commission = 20 % de l'abonnement mensuel du filleul.
 */

import { PLANS } from '@/lib/stripe/client'

export const COMMISSION_RATE = 0.20 // 20 %
export const REFERRAL_COOKIE_NAME = 'servai_ref'
export const REFERRAL_COOKIE_DAYS = 30

/**
 * Calcule le montant de commission mensuel en cents
 * selon le plan d'abonnement du filleul.
 */
export function calcCommissionCents(plan: string): number {
  const monthly: Record<string, number> = {
    founder:    PLANS.founder.monthlyDisplay,     // 49 $
    pro:        PLANS.pro.monthlyDisplay,          // 79 $
    pro_annual: PLANS.pro_annual.monthlyDisplay,   // 65.83 $
    trial:      0,
  }
  const price = monthly[plan] ?? 0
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
