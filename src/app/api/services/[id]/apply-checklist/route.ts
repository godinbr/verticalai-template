import { NextRequest, NextResponse } from 'next/server'
import { createClient, createServiceClient } from '@/lib/supabase/server'

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: serviceId } = await params
  const body = await req.json() as { template_id?: string }

  // Auth : vérifier l'utilisateur connecté
  const supabase = await createClient()
  const { data: currentUser } = await supabase
    .from('entrepreneur_users')
    .select('entrepreneur_id')
    .single()

  if (!currentUser) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })

  // Utiliser le service client (bypass RLS) pour toutes les opérations DB
  const db = await createServiceClient()

  // Vérifier que le service appartient à cet entrepreneur
  const { data: service } = await db
    .from('services')
    .select('id, appointment_id')
    .eq('id', serviceId)
    .eq('entrepreneur_id', currentUser.entrepreneur_id)
    .single()

  if (!service) return NextResponse.json({ error: 'Service introuvable' }, { status: 404 })

  // Supprimer les items existants
  await db.from('service_checklist_items').delete().eq('service_id', serviceId)

  // Construire la liste des templates à appliquer
  type ServiceTypeRef = { name_fr: string; checklist_template_id: string | null }
  let serviceTypeRefs: ServiceTypeRef[] = []

  if (body.template_id) {
    serviceTypeRefs = [{ name_fr: '', checklist_template_id: body.template_id }]
  } else if (service.appointment_id) {
    const { data: linked } = await db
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
      const { data: appt } = await db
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
    return NextResponse.json({ error: 'Aucun template lié — assigne un type de service à ce RDV dans les paramètres' }, { status: 400 })
  }

  let globalSortOrder = 0
  let totalInserted = 0
  const multiSection = refsWithTemplate.length > 1

  for (const ref of refsWithTemplate) {
    const { data: templateItems } = await db
      .from('checklist_template_items')
      .select('id, label, sort_order')
      .eq('template_id', ref.checklist_template_id!)
      .order('sort_order')

    if (templateItems?.length) {
      const { error: insertError } = await db.from('service_checklist_items').insert(
        templateItems.map((item) => ({
          service_id: serviceId,
          template_item_id: item.id,
          label: item.label,
          section_label: multiSection ? ref.name_fr : null,
          sort_order: globalSortOrder++,
        }))
      )
      if (insertError) {
        return NextResponse.json({ error: insertError.message }, { status: 500 })
      }
      globalSortOrder++
      totalInserted += templateItems.length
    }
  }

  return NextResponse.json({ applied: totalInserted, sections: refsWithTemplate.length })
}
