import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/server'

interface ImportRow {
  checklist_name: string
  section_label: string
  item_label: string
  sort_order: number
}

export async function POST(req: NextRequest) {
  const { rows } = await req.json() as { rows: ImportRow[] }

  const supabase = await createClient()
  const serviceClient = await createServiceClient()

  const { data: currentUser } = await supabase
    .from('entrepreneur_users')
    .select('entrepreneur_id, role')
    .single()

  if (!currentUser || !['owner', 'admin'].includes(currentUser.role)) {
    return NextResponse.json({ error: 'Non autorisé' }, { status: 403 })
  }

  const entrepreneurId = currentUser.entrepreneur_id

  // Regrouper les rows par checklist_name
  const byChecklist = new Map<string, ImportRow[]>()
  for (const row of rows) {
    if (!byChecklist.has(row.checklist_name)) byChecklist.set(row.checklist_name, [])
    byChecklist.get(row.checklist_name)!.push(row)
  }

  // Récupérer les templates existants pour cet entrepreneur
  const { data: existingTemplates } = await serviceClient
    .from('checklist_templates')
    .select('id, name')
    .eq('entrepreneur_id', entrepreneurId)
    .eq('is_active', true)

  const templateMap = new Map<string, string>() // name → id
  for (const t of existingTemplates ?? []) templateMap.set(t.name, t.id)

  let inserted = 0

  for (const [checklistName, items] of byChecklist.entries()) {
    // Créer le template s'il n'existe pas
    let templateId = templateMap.get(checklistName)
    if (!templateId) {
      const { data: newTemplate } = await serviceClient
        .from('checklist_templates')
        .insert({ entrepreneur_id: entrepreneurId, name: checklistName })
        .select('id')
        .single()
      if (!newTemplate) continue
      templateId = newTemplate.id
      templateMap.set(checklistName, templateId)
    }

    // Récupérer les items existants pour éviter les doublons
    const { data: existingItems } = await serviceClient
      .from('checklist_template_items')
      .select('label')
      .eq('template_id', templateId)

    const existingLabels = new Set((existingItems ?? []).map((i) => i.label.toLowerCase()))

    // Insérer les items manquants
    const toInsert = items
      .filter((row) => !existingLabels.has(row.item_label.toLowerCase()))
      .map((row) => ({
        template_id: templateId,
        label: row.item_label,
        section_label: row.section_label || null,
        sort_order: row.sort_order,
      }))

    if (toInsert.length > 0) {
      const { data } = await serviceClient
        .from('checklist_template_items')
        .insert(toInsert)
        .select('id')
      inserted += data?.length ?? 0
    }
  }

  return NextResponse.json({ inserted })
}
