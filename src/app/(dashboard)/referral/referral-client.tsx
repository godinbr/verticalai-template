'use client'

import { useState, useEffect } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import { Copy, Check, ExternalLink, Users, DollarSign, Clock, TrendingUp, CreditCard, AlertCircle, CheckCircle2 } from 'lucide-react'
import { format } from 'date-fns'
import { fr } from 'date-fns/locale'
import { formatCents } from '@/lib/referral'

interface Referral {
  id: string
  status: string
  referral_code: string
  created_at: string
  referred: { business_name: string; email: string; subscription_plan: string } | null
}

interface Commission {
  id: string
  amount_cents: number
  status: string
  commission_month: string
  paid_at: string | null
  created_at: string
}

interface Stats {
  total_referrals:  number
  active_referrals: number
  pending_cents:    number
  validated_cents:  number
  paid_cents:       number
  total_clicks:     number
  total_converted:  number
}

interface Props {
  referralCode:     string
  referralUrl:      string
  connectOnboarded: boolean
  referrals:        Referral[]
  commissions:      Commission[]
  stats:            Stats
}

const STATUS_REFERRAL: Record<string, { label: string; className: string }> = {
  pending:  { label: 'En attente',     className: 'bg-yellow-100 text-yellow-700' },
  active:   { label: 'Actif',          className: 'bg-green-100 text-green-700' },
  expired:  { label: 'Expiré',         className: 'bg-gray-100 text-gray-500' },
}

const STATUS_COMMISSION: Record<string, { label: string; className: string }> = {
  pending:   { label: 'En attente',  className: 'bg-yellow-100 text-yellow-700' },
  validated: { label: 'Validée',     className: 'bg-blue-100 text-blue-700' },
  paid:      { label: 'Payée',       className: 'bg-green-100 text-green-700' },
}

const PLAN_LABELS: Record<string, string> = {
  founder:    'Fondateur (49 $/mois)',
  pro:        'Pro (79 $/mois)',
  pro_annual: 'Pro Annuel (790 $/an)',
  trial:      'Essai',
}

export default function ReferralClient({ referralCode, referralUrl, connectOnboarded, referrals, commissions, stats }: Props) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [copied, setCopied] = useState(false)
  const [connectStatus, setConnectStatus] = useState<'idle' | 'checking' | 'success' | 'error'>('idle')
  const [activeTab, setActiveTab] = useState<'filleuls' | 'commissions'>('filleuls')

  // Vérifier le retour de Stripe Connect
  useEffect(() => {
    const connect = searchParams.get('connect')
    if (connect === 'success') {
      setConnectStatus('checking')
      fetch('/api/referral/connect-callback', { method: 'POST' })
        .then((r) => r.json())
        .then((data: { onboarded: boolean }) => {
          setConnectStatus(data.onboarded ? 'success' : 'error')
          if (data.onboarded) router.replace('/referral')
        })
        .catch(() => setConnectStatus('error'))
    } else if (connect === 'refresh') {
      // Stripe a demandé de recommencer
      window.location.href = '/api/referral/connect'
    }
  }, [searchParams, router])

  function copyUrl() {
    navigator.clipboard.writeText(referralUrl)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const conversionRate = stats.total_clicks > 0
    ? Math.round((stats.total_converted / stats.total_clicks) * 100)
    : 0

  return (
    <div className="p-8 max-w-5xl">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900">Programme de parrainage</h1>
        <p className="text-gray-500 mt-1">
          Invitez d'autres entrepreneurs et gagnez <strong>20 %</strong> de leur abonnement mensuel, à vie.
        </p>
      </div>

      {/* Notification Stripe Connect */}
      {connectStatus === 'success' && (
        <div className="mb-6 flex items-center gap-3 bg-green-50 border border-green-200 rounded-xl px-5 py-4 text-sm text-green-800">
          <CheckCircle2 className="w-5 h-5 text-green-600 shrink-0" />
          Votre compte Stripe Connect est configuré — vous pouvez maintenant recevoir vos commissions par virement !
        </div>
      )}
      {connectStatus === 'error' && (
        <div className="mb-6 flex items-center gap-3 bg-red-50 border border-red-200 rounded-xl px-5 py-4 text-sm text-red-800">
          <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
          La configuration Stripe Connect n'est pas complète. Veuillez réessayer.
        </div>
      )}

      {/* Lien de référence */}
      <div className="bg-gradient-to-br from-blue-50 to-indigo-50 border border-blue-100 rounded-2xl p-6 mb-6">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 bg-blue-600 rounded-xl flex items-center justify-center shrink-0">
            <TrendingUp className="w-5 h-5 text-white" />
          </div>
          <div>
            <h2 className="font-semibold text-gray-900">Votre lien de parrainage</h2>
            <p className="text-xs text-gray-500">Partagez ce lien — chaque inscription vous rapporte des commissions</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex-1 bg-white border border-blue-200 rounded-xl px-4 py-3 font-mono text-sm text-gray-700 truncate">
            {referralUrl || '—'}
          </div>
          <button
            onClick={copyUrl}
            className="shrink-0 flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium px-4 py-3 rounded-xl transition-colors"
          >
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            {copied ? 'Copié !' : 'Copier'}
          </button>
        </div>

        <div className="flex items-center gap-4 mt-4 text-xs text-blue-600">
          <span className="font-mono font-semibold bg-blue-100 px-2 py-1 rounded">Code : {referralCode}</span>
          <span>{stats.total_clicks} clic{stats.total_clicks > 1 ? 's' : ''}</span>
          <span>{stats.total_converted} inscription{stats.total_converted > 1 ? 's' : ''}</span>
          {stats.total_clicks > 0 && <span>{conversionRate} % de conversion</span>}
        </div>
      </div>

      {/* Stripe Connect */}
      {!connectOnboarded && connectStatus !== 'success' && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-5 mb-6 flex items-start gap-4">
          <CreditCard className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
          <div className="flex-1">
            <h3 className="font-semibold text-amber-900 mb-1">Configurez votre compte de paiement</h3>
            <p className="text-sm text-amber-700 mb-3">
              Pour recevoir vos commissions par virement bancaire, connectez votre compte Stripe.
              Cela prend moins de 5 minutes.
            </p>
            <a
              href="/api/referral/connect"
              className="inline-flex items-center gap-2 bg-amber-600 hover:bg-amber-700 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors"
            >
              <CreditCard className="w-4 h-4" />
              Configurer Stripe Connect
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      )}

      {/* Statistiques */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard
          icon={Users}
          label="Filleuls actifs"
          value={String(stats.active_referrals)}
          sub={`${stats.total_referrals} total`}
          color="blue"
        />
        <StatCard
          icon={Clock}
          label="En attente"
          value={formatCents(stats.pending_cents)}
          sub="Délai de remboursement"
          color="yellow"
        />
        <StatCard
          icon={CheckCircle2}
          label="Prêt à payer"
          value={formatCents(stats.validated_cents)}
          sub="Commissions validées"
          color="indigo"
        />
        <StatCard
          icon={DollarSign}
          label="Reçu (total)"
          value={formatCents(stats.paid_cents)}
          sub="Tous paiements confondus"
          color="green"
        />
      </div>

      {/* Onglets */}
      <div className="flex gap-1 mb-4">
        <TabButton active={activeTab === 'filleuls'} onClick={() => setActiveTab('filleuls')}>
          Filleuls ({referrals.length})
        </TabButton>
        <TabButton active={activeTab === 'commissions'} onClick={() => setActiveTab('commissions')}>
          Commissions ({commissions.length})
        </TabButton>
      </div>

      {/* Table filleuls */}
      {activeTab === 'filleuls' && (
        <div className="bg-white rounded-xl border overflow-hidden">
          {referrals.length === 0 ? (
            <div className="text-center py-16 text-gray-400">
              <Users className="w-10 h-10 mx-auto mb-3 opacity-30" />
              <p className="font-medium">Aucun filleul pour l'instant</p>
              <p className="text-sm mt-1">Partagez votre lien pour commencer à gagner des commissions</p>
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-gray-50 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">
                  <th className="px-5 py-3">Entreprise</th>
                  <th className="px-5 py-3">Plan</th>
                  <th className="px-5 py-3">Commission</th>
                  <th className="px-5 py-3">Inscrit le</th>
                  <th className="px-5 py-3">Statut</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {referrals.map((ref) => {
                  const plan = ref.referred?.subscription_plan ?? 'trial'
                  const commissionMonthly = plan === 'founder' ? '9,80 $' : plan === 'pro' ? '15,80 $' : plan === 'pro_annual' ? '13,17 $' : '—'
                  const cfg = STATUS_REFERRAL[ref.status] ?? STATUS_REFERRAL.pending
                  return (
                    <tr key={ref.id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-5 py-4">
                        <div className="font-medium text-gray-900">{ref.referred?.business_name ?? '—'}</div>
                        <div className="text-xs text-gray-400">{ref.referred?.email ?? ''}</div>
                      </td>
                      <td className="px-5 py-4 text-gray-600">
                        {PLAN_LABELS[plan] ?? plan}
                      </td>
                      <td className="px-5 py-4 font-semibold text-gray-900">
                        {ref.status === 'active' ? `${commissionMonthly}/mois` : '—'}
                      </td>
                      <td className="px-5 py-4 text-gray-500">
                        {format(new Date(ref.created_at), 'd MMM yyyy', { locale: fr })}
                      </td>
                      <td className="px-5 py-4">
                        <span className={`text-xs font-medium px-2.5 py-1 rounded-full ${cfg.className}`}>
                          {cfg.label}
                        </span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Table commissions */}
      {activeTab === 'commissions' && (
        <div className="bg-white rounded-xl border overflow-hidden">
          {commissions.length === 0 ? (
            <div className="text-center py-16 text-gray-400">
              <DollarSign className="w-10 h-10 mx-auto mb-3 opacity-30" />
              <p className="font-medium">Aucune commission pour l'instant</p>
              <p className="text-sm mt-1">Les commissions sont générées le 1er de chaque mois</p>
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-gray-50 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">
                  <th className="px-5 py-3">Mois</th>
                  <th className="px-5 py-3">Montant</th>
                  <th className="px-5 py-3">Statut</th>
                  <th className="px-5 py-3">Payé le</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {commissions.map((c) => {
                  const cfg = STATUS_COMMISSION[c.status] ?? STATUS_COMMISSION.pending
                  return (
                    <tr key={c.id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-5 py-4 font-medium text-gray-900">
                        {format(new Date(c.commission_month), 'MMMM yyyy', { locale: fr })}
                      </td>
                      <td className="px-5 py-4 font-bold text-gray-900">
                        {formatCents(c.amount_cents)}
                      </td>
                      <td className="px-5 py-4">
                        <span className={`text-xs font-medium px-2.5 py-1 rounded-full ${cfg.className}`}>
                          {cfg.label}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-gray-500">
                        {c.paid_at ? format(new Date(c.paid_at), 'd MMM yyyy', { locale: fr }) : '—'}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Note explicative */}
      <div className="mt-6 bg-gray-50 rounded-xl px-5 py-4 text-xs text-gray-500 space-y-1">
        <p>• <strong>En attente</strong> : commission créée, délai de 30 jours avant validation (remboursement potentiel)</p>
        <p>• <strong>Validée</strong> : prête à être versée, en attente du paiement mensuel</p>
        <p>• <strong>Payée</strong> : virement effectué vers votre compte Stripe Connect</p>
        <p>• Les commissions sont générées le 1er de chaque mois pour l'abonnement du mois précédent.</p>
      </div>
    </div>
  )
}

function StatCard({ icon: Icon, label, value, sub, color }: {
  icon: React.ElementType
  label: string
  value: string
  sub: string
  color: 'blue' | 'yellow' | 'indigo' | 'green'
}) {
  const colors = {
    blue:   { bg: 'bg-blue-50',   icon: 'text-blue-600',   text: 'text-blue-700' },
    yellow: { bg: 'bg-yellow-50', icon: 'text-yellow-600', text: 'text-yellow-700' },
    indigo: { bg: 'bg-indigo-50', icon: 'text-indigo-600', text: 'text-indigo-700' },
    green:  { bg: 'bg-green-50',  icon: 'text-green-600',  text: 'text-green-700' },
  }
  const c = colors[color]
  return (
    <div className="bg-white border rounded-xl p-4">
      <div className="flex items-center gap-2 mb-2">
        <div className={`${c.bg} p-1.5 rounded-lg`}>
          <Icon className={`w-4 h-4 ${c.icon}`} />
        </div>
        <span className="text-xs text-gray-500">{label}</span>
      </div>
      <div className={`text-xl font-bold ${c.text}`}>{value}</div>
      <div className="text-xs text-gray-400 mt-0.5">{sub}</div>
    </div>
  )
}

function TabButton({ children, active, onClick }: { children: React.ReactNode; active: boolean; onClick: () => void }) {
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
