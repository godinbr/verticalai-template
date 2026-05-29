/**
 * POST /api/auth/register-referrer
 * Crée un compte parrain sans abonnement ServAI.
 * Utilise UPSERT pour gérer les deux cas :
 *   - trigger handle_new_user a réussi → UPDATE
 *   - trigger a échoué silencieusement → INSERT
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

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 })
  }

  // Chercher l'entrepreneur créé par le trigger (par email)
  let { data: entrepreneur } = await serviceClient
    .from('entrepreneurs')
    .select('id, referral_code')
    .eq('email', user.email!)
    .single()

  if (entrepreneur) {
    // Cas normal : le trigger a créé l'entrepreneur → on le met à jour
    await serviceClient
      .from('entrepreneurs')
      .update({
        business_name:        businessName.trim(),
        onboarding_completed: true,
        referrer_only:        true,
        locale:               'fr',
      })
      .eq('id', entrepreneur.id)

    await serviceClient
      .from('entrepreneur_users')
      .update({ first_name: firstName.trim(), last_name: lastName.trim() })
      .eq('auth_user_id', user.id)

  } else {
    // Cas de secours : le trigger a échoué → on crée manuellement
    const { data: newEnt, error: insertErr } = await serviceClient
      .from('entrepreneurs')
      .insert({
        business_name:        businessName.trim(),
        email:                user.email!,
        subscription_plan:    'trial',
        onboarding_completed: true,
        referrer_only:        true,
        locale:               'fr',
      })
      .select('id, referral_code')
      .single()

    if (insertErr || !newEnt) {
      return NextResponse.json({ error: insertErr?.message ?? 'Erreur création compte.' }, { status: 500 })
    }

    entrepreneur = newEnt

    // Créer l'entrepreneur_user manuellement aussi
    await serviceClient
      .from('entrepreneur_users')
      .insert({
        entrepreneur_id: entrepreneur.id,
        auth_user_id:    user.id,
        email:           user.email!,
        first_name:      firstName.trim(),
        last_name:       lastName.trim(),
        role:            'owner',
      })
  }

  // Associer au référent si cookie présent
  const cookieStore = await cookies()
  const refCode = cookieStore.get(REFERRAL_COOKIE_NAME)?.value

  if (refCode && entrepreneur) {
    const { data: referrer } = await serviceClient
      .from('entrepreneurs')
      .select('id')
      .eq('referral_code', refCode)
      .single()

    if (referrer && referrer.id !== entrepreneur.id) {
      await serviceClient.from('referrals').insert({
        referrer_id:   referrer.id,
        referred_id:   entrepreneur.id,
        referral_code: refCode,
        status:        'pending',
      })

      await serviceClient
        .from('entrepreneurs')
        .update({ referred_by: refCode })
        .eq('id', entrepreneur.id)

      const response = NextResponse.json({ ok: true })
      response.cookies.delete(REFERRAL_COOKIE_NAME)
      return response
    }
  }

  return NextResponse.json({ ok: true })
}
