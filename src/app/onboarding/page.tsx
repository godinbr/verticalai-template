import { redirect } from 'next/navigation'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import OnboardingClient from './onboarding-client'

export default async function OnboardingPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  // Charger les profils d'industrie et les modules via le service client (données publiques)
  const serviceClient = await createServiceClient()
  const [{ data: profiles }, { data: modules }] = await Promise.all([
    serviceClient.from('industry_profiles').select('*').order('sort_order'),
    serviceClient.from('modules').select('*').order('sort_order'),
  ])

  // Si l'onboarding est déjà complété, aller au dashboard
  const { data: entrepreneur } = await supabase
    .from('entrepreneurs')
    .select('onboarding_completed')
    .single()

  if (entrepreneur?.onboarding_completed) redirect('/dashboard')

  return (
    <OnboardingClient
      profiles={profiles ?? []}
      modules={modules ?? []}
    />
  )
}
