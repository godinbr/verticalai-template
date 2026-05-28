'use client'

import { useState } from 'react'
import { CheckCircle, XCircle, ExternalLink, RefreshCw } from 'lucide-react'
import { format } from 'date-fns'
import { fr } from 'date-fns/locale'

interface Props {
  googleConnected: boolean
  googleAccountEmail: string | null
  twilioConnected: boolean
  vapiConnected: boolean
  googleAuthUrl: string
  twilioPhone: string | null
  vapiAssistantId: string | null
  vapiLastSyncedAt: string | null
}

export default function IntegrationsClient({
  googleConnected,
  googleAccountEmail,
  twilioConnected,
  vapiConnected,
  googleAuthUrl,
  twilioPhone,
  vapiAssistantId,
  vapiLastSyncedAt,
}: Props) {
  const [syncingVapi, setSyncingVapi] = useState(false)
  const [vapiSynced, setVapiSynced] = useState(false)
  const [vapiError, setVapiError] = useState<string | null>(null)
  const [vapiConfig, setVapiConfig] = useState<Record<string, unknown> | null>(null)
  const [checkingVapi, setCheckingVapi] = useState(false)
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(vapiLastSyncedAt)

  async function checkVapiConfig() {
    setCheckingVapi(true)
    setVapiConfig(null)
    try {
      const res = await fetch('/api/vapi/assistant')
      const json = await res.json()
      setVapiConfig(json)
    } catch (e) {
      setVapiConfig({ error: String(e) })
    } finally {
      setCheckingVapi(false)
    }
  }

  async function syncVapiAssistant() {
    setSyncingVapi(true)
    setVapiError(null)
    try {
      const res = await fetch('/api/vapi/assistant', { method: 'POST' })
      const json = await res.json()
      if (res.ok) {
        setVapiSynced(true)
        setLastSyncedAt(json.synced_at ?? new Date().toISOString())
        setTimeout(() => setVapiSynced(false), 3000)
      } else {
        setVapiError(json.error ?? `Erreur ${res.status}`)
      }
    } catch (e) {
      setVapiError(String(e))
    } finally {
      setSyncingVapi(false)
    }
  }

  function formatSyncDate(iso: string): string {
    const d = new Date(iso)
    return format(d, "d MMM yyyy 'à' HH:mm", { locale: fr })
  }

  const integrations = [
    {
      id: 'google',
      name: 'Google Calendar',
      description: 'Synchronise les rendez-vous avec votre Google Calendar. Requis pour la prise de RDV.',
      connected: googleConnected,
      detail: googleConnected
        ? (googleAccountEmail ?? 'Calendrier principal connecté')
        : null,
      action: (
        <a
          href={googleAuthUrl}
          className={`inline-flex items-center gap-2 text-sm font-medium px-4 py-2 rounded-lg transition-colors ${
            googleConnected
              ? 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              : 'bg-blue-600 text-white hover:bg-blue-700'
          }`}
        >
          <ExternalLink className="w-3.5 h-3.5" />
          {googleConnected ? 'Reconnecter' : 'Connecter Google'}
        </a>
      ),
    },
    {
      id: 'vapi',
      name: 'Agent vocal IA (Vapi)',
      description: "L'assistant IA qui répond aux appels et prend les rendez-vous. Synchronisez après chaque modification de la FAQ.",
      connected: vapiConnected,
      detail: vapiAssistantId ? `ID : ${vapiAssistantId.slice(0, 8)}...` : null,
      syncedAt: lastSyncedAt,
      action: (
        <button
          onClick={syncVapiAssistant}
          disabled={syncingVapi}
          className="inline-flex items-center gap-2 text-sm font-medium px-4 py-2 rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${syncingVapi ? 'animate-spin' : ''}`} />
          {syncingVapi ? 'Synchronisation...' : vapiSynced ? 'Synchronisé ✓' : vapiConnected ? 'Resynchroniser' : "Créer l'assistant"}
        </button>
      ),
    },
    {
      id: 'twilio',
      name: 'Twilio (SMS & appels)',
      description: 'Numéro de téléphone pour les appels entrants/sortants et les SMS. Configurez votre numéro dans le tableau de bord Twilio.',
      connected: twilioConnected,
      detail: twilioPhone ? `Numéro : ${twilioPhone}` : null,
      syncedAt: null,
      action: (
        <a
          href="https://console.twilio.com"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 text-sm font-medium px-4 py-2 rounded-lg bg-gray-100 text-gray-700 hover:bg-gray-200 transition-colors"
        >
          <ExternalLink className="w-3.5 h-3.5" />
          Console Twilio
        </a>
      ),
    },
  ]

  return (
    <div className="max-w-2xl space-y-4">
      {integrations.map((integration) => (
        <div key={integration.id} className="bg-white rounded-xl border p-5">
          <div className="flex items-start gap-4">
            <div className="shrink-0 mt-0.5">
              {integration.connected ? (
                <CheckCircle className="w-5 h-5 text-green-500" />
              ) : (
                <XCircle className="w-5 h-5 text-gray-300" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1">
                <h3 className="font-medium text-gray-900">{integration.name}</h3>
                <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                  integration.connected ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'
                }`}>
                  {integration.connected ? 'Connecté' : 'Non connecté'}
                </span>
              </div>
              <p className="text-sm text-gray-500">{integration.description}</p>
              {integration.detail && (
                <p className="text-xs text-gray-400 mt-1 font-mono">{integration.detail}</p>
              )}
              {'syncedAt' in integration && integration.syncedAt && (
                <p className="text-xs text-gray-400 mt-1">
                  Dernière synchro : {formatSyncDate(integration.syncedAt)}
                </p>
              )}
            </div>
            <div className="shrink-0">{integration.action}</div>
          </div>
        </div>
      ))}

      {/* Erreur Vapi */}
      {vapiError && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-red-700">
          <strong>Erreur lors de la synchronisation Vapi :</strong> {vapiError}
        </div>
      )}

      {/* Diagnostic Vapi — visible uniquement si l'assistant existe */}
      {vapiAssistantId && (
        <div className="bg-gray-50 border rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-gray-700">Config actuelle dans Vapi</span>
            <button
              onClick={checkVapiConfig}
              disabled={checkingVapi}
              className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg bg-white border text-gray-600 hover:bg-gray-100 disabled:opacity-50 transition-colors"
            >
              <RefreshCw className={`w-3 h-3 ${checkingVapi ? 'animate-spin' : ''}`} />
              {checkingVapi ? 'Vérification...' : 'Vérifier'}
            </button>
          </div>
          {vapiConfig && !vapiConfig.error && (
            <div className="bg-white rounded-lg border p-3 font-mono text-xs space-y-1 text-gray-700">
              <div><span className="text-gray-400">voice: </span>{(vapiConfig.voice as Record<string,string>)?.provider}/{(vapiConfig.voice as Record<string,string>)?.voiceId}</div>
              <div><span className="text-gray-400">transcriber: </span>{(vapiConfig.transcriber as Record<string,string>)?.provider} • {(vapiConfig.transcriber as Record<string,string>)?.model} • lang={((vapiConfig.transcriber as Record<string,string>)?.language) ?? 'non défini'}</div>
              <div><span className="text-gray-400">model: </span>{(vapiConfig.model as Record<string,string>)?.provider}/{(vapiConfig.model as Record<string,string>)?.model}</div>
            </div>
          )}
          {vapiConfig && (vapiConfig.error as string) && (
            <p className="text-xs text-red-600">{vapiConfig.error as string}</p>
          )}
          <p className="text-xs text-gray-500">
            Voix attendue : <code>azure/fr-CA-SylvieNeural</code> — Transcripteur attendu : <code>deepgram nova-2 lang=fr-CA</code>
          </p>
        </div>
      )}

      {/* Guide de configuration */}
      <div className="bg-amber-50 border border-amber-200 rounded-xl p-5">
        <h3 className="font-medium text-amber-900 mb-2">Configuration requise dans .env.local</h3>
        <p className="text-sm text-amber-700 mb-3">
          Ces variables d'environnement doivent être configurées avant d'activer les intégrations :
        </p>
        <div className="bg-amber-100 rounded-lg px-4 py-3 font-mono text-xs text-amber-900 space-y-1">
          <div>VAPI_API_KEY=...</div>
          <div>TWILIO_ACCOUNT_SID=...</div>
          <div>TWILIO_AUTH_TOKEN=...</div>
          <div>TWILIO_PHONE_NUMBER=...</div>
          <div>RESEND_API_KEY=...</div>
          <div>GOOGLE_CLIENT_ID=...</div>
          <div>GOOGLE_CLIENT_SECRET=...</div>
        </div>
      </div>
    </div>
  )
}
