import { NextRequest, NextResponse } from 'next/server'
import { createClient, createServiceClient } from '@/lib/supabase/server'

interface ServiceRow {
  code: string
  name_fr: string
  estimated_duration: number
  default_price: number | null
  requires_quote: boolean
  requires_approval: boolean
}

export async function POST(req: NextRequest) {
  const supabase = await createClient()

  const { data: currentUser } = await supabase
    .from('entrepreneur_users')
    .select('entrepreneur_id, role')
    .single()

  if (!currentUser || currentUser.role !== 'owner') {
    return NextResponse.json({ error: 'Non autorisé' }, { status: 403 })
  }

  const { rows } = await req.json() as { rows: ServiceRow[] }

  if (!rows?.length) {
    return NextResponse.json({ error: 'Aucune ligne à importer' }, { status: 400 })
  }

  const serviceClient = await createServiceClient()

  // Récupérer les services existants pour calculer sort_order des nouveaux
  const { data: existing } = await serviceClient
    .from('service_types')
    .select('id, code')
    .eq('entrepreneur_id', currentUser.entrepreneur_id)

  const existingCodes = new Map((existing ?? []).map((s) => [s.code?.toUpperCase(), s.id]))
  let nextSortOrder = (existing ?? []).length

  const toUpsert = rows.map((row) => {
    const code = row.code.trim().toUpperCase()
    const existingId = existingCodes.get(code)
    return {
      ...(existingId ? { id: existingId } : { sort_order: nextSortOrder++ }),
      entrepreneur_id: currentUser.entrepreneur_id,
      code,
      name_fr: row.name_fr.trim(),
      estimated_duration: row.estimated_duration,
      default_price: row.default_price,
      requires_quote: row.requires_quote,
      requires_approval: row.requires_approval,
      is_active: true,
    }
  })

  const { error } = await serviceClient
    .from('service_types')
    .upsert(toUpsert, { onConflict: 'id' })

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json({ imported: toUpsert.length })
}
