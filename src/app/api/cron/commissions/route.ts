/**
 * GET /api/cron/commissions
 * Cron job mensuel (Vercel Cron) — à appeler le 1er de chaque mois.
 * 1. Active les referrals des filleuls qui ont souscrit un abonnement
 * 2. Crée les commissions du mois précédent pour chaque referral actif
 * 3. Valide automatiquement les commissions > 30 jours
 *
 * Vercel cron.json :
 *   { "path": "/api/cron/commissions", "schedule": "0 8 1 * *" }
 *
 * Protection : Bearer token (CRON_SECRET)
 */
import { NextRequest, NextResponse } from 'next/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'
import { calcCommissionCents, previousCommissionMonth } from '@/lib/referral'

export async function GET(req: NextRequest) {
  // Vérifier le secret du cron
  const authHeader = req.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const admin = createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )

  const log: string[] = []
  const now = new Date()
  const prevMonth = previousCommissionMonth()
  const prevMonthISO = prevMonth.toISOString().slice(0, 10) // YYYY-MM-DD

  // ── ÉTAPE 1 : Activer les referrals dont le filleul est abonné ────────────
  const { data: pendingReferrals } = await admin
    .from('referrals')
    .select(`
      id, referred_id,
      referred:referred_id (subscription_plan, subscription_ends_at)
    `)
    .eq('status', 'pending')

  let activated = 0
  for (const ref of (pendingReferrals ?? [])) {
    const referred = ref.referred as { subscription_plan: string; subscription_ends_at: string | null } | null
    if (!referred) continue

    const hasActivePlan = referred.subscription_plan && referred.subscription_plan !== 'trial'
    const notExpired = !referred.subscription_ends_at || new Date(referred.subscription_ends_at) > now

    if (hasActivePlan && notExpired) {
      await admin.from('referrals').update({ status: 'active' }).eq('id', ref.id)
      activated++
    }
  }
  log.push(`Activés: ${activated} referrals`)

  // ── ÉTAPE 2 : Créer les commissions du mois précédent ────────────────────
  const { data: activeReferrals } = await admin
    .from('referrals')
    .select(`
      id, referrer_id, referred_id,
      referred:referred_id (subscription_plan, subscription_ends_at)
    `)
    .eq('status', 'active')

  let created = 0
  let skipped = 0

  for (const ref of (activeReferrals ?? [])) {
    const referred = ref.referred as { subscription_plan: string; subscription_ends_at: string | null } | null
    if (!referred) continue

    // Vérifier que le filleul était encore abonné le mois dernier
    const plan = referred.subscription_plan
    if (!plan || plan === 'trial') { skipped++; continue }
    if (referred.subscription_ends_at && new Date(referred.subscription_ends_at) < prevMonth) {
      // Abonnement expiré avant le mois dernier → expirer le referral
      await admin.from('referrals').update({ status: 'expired' }).eq('id', ref.id)
      skipped++
      continue
    }

    const amountCents = calcCommissionCents(plan)
    if (amountCents <= 0) { skipped++; continue }

    // Insérer la commission (idempotent grâce à UNIQUE)
    const { error } = await admin.from('commissions').insert({
      referral_id:      ref.id,
      referrer_id:      ref.referrer_id,
      referred_id:      ref.referred_id,
      amount_cents:     amountCents,
      commission_month: prevMonthISO,
      status:           'pending',
    })

    if (error?.code === '23505') { skipped++ } // Déjà créée
    else if (error) { log.push(`Erreur commission ${ref.id}: ${error.message}`) }
    else { created++ }
  }
  log.push(`Commissions créées: ${created}, ignorées: ${skipped}`)

  // ── ÉTAPE 3 : Valider automatiquement les commissions > 30 jours ─────────
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString()

  const { data: toValidate } = await admin
    .from('commissions')
    .select('id')
    .eq('status', 'pending')
    .lt('created_at', thirtyDaysAgo)

  if (toValidate?.length) {
    await admin
      .from('commissions')
      .update({ status: 'validated', validated_at: now.toISOString() })
      .in('id', toValidate.map((c) => c.id))

    log.push(`Auto-validées: ${toValidate.length} commissions`)
  }

  return NextResponse.json({
    ok:  true,
    run: now.toISOString(),
    log,
  })
}
