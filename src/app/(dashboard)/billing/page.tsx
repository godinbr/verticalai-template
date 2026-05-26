'use client'

import { useState, useEffect } from 'react'
import { useSearchParams } from 'next/navigation'
import { CheckCircle, Zap, CreditCard, ExternalLink, AlertCircle, Crown, Star } from 'lucide-react'
import { PLANS, PLAN_FEATURES } from '@/lib/stripe/client'

type BillingStatus = {
  plan: string
  subscription_ends_at: string | null
  founder_spots_remaining: number
  founder_spots_total: number
}

export default function BillingPage() {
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
  const founderSpots = status?.founder_spots_remaining ?? '...'
  const founderTotal = status?.founder_spots_total ?? 20

  const endsAt = status?.subscription_ends_at
    ? new Date(status.subscription_ends_at).toLocaleDateString('fr-CA', {
        day: 'numeric', month: 'long', year: 'numeric',
      })
    : null

  const activePlanKey = billing === 'annual' ? 'pro_annual' : 'pro'

  return (
    <div className="p-6 max-w-4xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-gray-900">Facturation</h1>
        <p className="text-sm text-gray-500 mt-1">Abonnement plateforme ServAI</p>
      </div>

      {/* Notifications */}
      {justSubscribed && (
        <div className="flex items-center gap-3 bg-green-50 border border-green-200 rounded-xl p-4 text-sm text-green-800">
          <CheckCircle className="w-5 h-5 shrink-0" />
          <div>
            <strong>Abonnement activé !</strong>
            {subscribedPlan === 'founder' && ' Bienvenue parmi les fondateurs — votre prix est verrouillé à vie.'}
            {subscribedPlan === 'pro' && ' Votre plan Pro mensuel est actif.'}
            {subscribedPlan === 'pro_annual' && ' Votre plan Pro annuel est actif — vous économisez 2 mois.'}
          </div>
        </div>
      )}
      {justCancelled && (
        <div className="flex items-center gap-3 bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-amber-800">
          <AlertCircle className="w-5 h-5 shrink-0" />
          Paiement annulé. Vous pouvez réessayer à tout moment.
        </div>
      )}
      {error && (
        <div className="flex items-center gap-3 bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-red-700">
          <AlertCircle className="w-5 h-5 shrink-0" />
          {error}
        </div>
      )}

      {/* Carte plan actuel (si abonné) */}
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
              <div className="font-semibold text-gray-900 flex items-center gap-2">
                Plan {isFounder ? 'Fondateur' : currentPlan === 'pro_annual' ? 'Pro Annuel' : 'Pro'} actif
                {isFounder && (
                  <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-amber-200 text-amber-800">
                    Prix verrouillé à vie
                  </span>
                )}
              </div>
              {endsAt && (
                <p className="text-sm text-amber-700 mt-0.5">Se termine le {endsAt} (non renouvelé)</p>
              )}
              {!endsAt && (
                <p className="text-sm text-gray-500 mt-0.5">
                  {isFounder ? '49 $/mois' : currentPlan === 'pro_annual' ? '790 $/an (65,83 $/mois)' : '79 $/mois'}
                  {' · '}Renouvellement automatique
                </p>
              )}
            </div>
          </div>
          <button
            onClick={manageSubscription}
            disabled={loading === 'portal'}
            className="inline-flex items-center gap-2 text-sm font-medium px-4 py-2 rounded-lg bg-white border text-gray-700 hover:bg-gray-50 disabled:opacity-50 transition-colors shrink-0"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            {loading === 'portal' ? 'Chargement...' : 'Gérer'}
          </button>
        </div>
      )}

      {/* Grille des plans (si pas encore abonné) */}
      {!isPaid && (
        <div className="space-y-4">
          {/* Toggle mensuel / annuel */}
          <div className="flex items-center gap-3">
            <span className="text-sm text-gray-600">Facturation :</span>
            <div className="flex rounded-lg border bg-white p-0.5 gap-0.5">
              <button
                onClick={() => setBilling('monthly')}
                className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${
                  billing === 'monthly' ? 'bg-gray-100 text-gray-900' : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                Mensuelle
              </button>
              <button
                onClick={() => setBilling('annual')}
                className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors flex items-center gap-1.5 ${
                  billing === 'annual' ? 'bg-gray-100 text-gray-900' : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                Annuelle
                <span className="text-xs font-semibold text-green-600 bg-green-100 px-1.5 py-0.5 rounded-full">
                  -17%
                </span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Carte Fondateur */}
            {founderAvailable && (
              <div className="relative bg-gradient-to-b from-amber-50 to-white rounded-xl border-2 border-amber-300 p-6 flex flex-col">
                <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                  <span className="bg-amber-400 text-amber-900 text-xs font-bold px-3 py-1 rounded-full whitespace-nowrap">
                    🏅 OFFRE FONDATEUR
                  </span>
                </div>

                <div className="mb-4 mt-2">
                  <div className="text-2xl font-bold text-gray-900">
                    49 $
                    <span className="text-sm font-normal text-gray-500">/mois</span>
                  </div>
                  <p className="text-xs text-amber-700 font-medium mt-0.5">Prix garanti à vie — jamais augmenté</p>
                </div>

                {/* Compteur de places */}
                <div className="mb-4">
                  <div className="flex items-center justify-between text-xs text-gray-500 mb-1">
                    <span>Places restantes</span>
                    <span className="font-semibold text-amber-700">{founderSpots} / {founderTotal}</span>
                  </div>
                  <div className="w-full bg-amber-100 rounded-full h-1.5">
                    <div
                      className="bg-amber-400 h-1.5 rounded-full transition-all"
                      style={{
                        width: `${100 - ((status?.founder_spots_remaining ?? founderTotal) / founderTotal * 100)}%`
                      }}
                    />
                  </div>
                  <p className="text-xs text-amber-600 mt-1 font-medium">
                    {founderSpots <= 5 ? '⚠️ Presque complet !' : `${founderSpots} place${Number(founderSpots) > 1 ? 's' : ''} disponible${Number(founderSpots) > 1 ? 's' : ''}`}
                  </p>
                </div>

                <ul className="space-y-2 flex-1 mb-5">
                  {PLAN_FEATURES.map((f) => (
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
                  {loading === 'founder' ? 'Chargement...' : 'Réserver ma place fondateur'}
                </button>
              </div>
            )}

            {/* Carte Pro (mensuel ou annuel) */}
            <div className={`bg-white rounded-xl border-2 p-6 flex flex-col ${
              !founderAvailable ? 'border-blue-400' : 'border-gray-200'
            }`}>
              {!founderAvailable && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                  <span className="bg-blue-600 text-white text-xs font-bold px-3 py-1 rounded-full">
                    RECOMMANDÉ
                  </span>
                </div>
              )}

              <div className="mb-4">
                <div className="flex items-baseline gap-1">
                  <span className="text-2xl font-bold text-gray-900">
                    {billing === 'annual' ? '65,83 $' : '79 $'}
                  </span>
                  <span className="text-sm text-gray-500">/mois</span>
                </div>
                {billing === 'annual'
                  ? <p className="text-xs text-green-600 font-medium mt-0.5">Facturé 790 $/an · 2 mois gratuits</p>
                  : <p className="text-xs text-gray-500 mt-0.5">Sans engagement, annulable à tout moment</p>
                }
              </div>

              <ul className="space-y-2 flex-1 mb-5">
                {PLAN_FEATURES.map((f) => (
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
                  ? 'Chargement...'
                  : billing === 'annual' ? 'Commencer — 790 $/an' : 'Commencer — 79 $/mois'
                }
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Note pied de page */}
      <div className="flex items-center gap-2 text-xs text-gray-400 pt-2 border-t">
        <CreditCard className="w-3.5 h-3.5 shrink-0" />
        <span>
          Paiement sécurisé par Stripe · Annulation à tout moment sans frais ·
          {' '}L'abonnement couvre l'accès à la plateforme. L'utilisation de l'agent IA (appels, SMS) est facturée séparément en crédits.
        </span>
      </div>
    </div>
  )
}
