'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { format } from 'date-fns'
import { fr } from 'date-fns/locale'
import { CheckCircle2, XCircle, DollarSign, Users, Clock, AlertCircle, RefreshCw } from 'lucide-react'
import { formatCents } from '@/lib/referral'

interface Referral {
  id: string
  status: string
  referral_code: string
  created_at: string
  referrer: { id: string; business_name: string; email: string; subscription_plan: string; stripe_connect_onboarded: boolean } | null
  referred:  { id: string; business_name: string; email: string; subscription_plan: string; created_at: string } | null
}

interface Commission {
  id: string
  amount_cents: number
  status: string
  commission_month: string
  stripe_transfer_id: string | null
  paid_at: string | null
  created_at: string
  notes: string | null
  referrer: { id: string; business_name: string; email: string; stripe_connect_account_id: string | null; stripe_connect_onboarded: boolean } | null
  referred:  { business_name: string } | null
}

interface Props {
  referrals:   Referral[]
  commissions: Commission[]
  stats: {
    total_referrals:  number
    active_referrals: number
    pending_cents:    number
    validated_cents:  number
    paid_cents:       number
  }
}

export default function AdminReferralsClient({ referrals, commissions, stats }: Props) {
  const router = useRouter()
  const [activeTab, setActiveTab] = useState<'referrals' | 'commissions'>('commissions')
  const [actionLoading, setActionLoading] = useState<string | null>(null)
  const [filter, setFilter] = useState<string>('all')

  async function validateCommission(id: string, action: 'validate' | 'invalidate') {
    setActionLoading(id)
    try {
      const res = await fetch('/api/admin/commissions/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ commission_id: id, action }),
      })
      if (res.ok) router.refresh()
      else {
        const data = await res.json() as { error: string }
        alert(data.error)
      }
    } finally {
      setActionLoading(null)
    }
  }

  async function payCommission(id: string) {
    if (!confirm('Déclencher le virement Stripe pour cette commission ?')) return
    setActionLoading(id)
    try {
      const res = await fetch('/api/admin/commissions/pay', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ commission_id: id }),
      })
      const data = await res.json() as { ok: boolean; results?: { ok: boolean; error?: string }[] }
      if (data.ok) {
        router.refresh()
      } else {
        alert('Erreur lors du paiement')
      }
    } finally {
      setActionLoading(null)
    }
  }

  async function payAllValidated() {
    const count = commissions.filter((c) => c.status === 'validated').length
    if (!confirm(`Payer toutes les ${count} commissions validées ?`)) return
    setActionLoading('bulk')
    try {
      const res = await fetch('/api/admin/commissions/pay', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}), // Pas de commission_id → payer toutes les validées
      })
      const data = await res.json() as { paid: number; failed: number }
      alert(`✅ ${data.paid} commissions payées. ❌ ${data.failed} échecs.`)
      router.refresh()
    } finally {
      setActionLoading(null)
    }
  }

  const filteredCommissions = filter === 'all'
    ? commissions
    : commissions.filter((c) => c.status === filter)

  const validatedCount = commissions.filter((c) => c.status === 'validated').length

  return (
    <div>
      {/* Stats globales */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-6">
        {[
          { label: 'Total parrainages', value: String(stats.total_referrals), sub: `${stats.active_referrals} actifs`, color: 'blue' },
          { label: 'En attente',        value: formatCents(stats.pending_cents),   sub: 'À valider dans 30 j', color: 'yellow' },
          { label: 'Validées',          value: formatCents(stats.validated_cents), sub: `${validatedCount} commissions`,    color: 'indigo' },
          { label: 'Total payé',        value: formatCents(stats.paid_cents),      sub: 'Tous virements',      color: 'green' },
          { label: 'Taux de conversion',value: `${stats.total_referrals > 0 ? Math.round((stats.active_referrals / stats.total_referrals) * 100) : 0} %`,
            sub: 'inscrit → abonné', color: 'purple' },
        ].map((s) => (
          <div key={s.label} className="bg-white border rounded-xl p-4">
            <div className="text-xs text-gray-500 mb-1">{s.label}</div>
            <div className="text-xl font-bold text-gray-900">{s.value}</div>
            <div className="text-xs text-gray-400 mt-0.5">{s.sub}</div>
          </div>
        ))}
      </div>

      {/* Onglets + bouton global */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex gap-1">
          <TabBtn active={activeTab === 'commissions'} onClick={() => setActiveTab('commissions')}>
            Commissions ({commissions.length})
          </TabBtn>
          <TabBtn active={activeTab === 'referrals'} onClick={() => setActiveTab('referrals')}>
            Parrainages ({referrals.length})
          </TabBtn>
        </div>

        {activeTab === 'commissions' && validatedCount > 0 && (
          <button
            onClick={payAllValidated}
            disabled={actionLoading === 'bulk'}
            className="flex items-center gap-2 bg-green-600 hover:bg-green-700 disabled:opacity-50 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors"
          >
            {actionLoading === 'bulk' ? <RefreshCw className="w-4 h-4 animate-spin" /> : <DollarSign className="w-4 h-4" />}
            Payer toutes les validées ({validatedCount})
          </button>
        )}
      </div>

      {/* ─── Tab Commissions ─── */}
      {activeTab === 'commissions' && (
        <div className="bg-white rounded-xl border overflow-hidden">
          {/* Filtre rapide */}
          <div className="px-5 py-3 border-b flex gap-2">
            {['all', 'pending', 'validated', 'paid'].map((s) => (
              <button
                key={s}
                onClick={() => setFilter(s)}
                className={`text-xs font-medium px-3 py-1.5 rounded-lg transition-colors ${
                  filter === s ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                {s === 'all' ? 'Toutes' : s === 'pending' ? 'En attente' : s === 'validated' ? 'Validées' : 'Payées'}
                {' '}({s === 'all' ? commissions.length : commissions.filter((c) => c.status === s).length})
              </button>
            ))}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-gray-50 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">
                  <th className="px-5 py-3">Référent</th>
                  <th className="px-5 py-3">Filleul</th>
                  <th className="px-5 py-3">Mois</th>
                  <th className="px-5 py-3">Montant</th>
                  <th className="px-5 py-3">Stripe</th>
                  <th className="px-5 py-3">Statut</th>
                  <th className="px-5 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {filteredCommissions.map((c) => (
                  <CommissionRow
                    key={c.id}
                    commission={c}
                    loading={actionLoading === c.id}
                    onValidate={() => validateCommission(c.id, 'validate')}
                    onInvalidate={() => validateCommission(c.id, 'invalidate')}
                    onPay={() => payCommission(c.id)}
                  />
                ))}
                {filteredCommissions.length === 0 && (
                  <tr>
                    <td colSpan={7} className="text-center py-12 text-gray-400">Aucune commission</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ─── Tab Parrainages ─── */}
      {activeTab === 'referrals' && (
        <div className="bg-white rounded-xl border overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-gray-50 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">
                <th className="px-5 py-3">Référent</th>
                <th className="px-5 py-3">Filleul</th>
                <th className="px-5 py-3">Code</th>
                <th className="px-5 py-3">Stripe Connect</th>
                <th className="px-5 py-3">Inscrit le</th>
                <th className="px-5 py-3">Statut</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {referrals.map((ref) => {
                const STATUS: Record<string, string> = { pending: 'En attente', active: 'Actif', expired: 'Expiré' }
                const COLOR: Record<string, string> = {
                  pending: 'bg-yellow-100 text-yellow-700',
                  active:  'bg-green-100 text-green-700',
                  expired: 'bg-gray-100 text-gray-500',
                }
                return (
                  <tr key={ref.id} className="hover:bg-gray-50">
                    <td className="px-5 py-4">
                      <div className="font-medium">{ref.referrer?.business_name}</div>
                      <div className="text-xs text-gray-400">{ref.referrer?.email}</div>
                    </td>
                    <td className="px-5 py-4">
                      <div className="font-medium">{ref.referred?.business_name}</div>
                      <div className="text-xs text-gray-400">{ref.referred?.email}</div>
                      <div className="text-xs text-blue-600">{ref.referred?.subscription_plan}</div>
                    </td>
                    <td className="px-5 py-4 font-mono text-xs text-gray-600">{ref.referral_code}</td>
                    <td className="px-5 py-4">
                      {ref.referrer?.stripe_connect_onboarded
                        ? <span className="text-xs text-green-700 bg-green-50 px-2 py-1 rounded-full">✓ Configuré</span>
                        : <span className="text-xs text-red-700 bg-red-50 px-2 py-1 rounded-full">✗ Non configuré</span>}
                    </td>
                    <td className="px-5 py-4 text-gray-500 text-xs">
                      {format(new Date(ref.referred?.created_at ?? ref.created_at), 'd MMM yyyy', { locale: fr })}
                    </td>
                    <td className="px-5 py-4">
                      <span className={`text-xs font-medium px-2.5 py-1 rounded-full ${COLOR[ref.status]}`}>
                        {STATUS[ref.status] ?? ref.status}
                      </span>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function CommissionRow({ commission: c, loading, onValidate, onInvalidate, onPay }: {
  commission: Commission
  loading: boolean
  onValidate: () => void
  onInvalidate: () => void
  onPay: () => void
}) {
  const STATUS_LABEL: Record<string, string> = { pending: 'En attente', validated: 'Validée', paid: 'Payée' }
  const STATUS_COLOR: Record<string, string> = {
    pending:   'bg-yellow-100 text-yellow-700',
    validated: 'bg-blue-100 text-blue-700',
    paid:      'bg-green-100 text-green-700',
  }

  return (
    <tr className="hover:bg-gray-50">
      <td className="px-5 py-3">
        <div className="font-medium text-sm">{c.referrer?.business_name}</div>
        <div className="text-xs text-gray-400">{c.referrer?.email}</div>
      </td>
      <td className="px-5 py-3 text-sm text-gray-600">{c.referred?.business_name ?? '—'}</td>
      <td className="px-5 py-3 text-sm text-gray-600">
        {format(new Date(c.commission_month), 'MMM yyyy', { locale: fr })}
      </td>
      <td className="px-5 py-3 font-bold text-sm">{formatCents(c.amount_cents)}</td>
      <td className="px-5 py-3 text-xs font-mono text-gray-400">
        {c.stripe_transfer_id
          ? <a href={`https://dashboard.stripe.com/transfers/${c.stripe_transfer_id}`} target="_blank" rel="noreferrer" className="text-blue-600 hover:underline">{c.stripe_transfer_id.slice(-8)}</a>
          : '—'}
      </td>
      <td className="px-5 py-3">
        <span className={`text-xs font-medium px-2.5 py-1 rounded-full ${STATUS_COLOR[c.status]}`}>
          {STATUS_LABEL[c.status] ?? c.status}
        </span>
        {c.notes && <div className="text-xs text-gray-400 mt-0.5 truncate max-w-[120px]">{c.notes}</div>}
      </td>
      <td className="px-5 py-3">
        <div className="flex items-center gap-2">
          {loading ? (
            <RefreshCw className="w-4 h-4 animate-spin text-gray-400" />
          ) : (
            <>
              {c.status === 'pending' && (
                <button
                  onClick={onValidate}
                  title="Valider manuellement"
                  className="text-green-600 hover:text-green-800 transition-colors"
                >
                  <CheckCircle2 className="w-4 h-4" />
                </button>
              )}
              {c.status === 'validated' && (
                <>
                  <button
                    onClick={onPay}
                    title="Payer maintenant"
                    className="flex items-center gap-1 text-xs bg-green-600 hover:bg-green-700 text-white px-2.5 py-1.5 rounded-lg transition-colors"
                  >
                    <DollarSign className="w-3 h-3" />
                    Payer
                  </button>
                  <button
                    onClick={onInvalidate}
                    title="Invalider"
                    className="text-red-400 hover:text-red-600 transition-colors"
                  >
                    <XCircle className="w-4 h-4" />
                  </button>
                </>
              )}
              {c.status === 'paid' && (
                <span className="text-xs text-green-600">
                  {c.paid_at ? format(new Date(c.paid_at), 'd MMM', { locale: fr }) : '✓'}
                </span>
              )}
            </>
          )}
        </div>
      </td>
    </tr>
  )
}

function TabBtn({ children, active, onClick }: { children: React.ReactNode; active: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors ${
        active ? 'bg-blue-600 text-white' : 'text-gray-600 hover:bg-gray-100'
      }`}
    >
      {children}
    </button>
  )
}
