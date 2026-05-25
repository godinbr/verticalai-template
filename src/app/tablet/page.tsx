import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import TabletClient from './tablet-client'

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

  // Services assignés à ce mécanicien (ou tous si owner) avec checklist
  const query = supabase
    .from('services')
    .select(`
      *,
      appointments(
        scheduled_at, problem_description, duration_minutes,
        clients(first_name, last_name, phone)
      ),
      service_checklist_items(*)
    `)
    .in('status', ['checked_in', 'in_progress', 'awaiting_approval'])
    .order('created_at', { ascending: true })

  const filteredQuery = currentUser.role === 'mechanic'
    ? query.eq('assigned_user_id', currentUser.id)
    : query

  const { data: services } = await filteredQuery

  return (
    <TabletClient
      services={services ?? []}
      currentUserId={currentUser.id}
      userRole={currentUser.role}
    />
  )
}
