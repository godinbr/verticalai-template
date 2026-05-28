import { NextRequest, NextResponse } from 'next/server'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { stripe, PLANS, FOUNDER_MAX_SPOTS, type PlanKey } from '@/lib/stripe/client'

// POST /api/stripe/checkout — crée une session Stripe Checkout
export async function POST(request: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await request.json().catch(() => ({}))
  const planKey = (body.plan ?? 'pro') as PlanKey

  const plan = PLANS[planKey]
  if (!plan) return NextResponse.json({ error: 'Plan invalide' }, { status: 400 })

  const { data: entrepreneur } = await supabase
    .from('entrepreneurs')
    .select('id, email, stripe_customer_id, subscription_plan')
    .single()

  if (!entrepreneur) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  if (['pro', 'pro_annual', 'founder'].includes(entrepreneur.subscription_plan)) {
    return NextResponse.json({ error: 'Vous avez déjà un abonnement actif' }, { status: 400 })
  }

  // Vérifier les places fondateur restantes
  if (planKey === 'founder') {
    const serviceSupabase = await createServiceClient()
    const { count } = await serviceSupabase
      .from('entrepreneurs')
      .select('*', { count: 'exact', head: true })
      .eq('subscription_plan', 'founder')

    if ((count ?? 0) >= FOUNDER_MAX_SPOTS) {
      return NextResponse.json({ error: 'Plus de places fondateur disponibles' }, { status: 400 })
    }
  }

  const priceId = plan.priceId
  if (!priceId) {
    return NextResponse.json(
      { error: `STRIPE_PRICE_ID_${planKey.toUpperCase()} non configuré` },
      { status: 500 }
    )
  }

  const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000'

  const sessionParams: Parameters<typeof stripe.checkout.sessions.create>[0] = {
    mode: 'subscription',
    payment_method_types: ['card'],
    line_items: [{ price: priceId, quantity: 1 }],
    success_url: `${baseUrl}/settings/subscription?success=1&plan=${planKey}`,
    cancel_url: `${baseUrl}/settings/subscription?cancelled=1`,
    metadata: {
      entrepreneur_id: entrepreneur.id,
      plan_key: planKey,
    },
    subscription_data: {
      metadata: { entrepreneur_id: entrepreneur.id, plan_key: planKey },
      // Description visible sur les factures et dans le portail client
      description: planKey === 'founder'
        ? 'ServAI — Abonnement Fondateur'
        : planKey === 'pro_annual'
        ? 'ServAI Pro — Abonnement annuel'
        : 'ServAI Pro — Abonnement mensuel',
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
