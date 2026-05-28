import { createClient } from '@/lib/supabase/server'
import { getGoogleAuthUrl } from '@/lib/google-calendar/client'
import IntegrationsClient from './integrations-client'

export default async function IntegrationsPage() {
  const supabase = await createClient()

  const { data: entrepreneur } = await supabase
    .from('entrepreneurs')
    .select('id, google_calendar_id, google_account_email, twilio_phone_number, vapi_assistant_id, vapi_last_synced_at')
    .single()

  const googleAuthUrl = entrepreneur
    ? getGoogleAuthUrl(entrepreneur.id)
    : ''

  const twilioPhone = entrepreneur?.twilio_phone_number ?? process.env.TWILIO_PHONE_NUMBER ?? null

  return (
    <div>
      <div className="mb-6">
        <h2 className="font-semibold text-gray-900">Intégrations</h2>
        <p className="text-sm text-gray-500 mt-1">
          Connectez vos outils pour activer toutes les fonctionnalités.
        </p>
      </div>
      <IntegrationsClient
        googleConnected={!!entrepreneur?.google_calendar_id}
        googleAccountEmail={entrepreneur?.google_account_email ?? null}
        twilioConnected={!!twilioPhone}
        vapiConnected={!!entrepreneur?.vapi_assistant_id}
        googleAuthUrl={googleAuthUrl}
        twilioPhone={twilioPhone}
        vapiAssistantId={entrepreneur?.vapi_assistant_id ?? null}
        vapiLastSyncedAt={entrepreneur?.vapi_last_synced_at ?? null}
      />
    </div>
  )
}
