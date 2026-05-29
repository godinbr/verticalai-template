import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import EmailPasswordForm from '@/components/account/email-password-form'

export default async function ReferralProfilePage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: entrepreneur } = await supabase
    .from('entrepreneurs')
    .select('referrer_only')
    .single()

  // Seuls les comptes parrain utilisent cette page
  // Les entrepreneurs ont /settings/account
  if (!entrepreneur?.referrer_only) redirect('/settings/account')

  return (
    <div className="p-8 max-w-2xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-2">Mon compte</h1>
      <p className="text-sm text-gray-500 mb-8">Gérez votre adresse courriel et mot de passe.</p>
      <EmailPasswordForm currentEmail={user.email ?? ''} />
    </div>
  )
}
