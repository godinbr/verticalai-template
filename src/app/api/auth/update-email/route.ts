/**
 * POST /api/auth/update-email
 * Change l'adresse courriel de l'utilisateur connecté.
 * - Envoie un courriel de vérification à la nouvelle adresse (via Supabase Auth)
 * - Met à jour entrepreneur_users et entrepreneurs immédiatement
 *   (le vrai changement Auth est confirmé quand l'utilisateur clique le lien)
 */
import { NextRequest, NextResponse } from 'next/server'
import { createClient, createServiceClient } from '@/lib/supabase/server'

export async function POST(req: NextRequest) {
  const { email } = await req.json() as { email: string }

  if (!email?.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: 'Adresse courriel invalide.' }, { status: 400 })
  }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 })

  // 1. Demander le changement d'email à Supabase Auth
  //    → Supabase envoie automatiquement un courriel de vérification à la nouvelle adresse
  const { error: authError } = await supabase.auth.updateUser(
    { email: email.trim() },
    { emailRedirectTo: `${process.env.NEXT_PUBLIC_APP_URL}/settings?email_confirmed=1` }
  )

  if (authError) {
    return NextResponse.json({ error: authError.message }, { status: 400 })
  }

  // 2. Mettre à jour nos tables (afin que l'affichage soit cohérent)
  const serviceClient = await createServiceClient()

  await Promise.all([
    serviceClient
      .from('entrepreneur_users')
      .update({ email: email.trim() })
      .eq('auth_user_id', user.id),
    serviceClient
      .from('entrepreneurs')
      .update({ email: email.trim() })
      .eq('email', user.email!),
  ])

  return NextResponse.json({ ok: true })
}
