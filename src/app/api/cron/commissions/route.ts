/**
 * GET /api/cron/commissions
 * Cron job mensuel (Vercel Cron) — à appeler le 1er de chaque mois.
 *
 * Règles de commission ServAI :
 * - Garantie satisfait ou remboursé 60 jours → 1re commission validée après 60 j d'activation
 * - Commissions suivantes validées après 30 j (abonnement confirmé payé)
 * - Commission récurrente jusqu'à 8 ans (96 mois) par referral
 *
 * Étapes :
 *   1. Active les referrals des filleuls qui ont souscrit un abonnement
 *   2. Crée les commissions du mois précédent (avec cap 96 mois)
 *   3. Valide automatiquement :
 *      - 1re commission  → si activated_at > 60 jours
 *      - Autres          → si created_at > 30 jours
 *
 * Vercel cron.json :
 *   { "path": "/api/cron/commissions", "schedule": "0 8 1 * *" }
 */
import { NextRequest, NextResponse } from 'next/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'
import { calcCommissionCents, previousCommissionMonth } from '@/lib/referral'

const MAX_COMMISSION_MONTHS = 96 // 8 ans

export async function GET(req: NextRequest) {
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
  const prevMonthISO = prevMonth.toISOString().slice(0, 10)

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
      await admin
        .from('referrals')
        .update({ status: 'active', activated_at: now.toISOString() })
        .eq('id', ref.id)
      activated++
    }
  }
  log.push(`Activés: ${activated} referrals`)

  // ── ÉTAPE 2 : Créer les commissions du mois précédent ────────────────────
  const { data: activeReferrals } = await admin
    .from('referrals')
    .select(`
      id, referrer_id, referred_id, activated_at,
      referred:referred_id (subscription_plan, subscription_ends_at)
    `)
    .eq('status', 'active')

  let created = 0
  let skipped = 0

  for (const ref of (activeReferrals ?? [])) {
    const referred = ref.referred as { subscription_plan: string; subscription_ends_at: string | null } | null
    if (!referred) continue

    const plan = referred.subscription_plan
    if (!plan || plan === 'trial') { skipped++; continue }

    // Abonnement expiré avant le mois dernier → expirer le referral
    if (referred.subscription_ends_at && new Date(referred.subscription_ends_at) < prevMonth) {
      await admin.from('referrals').update({ status: 'expired' }).eq('id', ref.id)
      skipped++
      continue
    }

    // ── Cap 8 ans (96 mois) ──────────────────────────────────────────────
    const { count: commissionCount } = await admin
      .from('commissions')
      .select('id', { count: 'exact', head: true })
      .eq('referral_id', ref.id)

    if ((commissionCount ?? 0) >= MAX_COMMISSION_MONTHS) {
      // Referral arrivé à terme → l'expirer proprement
      await admin.from('referrals').update({ status: 'expired' }).eq('id', ref.id)
      log.push(`Referral ${ref.id} expiré après ${MAX_COMMISSION_MONTHS} mois (8 ans)`)
      skipped++
      continue
    }

    const amountCents = calcCommissionCents(plan)
    if (amountCents <= 0) { skipped++; continue }

    const { error } = await admin.from('commissions').insert({
      referral_id:      ref.id,
      referrer_id:      ref.referrer_id,
      referred_id:      ref.referred_id,
      amount_cents:     amountCents,
      commission_month: prevMonthISO,
      status:           'pending',
    })

    if (error?.code === '23505') { skipped++ } // Déjà créée (idempotent)
    else if (error) { log.push(`Erreur commission ${ref.id}: ${error.message}`) }
    else { created++ }
  }
  log.push(`Commissions créées: ${created}, ignorées: ${skipped}`)

  // ── ÉTAPE 3 : Validation automatique avec règle des 60 / 30 jours ────────
  //
  // Règle :
  //   - 1re commission d'un referral  → valider si activated_at > 60 jours
  //   - Commissions suivantes          → valider si created_at   > 30 jours
  //
  const { data: pendingCommissions } = await admin
    .from('commissions')
    .select('id, referral_id, created_at, referral:referral_id(activated_at)')
    .eq('status', 'pending')

  const sixtyDaysAgo = new Date(now.getTime() - 60 * 24 * 60 * 60 * 1000)
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)

  const toValidateIds: string[] = []

  for (const commission of (pendingCommissions ?? [])) {
    const referral = commission.referral as { activated_at: string | null } | null
    const activatedAt = referral?.activated_at ? new Date(referral.activated_at) : null

    // Compter combien de commissions existent pour ce referral (pour savoir si c'est la 1re)
    const { count: existingCount } = await admin
      .from('commissions')
      .select('id', { count: 'exact', head: true })
      .eq('referral_id', commission.referral_id)
      .lte('created_at', commission.created_at)

    const isFirstCommission = (existingCount ?? 1) <= 1

    if (isFirstCommission) {
      // 1re commission → garantie 60 jours → valider seulement si le referral est actif depuis > 60 j
      if (activatedAt && activatedAt < sixtyDaysAgo) {
        toValidateIds.push(commission.id)
      }
    } else {
      // Commission récurrente → 30 jours suffisent
      if (new Date(commission.created_at) < thirtyDaysAgo) {
        toValidateIds.push(commission.id)
      }
    }
  }

  if (toValidateIds.length > 0) {
    await admin
      .from('commissions')
      .update({ status: 'validated', validated_at: now.toISOString() })
      .in('id', toValidateIds)

    log.push(`Auto-validées: ${toValidateIds.length} commissions`)
  } else {
    log.push('Auto-validées: 0 commissions')
  }

  return NextResponse.json({
    ok:  true,
    run: now.toISOString(),
    log,
  })
}
