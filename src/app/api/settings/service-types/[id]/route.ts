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
  const { error } = await serviceClient
    .from('service_types')
    .delete()
    .eq('id', id)
    .eq('entrepreneur_id', currentUser.entrepreneur_id)

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json({ ok: true })
}
