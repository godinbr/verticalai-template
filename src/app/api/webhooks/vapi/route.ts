import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'

export async function POST(req: NextRequest) {
  // Vérification du secret webhook
  // Si VAPI_WEBHOOK_SECRET n'est pas configuré, on laisse passer (log d'avertissement)
  const webhookSecret = process.env.VAPI_WEBHOOK_SECRET
  if (webhookSecret) {
    const secret = req.headers.get('x-vapi-secret')
    if (secret !== webhookSecret) {
      console.error('[vapi/webhook] Secret invalide. Reçu:', secret ? '(présent)' : '(absent)')
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
  } else {
    console.warn('[vapi/webhook] VAPI_WEBHOOK_SECRET non configuré — vérification désactivée')
  }

  const body = await req.json()
  const { message } = body

  if (!message) return NextResponse.json({ ok: true })

  const supabase = await createServiceClient()

  switch (message.type) {
    case 'end-of-call-report':
      await handleEndOfCall(supabase, message)
      break

    // Format moderne (assistants avec tools array) — Vapi envoie tool-calls
    case 'tool-calls':
      return await handleToolCalls(supabase, message)

    // Format legacy (assistants sans tools array) — conserver pour compatibilité
    case 'function-call':
      return await handleFunctionCall(supabase, message, req)

    case 'status-update':
      await handleStatusUpdate(supabase, message)
      break

    default:
      console.log('[vapi/webhook] Événement non géré:', message.type)
      break
  }

  return NextResponse.json({ ok: true })
}

async function handleEndOfCall(supabase: Awaited<ReturnType<typeof createServiceClient>>, message: EndOfCallMessage) {
  const { call, transcript, endedReason } = message
  let entrepreneurId = extractEntrepreneurId(call)

  if (!entrepreneurId && call.assistantId) {
    const { data: ent } = await supabase
      .from('entrepreneurs').select('id')
      .eq('vapi_assistant_id', call.assistantId).single()
    entrepreneurId = ent?.id
  }

  console.log(`[vapi/webhook] end-of-call: entrepreneur_id=${entrepreneurId ?? '(MANQUANT)'} call=${call.id}`)
  const callId = call.id

  if (!entrepreneurId) return

  const durationSeconds = call.endedAt && call.startedAt
    ? Math.round((new Date(call.endedAt).getTime() - new Date(call.startedAt).getTime()) / 1000)
    : null

  // Enregistrer la communication
  await supabase.from('communications').insert({
    entrepreneur_id: entrepreneurId,
    channel: 'call',
    direction: 'inbound',
    status: 'answered',
    body: transcript ?? null,
    transcript: transcript ?? null,
    vapi_call_id: callId,
    external_id: callId,
    sent_at: call.startedAt ?? null,
    delivered_at: call.endedAt ?? null,
    duration_seconds: durationSeconds,
  })

  // Filet de sécurité : si le client a fourni son numéro (caller ID disponible)
  // mais que bookAppointment n'a pas été appelé, on sauvegarde quand même le contact
  const callerPhone = call.customer?.number
  if (callerPhone) {
    const { data: existing } = await supabase
      .from('clients')
      .select('id')
      .eq('entrepreneur_id', entrepreneurId)
      .eq('phone', callerPhone)
      .single()

    if (!existing) {
      // Créer un client minimal avec le numéro appelant — sera complété manuellement
      await supabase.from('clients').insert({
        entrepreneur_id: entrepreneurId,
        first_name: 'Appelant',
        last_name: callerPhone,
        phone: callerPhone,
        preferred_channel: 'call',
        preferred_language: 'fr',
        notes: `Appel entrant le ${new Date(call.startedAt ?? Date.now()).toLocaleString('fr-CA')}. Durée : ${durationSeconds ?? '?'}s. Raison fin : ${endedReason ?? 'inconnue'}. À compléter.`,
      })
      console.log(`[vapi/webhook] Client créé depuis caller ID: ${callerPhone}`)
    }
  }
}

async function handleFunctionCall(
  supabase: Awaited<ReturnType<typeof createServiceClient>>,
  message: FunctionCallMessage,
  _req: NextRequest
): Promise<NextResponse> {
  const { functionCall, call } = message
  const entrepreneurId = extractEntrepreneurId(call)

  if (!entrepreneurId) {
    return NextResponse.json({ result: 'Erreur: entrepreneur non identifié' })
  }

  switch (functionCall.name) {
    case 'getAvailableSlots': {
      const slots = await getAvailableSlots(supabase, entrepreneurId, functionCall.parameters)
      return NextResponse.json({ result: JSON.stringify(slots) })
    }

    case 'bookAppointment': {
      const result = await bookAppointment(supabase, entrepreneurId, functionCall.parameters, call)
      return NextResponse.json({ result: JSON.stringify(result) })
    }

    case 'lookupClient': {
      const result = await lookupClient(supabase, entrepreneurId, functionCall.parameters)
      return NextResponse.json({ result: JSON.stringify(result) })
    }

    case 'saveSurveyResponse': {
      await saveSurveyResponse(supabase, entrepreneurId, functionCall.parameters)
      return NextResponse.json({ result: 'Merci pour votre retour.' })
    }

    default:
      return NextResponse.json({ result: 'Fonction inconnue' })
  }
}

// Gestionnaire format moderne Vapi (tool-calls) — utilisé quand l'assistant a des tools déclarés
async function handleToolCalls(
  supabase: Awaited<ReturnType<typeof createServiceClient>>,
  message: ToolCallsMessage
): Promise<NextResponse> {
  const { toolCallList, call } = message
  let entrepreneurId = extractEntrepreneurId(call)

  // Fallback fiable : lookup par assistantId dans notre DB
  // Couvre le cas où Vapi ne transmet pas les metadata de l'assistant dans le webhook
  if (!entrepreneurId && call?.assistantId) {
    const { data: ent } = await supabase
      .from('entrepreneurs')
      .select('id')
      .eq('vapi_assistant_id', call.assistantId)
      .single()
    entrepreneurId = ent?.id
    if (entrepreneurId) {
      console.log(`[vapi/webhook] tool-calls: entrepreneur_id résolu via assistantId (${call.assistantId})`)
    }
  }

  console.log(`[vapi/webhook] tool-calls: entrepreneur_id=${entrepreneurId ?? '(MANQUANT)'} call=${call?.id}`)

  if (!entrepreneurId) {
    console.error('[vapi/webhook] tool-calls: impossible de résoudre entrepreneur_id — call.assistantId:', call?.assistantId)
    return NextResponse.json({
      results: toolCallList.map((tc) => ({
        toolCallId: tc.id,
        result: 'Erreur: entrepreneur non identifié',
      })),
    })
  }

  const results: Array<{ toolCallId: string; result: string }> = []

  for (const toolCall of toolCallList) {
    const name = toolCall.function.name
    const params = typeof toolCall.function.arguments === 'string'
      ? JSON.parse(toolCall.function.arguments)
      : toolCall.function.arguments

    console.log(`[vapi/webhook] tool-calls: ${name}`, JSON.stringify(params))

    let result: unknown
    try {
      switch (name) {
        case 'getAvailableSlots':
          result = await getAvailableSlots(supabase, entrepreneurId, params)
          break
        case 'bookAppointment':
          result = await bookAppointment(supabase, entrepreneurId, params, call)
          break
        case 'lookupClient':
          result = await lookupClient(supabase, entrepreneurId, params)
          break
        case 'saveSurveyResponse':
          await saveSurveyResponse(supabase, entrepreneurId, params)
          result = { success: true, message: 'Réponse enregistrée.' }
          break
        case 'transferCall':
          // Transfert géré nativement par Vapi — on confirme simplement
          result = { success: true }
          break
        default:
          result = { error: `Fonction inconnue: ${name}` }
      }
    } catch (err) {
      console.error(`[vapi/webhook] Erreur dans ${name}:`, err)
      result = { error: 'Erreur interne. Veuillez réessayer.' }
    }

    results.push({ toolCallId: toolCall.id, result: JSON.stringify(result) })
  }

  return NextResponse.json({ results })
}

async function handleStatusUpdate(supabase: Awaited<ReturnType<typeof createServiceClient>>, message: StatusUpdateMessage) {
  const { call, status } = message
  const entrepreneurId = extractEntrepreneurId(call)
  if (!entrepreneurId || status !== 'in-progress') return

  // Marquer l'appel comme en cours dans les communications
  await supabase.from('communications').upsert({
    entrepreneur_id: entrepreneurId,
    channel: 'call',
    direction: 'inbound',
    status: 'answered',
    vapi_call_id: call.id,
    external_id: call.id,
    sent_at: new Date().toISOString(),
  }, { onConflict: 'vapi_call_id' })
}

// ============================================================
// Helpers timezone (sans dépendance externe)
// ============================================================

/** Retourne 'YYYY-MM-DD' dans le fuseau horaire donné */
function localDateStr(date: Date, tz: string): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: tz }).format(date)
}

/** Retourne 0=Dim, 1=Lun, ..., 6=Sam dans le fuseau horaire donné */
function localDayOfWeek(date: Date, tz: string): number {
  const name = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short' }).format(date)
  return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(name)
}

/** Retourne les minutes écoulées depuis minuit dans le fuseau horaire donné */
function localMinutesSinceMidnight(date: Date, tz: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz, hour: 'numeric', minute: '2-digit', hour12: false,
  }).formatToParts(date)
  const h = parseInt(parts.find(p => p.type === 'hour')?.value ?? '0') % 24
  const m = parseInt(parts.find(p => p.type === 'minute')?.value ?? '0')
  return h * 60 + m
}

/** Convertit 'HH:MM' en minutes depuis minuit */
function hhmm(t: string): number {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + m
}

/**
 * Convertit une date locale (YYYY-MM-DD) + heure + minute dans un fuseau horaire → Date UTC.
 * Méthode : estimation initiale en UTC, puis correction par l'écart observé.
 */
function localToUTC(dateStr: string, hour: number, minute: number, tz: string): Date {
  const rough = new Date(`${dateStr}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00.000Z`)
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false,
  }).formatToParts(rough)
  const lh = parseInt(parts.find(p => p.type === 'hour')?.value ?? '0') % 24
  const lm = parseInt(parts.find(p => p.type === 'minute')?.value ?? '0')
  const diffMs = ((hour - lh) * 60 + (minute - lm)) * 60_000
  return new Date(rough.getTime() + diffMs)
}

/**
 * Recale une date dans la fenêtre [fromHour, toHour] heure locale.
 * Si avant fromHour → avance à fromHour:00.
 * Si après toHour  → recule à toHour:00 ce même jour local.
 */
function clampToWindow(date: Date, fromHour: number, toHour: number, tz: string): Date {
  const mins = localMinutesSinceMidnight(date, tz)
  if (mins >= fromHour * 60 && mins <= toHour * 60) return date // déjà dans la fenêtre
  const dateStr = localDateStr(date, tz)
  const targetHour = mins < fromHour * 60 ? fromHour : toHour
  return localToUTC(dateStr, targetHour, 0, tz)
}

// Types
type CapRule = {
  day_of_week: number | null
  specific_date: string | null
  time_from: string
  time_to: string
  max_concurrent: number
  is_closed: boolean
  lunch_from: string | null
  lunch_to: string | null
  lunch_capacity: number | null
}

type CapException = {
  exception_date: string
  time_from: string
  time_to: string
  capacity_override: number
}

// ============================================================
// Fonctions appelées par l'IA
// ============================================================

async function getAvailableSlots(
  supabase: Awaited<ReturnType<typeof createServiceClient>>,
  entrepreneurId: string,
  params: {
    duration_minutes?: number
    days_ahead?: number
    preferred_day_of_week?: number   // 0=dimanche, 1=lundi, 2=mardi, ..., 6=samedi
    preferred_time_of_day?: 'morning' | 'afternoon' | 'evening'  // matin=avant 12h, après-midi=12h-17h, soir=après 17h
  }
) {
  const { duration_minutes = 60, days_ahead = 14, preferred_day_of_week, preferred_time_of_day } = params
  const now = new Date()
  const rangeEnd = new Date(now.getTime() + days_ahead * 24 * 60 * 60 * 1000)

  // Récupérer toutes les données en parallèle
  const [{ data: ent }, { data: rawRules }, { data: rawExc }, { data: rawAppts }] = await Promise.all([
    supabase.from('entrepreneurs').select('timezone').eq('id', entrepreneurId).single(),
    supabase
      .from('capacity_rules')
      .select('day_of_week, specific_date, time_from, time_to, max_concurrent, is_closed, lunch_from, lunch_to, lunch_capacity')
      .eq('entrepreneur_id', entrepreneurId),
    supabase
      .from('capacity_exceptions')
      .select('exception_date, time_from, time_to, capacity_override')
      .eq('entrepreneur_id', entrepreneurId)
      .gte('exception_date', now.toISOString().slice(0, 10))
      .lte('exception_date', rangeEnd.toISOString().slice(0, 10)),
    supabase
      .from('appointments')
      .select('scheduled_at, duration_minutes')
      .eq('entrepreneur_id', entrepreneurId)
      .gte('scheduled_at', now.toISOString())
      .lte('scheduled_at', rangeEnd.toISOString())
      .neq('status', 'cancelled'),
  ])

  const tz = ent?.timezone ?? 'America/Toronto'
  const rules = (rawRules ?? []) as CapRule[]
  const exceptions = (rawExc ?? []) as CapException[]
  const appts = (rawAppts ?? []) as { scheduled_at: string; duration_minutes: number }[]

  // Construire les maps de lookup
  const weekRules = new Map<number, CapRule>()
  const dateRuleMap = new Map<string, CapRule>()
  for (const r of rules) {
    if (r.day_of_week !== null && r.day_of_week !== undefined) {
      weekRules.set(r.day_of_week, r)
    } else if (r.specific_date) {
      dateRuleMap.set(r.specific_date, r)
    }
  }

  const excMap = new Map<string, CapException[]>()
  for (const e of exceptions) {
    if (!excMap.has(e.exception_date)) excMap.set(e.exception_date, [])
    excMap.get(e.exception_date)!.push(e)
  }

  const hasRules = weekRules.size > 0 || dateRuleMap.size > 0

  // Retourne la capacité maximale à un instant donné (0 = fermé/indisponible)
  function capacityAt(date: Date): number {
    if (!hasRules) {
      // Fallback par défaut si aucune règle configurée : lun-ven 8h-17h
      const dow = localDayOfWeek(date, tz)
      const mins = localMinutesSinceMidnight(date, tz)
      return (dow >= 1 && dow <= 5 && mins >= 480 && mins < 1020) ? 1 : 0
    }

    const dateStr = localDateStr(date, tz)
    const dow = localDayOfWeek(date, tz)
    const mins = localMinutesSinceMidnight(date, tz)

    // La règle de date spécifique prend priorité sur la règle hebdomadaire
    const rule = dateRuleMap.get(dateStr) ?? weekRules.get(dow)
    if (!rule || rule.is_closed) return 0

    // Hors des heures d'ouverture
    if (mins < hhmm(rule.time_from) || mins >= hhmm(rule.time_to)) return 0

    // Pause repas
    if (rule.lunch_from && rule.lunch_to) {
      if (mins >= hhmm(rule.lunch_from) && mins < hhmm(rule.lunch_to)) {
        return rule.lunch_capacity ?? 0
      }
    }

    // Exception ponctuelle (mécanicien absent, remplaçant, etc.)
    for (const exc of excMap.get(dateStr) ?? []) {
      if (mins >= hhmm(exc.time_from) && mins < hhmm(exc.time_to)) {
        return exc.capacity_override
      }
    }

    return rule.max_concurrent
  }

  // Compte les RDV existants qui chevauchent [slotStart, slotStart+duration]
  function concurrentAt(slotStart: Date): number {
    const slotEnd = new Date(slotStart.getTime() + duration_minutes * 60 * 1000)
    return appts.filter(a => {
      const s = new Date(a.scheduled_at)
      const e = new Date(s.getTime() + (a.duration_minutes ?? 60) * 60 * 1000)
      return slotStart < e && slotEnd > s
    }).length
  }

  // Filtre heure selon préférence (matin / après-midi / soir)
  function matchesTimePreference(date: Date): boolean {
    if (!preferred_time_of_day) return true
    const mins = localMinutesSinceMidnight(date, tz)
    if (preferred_time_of_day === 'morning')   return mins >= 480 && mins < 720   // 8h-12h
    if (preferred_time_of_day === 'afternoon') return mins >= 720 && mins < 1020  // 12h-17h
    if (preferred_time_of_day === 'evening')   return mins >= 1020                // 17h+
    return true
  }

  // Générer les créneaux (intervalles de 30 min)
  const allSlots: string[] = []
  const preferredSlots: string[] = []
  const cursor = new Date(now)
  cursor.setMinutes(0, 0, 0)
  cursor.setHours(cursor.getHours() + 1)

  while (cursor < rangeEnd && allSlots.length < 20) {
    const cap = capacityAt(cursor)
    if (cap > 0) {
      const capAtEnd = capacityAt(new Date(cursor.getTime() + (duration_minutes - 1) * 60 * 1000))
      if (capAtEnd > 0 && concurrentAt(cursor) < cap) {
        allSlots.push(cursor.toISOString())

        // Créneau correspond à la préférence jour + heure ?
        const matchesDay = preferred_day_of_week === undefined || localDayOfWeek(cursor, tz) === preferred_day_of_week
        if (matchesDay && matchesTimePreference(cursor)) {
          preferredSlots.push(cursor.toISOString())
        }
      }
    }
    cursor.setMinutes(cursor.getMinutes() + 30)
  }

  // Retourner les créneaux préférés s'il y en a, sinon les premiers disponibles
  const result = preferredSlots.length > 0 ? preferredSlots.slice(0, 5) : allSlots.slice(0, 5)

  if (result.length === 0) {
    return {
      slots: [],
      message: 'Aucun créneau disponible dans les 14 prochains jours. Un membre de l\'équipe peut vous rappeler pour trouver un moment.',
    }
  }

  // Formater chaque créneau avec l'heure locale déjà convertie pour éviter toute confusion UTC/local
  // L'agent doit utiliser `label` pour parler au client, et `scheduled_at` pour bookAppointment.
  const labelFormatter = new Intl.DateTimeFormat('fr-CA', {
    timeZone: tz,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })

  const formattedSlots = result.map((iso) => ({
    scheduled_at: iso,               // chaîne ISO UTC — à passer telle quelle à bookAppointment
    label: labelFormatter.format(new Date(iso)), // ex: "mercredi 28 mai à 09 h 00" — heure locale
  }))

  const hadPreference = preferred_day_of_week !== undefined || preferred_time_of_day !== undefined
  const foundPreferred = preferredSlots.length > 0

  return {
    slots: formattedSlots,
    note: hadPreference && !foundPreferred
      ? 'Aucun créneau disponible pour cette préférence. Voici les prochains créneaux disponibles.'
      : undefined,
  }
}

// Détecte le type de ligne via Twilio Lookup v2 — retourne 'mobile' | 'landline' | 'unknown'
async function detectLineType(phone: string): Promise<'mobile' | 'landline' | 'unknown'> {
  const accountSid = process.env.TWILIO_ACCOUNT_SID
  const authToken  = process.env.TWILIO_AUTH_TOKEN
  if (!accountSid || !authToken) return 'unknown'

  try {
    const url = `https://lookups.twilio.com/v2/PhoneNumbers/${encodeURIComponent(phone)}?Fields=line_type_intelligence`
    const res = await fetch(url, {
      headers: {
        Authorization: `Basic ${Buffer.from(`${accountSid}:${authToken}`).toString('base64')}`,
      },
    })
    if (!res.ok) return 'unknown'
    const data = await res.json()
    const type: string = data?.line_type_intelligence?.type ?? 'unknown'
    return type === 'mobile' ? 'mobile' : type === 'unknown' ? 'unknown' : 'landline'
  } catch {
    return 'unknown'
  }
}

async function bookAppointment(
  supabase: Awaited<ReturnType<typeof createServiceClient>>,
  entrepreneurId: string,
  params: {
    client_name: string
    client_phone: string
    scheduled_at: string
    problem_description?: string
    duration_minutes?: number
    service_type_id?: string
    vehicle_id?: string
    vehicle_make?: string
    vehicle_model?: string
    vehicle_version?: string
    vehicle_year?: number
    vehicle_license_plate?: string
    vehicle_vin?: string
  },
  call: { id: string }
) {
  const {
    client_name, client_phone, scheduled_at, problem_description,
    duration_minutes = 60, service_type_id,
    vehicle_id: incomingVehicleId,
    vehicle_make: inMake, vehicle_model: inModel, vehicle_version: inVersion,
    vehicle_year: inYear, vehicle_license_plate: inPlate, vehicle_vin: inVin,
  } = params

  // Résoudre les champs véhicule selon la source (id existant vs nouveaux champs)
  let vehicle_make = inMake, vehicle_model = inModel, vehicle_version = inVersion
  let vehicle_year = inYear, vehicle_license_plate = inPlate, vehicle_vin = inVin

  // Détecter type de ligne : mobile → SMS, filaire → appel
  const lineType = await detectLineType(client_phone)
  const preferredChannel: 'sms' | 'call' = lineType === 'mobile' ? 'sms' : 'call'
  console.log(`[vapi/webhook] bookAppointment: lineType=${lineType} → channel=${preferredChannel}`)

  // Trouver ou créer le client
  const nameParts = client_name.trim().split(' ')
  const firstName = nameParts[0] ?? 'Client'
  const lastName = nameParts.slice(1).join(' ') || '—'

  let clientId: string

  const { data: existingClient } = await supabase
    .from('clients')
    .select('id, first_name, last_name')
    .eq('entrepreneur_id', entrepreneurId)
    .eq('phone', client_phone)
    .order('created_at', { ascending: false })
    .limit(1)
    .single()

  // Vérifier si le nom correspond au client existant
  const existingFullName = existingClient
    ? `${existingClient.first_name} ${existingClient.last_name}`.toLowerCase().trim()
    : null
  const callerFullName = `${firstName} ${lastName}`.toLowerCase().trim()
  const nameMatches = existingFullName && (
    existingFullName === callerFullName ||
    existingFullName.includes(firstName.toLowerCase()) ||
    callerFullName.includes(existingClient?.first_name?.toLowerCase() ?? '')
  )

  if (existingClient && nameMatches) {
    clientId = existingClient.id
    // Mettre à jour le canal préféré si détecté avec certitude
    if (lineType !== 'unknown') {
      await supabase.from('clients')
        .update({ preferred_channel: preferredChannel })
        .eq('id', clientId)
    }
  } else if (existingClient && !nameMatches) {
    // Même numéro, nom différent → nouvelle personne (ex: couple partageant un numéro)
    const { data: newClient, error } = await supabase
      .from('clients')
      .insert({
        entrepreneur_id: entrepreneurId,
        first_name: firstName,
        last_name: lastName,
        phone: client_phone,
        preferred_channel: preferredChannel,
        preferred_language: 'fr',
        notes: `Partage le numéro ${client_phone} avec un autre client.`,
      })
      .select('id')
      .single()
    if (error || !newClient) return { success: false, message: 'Erreur lors de la création du client.' }
    clientId = newClient.id
  } else {
    const { data: newClient, error } = await supabase
      .from('clients')
      .insert({
        entrepreneur_id: entrepreneurId,
        first_name: firstName,
        last_name: lastName,
        phone: client_phone,
        preferred_channel: preferredChannel,
        preferred_language: 'fr',
      })
      .select('id')
      .single()

    if (error || !newClient) {
      return { success: false, message: 'Erreur lors de la création du client.' }
    }
    clientId = newClient.id
  }

  // ── Gestion du véhicule ────────────────────────────────────────────────────
  let resolvedVehicleId: string | null = null

  if (incomingVehicleId) {
    // Véhicule existant sélectionné par le client — copier les champs en snapshot
    resolvedVehicleId = incomingVehicleId
    const { data: veh } = await supabase
      .from('vehicles').select('make,model,version,year,license_plate,vin')
      .eq('id', incomingVehicleId).single()
    if (veh) {
      vehicle_make = veh.make
      vehicle_model = veh.model
      vehicle_version = veh.version
      vehicle_year = veh.year
      vehicle_license_plate = veh.license_plate
      vehicle_vin = veh.vin
    }
  } else if (vehicle_make) {
    // Nouveau véhicule mentionné — chercher par plaque ou créer
    let existingId: string | null = null
    if (vehicle_license_plate) {
      const { data: byPlate } = await supabase.from('vehicles').select('id')
        .eq('client_id', clientId)
        .eq('license_plate', vehicle_license_plate.toUpperCase())
        .maybeSingle()
      if (byPlate) existingId = byPlate.id
    }

    if (existingId) {
      resolvedVehicleId = existingId
      await supabase.from('vehicles').update({
        make: vehicle_make,
        model: vehicle_model ?? null,
        version: vehicle_version ?? null,
        year: vehicle_year ?? null,
        vin: vehicle_vin ?? null,
      }).eq('id', existingId)
    } else {
      const { data: newVeh } = await supabase.from('vehicles').insert({
        entrepreneur_id: entrepreneurId,
        client_id: clientId,
        make: vehicle_make,
        model: vehicle_model ?? null,
        version: vehicle_version ?? null,
        year: vehicle_year ?? null,
        license_plate: vehicle_license_plate ? vehicle_license_plate.toUpperCase() : null,
        vin: vehicle_vin ?? null,
      }).select('id').single()
      if (newVeh) resolvedVehicleId = newVeh.id
    }
  }
  // ──────────────────────────────────────────────────────────────────────────

  // Créer le rendez-vous
  const { data: appointment, error: apptError } = await supabase
    .from('appointments')
    .insert({
      entrepreneur_id: entrepreneurId,
      client_id: clientId,
      service_type_id: service_type_id ?? null,
      scheduled_at,
      duration_minutes,
      problem_description: problem_description ?? null,
      created_via: 'ai_call',
      vapi_call_id: call.id,
      status: 'scheduled',
      vehicle_id: resolvedVehicleId,
      vehicle_make: vehicle_make ?? null,
      vehicle_model: vehicle_model ?? null,
      vehicle_version: vehicle_version ?? null,
      vehicle_year: vehicle_year ?? null,
      vehicle_license_plate: vehicle_license_plate ?? null,
      vehicle_vin: vehicle_vin ?? null,
    })
    .select('id')
    .single()

  if (apptError || !appointment) {
    return { success: false, message: 'Erreur lors de la création du rendez-vous.' }
  }

  // Planifier le rappel 24h avant, entre 9h et 18h heure locale
  const now = new Date()
  const { data: entData } = await supabase
    .from('entrepreneurs').select('timezone').eq('id', entrepreneurId).single()
  const tz = entData?.timezone ?? 'America/Toronto'

  const rawReminderAt = new Date(new Date(scheduled_at).getTime() - 24 * 60 * 60 * 1000)
  let reminderScheduled = false

  if (rawReminderAt > now) {
    // Recaler dans la fenêtre 9h–18h locale
    const reminderAt = clampToWindow(rawReminderAt, 9, 18, tz)

    if (reminderAt > now) {
      await supabase.from('scheduled_notifications').insert({
        entrepreneur_id: entrepreneurId,
        client_id: clientId,
        appointment_id: appointment.id,
        notification_type: 'reminder',
        scheduled_at: reminderAt.toISOString(),
        channel: preferredChannel,
        payload: { appointment_id: appointment.id },
      })
      reminderScheduled = true
      console.log(`[vapi/webhook] Rappel planifié: ${reminderAt.toISOString()} (${tz}) via ${preferredChannel}`)
    }
  }

  return {
    success: true,
    appointment_id: appointment.id,
    preferred_channel: preferredChannel,
    reminder_scheduled: reminderScheduled,
    message: `Rendez-vous confirmé pour le ${new Date(scheduled_at).toLocaleString('fr-CA')}.`,
  }
}

async function lookupClient(
  supabase: Awaited<ReturnType<typeof createServiceClient>>,
  entrepreneurId: string,
  params: { phone: string }
) {
  const { data: client } = await supabase
    .from('clients')
    .select('id, first_name, last_name, preferred_language, notes')
    .eq('entrepreneur_id', entrepreneurId)
    .eq('phone', params.phone)
    .single()

  if (!client) return { found: false }

  // Récupérer les véhicules actifs du client
  const { data: vehicles } = await supabase
    .from('vehicles')
    .select('id, make, model, version, year, license_plate')
    .eq('client_id', client.id)
    .eq('is_active', true)
    .order('created_at', { ascending: false })

  return {
    found: true,
    client_id: client.id,
    name: `${client.first_name} ${client.last_name}`,
    preferred_language: client.preferred_language,
    notes: client.notes,
    vehicles: (vehicles ?? []).map((v) => ({
      vehicle_id: v.id,
      label: [v.make, v.model, v.version, v.year ? `(${v.year})` : null]
        .filter(Boolean).join(' '),
      license_plate: v.license_plate ?? null,
    })),
  }
}

async function saveSurveyResponse(
  supabase: Awaited<ReturnType<typeof createServiceClient>>,
  entrepreneurId: string,
  params: { service_id?: string; client_id?: string; rating: string; comment?: string; wants_callback?: boolean }
) {
  const { service_id, client_id, rating, comment, wants_callback = false } = params
  if (!service_id && !client_id) return

  await supabase.from('surveys').upsert({
    entrepreneur_id: entrepreneurId,
    service_id: service_id!,
    client_id: client_id!,
    channel: 'call',
    responded_at: new Date().toISOString(),
    rating: rating as '1' | '2' | '3' | '4' | '5',
    comment: comment ?? null,
    wants_callback,
  }, { onConflict: 'service_id' })

  // Si satisfait (note >= 4), planifier demande d'avis Google par SMS
  if (Number(rating) >= 4 && client_id) {
    const { data: client } = await supabase
      .from('clients')
      .select('preferred_channel')
      .eq('id', client_id)
      .single()

    await supabase.from('scheduled_notifications').insert({
      entrepreneur_id: entrepreneurId,
      client_id,
      service_id: service_id ?? null,
      notification_type: 'google_review',
      scheduled_at: new Date().toISOString(),
      channel: client?.preferred_channel ?? 'sms',
    })
  }
}

// Types des messages Vapi

// Structure commune d'un call dans les webhooks Vapi
interface VapiCall {
  id: string
  assistantId?: string                               // ID de l'assistant — fiable pour tous les types d'appels
  customer?: { number: string; name?: string }
  startedAt?: string
  endedAt?: string
  metadata?: Record<string, string>                  // metadata call-specific (souvent vide pour inbound)
  assistant?: { metadata?: Record<string, string> }  // metadata de l'assistant (pas toujours présent)
}

// Résout l'entrepreneur_id depuis toutes les sources possibles du payload Vapi.
// 1. call.metadata.entrepreneur_id  (metadata call-specific — outbound ou override)
// 2. call.assistant.metadata.entrepreneur_id  (metadata copiées depuis l'assistant, selon version Vapi)
// Retourne undefined si aucune source ne contient la valeur → déclenche le fallback DB par assistantId.
function extractEntrepreneurId(call: VapiCall): string | undefined {
  return call?.metadata?.entrepreneur_id
    ?? call?.assistant?.metadata?.entrepreneur_id
}

interface EndOfCallMessage {
  type: 'end-of-call-report'
  call: VapiCall
  transcript?: string
  endedReason?: string
}

interface FunctionCallMessage {
  type: 'function-call'
  call: VapiCall
  functionCall: {
    name: string
    parameters: Record<string, unknown>
  }
}

interface StatusUpdateMessage {
  type: 'status-update'
  status: string
  call: VapiCall
}

// Format moderne Vapi — utilisé quand l'assistant a des tools déclarés dans model.tools
interface ToolCallsMessage {
  type: 'tool-calls'
  call: VapiCall
  toolCallList: Array<{
    id: string
    type: 'function'
    function: {
      name: string
      arguments: string | Record<string, unknown>
    }
  }>
}
