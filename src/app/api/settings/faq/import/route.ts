import { NextRequest, NextResponse } from 'next/server'
import { createClient, createServiceClient } from '@/lib/supabase/server'

interface ImportRow {
  question_fr: string
  answer_fr: string
  question_en?: string
  answer_en?: string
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

  // Récupérer les questions existantes pour éviter doublons
  const { data: existing } = await serviceClient
    .from('faq_entries')
    .select('question_fr')
    .eq('entrepreneur_id', currentUser.entrepreneur_id)

  const existingQuestions = new Set((existing ?? []).map((e) => e.question_fr.toLowerCase()))

  const toInsert = rows
    .filter((row) => !existingQuestions.has(row.question_fr.toLowerCase()))
    .map((row, i) => ({
      entrepreneur_id: currentUser.entrepreneur_id,
      question_fr: row.question_fr,
      answer_fr: row.answer_fr,
      question_en: row.question_en || null,
      answer_en: row.answer_en || null,
      sort_order: (existing?.length ?? 0) + i,
      is_active: true,
    }))

  if (toInsert.length === 0) {
    return NextResponse.json({ inserted: 0 })
  }

  const { data, error } = await serviceClient
    .from('faq_entries')
    .insert(toInsert)
    .select('id')

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ inserted: data?.length ?? 0 })
}
