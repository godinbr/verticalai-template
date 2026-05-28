import { NextRequest, NextResponse } from 'next/server'
import { stripe } from '@/lib/stripe/client'
import { createServiceClient } from '@/lib/supabase/server'
import type Stripe from 'stripe'

// POST /api/webhooks/stripe — événements Stripe (abonnements, paiements)
// Route publique — vérification par signature Stripe
export async function POST(request: NextRequest) {
  const body = await request.text()
  const signature = request.headers.get('stripe-signature')

  if (!signature) {
    return NextResponse.json({ error: 'Missing stripe-signature header' }, { status: 400 })
  }

  let event: Stripe.Event
  try {
    event = stripe.webhooks.constructEvent(
      body,
      signature,
      process.env.STRIPE_WEBHOOK_SECRET!
    )
  } catch (err) {
    console.error('[stripe/webhook] Signature invalide:', err)
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 })
  }

  const supabase = await createServiceClient()

  try {
    switch (event.type) {
      // Paiement réussi — abonnement OU facture client
      case 'checkout.session.completed': {
        const session = event.data.object as Stripe.Checkout.Session
        const type = session.metadata?.type
        const entrepreneurId = session.metadata?.entrepreneur_id

        // ── Paiement de facture client ────────────────────────────────────────
        if (type === 'invoice_payment') {
          const invoiceId = session.metadata?.invoice_id
          if (!invoiceId || !entrepreneurId) break

          const amountPaid = (session.amount_total ?? 0) / 100 // cents → $

          // Récupérer la facture pour connaître le total et l'amount_paid actuel
          const { data: inv } = await supabase
            .from('invoices')
            .select('total, amount_paid')
            .eq('id', invoiceId)
            .single()

          if (inv) {
            const newAmountPaid = Number(inv.amount_paid) + amountPaid
            const newStatus = newAmountPaid >= Number(inv.total) ? 'paid' : 'partial'

            await Promise.all([
              supabase.from('invoices').update({
                amount_paid: newAmountPaid,
                status: newStatus,
                paid_at: newStatus === 'paid' ? new Date().toISOString() : null,
              }).eq('id', invoiceId),

              supabase.from('invoice_payments').insert({
                invoice_id: invoiceId,
                entrepreneur_id: entrepreneurId,
                amount: amountPaid,
                method: 'stripe',
                stripe_checkout_session_id: session.id,
                paid_at: new Date().toISOString(),
              }),
            ])
            console.log(`[stripe/webhook] Paiement facture ${invoiceId}: ${amountPaid}$ → ${newStatus}`)
          }
          break
        }

        // ── Activation d'abonnement ───────────────────────────────────────────
        const planKey = session.metadata?.plan_key ?? 'pro'
        if (!entrepreneurId) break

        await supabase.from('entrepreneurs').update({
          stripe_customer_id: session.customer as string,
          subscription_plan: planKey,
          subscription_ends_at: null,
        }).eq('id', entrepreneurId)

        console.log(`[stripe/webhook] Plan '${planKey}' activé pour ${entrepreneurId}`)
        break
      }

      // Abonnement mis à jour (renouvellement, changement de plan, annulation programmée)
      case 'customer.subscription.updated': {
        const sub = event.data.object as Stripe.Subscription
        const entrepreneurId = sub.metadata?.entrepreneur_id
        if (!entrepreneurId) break

        const isActive = ['active', 'trialing'].includes(sub.status)
        const endsAt = sub.cancel_at ? new Date(sub.cancel_at * 1000).toISOString() : null

        // Conserver le plan_key d'origine (founder ne doit pas être réécrit en 'pro')
        const planKey = sub.metadata?.plan_key ?? 'pro'
        const newPlan = isActive ? planKey : 'free'

        await supabase.from('entrepreneurs').update({
          subscription_plan: newPlan,
          subscription_ends_at: endsAt,
        }).eq('id', entrepreneurId)

        console.log(`[stripe/webhook] Abonnement mis à jour: ${entrepreneurId} → ${newPlan}`)
        break
      }

      // Abonnement annulé → repasser en gratuit
      case 'customer.subscription.deleted': {
        const sub = event.data.object as Stripe.Subscription
        const entrepreneurId = sub.metadata?.entrepreneur_id
        if (!entrepreneurId) break

        await supabase.from('entrepreneurs').update({
          subscription_plan: 'free',
          subscription_ends_at: null,
        }).eq('id', entrepreneurId)

        console.log(`[stripe/webhook] Abonnement annulé: ${entrepreneurId}`)
        break
      }

      // Échec de paiement — on garde le plan actif mais on note la fin prévue
      case 'invoice.payment_failed': {
        const invoice = event.data.object as Stripe.Invoice
        const customerId = invoice.customer as string
        if (!customerId) break

        // On ne désactive pas immédiatement — Stripe retente automatiquement
        // On pourrait envoyer un email d'alerte ici
        console.warn(`[stripe/webhook] Échec de paiement pour customer ${customerId}`)
        break
      }

      default:
        // Événements non gérés — ignorer silencieusement
        break
    }
  } catch (err) {
    console.error('[stripe/webhook] Erreur traitement événement:', err)
    // Retourner 200 quand même pour éviter que Stripe retente inutilement
  }

  return NextResponse.json({ received: true })
}
