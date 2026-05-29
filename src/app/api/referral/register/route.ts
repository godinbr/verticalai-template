/**
 * POST /api/referral/register
 * Associe le filleul (l'utilisateur qui vient de s'inscrire) au référent
 * dont le code est stocké dans le cookie `servai_ref`.
 *
 * Appelé juste après supabase.auth.signUp() depuis la page d'inscription.
 */
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'
import { REFERRAL_COOKIE_NAME } from '@/lib/referral'
import { cookies } from 'next/headers'

export async function POST(_req: NextRequest) {
  const cookieStore = await cookies()
  const refCode = cookieStore.get(REFERRAL_COOKIE_NAME)?.value

  // Pas de cookie → rien à faire
  if (!refCode) return NextResponse.json({ ok: true, skipped: true })

  const supabase = await createClient()
  const admin = createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )

  // Récupérer l'entrepreneur du filleul (vient de créer son compte)
  const { data: referred } = await supabase
    .from('entrepreneurs')
    .select('id, referred_by')
    .single()

  if (!referred) return NextResponse.json({ ok: false, error: 'Filleul introuvable' })

  // Idempotence : déjà traité
  if (referred.referred_by) return NextResponse.json({ ok: true, skipped: true })

  // Trouver le référent par son code
  const { data: referrer } = await admin
    .from('entrepreneurs')
    .select('id, referral_code')
    .eq('referral_code', refCode)
    .single()

  if (!referrer) {
    // Code invalide → effacer le cookie et continuer
    cookieStore.delete(REFERRAL_COOKIE_NAME)
    return NextResponse.json({ ok: true, skipped: true })
  }

  // Éviter l'auto-référencement
  if (referrer.id === referred.id) {
    cookieStore.delete(REFERRAL_COOKIE_NAME)
    return NextResponse.json({ ok: true, skipped: true })
  }

  // Créer la relation de référencement
  const { error: refError } = await admin
    .from('referrals')
    .insert({
      referrer_id:   referrer.id,
      referred_id:   referred.id,
      referral_code: refCode,
      status:        'pending', // devient 'active' quand le filleul s'abonne
    })

  if (refError && refError.code !== '23505') { // 23505 = duplicate unique
    return NextResponse.json({ ok: false, error: refError.message }, { status: 500 })
  }

  // Enregistrer le code utilisé sur le filleul
  await admin
    .from('entrepreneurs')
    .update({ referred_by: refCode })
    .eq('id', referred.id)

  // Marquer le clic comme converti
  await admin
    .from('referral_clicks')
    .update({ converted: true })
    .eq('referral_code', refCode)
    .eq('converted', false)
    .order('created_at', { ascending: false })
    .limit(1)

  // Supprimer le cookie de référence (usage unique)
  cookieStore.delete(REFERRAL_COOKIE_NAME)

  // Notifier le référent par email
  await notifyReferrer(referrer.id, referred.id, admin)

  return NextResponse.json({ ok: true })
}

async function notifyReferrer(referrerId: string, referredId: string, admin: ReturnType<typeof createAdminClient>) {
  try {
    const [{ data: referrer }, { data: referred }] = await Promise.all([
      admin.from('entrepreneurs').select('email, business_name').eq('id', referrerId).single(),
      admin.from('entrepreneurs').select('business_name').eq('id', referredId).single(),
    ])

    if (!referrer?.email) return

    const RESEND_API_KEY = process.env.RESEND_API_KEY
    if (!RESEND_API_KEY) return

    await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${RESEND_API_KEY}`,
      },
      body: JSON.stringify({
        from:    'ServAI <noreply@servai.app>',
        to:      [referrer.email],
        subject: '🎉 Nouveau filleul inscrit via votre lien ServAI !',
        html: `
          <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto; padding: 24px;">
            <h2 style="color: #1d4ed8;">Félicitations, ${referrer.business_name} !</h2>
            <p>
              <strong>${referred?.business_name ?? 'Un nouveau client'}</strong> vient de s'inscrire
              sur ServAI grâce à votre lien de parrainage. 🎊
            </p>
            <p>
              Une fois son abonnement activé, vous commencerez à recevoir
              <strong>20 % de sa facturation mensuelle</strong> chaque mois.
            </p>
            <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 24px 0;" />
            <p style="font-size: 14px; color: #6b7280;">
              Suivez vos parrainages et commissions dans votre tableau de bord ServAI →
              <a href="${process.env.NEXT_PUBLIC_APP_URL}/referral" style="color: #1d4ed8;">Voir mes commissions</a>
            </p>
          </div>
        `,
      }),
    })
  } catch {
    // Ne pas faire échouer l'inscription si l'email plante
  }
}
