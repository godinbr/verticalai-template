import twilio from 'twilio'

let _client: twilio.Twilio | null = null

function getTwilioClient() {
  if (!_client) {
    _client = twilio(
      process.env.TWILIO_ACCOUNT_SID,
      process.env.TWILIO_AUTH_TOKEN
    )
  }
  return _client
}

export async function sendSMS(to: string, body: string, from?: string): Promise<string> {
  const client = getTwilioClient()
  const message = await client.messages.create({
    to,
    from: from ?? process.env.TWILIO_PHONE_NUMBER!,
    body,
  })
  return message.sid
}

export async function makeOutboundCall(
  to: string,
  vapiAssistantId: string,
  from?: string
): Promise<string> {
  const client = getTwilioClient()
  const call = await client.calls.create({
    to,
    from: from ?? process.env.TWILIO_PHONE_NUMBER!,
    url: `https://api.vapi.ai/call/phone?assistantId=${vapiAssistantId}`,
  })
  return call.sid
}
