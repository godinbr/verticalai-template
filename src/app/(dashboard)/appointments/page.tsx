import { createClient } from '@/lib/supabase/server'
import Link from 'next/link'
import { Plus, Phone, CalendarDays } from 'lucide-react'
import { format, isToday, isTomorrow } from 'date-fns'
import { fr } from 'date-fns/locale'

export default async function AppointmentsPage() {
  const supabase = await createClient()

  const { data: appointments } = await supabase
    .from('appointments')
    .select(`
      *,
      clients(first_name, last_name, phone, preferred_channel),
      service_types(name_fr)
    `)
    .neq('status', 'cancelled')
    .gte('scheduled_at', new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString())
    .order('scheduled_at', { ascending: true })
    .limit(50)

  // Grouper par date
  const grouped = groupByDate(appointments ?? [])

  return (
    <div className="p-8">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Rendez-vous</h1>
          <p className="text-gray-500 mt-1">{appointments?.length ?? 0} à venir</p>
        </div>
        <Link
          href="/appointments/new"
          className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium px-4 py-2.5 rounded-lg transition-colors"
        >
          <Plus className="w-4 h-4" />
          Nouveau RDV
        </Link>
      </div>

      {!appointments?.length ? (
        <div className="bg-white rounded-xl border p-12 text-center text-gray-500">
          <CalendarDays className="w-10 h-10 mx-auto mb-3 text-gray-300" />
          <p className="font-medium">Aucun rendez-vous à venir</p>
          <p className="text-sm mt-1">Les rendez-vous pris via l'agent IA apparaîtront ici</p>
        </div>
      ) : (
        <div className="space-y-6">
          {grouped.map(({ dateLabel, items }) => (
            <div key={dateLabel}>
              <h2 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3">
                {dateLabel}
              </h2>
              <div className="bg-white rounded-xl border divide-y overflow-hidden">
                {items.map((appt) => {
                  const client = appt.clients as { first_name: string; last_name: string; phone: string; preferred_channel: string } | null
                  const serviceType = appt.service_types as { name_fr: string } | null

                  return (
                    <div key={appt.id} className="flex items-center gap-5 px-6 py-4 hover:bg-gray-50 transition-colors">
                      {/* Heure */}
                      <div className="text-sm font-semibold text-gray-900 w-14 shrink-0">
                        {format(new Date(appt.scheduled_at), 'HH:mm')}
                      </div>

                      {/* Info client + service */}
                      <div className="flex-1 min-w-0">
                        <div className="font-medium text-gray-900">
                          {client?.first_name} {client?.last_name}
                        </div>
                        <div className="text-sm text-gray-500 truncate mt-0.5">
                          {serviceType?.name_fr ?? appt.problem_description ?? 'Service'}
                          {' · '}{appt.duration_minutes} min
                        </div>
                      </div>

                      {/* Téléphone */}
                      {client?.phone && (
                        <div className="flex items-center gap-1.5 text-sm text-gray-500 shrink-0">
                          <Phone className="w-3.5 h-3.5" />
                          {client.phone}
                        </div>
                      )}

                      {/* Statut */}
                      <StatusBadge status={appt.status} />

                      {/* Source */}
                      {appt.created_via === 'ai_call' && (
                        <span className="text-xs bg-purple-50 text-purple-700 px-2 py-1 rounded-full shrink-0">
                          Agent IA
                        </span>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ApptRow = Record<string, any>

function groupByDate(appointments: ApptRow[]) {
  const groups: { dateLabel: string; date: Date; items: ApptRow[] }[] = []
  const map = new Map<string, ApptRow[]>()

  for (const appt of appointments) {
    const d = new Date(appt.scheduled_at as string)
    const key = format(d, 'yyyy-MM-dd')
    if (!map.has(key)) map.set(key, [])
    map.get(key)!.push(appt)
  }

  for (const [key, items] of map.entries()) {
    const date = new Date(key)
    let dateLabel: string

    if (isToday(date)) {
      dateLabel = "Aujourd'hui"
    } else if (isTomorrow(date)) {
      dateLabel = 'Demain'
    } else {
      dateLabel = format(date, 'EEEE d MMMM', { locale: fr })
    }

    groups.push({ dateLabel, date, items })
  }

  return groups.sort((a, b) => a.date.getTime() - b.date.getTime())
}

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; className: string }> = {
    scheduled:    { label: 'Planifié',     className: 'bg-blue-100 text-blue-700' },
    reminded:     { label: 'Rappelé',      className: 'bg-cyan-100 text-cyan-700' },
    checked_in:   { label: 'Arrivé',       className: 'bg-green-100 text-green-700' },
    in_progress:  { label: 'En cours',     className: 'bg-orange-100 text-orange-700' },
    completed:    { label: 'Terminé',      className: 'bg-gray-100 text-gray-600' },
    cancelled:    { label: 'Annulé',       className: 'bg-red-100 text-red-700' },
  }
  const cfg = map[status] ?? { label: status, className: 'bg-gray-100 text-gray-600' }
  return (
    <span className={`shrink-0 text-xs font-medium px-2.5 py-1 rounded-full ${cfg.className}`}>
      {cfg.label}
    </span>
  )
}
