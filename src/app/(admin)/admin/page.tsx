import { createServiceClient } from '@/lib/supabase/server'
import { Users, Phone, CalendarCheck, MessageSquare, Mail, TrendingUp, AlertCircle } from 'lucide-react'

// ============================================================
// Types
// ============================================================

type UsageStats = {
  calls: number
  callMinutes: number
  appointments: number
  sms: number
  emails: number
}

// Tarifs ServAI (coûts de revient estimés)
const COSTS = {
  callMinute: 0.05,   // Vapi ~$0.05/min
  sms: 0.0085,        // Twilio ~$0.0085/SMS
  email: 0.0003,      // Resend ~$0.30/1000
}

function estimateCost(usage: UsageStats): number {
  return (
    usage.callMinutes * COSTS.callMinute +
    usage.sms * COSTS.sms +
    usage.emails * COSTS.email
  )
}

// ============================================================
// Page
// ============================================================

export default async function AdminPage() {
  const serviceClient = await createServiceClient()

  // Début du mois courant
  const now = new Date()
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString()
  const monthLabel = now.toLocaleDateString('fr-CA', { month: 'long', year: 'numeric' })

  // Tous les entrepreneurs
  const { data: entrepreneurs } = await serviceClient
    .from('entrepreneurs')
    .select('id, business_name, email, subscription_plan, is_active, created_at, industry_profile_id')
    .order('created_at', { ascending: false })

  if (!entrepreneurs || entrepreneurs.length === 0) {
    return (
      <div className="text-center py-20 text-gray-400">
        <AlertCircle className="w-10 h-10 mx-auto mb-3" />
        <p>Aucun entrepreneur enregistré.</p>
      </div>
    )
  }

  const entIds = entrepreneurs.map(e => e.id)

  // Usage ce mois — communications
  const { data: comms } = await serviceClient
    .from('communications')
    .select('entrepreneur_id, channel, duration_seconds')
    .in('entrepreneur_id', entIds)
    .gte('created_at', monthStart)

  // Usage ce mois — rendez-vous
  const { data: appts } = await serviceClient
    .from('appointments')
    .select('entrepreneur_id')
    .in('entrepreneur_id', entIds)
    .gte('created_at', monthStart)
    .neq('status', 'cancelled')

  // Construire la map d'usage par entrepreneur
  const usageMap: Record<string, UsageStats> = {}
  for (const e of entrepreneurs) {
    usageMap[e.id] = { calls: 0, callMinutes: 0, appointments: 0, sms: 0, emails: 0 }
  }
  for (const c of comms ?? []) {
    const u = usageMap[c.entrepreneur_id]
    if (!u) continue
    if (c.channel === 'call') {
      u.calls++
      u.callMinutes += Math.ceil((c.duration_seconds ?? 0) / 60)
    } else if (c.channel === 'sms') {
      u.sms++
    } else if (c.channel === 'email') {
      u.emails++
    }
  }
  for (const a of appts ?? []) {
    if (usageMap[a.entrepreneur_id]) usageMap[a.entrepreneur_id].appointments++
  }

  // Stats globales
  const totalEntrepreneurs = entrepreneurs.length
  const activeCount = entrepreneurs.filter(e => e.is_active).length
  const trialCount = entrepreneurs.filter(e => e.subscription_plan === 'trial').length
  const paidCount = entrepreneurs.filter(e => e.subscription_plan !== 'trial').length
  const totalCalls = Object.values(usageMap).reduce((s, u) => s + u.calls, 0)
  const totalMinutes = Object.values(usageMap).reduce((s, u) => s + u.callMinutes, 0)
  const totalAppts = Object.values(usageMap).reduce((s, u) => s + u.appointments, 0)
  const totalSms = Object.values(usageMap).reduce((s, u) => s + u.sms, 0)
  const totalCost = Object.values(usageMap).reduce((s, u) => s + estimateCost(u), 0)

  return (
    <div className="space-y-8">
      {/* En-tête */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Tableau de bord admin</h1>
        <p className="text-sm text-gray-500 mt-1">Usage de {monthLabel} · Mise à jour en temps réel</p>
      </div>

      {/* Cards résumé */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <SummaryCard
          icon={<Users className="w-5 h-5 text-indigo-600" />}
          label="Entrepreneurs"
          value={totalEntrepreneurs.toString()}
          sub={`${activeCount} actifs · ${trialCount} essai · ${paidCount} payants`}
          color="indigo"
        />
        <SummaryCard
          icon={<Phone className="w-5 h-5 text-blue-600" />}
          label="Appels ce mois"
          value={totalCalls.toString()}
          sub={`${totalMinutes} min totales`}
          color="blue"
        />
        <SummaryCard
          icon={<CalendarCheck className="w-5 h-5 text-green-600" />}
          label="RDV ce mois"
          value={totalAppts.toString()}
          sub="tous entrepreneurs"
          color="green"
        />
        <SummaryCard
          icon={<TrendingUp className="w-5 h-5 text-orange-600" />}
          label="Coût estimé (mois)"
          value={`$${totalCost.toFixed(2)}`}
          sub={`${totalSms} SMS · Vapi + Twilio`}
          color="orange"
        />
      </div>

      {/* Tableau détaillé */}
      <div className="bg-white rounded-xl border overflow-hidden">
        <div className="px-6 py-4 border-b flex items-center justify-between">
          <h2 className="font-semibold text-gray-900">Détail par entrepreneur</h2>
          <span className="text-xs text-gray-400 bg-gray-50 px-3 py-1 rounded-full">
            Mois: {monthLabel}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-gray-50 text-gray-500 text-xs uppercase tracking-wide">
                <th className="text-left px-6 py-3">Entreprise</th>
                <th className="text-left px-6 py-3">Forfait</th>
                <th className="text-right px-4 py-3">
                  <span className="flex items-center justify-end gap-1"><Phone className="w-3.5 h-3.5" /> Appels</span>
                </th>
                <th className="text-right px-4 py-3">Min</th>
                <th className="text-right px-4 py-3">
                  <span className="flex items-center justify-end gap-1"><CalendarCheck className="w-3.5 h-3.5" /> RDV</span>
                </th>
                <th className="text-right px-4 py-3">
                  <span className="flex items-center justify-end gap-1"><MessageSquare className="w-3.5 h-3.5" /> SMS</span>
                </th>
                <th className="text-right px-4 py-3">
                  <span className="flex items-center justify-end gap-1"><Mail className="w-3.5 h-3.5" /> Emails</span>
                </th>
                <th className="text-right px-6 py-3">Coût est.</th>
                <th className="text-center px-4 py-3">Statut</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {entrepreneurs.map((ent) => {
                const u = usageMap[ent.id]
                const cost = estimateCost(u)
                const isActive = ent.is_active
                const isPaid = ent.subscription_plan !== 'trial'
                const hasActivity = u.calls > 0 || u.appointments > 0

                return (
                  <tr key={ent.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-6 py-4">
                      <div className="font-medium text-gray-900">{ent.business_name}</div>
                      <div className="text-xs text-gray-400">{ent.email}</div>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                        isPaid
                          ? 'bg-green-100 text-green-700'
                          : 'bg-amber-100 text-amber-700'
                      }`}>
                        {ent.subscription_plan ?? 'trial'}
                      </span>
                    </td>
                    <td className="px-4 py-4 text-right font-mono text-gray-700">{u.calls}</td>
                    <td className="px-4 py-4 text-right font-mono text-gray-700">{u.callMinutes}</td>
                    <td className="px-4 py-4 text-right font-mono text-gray-700">{u.appointments}</td>
                    <td className="px-4 py-4 text-right font-mono text-gray-700">{u.sms}</td>
                    <td className="px-4 py-4 text-right font-mono text-gray-700">{u.emails}</td>
                    <td className="px-6 py-4 text-right">
                      <span className={`font-mono text-sm font-semibold ${
                        cost > 10 ? 'text-red-600' : cost > 2 ? 'text-orange-600' : 'text-gray-700'
                      }`}>
                        ${cost.toFixed(2)}
                      </span>
                    </td>
                    <td className="px-4 py-4 text-center">
                      <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                        !isActive
                          ? 'bg-gray-100 text-gray-500'
                          : hasActivity
                          ? 'bg-green-100 text-green-700'
                          : 'bg-yellow-100 text-yellow-700'
                      }`}>
                        {!isActive ? 'Inactif' : hasActivity ? 'Actif' : 'Silencieux'}
                      </span>
                    </td>
                  </tr>
                )
              })}
            </tbody>

            {/* Totaux */}
            <tfoot>
              <tr className="border-t-2 bg-gray-50 font-semibold text-gray-700">
                <td className="px-6 py-3 text-gray-900">Total</td>
                <td className="px-6 py-3" />
                <td className="px-4 py-3 text-right font-mono">{totalCalls}</td>
                <td className="px-4 py-3 text-right font-mono">{totalMinutes}</td>
                <td className="px-4 py-3 text-right font-mono">{totalAppts}</td>
                <td className="px-4 py-3 text-right font-mono">{totalSms}</td>
                <td className="px-4 py-3 text-right font-mono">—</td>
                <td className="px-6 py-3 text-right font-mono text-indigo-700">${totalCost.toFixed(2)}</td>
                <td className="px-4 py-3" />
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Légende coûts */}
      <div className="bg-gray-50 rounded-xl border p-5">
        <h3 className="text-sm font-medium text-gray-700 mb-3">Barème de coûts utilisé</h3>
        <div className="grid grid-cols-3 gap-4 text-sm text-gray-600">
          <div>
            <span className="font-medium text-gray-800">Appels IA (Vapi)</span>
            <br />
            <span className="font-mono text-xs">${COSTS.callMinute}/min</span>
          </div>
          <div>
            <span className="font-medium text-gray-800">SMS (Twilio)</span>
            <br />
            <span className="font-mono text-xs">${COSTS.sms}/SMS</span>
          </div>
          <div>
            <span className="font-medium text-gray-800">Emails (Resend)</span>
            <br />
            <span className="font-mono text-xs">${COSTS.email}/email</span>
          </div>
        </div>
      </div>
    </div>
  )
}

// ============================================================
// Composant carte résumé
// ============================================================

function SummaryCard({
  icon, label, value, sub, color,
}: {
  icon: React.ReactNode
  label: string
  value: string
  sub: string
  color: 'indigo' | 'blue' | 'green' | 'orange'
}) {
  const bg: Record<string, string> = {
    indigo: 'bg-indigo-50',
    blue: 'bg-blue-50',
    green: 'bg-green-50',
    orange: 'bg-orange-50',
  }
  return (
    <div className="bg-white rounded-xl border p-5">
      <div className={`inline-flex p-2 rounded-lg ${bg[color]} mb-3`}>{icon}</div>
      <div className="text-2xl font-bold text-gray-900">{value}</div>
      <div className="text-sm text-gray-500 mt-0.5">{label}</div>
      <div className="text-xs text-gray-400 mt-1">{sub}</div>
    </div>
  )
}
