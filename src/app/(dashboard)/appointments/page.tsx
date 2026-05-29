import { createClient } from '@/lib/supabase/server'
import { format, isToday, isTomorrow } from 'date-fns'
import { fr } from 'date-fns/locale'
import AppointmentsClient from './appointments-client'

export const dynamic = 'force-dynamic'

export default async function AppointmentsPage() {
  const supabase = await createClient()

  const [{ data: appointments }, { data: mechanics }] = await Promise.all([
    supabase
      .from('appointments')
      .select(`
        id, scheduled_at, duration_minutes, status, problem_description,
        created_via, assigned_user_id,
        clients(first_name, last_name, phone, preferred_channel),
        service_types(name_fr),
        services(id, assigned_user_id, bay_label)
      `)
      .neq('status', 'cancelled')
      .gte('scheduled_at', new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString())
      .order('scheduled_at', { ascending: true })
      .limit(100),

    supabase
      .from('entrepreneur_users')
      .select('id, first_name, last_name, role')
      .in('role', ['mechanic', 'owner'])
      .eq('is_active', true)
      .order('first_name'),
  ])

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const grouped = groupByDate(appointments ?? []) as any

  return (
    <AppointmentsClient
      grouped={grouped}
      mechanics={mechanics ?? []}
      totalCount={appointments?.length ?? 0}
    />
  )
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ApptRow = Record<string, any>

function groupByDate(appointments: ApptRow[]) {
  const groups: { dateLabel: string; dateISO: string; items: ApptRow[] }[] = []
  const map = new Map<string, ApptRow[]>()

  for (const appt of appointments) {
    const d = new Date(appt.scheduled_at as string)
    const key = format(d, 'yyyy-MM-dd')
    if (!map.has(key)) map.set(key, [])
    map.get(key)!.push(appt)
  }

  for (const [key, items] of map.entries()) {
    const date = new Date(`${key}T12:00:00Z`)
    let dateLabel: string

    if (isToday(date)) {
      dateLabel = "Aujourd'hui"
    } else if (isTomorrow(date)) {
      dateLabel = 'Demain'
    } else {
      dateLabel = format(date, 'EEEE d MMMM', { locale: fr })
    }

    groups.push({ dateLabel, dateISO: key, items })
  }

  return groups.sort((a, b) => a.dateISO.localeCompare(b.dateISO))
}
