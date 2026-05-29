import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import TabletClient from './tablet-client'

export const dynamic = 'force-dynamic'

export default async function TabletPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: currentUser } = await supabase
    .from('entrepreneur_users')
    .select('*')
    .eq('auth_user_id', user.id)
    .single()

  if (!currentUser || !['mechanic', 'owner'].includes(currentUser.role)) {
    redirect('/dashboard')
  }

  const isMechanic = currentUser.role === 'mechanic'

  // Services actifs (véhicules présents au garage)
  const servicesQuery = supabase
    .from('services')
    .select(`
      id, status, progress_percent, assigned_user_id, bay_label,
      appointments(
        scheduled_at, problem_description, duration_minutes,
        clients(first_name, last_name, phone),
        vehicles(id, make, model, version, year, license_plate, vin)
      ),
      service_checklist_items(*)
    `)
    .in('status', ['checked_in', 'in_progress', 'awaiting_approval'])
    .order('checked_in_at', { ascending: true })

  // Rendez-vous planifiés pour aujourd'hui et demain (agenda du mécanicien)
  const now = new Date()
  const dayStart = new Date(now)
  dayStart.setHours(0, 0, 0, 0)
  const twoDaysEnd = new Date(now)
  twoDaysEnd.setDate(twoDaysEnd.getDate() + 2)
  twoDaysEnd.setHours(23, 59, 59, 999)

  const apptQuery = supabase
    .from('appointments')
    .select(`
      id, scheduled_at, duration_minutes, problem_description, assigned_user_id,
      clients(first_name, last_name, phone),
      service_types(name_fr)
    `)
    .in('status', ['scheduled', 'reminded'])
    .gte('scheduled_at', dayStart.toISOString())
    .lte('scheduled_at', twoDaysEnd.toISOString())
    .order('scheduled_at', { ascending: true })

  const [
    { data: services },
    { data: upcomingAppts },
    { data: checklistTemplates },
  ] = await Promise.all([
    isMechanic ? servicesQuery.eq('assigned_user_id', currentUser.id) : servicesQuery,
    isMechanic ? apptQuery.eq('assigned_user_id', currentUser.id) : apptQuery,
    supabase.from('checklist_templates').select('id, name').eq('is_active', true).order('name'),
  ])

  return (
    <TabletClient
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      services={(services ?? []) as any}
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      upcomingAppointments={(upcomingAppts ?? []) as any}
      currentUserId={currentUser.id}
      userRole={currentUser.role}
      checklistTemplates={(checklistTemplates ?? []) as { id: string; name: string }[]}
    />
  )
}
