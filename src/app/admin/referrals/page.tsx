/**
 * /admin/referrals — Panneau admin du système de référencement
 * Accessible uniquement aux utilisateurs avec role = 'admin'
 */
import { createClient } from '@/lib/supabase/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'
import { redirect } from 'next/navigation'
import AdminReferralsClient from './admin-referrals-client'
import { formatCents } from '@/lib/referral'

export const dynamic = 'force-dynamic'

export default async function AdminReferralsPage() {
  const supabase = await createClient()

  // Vérifier le rôle admin
  const { data: currentUser } = await supabase
    .from('entrepreneur_users')
    .select('role')
    .single()

  if (currentUser?.role !== 'admin') redirect('/dashboard')

  const admin = createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )

  const [
    { data: referrals },
    { data: commissions },
  ] = await Promise.all([
    admin
      .from('referrals')
      .select(`
        id, status, referral_code, created_at,
        referrer:referrer_id (id, business_name, email, subscription_plan, stripe_connect_onboarded),
        referred:referred_id (id, business_name, email, subscription_plan, created_at)
      `)
      .order('created_at', { ascending: false }),

    admin
      .from('commissions')
      .select(`
        id, amount_cents, status, commission_month, stripe_transfer_id, paid_at, created_at, notes,
        referrer:referrer_id (id, business_name, email, stripe_connect_account_id, stripe_connect_onboarded),
        referred:referred_id (business_name)
      `)
      .order('commission_month', { ascending: false })
      .limit(1000),
  ])

  // Stats globales
  const totalReferrals    = referrals?.length ?? 0
  const activeReferrals   = referrals?.filter((r) => r.status === 'active').length ?? 0
  const pendingCents      = (commissions ?? []).filter((c) => c.status === 'pending')  .reduce((s, c) => s + c.amount_cents, 0)
  const validatedCents    = (commissions ?? []).filter((c) => c.status === 'validated').reduce((s, c) => s + c.amount_cents, 0)
  const paidCents         = (commissions ?? []).filter((c) => c.status === 'paid')     .reduce((s, c) => s + c.amount_cents, 0)

  return (
    <div className="min-h-screen bg-gray-50 p-8">
      <div className="max-w-7xl mx-auto">
        <div className="mb-8">
          <h1 className="text-2xl font-bold text-gray-900">Administration — Référencement</h1>
          <p className="text-gray-500 mt-1">Gestion des parrainages et commissions</p>
        </div>

        <AdminReferralsClient
          referrals={(referrals ?? []) as Parameters<typeof AdminReferralsClient>[0]['referrals']}
          commissions={(commissions ?? []) as Parameters<typeof AdminReferralsClient>[0]['commissions']}
          stats={{
            total_referrals:  totalReferrals,
            active_referrals: activeReferrals,
            pending_cents:    pendingCents,
            validated_cents:  validatedCents,
            paid_cents:       paidCents,
          }}
        />
      </div>
    </div>
  )
}
