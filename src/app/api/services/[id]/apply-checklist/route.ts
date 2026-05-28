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
    // Récupérer l'appointment avec son service_type_id legacy
    const { data: appt } = await db
      .from('appointments')
      .select('service_type_id, service_types(name_fr, checklist_template_id)')
      .eq('id', service.appointment_id)
      .single()

    // Récupérer les service types de la junction table
    const { data: linked } = await db
      .from('appointment_service_types')
      .select('service_type_id, sort_order, service_types(name_fr, checklist_template_id)')
      .eq('appointment_id', service.appointment_id)
      .order('sort_order')

    // Combiner les deux sources sans doublons
    const seenIds = new Set<string>()
    const combined: ServiceTypeRef[] = []

    // D'abord les entrées de la junction table (ordre voulu)
    for (const row of linked ?? []) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const st = row.service_types as any
      if (st && !seenIds.has(row.service_type_id)) {
        seenIds.add(row.service_type_id)
        combined.push({ name_fr: st.name_fr ?? '', checklist_template_id: st.checklist_template_id ?? null })
      }
    }

    // Ensuite le service_type_id legacy s'il n'est pas déjà inclus
    if (appt?.service_type_id && !seenIds.has(appt.service_type_id)) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const st = appt.service_types as any
      combined.push({ name_fr: st?.name_fr ?? '', checklist_template_id: st?.checklist_template_id ?? null })
    }

    serviceTypeRefs = combined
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
