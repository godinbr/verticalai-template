import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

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

  // Supprimer les dépendances FK avant le service
  await supabase.from('scheduled_notifications').delete().eq('service_id', id)
  await supabase.from('service_checklist_items').delete().eq('service_id', id)

  const { error } = await supabase
    .from('services')
    .delete()
    .eq('id', id)
    .eq('entrepreneur_id', currentUser.entrepreneur_id)

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json({ ok: true })
}
