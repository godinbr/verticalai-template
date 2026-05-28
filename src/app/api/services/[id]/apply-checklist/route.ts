import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: serviceId } = await params
  const { template_id } = await req.json() as { template_id: string }

  const supabase = await createClient()
  const { data: currentUser } = await supabase
    .from('entrepreneur_users')
    .select('entrepreneur_id')
    .single()

  if (!currentUser) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })

  // Vérifier que le service appartient à cet entrepreneur
  const { data: service } = await supabase
    .from('services')
    .select('id')
    .eq('id', serviceId)
    .eq('entrepreneur_id', currentUser.entrepreneur_id)
    .single()

  if (!service) return NextResponse.json({ error: 'Service introuvable' }, { status: 404 })

  // Supprimer les items existants
  await supabase.from('service_checklist_items').delete().eq('service_id', serviceId)

  // Copier les items du template
  const { data: templateItems } = await supabase
    .from('checklist_template_items')
    .select('id, label, sort_order')
    .eq('template_id', template_id)
    .order('sort_order')

  if (!templateItems?.length) {
    return NextResponse.json({ error: 'Aucun item dans ce template' }, { status: 400 })
  }

  await supabase.from('service_checklist_items').insert(
    templateItems.map((item) => ({
      service_id: serviceId,
      template_item_id: item.id,
      label: item.label,
      sort_order: item.sort_order,
    }))
  )

  return NextResponse.json({ applied: templateItems.length })
}
