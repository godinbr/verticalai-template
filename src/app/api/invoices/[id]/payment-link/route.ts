import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { stripe } from '@/lib/stripe/client'
import type Stripe from 'stripe'

// POST /api/invoices/[id]/payment-link
// Crée une session Stripe Checkout pour le paiement d'une facture client
export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const supabase = await createClient()

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: invoice, error } = await supabase
    .from('invoices')
    .select('*, clients(first_name, last_name, email)')
    .eq('id', id)
    .single()

  if (error || !invoice) {
    return NextResponse.json({ error: 'Facture introuvable' }, { status: 404 })
  }

  if (['paid', 'cancelled'].includes(invoice.status)) {
    return NextResponse.json({ error: 'Cette facture est déjà payée ou annulée' }, { status: 400 })
  }

  const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000'

  // Construire les lignes Stripe depuis les lignes de la facture
  const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] =
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (invoice.line_items as any[]).map((li) => ({
      price_data: {
        currency: 'cad',
        product_data: { name: String(li.label) },
        unit_amount: Math.round(Number(li.unit_price) * 100), // cents
      },
      quantity: Number(li.qty),
    }))

  // Ajouter les taxes comme ligne séparée
  if (Number(invoice.tax_amount) > 0) {
    const taxPct = (Number(invoice.tax_rate) * 100).toFixed(3).replace(/\.?0+$/, '')
    lineItems.push({
      price_data: {
        currency: 'cad',
        product_data: { name: `Taxes (${taxPct} %)` },
        unit_amount: Math.round(Number(invoice.tax_amount) * 100),
      },
      quantity: 1,
    })
  }

  const client = invoice.clients as { first_name: string; last_name: string; email: string | null } | null

  const sessionParams: Stripe.Checkout.SessionCreateParams = {
    mode: 'payment',
    payment_method_types: ['card'],
    line_items: lineItems,
    success_url: `${baseUrl}/billing?paid=1&invoice_id=${id}`,
    cancel_url: `${baseUrl}/billing`,
    metadata: {
      type: 'invoice_payment',
      invoice_id: id,
      entrepreneur_id: String(invoice.entrepreneur_id),
    },
    payment_intent_data: {
      metadata: {
        type: 'invoice_payment',
        invoice_id: id,
        entrepreneur_id: String(invoice.entrepreneur_id),
      },
    },
  }

  if (client?.email) {
    sessionParams.customer_email = client.email
  }

  const session = await stripe.checkout.sessions.create(sessionParams)

  // Persister l'URL + passer en "sent" si encore brouillon
  const updates: Record<string, unknown> = { stripe_payment_link_url: session.url }
  if (invoice.status === 'draft') updates.status = 'sent'

  await supabase.from('invoices').update(updates).eq('id', id)

  return NextResponse.json({ url: session.url })
}
