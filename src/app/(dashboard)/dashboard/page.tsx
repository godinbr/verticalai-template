import { createClient } from '@/lib/supabase/server'
import { CalendarDays, Users, Wrench, Star, Bot, Clock, TrendingUp, Phone } from 'lucide-react'
import { format } from 'date-fns'
import { fr } from 'date-fns/locale'
import Link from 'next/link'

export const dynamic = 'force-dynamic'

function formatDuration(minutes: number): string {
  if (minutes === 0) return '—'
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (h > 0 && m > 0) return `${h}h ${m}min`
  if (h > 0) return `${h}h`
  return `${m}min`
}

export default async function DashboardPage() {
  const supabase = await createClient()

  const now = new Date()
  const startOfDay = new Date(now)
  startOfDay.setHours(0, 0, 0, 0)
  const endOfDay = new Date(now)
  endOfDay.setHours(23, 59, 59, 999)
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString()

  const [
    { count: appointmentsToday },
    { count: totalClients },
    { data: servicesInProgress },
    { data: recentSurveys },
    // IA — RDV pris via l'agent
    { count: vapiAppts },
    { count: vapiApptsMois },
    { count: totalAppts },
    // IA — Appels traités (même sans RDV créé)
    { data: vapiCalls },
    { count: vapiCallsMois },
  ] = await Promise.all([
    supabase
      .from('appointments')
      .select('*', { count: 'exact', head: true })
      .gte('scheduled_at', startOfDay.toISOString())
      .lte('scheduled_at', endOfDay.toISOString())
      .neq('status', 'cancelled'),
    supabase
      .from('clients')
      .select('*', { count: 'exact', head: true })
      .eq('is_active', true),
    supabase
      .from('service_progress')
      .select('*')
      .in('status', ['checked_in', 'in_progress', 'awaiting_approval'])
      .limit(5),
    supabase
      .from('surveys')
      .select('*, clients(first_name, last_name)')
      .not('rating', 'is', null)
      .order('responded_at', { ascending: false })
      .limit(5),
    // RDV réellement créés par l'agent IA
    supabase
      .from('appointments')
      .select('*', { count: 'exact', head: true })
      .eq('created_via', 'ai_call'),
    supabase
      .from('appointments')
      .select('*', { count: 'exact', head: true })
      .eq('created_via', 'vapi')
      .gte('scheduled_at', startOfMonth),
    supabase
      .from('appointments')
      .select('*', { count: 'exact', head: true })
      .neq('status', 'cancelled'),
    // Tous les appels traités par l'agent (avec durée pour calculer le temps économisé)
    supabase
      .from('communications')
      .select('duration_seconds')
      .not('vapi_call_id', 'is', null)
      .eq('direction', 'inbound'),
    // Appels IA ce mois
    supabase
      .from('communications')
      .select('*', { count: 'exact', head: true })
      .not('vapi_call_id', 'is', null)
      .eq('direction', 'inbound')
      .gte('created_at', startOfMonth),
  ])

  // Temps réellement économisé = somme des durées d'appels gérés par l'IA
  const totalCallSeconds = (vapiCalls ?? []).reduce(
    (sum, c) => sum + (Number(c.duration_seconds) || 0),
    0
  )
  const totalCallCount = vapiCalls?.length ?? 0
  // Si on n'a pas de durée, estimer à 3 min/appel
  const estimatedSeconds =
    totalCallSeconds > 0 ? totalCallSeconds : totalCallCount * 3 * 60
  const savedMinutes = Math.round(estimatedSeconds / 60)
  const timeSavedLabel = formatDuration(savedMinutes)
  const durationNote =
    totalCallSeconds > 0 ? 'durée réelle des appels' : '~3 min estimé/appel'

  // Métriques combinées pour l'affichage
  const aiInteractions = totalCallCount  // appels traités par l'IA (toutes issues confondues)
  const aiBookings = vapiAppts ?? 0      // sous-ensemble : ceux qui ont abouti à un RDV
  const aiShare =
    totalAppts && totalAppts > 0 && aiBookings > 0
      ? Math.round((aiBookings / totalAppts) * 100)
      : 0
  const hasAiData = aiInteractions > 0 || aiBookings > 0

  const stats = [
    {
      label: "Rendez-vous aujourd'hui",
      value: appointmentsToday ?? 0,
      icon: CalendarDays,
      color: 'text-blue-600',
      bg: 'bg-blue-50',
      href: '/appointments',
    },
    {
      label: 'Clients actifs',
      value: totalClients ?? 0,
      icon: Users,
      color: 'text-green-600',
      bg: 'bg-green-50',
      href: '/clients',
    },
    {
      label: 'Services en cours',
      value: servicesInProgress?.length ?? 0,
      icon: Wrench,
      color: 'text-orange-600',
      bg: 'bg-orange-50',
      href: '/services',
    },
    {
      label: 'Avis récents',
      value: recentSurveys?.length ?? 0,
      icon: Star,
      color: 'text-yellow-600',
      bg: 'bg-yellow-50',
      href: '/analytics',
    },
  ]

  return (
    <div className="p-8">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900">Tableau de bord</h1>
        <p className="text-gray-500 mt-1">
          {format(new Date(), 'EEEE d MMMM yyyy', { locale: fr })}
        </p>
      </div>

      {/* Statistiques */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 mb-6">
        {stats.map((stat) => {
          const Icon = stat.icon
          return (
            <Link
              key={stat.label}
              href={stat.href}
              className="bg-white rounded-xl border p-5 hover:shadow-sm transition-shadow"
            >
              <div className="flex items-center justify-between mb-3">
                <span className="text-sm text-gray-500">{stat.label}</span>
                <div className={`${stat.bg} p-2 rounded-lg`}>
                  <Icon className={`w-4 h-4 ${stat.color}`} />
                </div>
              </div>
              <div className="text-3xl font-bold text-gray-900">{stat.value}</div>
            </Link>
          )
        })}
      </div>

      {/* Impact de l'agent IA */}
      <div className="bg-gradient-to-br from-indigo-50 to-purple-50 border border-indigo-100 rounded-xl p-5 mb-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center">
              <Bot className="w-4 h-4 text-white" />
            </div>
            <div>
              <h2 className="font-semibold text-gray-900 text-sm leading-tight">Impact de l&apos;agent IA</h2>
              <p className="text-xs text-indigo-500">Appels et rendez-vous gérés automatiquement</p>
            </div>
          </div>
          {(vapiCallsMois ?? 0) > 0 && (
            <span className="text-xs font-medium bg-indigo-100 text-indigo-700 px-2.5 py-1 rounded-full">
              +{vapiCallsMois} appel{(vapiCallsMois ?? 0) > 1 ? 's' : ''} ce mois
            </span>
          )}
        </div>

        {hasAiData ? (
          <div className="grid grid-cols-3 gap-4">
            {/* Appels traités */}
            <div className="bg-white rounded-lg p-4 border border-indigo-100">
              <div className="flex items-center gap-2 mb-1.5">
                <Phone className="w-3.5 h-3.5 text-indigo-400" />
                <span className="text-xs text-gray-500">Appels gérés par l&apos;IA</span>
              </div>
              <div className="text-2xl font-bold text-indigo-700">{aiInteractions}</div>
              <div className="text-xs text-gray-400 mt-0.5">
                {aiBookings > 0 ? `dont ${aiBookings} RDV confirmé${aiBookings > 1 ? 's' : ''}` : 'aucun RDV créé'}
              </div>
            </div>

            {/* Temps économisé */}
            <div className="bg-white rounded-lg p-4 border border-indigo-100">
              <div className="flex items-center gap-2 mb-1.5">
                <Clock className="w-3.5 h-3.5 text-purple-400" />
                <span className="text-xs text-gray-500">Temps économisé</span>
              </div>
              <div className="text-2xl font-bold text-purple-700">{timeSavedLabel}</div>
              <div className="text-xs text-gray-400 mt-0.5">{durationNote}</div>
            </div>

            {/* Part IA / RDV */}
            <div className="bg-white rounded-lg p-4 border border-indigo-100">
              <div className="flex items-center gap-2 mb-1.5">
                <TrendingUp className="w-3.5 h-3.5 text-green-400" />
                <span className="text-xs text-gray-500">RDV via agent</span>
              </div>
              {aiBookings > 0 ? (
                <>
                  <div className="text-2xl font-bold text-green-700">{aiShare}%</div>
                  <div className="mt-2 w-full bg-gray-100 rounded-full h-1.5">
                    <div
                      className="bg-green-500 h-1.5 rounded-full transition-all"
                      style={{ width: `${aiShare}%` }}
                    />
                  </div>
                </>
              ) : (
                <>
                  <div className="text-2xl font-bold text-gray-400">—</div>
                  <div className="text-xs text-gray-400 mt-0.5">
                    {aiInteractions > 0 ? 'Appels traités, RDV pris manuellement' : ''}
                  </div>
                </>
              )}
            </div>
          </div>
        ) : (
          <div className="text-center py-4">
            <p className="text-xs text-indigo-400">
              Les statistiques apparaîtront dès que l&apos;agent IA aura traité ses premiers appels.
            </p>
          </div>
        )}
      </div>

      {/* Services en cours */}
      {(servicesInProgress?.length ?? 0) > 0 && (
        <div className="bg-white rounded-xl border mb-6">
          <div className="px-6 py-4 border-b flex items-center justify-between">
            <h2 className="font-semibold text-gray-900">Services en cours</h2>
            <Link href="/services" className="text-sm text-blue-600 hover:underline">
              Voir tout
            </Link>
          </div>
          <div className="divide-y">
            {servicesInProgress?.map((service) => (
              <div key={service.service_id} className="px-6 py-4 flex items-center gap-4">
                <div className="flex-1 min-w-0">
                  <div className="font-medium text-gray-900 text-sm">{service.client_name}</div>
                  <div className="text-xs text-gray-500 mt-0.5 truncate">
                    {service.problem_description ?? 'Service en cours'}
                  </div>
                </div>
                {service.mechanic_name && (
                  <div className="text-xs text-gray-500 shrink-0">{service.mechanic_name}</div>
                )}
                <div className="shrink-0 w-28">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs text-gray-500">Progression</span>
                    <span className="text-xs font-medium text-gray-900">
                      {service.checklist_progress_percent}%
                    </span>
                  </div>
                  <div className="w-full bg-gray-100 rounded-full h-1.5">
                    <div
                      className="bg-blue-500 h-1.5 rounded-full transition-all"
                      style={{ width: `${service.checklist_progress_percent}%` }}
                    />
                  </div>
                </div>
                <StatusBadge status={service.status} />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Sondages récents */}
      {(recentSurveys?.length ?? 0) > 0 && (
        <div className="bg-white rounded-xl border">
          <div className="px-6 py-4 border-b">
            <h2 className="font-semibold text-gray-900">Sondages récents</h2>
          </div>
          <div className="divide-y">
            {recentSurveys?.map((survey) => {
              const client = survey.clients as { first_name: string; last_name: string } | null
              return (
                <div key={survey.id} className="px-6 py-4 flex items-center gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="font-medium text-gray-900 text-sm">
                      {client?.first_name} {client?.last_name}
                    </div>
                    {survey.comment && (
                      <div className="text-xs text-gray-500 mt-0.5 truncate">{survey.comment}</div>
                    )}
                  </div>
                  <div className="flex gap-0.5 shrink-0">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <Star
                        key={star}
                        className={`w-3.5 h-3.5 ${
                          star <= Number(survey.rating)
                            ? 'text-yellow-400 fill-yellow-400'
                            : 'text-gray-200 fill-gray-200'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

function StatusBadge({ status }: { status: string }) {
  const labels: Record<string, { label: string; className: string }> = {
    checked_in: { label: 'Arrivé', className: 'bg-blue-100 text-blue-700' },
    in_progress: { label: 'En cours', className: 'bg-orange-100 text-orange-700' },
    awaiting_approval: { label: 'À approuver', className: 'bg-purple-100 text-purple-700' },
  }
  const config = labels[status] ?? { label: status, className: 'bg-gray-100 text-gray-700' }
  return (
    <span className={`shrink-0 text-xs font-medium px-2.5 py-1 rounded-full ${config.className}`}>
      {config.label}
    </span>
  )
}
