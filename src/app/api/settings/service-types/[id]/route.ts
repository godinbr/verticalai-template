import { NextRequest, NextResponse } from 'next/server'
import { createClient, createServiceClient } from '@/lib/supabase/server'

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const supabase = await createClient()

  const { data: currentUser } = await supabase
    .from('entrepreneur_users')
    .select('entrepreneur_id, role')
    .single()

  if (!currentUser || currentUser.role !== 'owner') {
    return NextResponse.json({ error: 'Non autorisé' }, { status: 403 })
  }

  const serviceClient = await createServiceClient()

  // Tenter une vraie suppression d'abord
  const { error } = await serviceClient
    .from('service_types')
    .delete()
    .eq('id', id)
    .eq('entrepreneur_id', currentUser.entrepreneur_id)

  // Si contrainte FK (rendez-vous liés), désactiver plutôt que supprimer
  if (error) {
    if (error.code === '23503') {
      const { error: deactivateErr } = await serviceClient
        .from('service_types')
        .update({ is_active: false })
        .eq('id', id)
        .eq('entrepreneur_id', currentUser.entrepreneur_id)
      if (deactivateErr) return NextResponse.json({ error: deactivateErr.message }, { status: 500 })
      return NextResponse.json({ ok: true, deactivated: true })
    }
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ ok: true })
}
