'use client'

import { useState, useEffect } from 'react'
import { useSearchParams } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { CheckCircle, Zap, CreditCard, ExternalLink, AlertCircle } from 'lucide-react'
import type { Entrepreneur } from '@/types/database'

const PRO_FEATURES = [
  'Agent vocal IA illimité',
  'Rappels & sondages automatiques',
  'SMS & emails illimités',
  'Google Calendar sync',
  'App tablette mécanicien',
  'Équipe illimitée',
  'Support prioritaire',
]

const FREE_FEATURES = [
  'Agent vocal IA (100 appels/mois)',
  'Prise de rendez-vous',
  '50 SMS / mois',
  '1 utilisateur',
]

export default function BillingPage() {
  const searchParams = useSearchParams()
  const [entrepreneur, setEntrepreneur] = useState<Entrepreneur | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const justSubscribed = searchParams.get('success') === '1'
  const cancelled = searchParams.get('cancelled') === '1'

  useEffect(() => {
    const supabase = createClient()
    supabase.from('entrepreneurs').select('*').single().then(({ data }) => {
      if (data) setEntrepreneur(data as Entrepreneur)
    })
  }, [])

  async function handleUpgrade() {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/stripe/checkout', { method: 'POST' })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error)
      window.location.href = json.url
    } catch (e: any) {
      setError(e.message)
      setLoading(false)
    }
  }

  async function handleManage() {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/stripe/portal', { method: 'POST' })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error)
      window.location.href = json.url
    } catch (e: any) {
      setError(e.message)
      setLoading(false)
    }
  }

  const isPro = entrepreneur?.subscription_plan === 'pro'
  const endsAt = entrepreneur?.subscription_ends_at
    ? new Date(entrepreneur.subscription_ends_at).toLocaleDateString('fr-CA', {
        day: 'numeric', month: 'long', year: 'numeric',
      })
    : null

  return (
    <div className="p-6 max-w-3xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-gray-900">Facturation</h1>
        <p className="text-sm text-gray-500 mt-1">Gérez votre abonnement ServAI</p>
      </div>

      {/* Notifications de retour Stripe */}
      {justSubscribed && (
        <div className="flex items-center gap-3 bg-green-50 border border-green-200 rounded-xl p-4 text-sm text-green-800">
          <CheckCircle className="w-5 h-5 shrink-0" />
          <div>
            <strong>Abonnement activé !</strong> Votre plan Pro est maintenant actif. Toutes les fonctionnalités sont débloquées.
          </div>
        </div>
      )}
      {cancelled && (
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

      {/* Carte plan actuel */}
      <div className="bg-white rounded-xl border p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-base font-semibold text-gray-900">
                Plan {isPro ? 'Pro' : 'Gratuit'}
              </span>
              <span className={`text-xs px-2.5 py-0.5 rounded-full font-medium ${
                isPro ? 'bg-blue-100 text-blue-700' : 'bg-gray-100 text-gray-500'
              }`}>
                {isPro ? 'Actif' : 'Essai'}
              </span>
            </div>
            {isPro && endsAt && (
              <p className="text-sm text-amber-600">
                Abonnement se termine le {endsAt} (non renouvelé)
              </p>
            )}
            {!isPro && (
              <p className="text-sm text-gray-500">
                Passez au plan Pro pour débloquer toutes les fonctionnalités.
              </p>
            )}
          </div>
          {isPro ? (
            <button
              onClick={handleManage}
              disabled={loading}
              className="inline-flex items-center gap-2 text-sm font-medium px-4 py-2 rounded-lg bg-gray-100 text-gray-700 hover:bg-gray-200 disabled:opacity-50 transition-colors shrink-0"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              {loading ? 'Chargement...' : 'Gérer l\'abonnement'}
            </button>
          ) : (
            <button
              onClick={handleUpgrade}
              disabled={loading}
              className="inline-flex items-center gap-2 text-sm font-semibold px-5 py-2.5 rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 transition-colors shrink-0"
            >
              <Zap className="w-3.5 h-3.5" />
              {loading ? 'Chargement...' : 'Passer au Pro — 149 $/mois'}
            </button>
          )}
        </div>
      </div>

      {/* Comparaison plans */}
      <div className="grid grid-cols-2 gap-4">
        {/* Plan Gratuit */}
        <div className={`bg-white rounded-xl border p-5 ${!isPro ? 'border-blue-200 ring-2 ring-blue-100' : ''}`}>
          <div className="mb-4">
            <div className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-1">Gratuit</div>
            <div className="text-2xl font-bold text-gray-900">0 $<span className="text-sm font-normal text-gray-400">/mois</span></div>
          </div>
          <ul className="space-y-2">
            {FREE_FEATURES.map((f) => (
              <li key={f} className="flex items-start gap-2 text-sm text-gray-600">
                <CheckCircle className="w-4 h-4 text-gray-400 shrink-0 mt-0.5" />
                {f}
              </li>
            ))}
          </ul>
        </div>

        {/* Plan Pro */}
        <div className={`bg-white rounded-xl border p-5 ${isPro ? 'border-blue-200 ring-2 ring-blue-100' : ''}`}>
          <div className="mb-4">
            <div className="text-sm font-semibold text-blue-600 uppercase tracking-wide mb-1">Pro</div>
            <div className="text-2xl font-bold text-gray-900">149 $<span className="text-sm font-normal text-gray-400">/mois</span></div>
          </div>
          <ul className="space-y-2">
            {PRO_FEATURES.map((f) => (
              <li key={f} className="flex items-start gap-2 text-sm text-gray-600">
                <CheckCircle className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
                {f}
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Infos paiement sécurisé */}
      <div className="flex items-center gap-2 text-xs text-gray-400">
        <CreditCard className="w-3.5 h-3.5" />
        Paiement sécurisé par Stripe · Annulation à tout moment · Aucun engagement
      </div>
    </div>
  )
}
