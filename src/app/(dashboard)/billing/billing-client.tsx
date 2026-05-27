'use client'

import { useState, useEffect } from 'react'
import { useSearchParams } from 'next/navigation'
import { CheckCircle, Zap, CreditCard, ExternalLink, AlertCircle, Crown } from 'lucide-react'
import { PLANS, PLAN_FEATURES } from '@/lib/stripe/client'

type Lang = 'fr' | 'en' | 'es'

type BillingStatus = {
  plan: string
  subscription_ends_at: string | null
  locale: Lang
  founder_spots_remaining: number
  founder_spots_total: number
}

// ─── Traductions ─────────────────────────────────────────────────────────────
const T: Record<Lang, Record<string, string>> = {
  fr: {
    title: 'Facturation',
    subtitle: 'Abonnement plateforme ServAI',

    // Plan actif
    active_founder: 'Plan Fondateur actif',
    active_pro: 'Plan Pro actif',
    active_annual: 'Plan Pro Annuel actif',
    price_locked: 'Prix verrouillé à vie',
    renews_auto: 'Renouvellement automatique',
    ends_on: 'Se termine le',
    manage: 'Gérer',
    loading: 'Chargement...',

    // Toggle
    billing_label: 'Facturation :',
    monthly: 'Mensuelle',
    annual: 'Annuelle',
    saving_badge: '-17%',

    // Plans
    founder_badge: '🏅 OFFRE FONDATEUR',
    founder_name: 'Fondateur',
    founder_price_note: 'Prix garanti à vie — jamais augmenté',
    founder_desc: 'Réservé aux premiers clients. Prix verrouillé à vie.',
    founder_cta: 'Réserver ma place fondateur',
    spots_remaining: 'Places restantes',
    spots_almost_full: '⚠️ Presque complet !',
    spots_available_one: 'place disponible',
    spots_available_many: 'places disponibles',

    pro_name: 'Pro',
    pro_monthly_note: 'Sans engagement, annulable à tout moment',
    pro_annual_note: 'Facturé 790 $/an · 2 mois gratuits',
    pro_annual_badge: '2 mois gratuits',
    pro_cta_monthly: 'Commencer — 79 $/mois',
    pro_cta_annual: 'Commencer — 790 $/an',
    recommended: 'RECOMMANDÉ',

    // Notifications
    success_generic: 'Abonnement activé !',
    success_founder: ' Bienvenue parmi les fondateurs — votre prix est verrouillé à vie.',
    success_pro: ' Votre plan Pro mensuel est actif.',
    success_annual: ' Votre plan Pro annuel est actif — vous économisez 2 mois.',
    cancelled: 'Paiement annulé. Vous pouvez réessayer à tout moment.',

    // Pied de page
    footer: "Paiement sécurisé par Stripe · Annulation à tout moment sans frais · L'abonnement couvre l'accès à la plateforme. L'utilisation de l'agent IA (appels, SMS) est facturée séparément en crédits.",
  },

  en: {
    title: 'Billing',
    subtitle: 'ServAI Platform Subscription',

    active_founder: 'Founder Plan active',
    active_pro: 'Pro Plan active',
    active_annual: 'Annual Pro Plan active',
    price_locked: 'Price locked for life',
    renews_auto: 'Renews automatically',
    ends_on: 'Ends on',
    manage: 'Manage',
    loading: 'Loading...',

    billing_label: 'Billing:',
    monthly: 'Monthly',
    annual: 'Annual',
    saving_badge: '-17%',

    founder_badge: '🏅 FOUNDER OFFER',
    founder_name: 'Founder',
    founder_price_note: 'Price guaranteed for life — never increased',
    founder_desc: 'Reserved for early customers. Price locked forever.',
    founder_cta: 'Reserve my founder spot',
    spots_remaining: 'Spots remaining',
    spots_almost_full: '⚠️ Almost full!',
    spots_available_one: 'spot available',
    spots_available_many: 'spots available',

    pro_name: 'Pro',
    pro_monthly_note: 'No commitment, cancel anytime',
    pro_annual_note: 'Billed $790/year · 2 months free',
    pro_annual_badge: '2 months free',
    pro_cta_monthly: 'Get started — $79/mo',
    pro_cta_annual: 'Get started — $790/yr',
    recommended: 'RECOMMENDED',

    success_generic: 'Subscription activated!',
    success_founder: ' Welcome to the founders — your price is locked for life.',
    success_pro: ' Your monthly Pro plan is active.',
    success_annual: ' Your annual Pro plan is active — you save 2 months.',
    cancelled: 'Payment cancelled. You can try again anytime.',

    footer: 'Secure payment by Stripe · Cancel anytime at no charge · The subscription covers platform access. AI agent usage (calls, SMS) is billed separately as credits.',
  },

  es: {
    title: 'Facturación',
    subtitle: 'Suscripción a la plataforma ServAI',

    active_founder: 'Plan Fundador activo',
    active_pro: 'Plan Pro activo',
    active_annual: 'Plan Pro Anual activo',
    price_locked: 'Precio garantizado de por vida',
    renews_auto: 'Renovación automática',
    ends_on: 'Termina el',
    manage: 'Gestionar',
    loading: 'Cargando...',

    billing_label: 'Facturación:',
    monthly: 'Mensual',
    annual: 'Anual',
    saving_badge: '-17%',

    founder_badge: '🏅 OFERTA FUNDADOR',
    founder_name: 'Fundador',
    founder_price_note: 'Precio garantizado de por vida — nunca aumentará',
    founder_desc: 'Reservado para los primeros clientes. Precio bloqueado para siempre.',
    founder_cta: 'Reservar mi lugar de fundador',
    spots_remaining: 'Lugares restantes',
    spots_almost_full: '⚠️ ¡Casi completo!',
    spots_available_one: 'lugar disponible',
    spots_available_many: 'lugares disponibles',

    pro_name: 'Pro',
    pro_monthly_note: 'Sin compromiso, cancela cuando quieras',
    pro_annual_note: 'Facturado $790/año · 2 meses gratis',
    pro_annual_badge: '2 meses gratis',
    pro_cta_monthly: 'Comenzar — $79/mes',
    pro_cta_annual: 'Comenzar — $790/año',
    recommended: 'RECOMENDADO',

    success_generic: '¡Suscripción activada!',
    success_founder: ' Bienvenido a los fundadores — su precio está bloqueado de por vida.',
    success_pro: ' Su plan Pro mensual está activo.',
    success_annual: ' Su plan Pro anual está activo — ahorra 2 meses.',
    cancelled: 'Pago cancelado. Puede intentarlo de nuevo en cualquier momento.',

    footer: 'Pago seguro por Stripe · Cancele en cualquier momento sin cargos · La suscripción cubre el acceso a la plataforma. El uso del agente IA (llamadas, SMS) se factura por separado en créditos.',
  },
}
// ─────────────────────────────────────────────────────────────────────────────

export default function BillingClient() {
  const searchParams = useSearchParams()
  const [status, setStatus] = useState<BillingStatus | null>(null)
  const [billing, setBilling] = useState<'monthly' | 'annual'>('monthly')
  const [loading, setLoading] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const justSubscribed = searchParams.get('success') === '1'
  const justCancelled = searchParams.get('cancelled') === '1'
  const subscribedPlan = searchParams.get('plan')

  useEffect(() => {
    fetch('/api/billing/status')
      .then(r => r.json())
      .then(setStatus)
  }, [])

  const lang: Lang = status?.locale ?? 'fr'
  const t = T[lang]
  const features = PLAN_FEATURES[lang] ?? PLAN_FEATURES['fr']

  async function subscribe(planKey: string) {
    setLoading(planKey)
    setError(null)
    try {
      const res = await fetch('/api/stripe/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan: planKey }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error)
      window.location.href = json.url
    } catch (e: any) {
      setError(e.message)
      setLoading(null)
    }
  }

  async function manageSubscription() {
    setLoading('portal')
    setError(null)
    try {
      const res = await fetch('/api/stripe/portal', { method: 'POST' })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error)
      window.location.href = json.url
    } catch (e: any) {
      setError(e.message)
      setLoading(null)
    }
  }

  const currentPlan = status?.plan ?? 'free'
  const isPaid = ['founder', 'pro', 'pro_annual'].includes(currentPlan)
  const isFounder = currentPlan === 'founder'
  const founderAvailable = (status?.founder_spots_remaining ?? 0) > 0
  const founderSpots = status?.founder_spots_remaining ?? 0
  const founderTotal = status?.founder_spots_total ?? 20

  const endsAt = status?.subscription_ends_at
    ? new Date(status.subscription_ends_at).toLocaleDateString(
        lang === 'fr' ? 'fr-CA' : lang === 'es' ? 'es-MX' : 'en-CA',
        { day: 'numeric', month: 'long', year: 'numeric' }
      )
    : null

  const activePlanKey = billing === 'annual' ? 'pro_annual' : 'pro'

  const activePlanLabel = isFounder
    ? t.active_founder
    : currentPlan === 'pro_annual'
    ? t.active_annual
    : t.active_pro

  const activePlanPrice = isFounder
    ? (lang === 'fr' ? '49 $/mois' : lang === 'es' ? '$49/mes' : '$49/mo')
    : currentPlan === 'pro_annual'
    ? (lang === 'fr' ? '790 $/an (65,83 $/mois)' : lang === 'es' ? '$790/año ($65,83/mes)' : '$790/yr ($65.83/mo)')
    : (lang === 'fr' ? '79 $/mois' : lang === 'es' ? '$79/mes' : '$79/mo')

  return (
    <div className="p-6 max-w-4xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-gray-900">{t.title}</h1>
        <p className="text-sm text-gray-500 mt-1">{t.subtitle}</p>
      </div>

      {/* Notifications */}
      {justSubscribed && (
        <div className="flex items-center gap-3 bg-green-50 border border-green-200 rounded-xl p-4 text-sm text-green-800">
          <CheckCircle className="w-5 h-5 shrink-0" />
          <div>
            <strong>{t.success_generic}</strong>
            {subscribedPlan === 'founder' && t.success_founder}
            {subscribedPlan === 'pro' && t.success_pro}
            {subscribedPlan === 'pro_annual' && t.success_annual}
          </div>
        </div>
      )}
      {justCancelled && (
        <div className="flex items-center gap-3 bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-amber-800">
          <AlertCircle className="w-5 h-5 shrink-0" />
          {t.cancelled}
        </div>
      )}
      {error && (
        <div className="flex items-center gap-3 bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-red-700">
          <AlertCircle className="w-5 h-5 shrink-0" />
          {error}
        </div>
      )}

      {/* Plan actif */}
      {isPaid && (
        <div className={`rounded-xl border p-5 flex items-start justify-between gap-4 ${
          isFounder ? 'bg-amber-50 border-amber-200' : 'bg-blue-50 border-blue-200'
        }`}>
          <div className="flex items-start gap-3">
            {isFounder
              ? <Crown className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
              : <CheckCircle className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
            }
            <div>
              <div className="font-semibold text-gray-900 flex items-center gap-2 flex-wrap">
                {activePlanLabel}
                {isFounder && (
                  <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-amber-200 text-amber-800">
                    {t.price_locked}
                  </span>
                )}
              </div>
              {endsAt
                ? <p className="text-sm text-amber-700 mt-0.5">{t.ends_on} {endsAt}</p>
                : <p className="text-sm text-gray-500 mt-0.5">{activePlanPrice} · {t.renews_auto}</p>
              }
            </div>
          </div>
          <button
            onClick={manageSubscription}
            disabled={loading === 'portal'}
            className="inline-flex items-center gap-2 text-sm font-medium px-4 py-2 rounded-lg bg-white border text-gray-700 hover:bg-gray-50 disabled:opacity-50 transition-colors shrink-0"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            {loading === 'portal' ? t.loading : t.manage}
          </button>
        </div>
      )}

      {/* Grille des plans */}
      {!isPaid && (
        <div className="space-y-4">
          {/* Toggle mensuel / annuel */}
          <div className="flex items-center gap-3">
            <span className="text-sm text-gray-600">{t.billing_label}</span>
            <div className="flex rounded-lg border bg-white p-0.5 gap-0.5">
              <button
                onClick={() => setBilling('monthly')}
                className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${
                  billing === 'monthly' ? 'bg-gray-100 text-gray-900' : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                {t.monthly}
              </button>
              <button
                onClick={() => setBilling('annual')}
                className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors flex items-center gap-1.5 ${
                  billing === 'annual' ? 'bg-gray-100 text-gray-900' : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                {t.annual}
                <span className="text-xs font-semibold text-green-600 bg-green-100 px-1.5 py-0.5 rounded-full">
                  {t.saving_badge}
                </span>
              </button>
            </div>
          </div>

          <div className={`grid grid-cols-1 gap-4 ${founderAvailable && billing === 'monthly' ? 'md:grid-cols-2' : 'md:max-w-md'}`}>
            {/* Carte Fondateur — mensuel seulement (prix fixe à vie, pas d'option annuelle) */}
            {founderAvailable && billing === 'monthly' && (
              <div className="relative bg-gradient-to-b from-amber-50 to-white rounded-xl border-2 border-amber-300 p-6 flex flex-col">
                <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                  <span className="bg-amber-400 text-amber-900 text-xs font-bold px-3 py-1 rounded-full whitespace-nowrap">
                    {t.founder_badge}
                  </span>
                </div>

                <div className="mb-4 mt-2">
                  <div className="text-2xl font-bold text-gray-900">
                    49 $<span className="text-sm font-normal text-gray-500">
                      {lang === 'fr' ? '/mois' : lang === 'es' ? '/mes' : '/mo'}
                    </span>
                  </div>
                  <p className="text-xs text-amber-700 font-medium mt-0.5">{t.founder_price_note}</p>
                </div>

                {/* Compteur de places */}
                <div className="mb-4">
                  <div className="flex items-center justify-between text-xs text-gray-500 mb-1">
                    <span>{t.spots_remaining}</span>
                    <span className="font-semibold text-amber-700">{founderSpots} / {founderTotal}</span>
                  </div>
                  <div className="w-full bg-amber-100 rounded-full h-1.5">
                    <div
                      className="bg-amber-400 h-1.5 rounded-full transition-all"
                      style={{ width: `${((founderTotal - founderSpots) / founderTotal) * 100}%` }}
                    />
                  </div>
                  <p className="text-xs text-amber-600 mt-1 font-medium">
                    {founderSpots <= 5
                      ? t.spots_almost_full
                      : `${founderSpots} ${founderSpots === 1 ? t.spots_available_one : t.spots_available_many}`
                    }
                  </p>
                </div>

                <ul className="space-y-2 flex-1 mb-5">
                  {features.map((f) => (
                    <li key={f} className="flex items-start gap-2 text-sm text-gray-600">
                      <CheckCircle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                      {f}
                    </li>
                  ))}
                </ul>

                <button
                  onClick={() => subscribe('founder')}
                  disabled={!!loading}
                  className="w-full flex items-center justify-center gap-2 text-sm font-semibold px-4 py-3 rounded-lg bg-amber-400 text-amber-900 hover:bg-amber-500 disabled:opacity-50 transition-colors"
                >
                  <Crown className="w-4 h-4" />
                  {loading === 'founder' ? t.loading : t.founder_cta}
                </button>
              </div>
            )}

            {/* Carte Pro */}
            <div className={`relative bg-white rounded-xl border-2 p-6 flex flex-col ${
              (!founderAvailable || billing === 'annual') ? 'border-blue-400' : 'border-gray-200'
            }`}>
              {(!founderAvailable || billing === 'annual') && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                  <span className="bg-blue-600 text-white text-xs font-bold px-3 py-1 rounded-full">
                    {t.recommended}
                  </span>
                </div>
              )}

              <div className="mb-4">
                <div className="flex items-baseline gap-1">
                  <span className="text-2xl font-bold text-gray-900">
                    {billing === 'annual' ? '65,83 $' : '79 $'}
                  </span>
                  <span className="text-sm text-gray-500">
                    {lang === 'fr' ? '/mois' : lang === 'es' ? '/mes' : '/mo'}
                  </span>
                </div>
                <p className="text-xs text-gray-500 mt-0.5">
                  {billing === 'annual'
                    ? <span className="text-green-600 font-medium">{t.pro_annual_note}</span>
                    : t.pro_monthly_note
                  }
                </p>
              </div>

              <ul className="space-y-2 flex-1 mb-5">
                {features.map((f) => (
                  <li key={f} className="flex items-start gap-2 text-sm text-gray-600">
                    <CheckCircle className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
                    {f}
                  </li>
                ))}
              </ul>

              <button
                onClick={() => subscribe(activePlanKey)}
                disabled={!!loading}
                className="w-full flex items-center justify-center gap-2 text-sm font-semibold px-4 py-3 rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 transition-colors"
              >
                <Zap className="w-4 h-4" />
                {loading === activePlanKey
                  ? t.loading
                  : billing === 'annual' ? t.pro_cta_annual : t.pro_cta_monthly
                }
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pied de page */}
      <div className="flex items-start gap-2 text-xs text-gray-400 pt-2 border-t">
        <CreditCard className="w-3.5 h-3.5 shrink-0 mt-0.5" />
        <span>{t.footer}</span>
      </div>
    </div>
  )
}
