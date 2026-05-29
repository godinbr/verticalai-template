import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import EmailPasswordForm from '@/components/account/email-password-form'

export default async function AccountSettingsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  return (
    <div>
      <h2 className="text-lg font-semibold text-gray-900 mb-6">Mon compte</h2>
      <EmailPasswordForm currentEmail={user.email ?? ''} />
    </div>
  )
}
