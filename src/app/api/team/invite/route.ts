import { NextRequest, NextResponse } from 'next/server'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'

export async function POST(req: NextRequest) {
  const { email, first_name, last_name, role } = await req.json() as {
    email: string
    first_name: string
    last_name: string
    role: string
  }

  if (!email || !first_name || !last_name || !role) {
    return NextResponse.json({ error: 'Champs manquants' }, { status: 400 })
  }

  // Vérifier que l'appelant est owner de l'entreprise
  const supabase = await createClient()
  const { data: currentUser } = await supabase
    .from('entrepreneur_users')
    .select('entrepreneur_id, role')
    .single()

  if (!currentUser || currentUser.role !== 'owner') {
    return NextResponse.json({ error: 'Non autorisé' }, { status: 403 })
  }

  // Client Admin Supabase pour inviter (auth.admin)
  const adminClient = createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )

  // Envoyer l'invitation par courriel
  const redirectTo = `${process.env.NEXT_PUBLIC_APP_URL}/accept-invite`
  const { data: inviteData, error: inviteError } = await adminClient.auth.admin.inviteUserByEmail(
    email,
    {
      redirectTo,
      data: {
        first_name,
        last_name,
        entrepreneur_id: currentUser.entrepreneur_id,
        role,
      },
    }
  )

  if (inviteError) {
    // Si l'utilisateur existe déjà, on continue et on crée/met à jour l'entrée entrepreneur_users
    const isAlreadyExists = inviteError.message?.toLowerCase().includes('already')
    if (!isAlreadyExists) {
      return NextResponse.json({ error: inviteError.message }, { status: 400 })
    }
  }

  // Créer l'entrée entrepreneur_users (même si l'invite a déjà été envoyée)
  const serviceClient = await createServiceClient()

  // Vérifier si un membre existe déjà pour cet email dans cette entreprise
  const { data: existing } = await serviceClient
    .from('entrepreneur_users')
    .select('id')
    .eq('entrepreneur_id', currentUser.entrepreneur_id)
    .eq('email', email)
    .single()

  if (existing) {
    // Réactiver si désactivé
    await serviceClient
      .from('entrepreneur_users')
      .update({ is_active: true, role, first_name, last_name })
      .eq('id', existing.id)
    const { data: updated } = await serviceClient
      .from('entrepreneur_users')
      .select('*')
      .eq('id', existing.id)
      .single()
    return NextResponse.json({ member: updated })
  }

  // Créer le nouveau membre (auth_user_id sera mis à jour quand l'utilisateur accepte l'invitation)
  const { data: member, error: memberError } = await serviceClient
    .from('entrepreneur_users')
    .insert({
      entrepreneur_id: currentUser.entrepreneur_id,
      auth_user_id: inviteData?.user?.id ?? '00000000-0000-0000-0000-000000000000',
      email,
      first_name,
      last_name,
      role,
      is_active: true,
    })
    .select('*')
    .single()

  if (memberError) {
    return NextResponse.json({ error: memberError.message }, { status: 500 })
  }

  return NextResponse.json({ member })
}
