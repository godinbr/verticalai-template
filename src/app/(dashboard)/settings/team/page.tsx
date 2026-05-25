import { createClient } from '@/lib/supabase/server'
import TeamClient from './team-client'

export default async function TeamPage() {
  const supabase = await createClient()
  const { data: members } = await supabase
    .from('entrepreneur_users')
    .select('*')
    .order('created_at')

  const { data: currentUser } = await supabase
    .from('entrepreneur_users')
    .select('id, role')
    .single()

  return (
    <div>
      <div className="mb-6">
        <h2 className="font-semibold text-gray-900">Équipe</h2>
        <p className="text-sm text-gray-500 mt-1">
          Gérez les membres de votre équipe et leurs accès. Chaque membre reçoit une invitation par courriel.
        </p>
      </div>
      <TeamClient members={members ?? []} currentUserId={currentUser?.id ?? ''} />
    </div>
  )
}
