/**
 * POST /api/auth/register-referrer
 * Crée un compte parrain sans abonnement ServAI.
 * - Crée l'entrepreneur avec referrer_only = true, onboarding_completed = true
 * - Crée l'entrepreneur_user (role = owner)
 * - Génère le code de référence via le trigger SQL
 * - Associe le parrain à son propre référent si cookie présent
 */
import { NextRequest, NextResponse } from 'next/server'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { cookies } from 'next/headers'
import { REFERRAL_COOKIE_NAME } from '@/lib/referral'

export async function POST(req: NextRequest) {
  const { firstName, lastName, businessName } = await req.json() as {
    firstName: string
    lastName: string
    businessName: string
  }

  if (!firstName?.trim() || !lastName?.trim() || !businessName?.trim()) {
    return NextResponse.json({ error: 'Tous les champs sont requis.' }, { status: 400 })
  }

  const supabase = await createClient()
  const serviceClient = await createServiceClient()

  // Vérifier que l'utilisateur est connecté
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 })
  }

  // Vérifier qu'un entrepreneur n'existe pas déjà pour cet utilisateur
  const { data: existing } = await supabase.from('entrepreneurs').select('id').single()
  if (existing) {
    return NextResponse.json({ error: 'Compte déjà existant.' }, { status: 409 })
  }

  // Créer l'entrepreneur minimal (le trigger assign_referral_code génère le code automatiquement)
  const { data: entrepreneur, error: entError } = await serviceClient
    .from('entrepreneurs')
    .insert({
      business_name:        businessName.trim(),
      subscription_plan:    'trial',
      onboarding_completed: true,
      referrer_only:        true,
      locale:               'fr',
    })
    .select('id, referral_code')
    .single()

  if (entError || !entrepreneur) {
    return NextResponse.json({ error: entError?.message ?? 'Erreur création compte.' }, { status: 500 })
  }

  // Créer l'entrepreneur_user
  const { error: userError } = await serviceClient
    .from('entrepreneur_users')
    .insert({
      entrepreneur_id: entrepreneur.id,
      auth_user_id:    user.id,
      email:           user.email!,
      first_name:      firstName.trim(),
      last_name:       lastName.trim(),
      role:            'owner',
    })

  if (userError) {
    // Rollback entrepreneur
    await serviceClient.from('entrepreneurs').delete().eq('id', entrepreneur.id)
    return NextResponse.json({ error: userError.message }, { status: 500 })
  }

  // Associer au référent si cookie présent
  const cookieStore = await cookies()
  const refCode = cookieStore.get(REFERRAL_COOKIE_NAME)?.value

  if (refCode) {
    const { data: referrer } = await serviceClient
      .from('entrepreneurs')
      .select('id')
      .eq('referral_code', refCode)
      .single()

    if (referrer && referrer.id !== entrepreneur.id) {
      // Créer le referral (même pour un parrain — il peut être lui-même parrainé)
      await serviceClient.from('referrals').insert({
        referrer_id:   referrer.id,
        referred_id:   entrepreneur.id,
        referral_code: refCode,
        status:        'pending',
      }).single()

      await serviceClient
        .from('entrepreneurs')
        .update({ referred_by: refCode })
        .eq('id', entrepreneur.id)

      // Effacer le cookie
      const response = NextResponse.json({ ok: true })
      response.cookies.delete(REFERRAL_COOKIE_NAME)
      return response
    }
  }

  return NextResponse.json({ ok: true })
}
