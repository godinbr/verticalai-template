/**
 * GET /api/referral/stats
 * Statistiques de référencement pour l'entrepreneur connecté.
 */
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/server'

export async function GET() {
  const supabase = await createClient()
  const serviceClient = await createServiceClient()

  const { data: entrepreneur } = await supabase
    .from('entrepreneurs')
    .select('id')
    .single()

  if (!entrepreneur) {
    return NextResponse.json({ error: 'Non authentifié' }, { status: 401 })
  }

  const eid = entrepreneur.id

  // Filleuls + commissions en parallèle
  const [
    { data: referrals },
    { data: commissions },
    { data: clicks },
  ] = await Promise.all([
    serviceClient
      .from('referrals')
      .select(`
        id, status, created_at,
        referred:referred_id (
          business_name, email, subscription_plan, created_at
        )
      `)
      .eq('referrer_id', eid)
      .order('created_at', { ascending: false }),

    serviceClient
      .from('commissions')
      .select('id, amount_cents, status, commission_month, paid_at')
      .eq('referrer_id', eid)
      .order('commission_month', { ascending: false }),

    serviceClient
      .from('referral_clicks')
      .select('id, converted, created_at')
      .eq('referral_code', entrepreneur.id) // On récupère via code plus bas
      .limit(0), // juste pour avoir le count
  ])

  // Totaux
  const totalReferrals  = referrals?.length ?? 0
  const activeReferrals = referrals?.filter((r) => r.status === 'active').length ?? 0

  const pendingCents   = commissions?.filter((c) => c.status === 'pending')  .reduce((s, c) => s + c.amount_cents, 0) ?? 0
  const validatedCents = commissions?.filter((c) => c.status === 'validated').reduce((s, c) => s + c.amount_cents, 0) ?? 0
  const paidCents      = commissions?.filter((c) => c.status === 'paid')     .reduce((s, c) => s + c.amount_cents, 0) ?? 0

  return NextResponse.json({
    total_referrals:    totalReferrals,
    active_referrals:   activeReferrals,
    pending_cents:      pendingCents,
    validated_cents:    validatedCents,
    paid_cents:         paidCents,
    referrals:          referrals ?? [],
    commissions:        commissions ?? [],
  })
}
