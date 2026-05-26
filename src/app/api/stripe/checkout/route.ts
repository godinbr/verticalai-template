import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { stripe, PLANS } from '@/lib/stripe/client'

// POST /api/stripe/checkout — crée une session Stripe Checkout
export async function POST() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data: entrepreneur } = await supabase
    .from('entrepreneurs')
    .select('id, email, stripe_customer_id, subscription_plan')
    .single()

  if (!entrepreneur) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  if (entrepreneur.subscription_plan === 'pro') {
    return NextResponse.json({ error: 'Déjà abonné au plan Pro' }, { status: 400 })
  }

  const priceId = PLANS.pro.priceId
  if (!priceId) {
    return NextResponse.json(
      { error: 'STRIPE_PRICE_ID_MONTHLY non configuré dans les variables d\'environnement' },
      { status: 500 }
    )
  }

  const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000'

  // Réutiliser le customer Stripe existant si disponible
  const sessionParams: Parameters<typeof stripe.checkout.sessions.create>[0] = {
    mode: 'subscription',
    payment_method_types: ['card'],
    line_items: [{ price: priceId, quantity: 1 }],
    success_url: `${baseUrl}/billing?success=1`,
    cancel_url: `${baseUrl}/billing?cancelled=1`,
    metadata: {
      entrepreneur_id: entrepreneur.id,
    },
    subscription_data: {
      metadata: { entrepreneur_id: entrepreneur.id },
    },
  }

  if (entrepreneur.stripe_customer_id) {
    sessionParams.customer = entrepreneur.stripe_customer_id
  } else {
    sessionParams.customer_email = user.email
  }

  const session = await stripe.checkout.sessions.create(sessionParams)
  return NextResponse.json({ url: session.url })
}
