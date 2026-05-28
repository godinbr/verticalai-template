const VAPI_BASE_URL = 'https://api.vapi.ai'

async function vapiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const res = await fetch(`${VAPI_BASE_URL}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${process.env.VAPI_API_KEY}`,
      'Content-Type': 'application/json',
      ...options.headers,
    },
  })

  if (!res.ok) {
    const body = await res.text()
    throw new Error(`Vapi ${res.status}: ${body}`)
  }

  return res.json()
}

export const vapi = {
  createAssistant: (payload: VapiAssistantPayload) =>
    vapiRequest<{ id: string }>('/assistant', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateAssistant: (assistantId: string, payload: Partial<VapiAssistantPayload>) =>
    vapiRequest<{ id: string }>(`/assistant/${assistantId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  getAssistant: (assistantId: string) =>
    vapiRequest<Record<string, any>>(`/assistant/${assistantId}`),

  deleteAssistant: (assistantId: string) =>
    vapiRequest<void>(`/assistant/${assistantId}`, { method: 'DELETE' }),

  createPhoneNumber: (payload: { assistantId: string; number?: string; areaCode?: string }) =>
    vapiRequest<{ id: string; number: string }>('/phone-number', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listCalls: (assistantId: string) =>
    vapiRequest<VapiCall[]>(`/call?assistantId=${assistantId}`),

  getCall: (callId: string) =>
    vapiRequest<VapiCall>(`/call/${callId}`),

  makeOutboundCall: (payload: VapiOutboundCallPayload) =>
    vapiRequest<{ id: string }>('/call/phone', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
}

// Types Vapi
export interface VapiFunctionTool {
  type: 'function'
  function: {
    name: string
    description: string
    parameters: {
      type: 'object'
      properties: Record<string, { type: string; description: string }>
      required?: string[]
    }
  }
}

export interface VapiTransferCallTool {
  type: 'transferCall'
  destinations: Array<{
    type: 'number'
    number: string
    message?: string
    description?: string
  }>
}

export type VapiTool = VapiFunctionTool | VapiTransferCallTool

export interface VapiAssistantPayload {
  name: string
  model: {
    provider: 'openai'
    model: string
    systemPrompt: string
    temperature?: number
    tools?: VapiTool[]
  }
  voice: {
    provider: 'azure' | 'eleven-labs' | 'playht' | 'openai'
    voiceId: string
    speed?: number
  }
  transcriber?: {
    provider: 'deepgram'
    model?: string
    language?: string
    smartFormat?: boolean   // formate automatiquement les chiffres, dates et numéros de tél.
    endpointing?: number    // ms de silence avant de considérer l'énoncé terminé (défaut ~300ms)
    keywords?: string[]     // boost de reconnaissance pour noms propres (format "mot:facteur")
  }
  firstMessage: string
  firstMessageMode?: 'assistant-speaks-first'
  endCallMessage?: string
  endCallFunctionEnabled?: boolean  // permet à l'IA de raccrocher elle-même
  maxDurationSeconds?: number       // durée maximale de l'appel (sécurité coût)
  forwardingPhoneNumber?: string    // numéro réel vers lequel transférer l'appel
  serverUrl?: string
  serverUrlSecret?: string
  backgroundSound?: string
  hipaaEnabled?: boolean
  metadata?: Record<string, string>
  // Détection de fin de tour — important pour les courtes réponses (prénoms, numéros)
  silenceTimeoutSeconds?: number    // temps de silence avant de considérer le tour terminé
  responseDelaySeconds?: number     // délai avant que l'IA réponde (laisse le client finir)
}

export interface VapiCall {
  id: string
  assistantId: string
  status: string
  type: 'inboundPhoneCall' | 'outboundPhoneCall'
  startedAt?: string
  endedAt?: string
  endedReason?: string
  transcript?: string
  recordingUrl?: string
  customer?: { number: string; name?: string }
  metadata?: Record<string, string>
}

export interface VapiOutboundCallPayload {
  assistantId: string
  customer: {
    number: string
    name?: string
  }
  phoneNumberId?: string
  metadata?: Record<string, string>
}
