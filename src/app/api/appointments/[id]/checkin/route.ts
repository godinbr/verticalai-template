import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: appointmentId } = await params

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })

  const { data: currentUser } = await supabase
    .from('entrepreneur_users')
    .select('id, entrepreneur_id, role')
    .eq('auth_user_id', user.id)
    .single()

  if (!currentUser) return NextResponse.json({ error: 'Utilisateur introuvable' }, { status: 404 })

  const body = await req.json() as {
    assigned_user_id?: string | null
    bay_label?: string | null
  }

  // Vérifier que le RDV appartient à cet entrepreneur
  const { data: appt } = await supabase
    .from('appointments')
    .select('id, client_id, service_type_id, entrepreneur_id, status')
    .eq('id', appointmentId)
    .eq('entrepreneur_id', currentUser.entrepreneur_id)
    .single()

  if (!appt) return NextResponse.json({ error: 'Rendez-vous introuvable' }, { status: 404 })

  // Vérifier si un service existe déjà
  const { data: existing } = await supabase
    .from('services')
    .select('id')
    .eq('appointment_id', appointmentId)
    .maybeSingle()

  if (existing) {
    return NextResponse.json({ error: 'Déjà enregistré', service_id: existing.id }, { status: 409 })
  }

  const now = new Date().toISOString()

  // Créer le service
  const { data: service, error: serviceError } = await supabase
    .from('services')
    .insert({
      appointment_id: appointmentId,
      entrepreneur_id: currentUser.entrepreneur_id,
      client_id: appt.client_id,
      assigned_user_id: body.assigned_user_id ?? null,
      bay_label: body.bay_label?.trim() || null,
      status: 'checked_in',
      checked_in_at: now,
      checked_in_by: currentUser.id,
    })
    .select('id')
    .single()

  if (serviceError || !service) {
    return NextResponse.json({ error: serviceError?.message ?? 'Erreur création service' }, { status: 500 })
  }

  // Copier les items de checklist depuis TOUS les types de services du RDV
  // Priorité : table appointment_service_types → fallback sur service_type_id
  const { data: linkedServiceTypes } = await supabase
    .from('appointment_service_types')
    .select('service_type_id, sort_order, service_types(name_fr, checklist_template_id)')
    .eq('appointment_id', appointmentId)
    .order('sort_order')

  // Combiner junction table + service_type_id legacy sans doublons
  const seenIds = new Set<string>()
  const serviceTypeRefs: { name_fr: string; checklist_template_id: string | null }[] = []

  for (const row of linkedServiceTypes ?? []) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const st = row.service_types as any
    if (st && !seenIds.has(row.service_type_id)) {
      seenIds.add(row.service_type_id)
      serviceTypeRefs.push({ name_fr: st.name_fr ?? '', checklist_template_id: st.checklist_template_id ?? null })
    }
  }

  if (appt.service_type_id && !seenIds.has(appt.service_type_id)) {
    const { data: st } = await supabase
      .from('service_types')
      .select('name_fr, checklist_template_id')
      .eq('id', appt.service_type_id)
      .single()
    if (st) serviceTypeRefs.push({ name_fr: st.name_fr, checklist_template_id: st.checklist_template_id })
  }

  // Pour chaque service type avec un template, copier les items (avec section_label)
  let globalSortOrder = 0
  for (const ref of serviceTypeRefs) {
    if (!ref.checklist_template_id) continue

    const { data: templateItems } = await supabase
      .from('checklist_template_items')
      .select('id, label, sort_order')
      .eq('template_id', ref.checklist_template_id)
      .order('sort_order')

    if (templateItems?.length) {
      await supabase.from('service_checklist_items').insert(
        templateItems.map((item) => ({
          service_id: service.id,
          template_item_id: item.id,
          label: item.label,
          section_label: serviceTypeRefs.length > 1 ? ref.name_fr : null,
          sort_order: globalSortOrder++,
        }))
      )
      globalSortOrder++ // espace entre sections
    }
  }

  // Mettre à jour le statut du rendez-vous
  await supabase
    .from('appointments')
    .update({
      status: 'checked_in',
      assigned_user_id: body.assigned_user_id ?? null,
    })
    .eq('id', appointmentId)

  return NextResponse.json({ service_id: service.id })
}
