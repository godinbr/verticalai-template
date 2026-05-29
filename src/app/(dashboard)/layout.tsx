import { redirect } from 'next/navigation'
import { headers } from 'next/headers'
import { createClient } from '@/lib/supabase/server'
import Sidebar from '@/components/layout/sidebar'
import { LocaleProvider } from '@/lib/i18n/locale-context'
import type { EntrepreneurModule, EntrepreneurUser, Entrepreneur } from '@/types/database'
import type { Locale } from '@/lib/i18n/translations'

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const [
    { data: entrepreneur },
    { data: currentUser },
    { data: modules },
  ] = await Promise.all([
    supabase.from('entrepreneurs').select('*').single(),
    supabase.from('entrepreneur_users').select('*').eq('auth_user_id', user.id).single(),
    supabase.from('entrepreneur_modules').select('*').eq('is_active', true),
  ])

  if (!entrepreneur) redirect('/onboarding')
  if (!entrepreneur.onboarding_completed) redirect('/onboarding')

  // Compte parrain sans abonnement : accès limité à /referral uniquement
  if (entrepreneur.referrer_only) {
    const headersList = await headers()
    const pathname = headersList.get('x-pathname') ?? ''
    if (!pathname.startsWith('/referral')) {
      redirect('/referral')
    }
  }

  const locale = ((entrepreneur.locale ?? 'fr') as Locale)

  return (
    <LocaleProvider locale={locale}>
      <div className="flex h-screen bg-gray-50 overflow-hidden">
        <Sidebar
          entrepreneur={entrepreneur as Entrepreneur}
          currentUser={currentUser as EntrepreneurUser}
          activeModules={(modules ?? []) as EntrepreneurModule[]}
        />
        <main className="flex-1 overflow-y-auto">
          {children}
        </main>
      </div>
    </LocaleProvider>
  )
}
