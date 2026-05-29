/**
 * GET /api/referral/connect-callback
 * Vérifie l'état du compte Stripe Connect après l'onboarding.
 * Appelé par notre page /referral après le retour de Stripe.
 */
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { stripe } from '@/lib/stripe/client'
import { createClient as createAdminClient } from '@supabase/supabase-js'

export async function POST() {
  const supabase = await createClient()
  const admin = createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )

  const { data: entrepreneur } = await supabase
    .from('entrepreneurs')
    .select('id, stripe_connect_account_id')
    .single()

  if (!entrepreneur?.stripe_connect_account_id) {
    return NextResponse.json({ onboarded: false })
  }

  const account = await stripe.accounts.retrieve(entrepreneur.stripe_connect_account_id)
  const onboarded = account.details_submitted && account.charges_enabled

  if (onboarded) {
    await admin
      .from('entrepreneurs')
      .update({ stripe_connect_onboarded: true })
      .eq('id', entrepreneur.id)
  }

  return NextResponse.json({ onboarded })
}
