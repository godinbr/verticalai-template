import Stripe from 'stripe'

export const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: '2025-04-30.basil',
  typescript: true,
})

// Plans disponibles — ajouter des price IDs dans .env
export const PLANS = {
  free: {
    name: 'Gratuit',
    priceId: null,
    monthlyPrice: 0,
    features: [
      'Agent vocal IA (100 appels/mois)',
      'Prise de rendez-vous',
      '50 SMS / mois',
      '1 utilisateur',
    ],
  },
  pro: {
    name: 'Pro',
    priceId: process.env.STRIPE_PRICE_ID_MONTHLY ?? null,
    monthlyPrice: 149,
    features: [
      'Agent vocal IA illimité',
      'Rappels & sondages automatiques',
      'SMS & emails illimités',
      'Google Calendar sync',
      "App tablette mécanicien",
      "Équipe illimitée",
      'Support prioritaire',
    ],
  },
} as const

export type PlanKey = keyof typeof PLANS
