import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { dispatchCommunication } from '@/lib/communications/dispatcher'
import type { Entrepreneur, Client, Appointment, ServiceType, NotificationType } from '@/types/database'

// Cette route est appelée toutes les minutes par un cron job (Vercel Cron ou externe)
// GET /api/notifications/cron
export async function GET(req: NextRequest) {
  // Sécurisation : vérifier le secret cron
  const authHeader = req.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = await createServiceClient()
  const now = new Date()

  // Récupérer toutes les notifications en attente dont l'heure est passée
  const { data: pending, error } = await supabase
    .from('scheduled_notifications')
    .select(`
      *,
      clients(*),
      appointments(
        *,
        service_types(*)
      )
    `)
    .eq('processed', false)
    .lte('scheduled_at', now.toISOString())
    .limit(50)

  if (error) {
    console.error('Cron fetch error:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  const results = await Promise.allSettled(
    (pending ?? []).map((notification) => processNotification(supabase, notification))
  )

  const succeeded = results.filter((r) => r.status === 'fulfilled').length
  const failed = results.filter((r) => r.status === 'rejected').length

  return NextResponse.json({ processed: succeeded, failed, total: pending?.length ?? 0 })
}

async function processNotification(
  supabase: Awaited<ReturnType<typeof createServiceClient>>,
  notification: ScheduledNotificationWithRelations
) {
  try {
    const { clients: client, appointments: appointment } = notification
    if (!client) throw new Error(`Client not found for notification ${notification.id}`)

    // Récupérer l'entrepreneur
    const { data: entrepreneur } = await supabase
      .from('entrepreneurs')
      .select('*')
      .eq('id', notification.entrepreneur_id)
      .single()

    if (!entrepreneur) throw new Error(`Entrepreneur not found: ${notification.entrepreneur_id}`)

    const serviceType = appointment?.service_types ?? undefined

    // Vérifier les modules actifs avant d'envoyer
    const notifType = notification.notification_type as NotificationType

    if (notifType === 'google_review') {
      const { data: mod } = await supabase
        .from('entrepreneur_modules')
        .select('is_active')
        .eq('entrepreneur_id', notification.entrepreneur_id)
        .eq('module_slug', 'google_review')
        .single()

      if (!mod?.is_active || !entrepreneur.google_review_url) {
        await markProcessed(supabase, notification.id)
        return
      }
    }

    // Dispatcher la communication
    const { channel, externalId } = await dispatchCommunication({
      entrepreneur: entrepreneur as Entrepreneur,
      client: client as Client,
      appointment: appointment as Appointment | undefined,
      serviceType: serviceType as ServiceType | undefined,
      notificationType: notifType,
      overrideChannel: notification.channel,
    })

    // Enregistrer dans communications
    const { data: comm } = await supabase.from('communications').insert({
      entrepreneur_id: notification.entrepreneur_id,
      client_id: notification.client_id,
      appointment_id: notification.appointment_id,
      service_id: notification.service_id,
      channel,
      direction: 'outbound',
      status: 'sent',
      notification_type: notifType,
      language: (client as Client).preferred_language,
      external_id: externalId,
      sent_at: new Date().toISOString(),
    }).select('id').single()

    // Marquer comme traité
    await supabase
      .from('scheduled_notifications')
      .update({
        processed: true,
        processed_at: new Date().toISOString(),
        communication_id: comm?.id ?? null,
      })
      .eq('id', notification.id)

    // Si c'est un rappel, mettre à jour l'appointment
    if (notifType === 'reminder' && notification.appointment_id) {
      await supabase
        .from('appointments')
        .update({ reminder_24h_sent: true, status: 'reminded' })
        .eq('id', notification.appointment_id)
        .eq('status', 'scheduled')
    }

    // Si c'est un sondage, créer l'entrée survey
    if (notifType === 'survey' && notification.service_id && notification.client_id) {
      await supabase.from('surveys').upsert({
        entrepreneur_id: notification.entrepreneur_id,
        service_id: notification.service_id,
        client_id: notification.client_id,
        channel,
        sent_at: new Date().toISOString(),
      }, { onConflict: 'service_id' })

      await supabase
        .from('services')
        .update({ status: 'survey_sent' })
        .eq('id', notification.service_id)
    }

    // Si c'est une demande d'avis Google, marquer le client
    if (notifType === 'google_review' && notification.client_id) {
      await supabase
        .from('clients')
        .update({ google_review_sent: true, google_review_at: new Date().toISOString() })
        .eq('id', notification.client_id)

      if (notification.service_id) {
        await supabase
          .from('surveys')
          .update({ google_review_sent: true, google_review_at: new Date().toISOString() })
          .eq('service_id', notification.service_id)
      }
    }
  } catch (err) {
    console.error(`Failed to process notification ${notification.id}:`, err)
    await markProcessed(supabase, notification.id)
    throw err
  }
}

async function markProcessed(
  supabase: Awaited<ReturnType<typeof createServiceClient>>,
  notificationId: string
) {
  await supabase
    .from('scheduled_notifications')
    .update({ processed: true, processed_at: new Date().toISOString() })
    .eq('id', notificationId)
}

interface ScheduledNotificationWithRelations {
  id: string
  entrepreneur_id: string
  client_id: string | null
  appointment_id: string | null
  service_id: string | null
  notification_type: string
  channel: 'call' | 'sms' | 'email'
  scheduled_at: string
  clients: unknown
  appointments: { service_types?: unknown } | null
}
