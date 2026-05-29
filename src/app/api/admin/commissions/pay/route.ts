/**
 * POST /api/admin/commissions/pay
 * Déclenche le paiement Stripe Connect pour une commission validée.
 * Body: { commission_id } ou { referrer_id } (pour tout payer d'un coup)
 */
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'
import { stripe } from '@/lib/stripe/client'
import { formatCents } from '@/lib/referral'

export async function POST(req: NextRequest) {
  const supabase = await createClient()

  const { data: currentUser } = await supabase
    .from('entrepreneur_users')
    .select('role')
    .single()

  if (currentUser?.role !== 'admin') {
    return NextResponse.json({ error: 'Non autorisé' }, { status: 403 })
  }

  const { commission_id, referrer_id } = await req.json() as {
    commission_id?: string
    referrer_id?: string
  }

  const admin = createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )

  // Récupérer les commissions à payer
  let query = admin
    .from('commissions')
    .select(`
      id, amount_cents, referrer_id, commission_month,
      referrer:referrer_id (
        email, business_name, stripe_connect_account_id, stripe_connect_onboarded
      )
    `)
    .eq('status', 'validated')

  if (commission_id) query = query.eq('id', commission_id)
  else if (referrer_id) query = query.eq('referrer_id', referrer_id)

  const { data: commissions, error: fetchError } = await query

  if (fetchError) return NextResponse.json({ error: fetchError.message }, { status: 500 })
  if (!commissions?.length) return NextResponse.json({ ok: true, paid: 0 })

  const results: { id: string; ok: boolean; error?: string }[] = []

  for (const commission of commissions) {
    const referrer = commission.referrer as {
      email: string
      business_name: string
      stripe_connect_account_id: string | null
      stripe_connect_onboarded: boolean
    } | null

    if (!referrer?.stripe_connect_account_id || !referrer.stripe_connect_onboarded) {
      results.push({ id: commission.id, ok: false, error: 'Stripe Connect non configuré' })
      continue
    }

    try {
      // Virement vers le compte Connect du référent
      const transfer = await stripe.transfers.create({
        amount:      commission.amount_cents,
        currency:    'cad',
        destination: referrer.stripe_connect_account_id,
        description: `Commission ServAI — ${commission.commission_month}`,
        metadata: {
          commission_id: commission.id,
          referrer_id:   commission.referrer_id,
        },
      })

      // Mettre à jour la commission
      await admin
        .from('commissions')
        .update({
          status:            'paid',
          stripe_transfer_id: transfer.id,
          paid_at:           new Date().toISOString(),
        })
        .eq('id', commission.id)

      // Email de confirmation au référent
      await sendPaymentEmail(referrer.email, referrer.business_name, commission.amount_cents)

      results.push({ id: commission.id, ok: true })
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erreur Stripe'
      results.push({ id: commission.id, ok: false, error: message })
    }
  }

  const paid = results.filter((r) => r.ok).length
  const failed = results.filter((r) => !r.ok).length

  return NextResponse.json({ ok: true, paid, failed, results })
}

async function sendPaymentEmail(email: string, businessName: string, amountCents: number) {
  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey) return

  await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      from:    'ServAI <noreply@servai.app>',
      to:      [email],
      subject: `💸 Commission ServAI reçue — ${formatCents(amountCents)}`,
      html: `
        <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto; padding: 24px;">
          <h2 style="color: #16a34a;">Paiement reçu !</h2>
          <p>Bonjour ${businessName},</p>
          <p>
            Votre commission de parrainage de <strong>${formatCents(amountCents)}</strong>
            vient d'être virée sur votre compte Stripe Connect.
          </p>
          <p>
            Le virement apparaîtra dans votre compte bancaire dans les 2 à 5 jours ouvrables.
          </p>
          <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 24px 0;" />
          <p style="font-size: 14px; color: #6b7280;">
            Consultez l'historique complet de vos commissions →
            <a href="${process.env.NEXT_PUBLIC_APP_URL}/referral" style="color: #1d4ed8;">Mon tableau de bord</a>
          </p>
        </div>
      `,
    }),
  }).catch(() => null)
}
