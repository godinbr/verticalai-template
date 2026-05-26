import { NextResponse } from 'next/server'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { FOUNDER_MAX_SPOTS } from '@/lib/stripe/client'

// GET /api/billing/status — plan actuel + places fondateur restantes
export async function GET() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const serviceSupabase = await createServiceClient()

  const [
    { data: entrepreneur },
    { count: founderCount },
  ] = await Promise.all([
    supabase.from('entrepreneurs').select('subscription_plan, subscription_ends_at, locale').single(),
    serviceSupabase
      .from('entrepreneurs')
      .select('*', { count: 'exact', head: true })
      .eq('subscription_plan', 'founder'),
  ])

  const founderSpotsUsed = founderCount ?? 0
  const founderSpotsRemaining = Math.max(0, FOUNDER_MAX_SPOTS - founderSpotsUsed)

  return NextResponse.json({
    plan: entrepreneur?.subscription_plan ?? 'free',
    subscription_ends_at: entrepreneur?.subscription_ends_at ?? null,
    locale: entrepreneur?.locale ?? 'fr',
    founder_spots_remaining: founderSpotsRemaining,
    founder_spots_total: FOUNDER_MAX_SPOTS,
  })
}
