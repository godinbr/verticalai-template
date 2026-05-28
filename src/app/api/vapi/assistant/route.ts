import { NextResponse } from 'next/server'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { vapi } from '@/lib/vapi/client'
import { buildAssistantPayload } from '@/lib/vapi/assistant-builder'
import type { Entrepreneur, FaqEntry, ServiceType } from '@/types/database'

// POST /api/vapi/assistant — créer ou mettre à jour l'assistant de l'entrepreneur
export async function POST() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const [
    { data: entrepreneur },
    { data: faqEntries },
    { data: serviceTypes },
  ] = await Promise.all([
    supabase.from('entrepreneurs').select('*').single(),
    supabase.from('faq_entries').select('*').eq('is_active', true).order('sort_order'),
    supabase.from('service_types').select('*').eq('is_active', true).order('sort_order'),
  ])

  if (!entrepreneur) return NextResponse.json({ error: 'Entrepreneur not found' }, { status: 404 })

  const payload = buildAssistantPayload({
    entrepreneur: entrepreneur as Entrepreneur,
    faqEntries: (faqEntries ?? []) as FaqEntry[],
    serviceTypes: (serviceTypes ?? []) as ServiceType[],
    language: (entrepreneur.agent_language ?? entrepreneur.locale),
    mode: 'inbound',
  })

  let assistantId = entrepreneur.vapi_assistant_id

  const syncedAt = new Date().toISOString()

  try {
    if (assistantId) {
      const updated = await vapi.updateAssistant(assistantId, payload)
      console.log('[vapi/assistant] Updated assistant:', updated)
    } else {
      const created = await vapi.createAssistant(payload)
      assistantId = created.id
      console.log('[vapi/assistant] Created assistant:', created)
    }
  } catch (err) {
    console.error('[vapi/assistant] Vapi API error:', err)
    return NextResponse.json(
      { error: String(err) },
      { status: 502 }
    )
  }

  // Sauvegarder l'ID et l'horodatage de synchronisation
  const serviceSupabase = await createServiceClient()
  await serviceSupabase
    .from('entrepreneurs')
    .update({ vapi_assistant_id: assistantId, vapi_last_synced_at: syncedAt })
    .eq('id', entrepreneur.id)

  return NextResponse.json({ assistant_id: assistantId, synced_at: syncedAt })
}

// GET /api/vapi/assistant — lire la config actuelle de l'assistant dans Vapi
export async function GET() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data: entrepreneur } = await supabase.from('entrepreneurs').select('vapi_assistant_id').single()
  if (!entrepreneur?.vapi_assistant_id) {
    return NextResponse.json({ error: 'Aucun assistant configuré' }, { status: 404 })
  }

  try {
    const assistant = await vapi.getAssistant(entrepreneur.vapi_assistant_id)
    return NextResponse.json({
      id: assistant.id,
      name: assistant.name,
      voice: assistant.voice,
      transcriber: assistant.transcriber,
      model: { provider: assistant.model?.provider, model: assistant.model?.model },
    })
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 502 })
  }
}

// DELETE /api/vapi/assistant — supprimer l'assistant
export async function DELETE() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data: entrepreneur } = await supabase.from('entrepreneurs').select('id, vapi_assistant_id').single()

  if (entrepreneur?.vapi_assistant_id) {
    await vapi.deleteAssistant(entrepreneur.vapi_assistant_id)

    const serviceSupabase = await createServiceClient()
    await serviceSupabase
      .from('entrepreneurs')
      .update({ vapi_assistant_id: null })
      .eq('id', entrepreneur.id)
  }

  return NextResponse.json({ ok: true })
}
