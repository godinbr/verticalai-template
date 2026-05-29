/**
 * GET /api/referral/connect
 * Lance le flux Stripe Connect Express pour que le référent
 * puisse recevoir ses commissions par virement bancaire.
 */
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { stripe } from '@/lib/stripe/client'
import { createClient as createAdminClient } from '@supabase/supabase-js'

export async function GET() {
  const supabase = await createClient()
  const admin = createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )

  const { data: entrepreneur } = await supabase
    .from('entrepreneurs')
    .select('id, email, business_name, stripe_connect_account_id, stripe_connect_onboarded')
    .single()

  if (!entrepreneur) {
    return NextResponse.json({ error: 'Non authentifié' }, { status: 401 })
  }

  let accountId = entrepreneur.stripe_connect_account_id

  // Créer le compte Connect si inexistant
  if (!accountId) {
    const account = await stripe.accounts.create({
      type:    'express',
      email:   entrepreneur.email,
      country: 'CA',
      capabilities: {
        transfers: { requested: true },
      },
      business_profile: {
        name: entrepreneur.business_name,
      },
    })
    accountId = account.id

    await admin
      .from('entrepreneurs')
      .update({ stripe_connect_account_id: accountId })
      .eq('id', entrepreneur.id)
  }

  // Générer le lien d'onboarding Stripe
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'https://servai-neon.vercel.app'
  const accountLink = await stripe.accountLinks.create({
    account:     accountId,
    refresh_url: `${appUrl}/referral?connect=refresh`,
    return_url:  `${appUrl}/referral?connect=success`,
    type:        'account_onboarding',
  })

  return NextResponse.redirect(accountLink.url)
}
