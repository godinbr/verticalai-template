'use client'

import { useState, useEffect } from 'react'
import { useSearchParams } from 'next/navigation'
import { CheckCircle, Zap, CreditCard, ExternalLink, AlertCircle, Crown } from 'lucide-react'
import { PLAN_FEATURES } from '@/lib/stripe/client'

type Lang = 'fr' | 'en' | 'es'

type BillingStatus = {
  plan: string
  subscription_ends_at: string | null
  locale: Lang
  founder_spots_remaining: number
  founder_spots_total: number
}

const T: Record<Lang, Record<string, string>> = {
  fr: {
    title: 'Facturation',
    subtitle: 'Abonnement plateforme ServAI',
    active_founder: 'Plan Fondateur actif',
    active_pro: 'Plan Pro actif',
    active_annual: 'Plan Pro Annuel actif',
    price_locked: 'Prix verrouillé à vie',
    renews_auto: 'Renouvellement automatique',
    ends_on: 'Se termine le',
    manage: 'Gérer l\'abonnement',
    loading: 'Chargement...',
    // Activation (non abonné)
    not_subscribed_title: 'Aucun abonnement actif',
    not_subscribed_desc: 'Activez votre abonnement pour continuer à utiliser ServAI sans interruption.',
    plan_founder: 'Fondateur',
    plan_founder_price: '49 $/mois',
    plan_founder_note: 'Prix garanti à vie · Offre limitée',
    plan_founder_spots: 'place(s) restante(s)',
    plan_pro: 'Pro',
    plan_pro_monthly_price: '79 $/mois',
    plan_pro_annual_price: '65,83 $/mois',
    plan_pro_annual_note: 'Facturé 790 $/an · 2 mois gratuits',
    billing_label: 'Facturation :',
    monthly: 'Mensuelle',
    annual: 'Annuelle (-17%)',
    cta_founder: 'Choisir Fondateur',
    cta_pro: 'Choisir Pro',
    success_generic: 'Abonnement activé !',
    success_founder: ' Bienvenue parmi les fondateurs — votre prix est verrouillé à vie.',
    success_pro: ' Votre plan Pro mensuel est actif.',
    success_annual: ' Votre plan Pro annuel est actif — vous économisez 2 mois.',
    cancelled: 'Paiement annulé. Vous pouvez réessayer à tout moment.',
    footer: "Paiement sécurisé par Stripe · Annulation à tout moment sans frais · L'abonnement couvre l'accès à la plateforme.",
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
    manage: 'Manage subscription',
    loading: 'Loading...',
    not_subscribed_title: 'No active subscription',
    not_subscribed_desc: 'Activate your subscription to keep using ServAI without interruption.',
    plan_founder: 'Founder',
    plan_founder_price: '$49/mo',
    plan_founder_note: 'Price locked for life · Limited offer',
    plan_founder_spots: 'spot(s) remaining',
    plan_pro: 'Pro',
    plan_pro_monthly_price: '$79/mo',
    plan_pro_annual_price: '$65.83/mo',
    plan_pro_annual_note: 'Billed $790/yr · 2 months free',
    billing_label: 'Billing:',
    monthly: 'Monthly',
    annual: 'Annual (-17%)',
    cta_founder: 'Choose Founder',
    cta_pro: 'Choose Pro',
    success_generic: 'Subscription activated!',
    success_founder: ' Welcome to the founders — your price is locked for life.',
    success_pro: ' Your monthly Pro plan is active.',
    success_annual: ' Your annual Pro plan is active — you save 2 months.',
    cancelled: 'Payment cancelled. You can try again anytime.',
    footer: 'Secure payment by Stripe · Cancel anytime · Subscription covers platform access.',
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
    manage: 'Gestionar suscripción',
    loading: 'Cargando...',
    not_subscribed_title: 'Sin suscripción activa',
    not_subscribed_desc: 'Active su suscripción para continuar usando ServAI sin interrupciones.',
    plan_founder: 'Fundador',
    plan_founder_price: '$49/mes',
    plan_founder_note: 'Precio garantizado de por vida · Oferta limitada',
    plan_founder_spots: 'lugar(es) disponible(s)',
    plan_pro: 'Pro',
    plan_pro_monthly_price: '$79/mes',
    plan_pro_annual_price: '$65,83/mes',
    plan_pro_annual_note: 'Facturado $790/año · 2 meses gratis',
    billing_label: 'Facturación:',
    monthly: 'Mensual',
    annual: 'Anual (-17%)',
    cta_founder: 'Elegir Fundador',
    cta_pro: 'Elegir Pro',
    success_generic: '¡Suscripción activada!',
    success_founder: ' Bienvenido a los fundadores — su precio está bloqueado de por vida.',
    success_pro: ' Su plan Pro mensual está activo.',
    success_annual: ' Su plan Pro anual está activo — ahorra 2 meses.',
    cancelled: 'Pago cancelado. Puede intentarlo de nuevo en cualquier momento.',
    footer: 'Pago seguro por Stripe · Cancele en cualquier momento · La suscripción cubre el acceso a la plataforma.',
  },
}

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
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Erreur')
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
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Erreur')
      setLoading(null)
    }
  }

  const currentPlan = status?.plan ?? 'free'
  const isPaid = ['founder', 'pro', 'pro_annual'].includes(currentPlan)
  const isFounder = currentPlan === 'founder'
  const founderAvailable = (status?.founder_spots_remaining ?? 0) > 0
  const founderSpots = status?.founder_spots_remaining ?? 0

  const endsAt = status?.subscription_ends_at
    ? new Date(status.subscription_ends_at).toLocaleDateString(
        lang === 'fr' ? 'fr-CA' : lang === 'es' ? 'es-MX' : 'en-CA',
        { day: 'numeric', month: 'long', year: 'numeric' }
      )
    : null

  const activePlanLabel = isFounder
    ? t.active_founder
    : currentPlan === 'pro_annual'
    ? t.active_annual
    : t.active_pro

  const activePlanPrice = isFounder
    ? t.plan_founder_price
    : currentPlan === 'pro_annual'
    ? t.plan_pro_annual_price
    : t.plan_pro_monthly_price

  const activePlanKey = billing === 'annual' ? 'pro_annual' : 'pro'

  return (
    <div className="p-6 max-w-2xl space-y-6">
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

      {/* ── Abonné : carte de gestion ─────────────────────────── */}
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

      {/* ── Non abonné : encart compact d'activation ──────────── */}
      {!isPaid && (
        <div className="rounded-xl border border-gray-200 p-5 space-y-5">
          <div>
            <h2 className="font-semibold text-gray-900">{t.not_subscribed_title}</h2>
            <p className="text-sm text-gray-500 mt-1">{t.not_subscribed_desc}</p>
          </div>

          {/* Toggle mensuel / annuel */}
          <div className="flex items-center gap-3">
            <span className="text-sm text-gray-500">{t.billing_label}</span>
            <div className="flex rounded-lg border bg-white p-0.5 gap-0.5">
              <button
                onClick={() => setBilling('monthly')}
                className={`px-3 py-1 rounded-md text-sm font-medium transition-colors ${
                  billing === 'monthly' ? 'bg-gray-100 text-gray-900' : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                {t.monthly}
              </button>
              <button
                onClick={() => setBilling('annual')}
                className={`px-3 py-1 rounded-md text-sm font-medium transition-colors ${
                  billing === 'annual' ? 'bg-gray-100 text-gray-900' : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                {t.annual}
              </button>
            </div>
          </div>

          {/* Options compactes */}
          <div className={`grid gap-3 ${founderAvailable && billing === 'monthly' ? 'grid-cols-2' : 'grid-cols-1 max-w-sm'}`}>
            {/* Fondateur — mensuel seulement */}
            {founderAvailable && billing === 'monthly' && (
              <div className="border-2 border-amber-300 bg-amber-50 rounded-xl p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-gray-900 flex items-center gap-1.5">
                    <Crown className="w-3.5 h-3.5 text-amber-500" />
                    {t.plan_founder}
                  </span>
                  <span className="text-xs bg-amber-200 text-amber-800 font-medium px-2 py-0.5 rounded-full">
                    {founderSpots} {t.plan_founder_spots}
                  </span>
                </div>
                <div>
                  <span className="text-xl font-bold text-gray-900">{t.plan_founder_price}</span>
                  <p className="text-xs text-amber-700 mt-0.5">{t.plan_founder_note}</p>
                </div>
                <button
                  onClick={() => subscribe('founder')}
                  disabled={!!loading}
                  className="w-full text-sm font-semibold px-3 py-2 rounded-lg bg-amber-400 text-amber-900 hover:bg-amber-500 disabled:opacity-50 transition-colors"
                >
                  {loading === 'founder' ? t.loading : t.cta_founder}
                </button>
              </div>
            )}

            {/* Pro */}
            <div className="border-2 border-blue-300 bg-white rounded-xl p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-gray-900 flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-blue-500" />
                  {t.plan_pro}
                </span>
              </div>
              <div>
                <span className="text-xl font-bold text-gray-900">
                  {billing === 'annual' ? t.plan_pro_annual_price : t.plan_pro_monthly_price}
                </span>
                {billing === 'annual' && (
                  <p className="text-xs text-green-600 font-medium mt-0.5">{t.plan_pro_annual_note}</p>
                )}
              </div>
              <button
                onClick={() => subscribe(activePlanKey)}
                disabled={!!loading}
                className="w-full text-sm font-semibold px-3 py-2 rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 transition-colors"
              >
                {loading === activePlanKey ? t.loading : t.cta_pro}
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
