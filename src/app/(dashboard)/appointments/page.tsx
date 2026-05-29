import { createClient } from '@/lib/supabase/server'
import { format, isToday, isTomorrow } from 'date-fns'
import { fr } from 'date-fns/locale'
import AppointmentsClient from './appointments-client'

export const dynamic = 'force-dynamic'

export default async function AppointmentsPage() {
  const supabase = await createClient()

  const { data: entrepreneur } = await supabase
    .from('entrepreneurs')
    .select('timezone')
    .single()

  const tz = entrepreneur?.timezone ?? 'America/Toronto'

  const [{ data: appointments }, { data: mechanics }] = await Promise.all([
    supabase
      .from('appointments')
      .select(`
        id, scheduled_at, duration_minutes, status, problem_description,
        created_via, assigned_user_id, client_id,
        clients(id, first_name, last_name, phone, preferred_channel),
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
  const grouped = groupByDate(appointments ?? [], tz) as any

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

function groupByDate(appointments: ApptRow[], tz: string) {
  const groups: { dateLabel: string; dateISO: string; items: ApptRow[] }[] = []
  const map = new Map<string, ApptRow[]>()

  // Grouper par date locale (selon le fuseau de l'entrepreneur)
  for (const appt of appointments) {
    const d = new Date(appt.scheduled_at as string)
    const key = new Intl.DateTimeFormat('sv-SE', { timeZone: tz }).format(d) // 'YYYY-MM-DD'
    if (!map.has(key)) map.set(key, [])
    map.get(key)!.push(appt)
  }

  // Date locale d'aujourd'hui dans le fuseau de l'entrepreneur
  const nowLocal = new Intl.DateTimeFormat('sv-SE', { timeZone: tz }).format(new Date())
  const todayISO = nowLocal
  const tomorrowDate = new Date(new Date().getTime() + 24 * 60 * 60 * 1000)
  const tomorrowISO = new Intl.DateTimeFormat('sv-SE', { timeZone: tz }).format(tomorrowDate)

  for (const [key, items] of map.entries()) {
    let dateLabel: string
    if (key === todayISO) {
      dateLabel = "Aujourd'hui"
    } else if (key === tomorrowISO) {
      dateLabel = 'Demain'
    } else {
      // Formater la date dans le fuseau de l'entrepreneur
      const d = new Date(`${key}T12:00:00`)
      dateLabel = format(d, 'EEEE d MMMM', { locale: fr })
    }
    groups.push({ dateLabel, dateISO: key, items })
  }

  return groups.sort((a, b) => a.dateISO.localeCompare(b.dateISO))
}
