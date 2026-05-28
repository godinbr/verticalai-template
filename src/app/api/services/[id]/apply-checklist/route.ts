import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: serviceId } = await params
  const body = await req.json() as { template_id?: string }

  const supabase = await createClient()
  const { data: currentUser } = await supabase
    .from('entrepreneur_users')
    .select('entrepreneur_id')
    .single()

  if (!currentUser) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })

  // Vérifier que le service appartient à cet entrepreneur et récupérer l'appointment
  const { data: service } = await supabase
    .from('services')
    .select('id, appointment_id')
    .eq('id', serviceId)
    .eq('entrepreneur_id', currentUser.entrepreneur_id)
    .single()

  if (!service) return NextResponse.json({ error: 'Service introuvable' }, { status: 404 })

  // Supprimer les items existants
  await supabase.from('service_checklist_items').delete().eq('service_id', serviceId)

  // Construire la liste des templates à appliquer
  type ServiceTypeRef = { name_fr: string; checklist_template_id: string | null }
  let serviceTypeRefs: ServiceTypeRef[] = []

  if (body.template_id) {
    // Mode manuel : un seul template spécifié
    serviceTypeRefs = [{ name_fr: '', checklist_template_id: body.template_id }]
  } else if (service.appointment_id) {
    // Mode auto : tous les types de services du RDV
    const { data: linked } = await supabase
      .from('appointment_service_types')
      .select('sort_order, service_types(name_fr, checklist_template_id)')
      .eq('appointment_id', service.appointment_id)
      .order('sort_order')

    if (linked?.length) {
      serviceTypeRefs = linked.map((row) => ({
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        name_fr: (row.service_types as any)?.name_fr ?? '',
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        checklist_template_id: (row.service_types as any)?.checklist_template_id ?? null,
      }))
    } else {
      // Fallback : service_type_id direct sur l'appointment
      const { data: appt } = await supabase
        .from('appointments')
        .select('service_type_id, service_types(name_fr, checklist_template_id)')
        .eq('id', service.appointment_id)
        .single()
      if (appt?.service_type_id) {
        serviceTypeRefs = [{
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          name_fr: (appt.service_types as any)?.name_fr ?? '',
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          checklist_template_id: (appt.service_types as any)?.checklist_template_id ?? null,
        }]
      }
    }
  }

  const refsWithTemplate = serviceTypeRefs.filter((r) => r.checklist_template_id)
  if (!refsWithTemplate.length) {
    return NextResponse.json({ error: 'Aucun template de checklist lié aux types de services de ce RDV' }, { status: 400 })
  }

  // Copier les items de chaque template avec section_label
  let globalSortOrder = 0
  let totalInserted = 0
  const multiSection = refsWithTemplate.length > 1

  for (const ref of refsWithTemplate) {
    const { data: templateItems } = await supabase
      .from('checklist_template_items')
      .select('id, label, sort_order')
      .eq('template_id', ref.checklist_template_id!)
      .order('sort_order')

    if (templateItems?.length) {
      await supabase.from('service_checklist_items').insert(
        templateItems.map((item) => ({
          service_id: serviceId,
          template_item_id: item.id,
          label: item.label,
          section_label: multiSection ? ref.name_fr : null,
          sort_order: globalSortOrder++,
        }))
      )
      globalSortOrder++ // espace entre sections
      totalInserted += templateItems.length
    }
  }

  return NextResponse.json({ applied: totalInserted, sections: refsWithTemplate.length })
}
