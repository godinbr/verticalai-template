import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/server'
import { buildReferralUrl, formatCents } from '@/lib/referral'
import ReferralClient from './referral-client'

export const dynamic = 'force-dynamic'

export default async function ReferralPage() {
  const supabase = await createClient()
  const serviceClient = await createServiceClient()

  const { data: { user } } = await supabase.auth.getUser()

  const { data: entrepreneur } = await supabase
    .from('entrepreneurs')
    .select('id, referral_code, referrer_only, onboarding_completed, stripe_connect_account_id, stripe_connect_onboarded')
    .single()

  if (!entrepreneur) return null

  // Si l'utilisateur arrive après confirmation d'email (compte parrain),
  // compléter la configuration si ce n'est pas encore fait.
  if (user && (!entrepreneur.referrer_only || !entrepreneur.onboarding_completed)) {
    const meta = user.user_metadata as Record<string, unknown>
    if (meta?.referrer_only === true) {
      await serviceClient
        .from('entrepreneurs')
        .update({
          business_name:        String(meta.business_name ?? 'Mon entreprise'),
          onboarding_completed: true,
          referrer_only:        true,
          locale:               'fr',
        })
        .eq('id', entrepreneur.id)

      await serviceClient
        .from('entrepreneur_users')
        .update({
          first_name: String(meta.first_name ?? ''),
          last_name:  String(meta.last_name ?? ''),
        })
        .eq('auth_user_id', user.id)
    }
  }

  const eid = entrepreneur.id

  const [
    { data: referrals },
    { data: commissions },
    { data: clicks },
  ] = await Promise.all([
    serviceClient
      .from('referrals')
      .select(`
        id, status, referral_code, created_at,
        referred:referred_id (business_name, email, subscription_plan)
      `)
      .eq('referrer_id', eid)
      .order('created_at', { ascending: false }),

    serviceClient
      .from('commissions')
      .select('id, amount_cents, status, commission_month, paid_at, created_at')
      .eq('referrer_id', eid)
      .order('commission_month', { ascending: false }),

    serviceClient
      .from('referral_clicks')
      .select('id, converted, created_at')
      .eq('referral_code', entrepreneur.referral_code ?? '')
      .order('created_at', { ascending: false })
      .limit(500),
  ])

  const totalClicks    = clicks?.length ?? 0
  const totalConverted = clicks?.filter((c) => c.converted).length ?? 0

  const pendingCents   = (commissions ?? []).filter((c) => c.status === 'pending')  .reduce((s, c) => s + c.amount_cents, 0)
  const validatedCents = (commissions ?? []).filter((c) => c.status === 'validated').reduce((s, c) => s + c.amount_cents, 0)
  const paidCents      = (commissions ?? []).filter((c) => c.status === 'paid')     .reduce((s, c) => s + c.amount_cents, 0)

  return (
    <ReferralClient
      referralCode={entrepreneur.referral_code ?? ''}
      referralUrl={entrepreneur.referral_code ? buildReferralUrl(entrepreneur.referral_code) : ''}
      connectOnboarded={entrepreneur.stripe_connect_onboarded ?? false}
      referrals={(referrals ?? []) as Parameters<typeof ReferralClient>[0]['referrals']}
      commissions={(commissions ?? []) as Parameters<typeof ReferralClient>[0]['commissions']}
      stats={{
        total_referrals: referrals?.length ?? 0,
        active_referrals: referrals?.filter((r) => r.status === 'active').length ?? 0,
        pending_cents:    pendingCents,
        validated_cents:  validatedCents,
        paid_cents:       paidCents,
        total_clicks:     totalClicks,
        total_converted:  totalConverted,
      }}
    />
  )
}
