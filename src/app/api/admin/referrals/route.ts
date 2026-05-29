/**
 * GET /api/admin/referrals
 * Vue globale admin : tous les référents, filleuls et commissions.
 * Réservé au rôle 'admin'.
 */
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'

export async function GET() {
  const supabase = await createClient()

  // Vérifier rôle admin
  const { data: currentUser } = await supabase
    .from('entrepreneur_users')
    .select('role')
    .single()

  if (currentUser?.role !== 'admin') {
    return NextResponse.json({ error: 'Non autorisé' }, { status: 403 })
  }

  const admin = createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )

  const [
    { data: referrals },
    { data: commissions },
    { data: clicks },
  ] = await Promise.all([
    admin
      .from('referrals')
      .select(`
        id, status, referral_code, created_at,
        referrer:referrer_id (id, business_name, email, subscription_plan),
        referred:referred_id (id, business_name, email, subscription_plan, created_at)
      `)
      .order('created_at', { ascending: false }),

    admin
      .from('commissions')
      .select(`
        id, amount_cents, status, commission_month, stripe_transfer_id, paid_at, created_at, notes,
        referrer:referrer_id (business_name, email),
        referred:referred_id (business_name, email)
      `)
      .order('commission_month', { ascending: false })
      .limit(500),

    admin
      .from('referral_clicks')
      .select('referral_code, converted, created_at')
      .order('created_at', { ascending: false })
      .limit(1000),
  ])

  // Stats globales
  const totalReferrals  = referrals?.length ?? 0
  const activeReferrals = referrals?.filter((r) => r.status === 'active').length ?? 0
  const totalPaidCents  = commissions?.filter((c) => c.status === 'paid').reduce((s, c) => s + c.amount_cents, 0) ?? 0
  const totalClicks     = clicks?.length ?? 0
  const totalConverted  = clicks?.filter((c) => c.converted).length ?? 0
  const conversionRate  = totalClicks > 0 ? Math.round((totalConverted / totalClicks) * 100) : 0

  // Regrouper les clics par code
  const clicksByCode = new Map<string, { total: number; converted: number }>()
  for (const c of (clicks ?? [])) {
    const entry = clicksByCode.get(c.referral_code) ?? { total: 0, converted: 0 }
    entry.total++
    if (c.converted) entry.converted++
    clicksByCode.set(c.referral_code, entry)
  }

  return NextResponse.json({
    stats: {
      total_referrals:  totalReferrals,
      active_referrals: activeReferrals,
      total_paid_cents: totalPaidCents,
      total_clicks:     totalClicks,
      conversion_rate:  conversionRate,
    },
    referrals:   referrals ?? [],
    commissions: commissions ?? [],
    clicks_by_code: Object.fromEntries(clicksByCode),
  })
}
