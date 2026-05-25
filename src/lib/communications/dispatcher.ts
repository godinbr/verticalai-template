import { sendSMS } from '@/lib/twilio/client'
import { sendEmail } from '@/lib/resend/client'
import { smsTemplates, emailTemplates } from '@/lib/resend/templates'
import { vapi } from '@/lib/vapi/client'
import { buildAssistantPayload } from '@/lib/vapi/assistant-builder'
import type {
  Client, Entrepreneur, Appointment, ServiceType,
  ContactChannel, LanguageCode, NotificationType,
} from '@/types/database'

interface DispatchOptions {
  entrepreneur: Entrepreneur
  client: Client
  appointment?: Appointment
  serviceType?: ServiceType
  notificationType: NotificationType
  overrideChannel?: ContactChannel
  metadata?: Record<string, string>
}

export async function dispatchCommunication(options: DispatchOptions): Promise<{
  channel: ContactChannel
  externalId: string
}> {
  const { entrepreneur, client, appointment, serviceType, notificationType, overrideChannel } = options

  const channel = overrideChannel ?? client.preferred_channel
  const lang = client.preferred_language as LanguageCode
  const clientName = `${client.first_name} ${client.last_name}`

  switch (notificationType) {
    case 'reminder':
      return dispatchReminder({ channel, lang, entrepreneur, client, appointment, serviceType, clientName })

    case 'survey':
      return dispatchSurvey({ channel, lang, entrepreneur, client, clientName })

    case 'google_review':
      return dispatchGoogleReview({ channel, lang, entrepreneur, client, clientName })

    case 'client_notification':
      return dispatchClientNotification({ channel, lang, entrepreneur, client, clientName })

    default:
      throw new Error(`Unknown notification type: ${notificationType}`)
  }
}

async function dispatchReminder(ctx: {
  channel: ContactChannel
  lang: LanguageCode
  entrepreneur: Entrepreneur
  client: Client
  appointment?: Appointment
  serviceType?: ServiceType
  clientName: string
}) {
  const { channel, lang, entrepreneur, client, appointment, serviceType, clientName } = ctx

  if (!appointment) throw new Error('Appointment required for reminder')

  const templateData = {
    clientName,
    businessName: entrepreneur.business_name,
    scheduledAt: new Date(appointment.scheduled_at),
    serviceName: serviceType?.name_fr,
    businessPhone: entrepreneur.phone ?? undefined,
  }

  if (channel === 'sms' && client.phone) {
    const body = smsTemplates.reminder(templateData, lang)
    const sid = await sendSMS(client.phone, body, entrepreneur.twilio_phone_number ?? undefined)
    return { channel: 'sms' as ContactChannel, externalId: sid }
  }

  if (channel === 'email' && client.email) {
    const { subject, html } = emailTemplates.reminder(templateData, lang)
    const id = await sendEmail({ to: client.email, subject, html })
    return { channel: 'email' as ContactChannel, externalId: id }
  }

  if (channel === 'call' && client.phone && entrepreneur.vapi_assistant_id) {
    const result = await vapi.makeOutboundCall({
      assistantId: entrepreneur.vapi_assistant_id,
      customer: { number: client.phone, name: clientName },
    })
    return { channel: 'call' as ContactChannel, externalId: result.id }
  }

  // Fallback SMS
  if (client.phone) {
    const body = smsTemplates.reminder(templateData, lang)
    const sid = await sendSMS(client.phone, body, entrepreneur.twilio_phone_number ?? undefined)
    return { channel: 'sms' as ContactChannel, externalId: sid }
  }

  throw new Error('No valid contact method for reminder')
}

async function dispatchSurvey(ctx: {
  channel: ContactChannel
  lang: LanguageCode
  entrepreneur: Entrepreneur
  client: Client
  clientName: string
}) {
  const { channel, lang, entrepreneur, client, clientName } = ctx

  // Pour les sondages, on préfère l'appel vocal IA ou le SMS
  if ((channel === 'call' || channel === 'sms') && client.phone && entrepreneur.vapi_assistant_id) {
    const result = await vapi.makeOutboundCall({
      assistantId: entrepreneur.vapi_assistant_id,
      customer: { number: client.phone, name: clientName },
      metadata: { mode: 'survey', client_id: client.id },
    })
    return { channel: 'call' as ContactChannel, externalId: result.id }
  }

  // Fallback SMS avec lien vers formulaire
  if (client.phone) {
    const surveyUrl = `${process.env.NEXT_PUBLIC_APP_URL}/survey/${client.id}`
    const body = smsTemplates.survey({ clientName, businessName: entrepreneur.business_name, surveyUrl }, lang)
    const sid = await sendSMS(client.phone, body, entrepreneur.twilio_phone_number ?? undefined)
    return { channel: 'sms' as ContactChannel, externalId: sid }
  }

  if (client.email) {
    const surveyUrl = `${process.env.NEXT_PUBLIC_APP_URL}/survey/${client.id}`
    const id = await sendEmail({
      to: client.email,
      subject: `Comment s'est passée votre visite chez ${entrepreneur.business_name} ?`,
      html: `<p>Bonjour ${clientName},</p><p><a href="${surveyUrl}">Donnez votre avis ici</a></p>`,
    })
    return { channel: 'email' as ContactChannel, externalId: id }
  }

  throw new Error('No valid contact method for survey')
}

async function dispatchGoogleReview(ctx: {
  channel: ContactChannel
  lang: LanguageCode
  entrepreneur: Entrepreneur
  client: Client
  clientName: string
}) {
  const { lang, entrepreneur, client, clientName } = ctx

  const reviewUrl = entrepreneur.google_review_url ?? ''
  if (!reviewUrl) throw new Error('No Google review URL configured')

  const body = smsTemplates.googleReview({
    clientName,
    businessName: entrepreneur.business_name,
    reviewUrl,
  }, lang)

  // Toujours envoyer par SMS pour la demande d'avis (taux de clic supérieur)
  if (client.phone) {
    const sid = await sendSMS(client.phone, body, entrepreneur.twilio_phone_number ?? undefined)
    return { channel: 'sms' as ContactChannel, externalId: sid }
  }

  if (client.email) {
    const id = await sendEmail({
      to: client.email,
      subject: `Laissez-nous un avis Google — ${entrepreneur.business_name}`,
      html: `<p>${body.replace(/\n/g, '<br>')}</p>`,
    })
    return { channel: 'email' as ContactChannel, externalId: id }
  }

  throw new Error('No valid contact method for Google review')
}

async function dispatchClientNotification(ctx: {
  channel: ContactChannel
  lang: LanguageCode
  entrepreneur: Entrepreneur
  client: Client
  clientName: string
}) {
  const { lang, entrepreneur, client, clientName } = ctx

  const body = smsTemplates.vehicleReady({
    clientName,
    businessName: entrepreneur.business_name,
    businessPhone: entrepreneur.phone ?? undefined,
    businessAddress: entrepreneur.address ?? undefined,
  }, lang)

  if (client.phone) {
    const sid = await sendSMS(client.phone, body, entrepreneur.twilio_phone_number ?? undefined)
    return { channel: 'sms' as ContactChannel, externalId: sid }
  }

  if (client.email) {
    const id = await sendEmail({
      to: client.email,
      subject: `Votre service est prêt — ${entrepreneur.business_name}`,
      html: `<p>${body}</p>`,
    })
    return { channel: 'email' as ContactChannel, externalId: id }
  }

  throw new Error('No valid contact method')
}
