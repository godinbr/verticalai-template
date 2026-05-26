import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { stripe } from '@/lib/stripe/client'

// POST /api/stripe/portal — ouvre le portail client Stripe (gérer/annuler abonnement)
export async function POST() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data: entrepreneur } = await supabase
    .from('entrepreneurs')
    .select('stripe_customer_id')
    .single()

  if (!entrepreneur?.stripe_customer_id) {
    return NextResponse.json({ error: 'Aucun abonnement actif' }, { status: 400 })
  }

  const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000'

  const session = await stripe.billingPortal.sessions.create({
    customer: entrepreneur.stripe_customer_id,
    return_url: `${baseUrl}/billing`,
  })

  return NextResponse.json({ url: session.url })
}
