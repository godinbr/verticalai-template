import { createClient } from '@/lib/supabase/server'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, Phone, Mail, MessageSquare, Calendar, Star, Wrench, User, CheckSquare, Clock } from 'lucide-react'
import { format, formatDistanceToNow } from 'date-fns'
import { fr } from 'date-fns/locale'
import ClientForm from '../client-form'
import VehiclesPanel from './vehicles-panel'
import type { Client, Survey, Vehicle } from '@/types/database'

export const dynamic = 'force-dynamic'

const STATUS_FR: Record<string, { label: string; color: string }> = {
  scheduled:         { label: 'Planifié',           color: 'bg-blue-100 text-blue-700' },
  reminded:          { label: 'Rappelé',             color: 'bg-blue-100 text-blue-700' },
  checked_in:        { label: 'Arrivé',              color: 'bg-indigo-100 text-indigo-700' },
  in_progress:       { label: 'En cours',            color: 'bg-orange-100 text-orange-700' },
  awaiting_approval: { label: 'Attente approbation', color: 'bg-yellow-100 text-yellow-700' },
  approved:          { label: 'Approuvé',            color: 'bg-teal-100 text-teal-700' },
  client_notified:   { label: 'Client avisé',        color: 'bg-teal-100 text-teal-700' },
  returned:          { label: 'Véhicule remis',      color: 'bg-green-100 text-green-700' },
  survey_sent:       { label: 'Sondage envoyé',      color: 'bg-green-100 text-green-700' },
  completed:         { label: 'Complété',            color: 'bg-green-100 text-green-700' },
  cancelled:         { label: 'Annulé',              color: 'bg-red-100 text-red-700' },
}

export default async function ClientDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()

  const [
    { data: client },
    { data: appointments },
    { data: surveys },
    { data: communications },
    { data: mechanics },
    { data: vehicles },
    { data: entrepreneurData },
  ] = await Promise.all([
    supabase.from('clients').select('*').eq('id', id).single(),
    supabase
      .from('appointments')
      .select(`
        id, scheduled_at, duration_minutes, status, problem_description, created_via,
        assigned_user_id,
        service_types(name_fr, code),
        appointment_service_types(sort_order, service_types(name_fr, code)),
        services(
          id, status, progress_percent, bay_label, work_started_at, work_completed_at,
          mechanic_summary, assigned_user_id,
          service_checklist_items(id, is_checked)
        )
      `)
      .eq('client_id', id)
      .order('scheduled_at', { ascending: false }),
    supabase
      .from('surveys')
      .select('*')
      .eq('client_id', id)
      .order('created_at', { ascending: false }),
    supabase
      .from('communications')
      .select('channel, direction, notification_type, sent_at, status')
      .eq('client_id', id)
      .order('created_at', { ascending: false })
      .limit(20),
    supabase
      .from('entrepreneur_users')
      .select('id, first_name, last_name'),
    supabase
      .from('vehicles')
      .select('*')
      .eq('client_id', id)
      .eq('is_active', true)
      .order('created_at', { ascending: false }),
    supabase
      .from('entrepreneurs')
      .select('id')
      .single(),
  ])

  if (!client) notFound()

  const c = client as Client

  // Statistiques
  const completedAppts = (appointments ?? []).filter((a) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const svc = Array.isArray((a as any).services) ? (a as any).services[0] : (a as any).services
    const effectiveStatus = svc?.status ?? a.status
    return ['completed', 'returned', 'survey_sent', 'awaiting_approval', 'approved', 'client_notified'].includes(effectiveStatus)
  })
  const avgRating =
    surveys && surveys.length > 0
      ? (surveys.reduce((sum, s) => sum + Number(s.rating ?? 0), 0) / surveys.length).toFixed(1)
      : null
  const lastVisit = appointments?.[0]?.scheduled_at ?? null

  const CHANNEL_ICONS = { call: Phone, sms: MessageSquare, email: Mail }
  const CHANNEL_LABELS = { call: 'Appel', sms: 'SMS', email: 'Courriel' }

  return (
    <div className="p-8 max-w-6xl">
      {/* Retour */}
      <Link href="/clients" className="inline-flex items-center gap-2 text-gray-500 hover:text-gray-900 text-sm mb-6">
        <ArrowLeft className="w-4 h-4" />
        Retour aux clients
      </Link>

      {/* En-tête client */}
      <div className="flex items-start justify-between mb-8">
        <div className="flex items-start gap-5">
          <div className="w-16 h-16 rounded-full bg-blue-100 flex items-center justify-center text-xl font-bold text-blue-600 shrink-0">
            {c.first_name[0]}{c.last_name[0]}
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">{c.first_name} {c.last_name}</h1>
            <div className="flex flex-wrap items-center gap-4 mt-2 text-sm text-gray-500">
              {c.phone && (
                <a href={`tel:${c.phone}`} className="flex items-center gap-1.5 hover:text-blue-600">
                  <Phone className="w-3.5 h-3.5" />{c.phone}
                </a>
              )}
              {c.email && (
                <a href={`mailto:${c.email}`} className="flex items-center gap-1.5 hover:text-blue-600">
                  <Mail className="w-3.5 h-3.5" />{c.email}
                </a>
              )}
            </div>
          </div>
        </div>

        {/* Stats rapides */}
        <div className="flex gap-4">
          <StatCard label="Visites" value={completedAppts.length.toString()} />
          <StatCard label="Satisfaction" value={avgRating ? `${avgRating}/5 ★` : '—'} />
          <StatCard
            label="Dernière visite"
            value={lastVisit ? formatDistanceToNow(new Date(lastVisit), { locale: fr, addSuffix: true }) : '—'}
          />
        </div>
      </div>

      <div className="grid grid-cols-3 gap-8">
        {/* Colonne gauche — Timeline des visites */}
        <div className="col-span-2 space-y-4">
          <h2 className="font-semibold text-gray-900 flex items-center gap-2">
            <Calendar className="w-4 h-4" />
            Historique des visites ({appointments?.length ?? 0})
          </h2>

          {!appointments?.length ? (
            <div className="bg-white rounded-xl border p-8 text-center text-gray-400">
              <Calendar className="w-10 h-10 mx-auto mb-3 opacity-30" />
              <p>Aucun rendez-vous pour ce client</p>
            </div>
          ) : (
            <div className="relative">
              {/* Ligne verticale timeline */}
              <div className="absolute left-4 top-2 bottom-2 w-0.5 bg-gray-200" />

              <div className="space-y-4">
                {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                {(appointments as any[]).map((appt) => {
                  // eslint-disable-next-line @typescript-eslint/no-explicit-any
                  const service = Array.isArray(appt.services) ? appt.services[0] : appt.services
                  // Préférer le statut du service (plus précis) au statut du RDV
                  const displayStatus = service?.status ?? appt.status
                  const statusInfo = STATUS_FR[displayStatus] ?? { label: displayStatus, color: 'bg-gray-100 text-gray-600' }

                  // Services demandés (junction table ou fallback)
                  // eslint-disable-next-line @typescript-eslint/no-explicit-any
                  const serviceNames: string[] = appt.appointment_service_types?.length
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    ? appt.appointment_service_types
                        .sort((a: any, b: any) => a.sort_order - b.sort_order)
                        // eslint-disable-next-line @typescript-eslint/no-explicit-any
                        .map((ast: any) => {
                          const st = ast.service_types
                          return st?.code ? `${st.code} — ${st.name_fr}` : (st?.name_fr ?? '')
                        })
                        .filter(Boolean)
                    : appt.service_types?.name_fr
                    ? [appt.service_types.code
                        ? `${appt.service_types.code} — ${appt.service_types.name_fr}`
                        : appt.service_types.name_fr]
                    : []

                  // Checklist
                  const items = service?.service_checklist_items ?? []
                  const checkedItems = items.filter((i: { is_checked: boolean }) => i.is_checked).length

                  // Mécanicien (lookup dans la liste séparée)
                  const mechanicUserId = service?.assigned_user_id ?? appt.assigned_user_id ?? null
                  const mechanic = mechanicUserId
                    ? (mechanics ?? []).find((m: { id: string; first_name: string; last_name: string }) => m.id === mechanicUserId)
                    : null
                  const mechanicName = mechanic
                    ? `${mechanic.first_name} ${mechanic.last_name}`
                    : null

                  // Survey lié
                  const survey = surveys?.find((s: Survey) => {
                    // On associe le survey le plus proche en date du service
                    if (!appt.scheduled_at) return false
                    const diff = Math.abs(new Date(s.created_at).getTime() - new Date(appt.scheduled_at).getTime())
                    return diff < 7 * 24 * 60 * 60 * 1000 // dans les 7 jours
                  })

                  return (
                    <div key={appt.id} className="relative pl-10">
                      {/* Point timeline */}
                      <div className={`absolute left-2.5 top-4 w-3 h-3 rounded-full border-2 border-white ${
                        ['completed', 'returned', 'survey_sent'].includes(displayStatus)
                          ? 'bg-green-500'
                          : displayStatus === 'cancelled'
                          ? 'bg-red-400'
                          : ['in_progress', 'checked_in', 'awaiting_approval', 'approved', 'client_notified'].includes(displayStatus)
                          ? 'bg-orange-400'
                          : 'bg-blue-400'
                      } shadow`} />

                      <div className="bg-white rounded-xl border p-5 hover:shadow-sm transition-shadow">
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex-1 min-w-0">
                            {/* Date */}
                            <div className="flex items-center gap-3 mb-2">
                              <span className="font-semibold text-gray-900 text-sm">
                                {format(new Date(appt.scheduled_at), 'EEEE d MMMM yyyy', { locale: fr })}
                              </span>
                              <span className="text-gray-400 text-xs">
                                {format(new Date(appt.scheduled_at), 'HH:mm')}
                              </span>
                              <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${statusInfo.color}`}>
                                {statusInfo.label}
                              </span>
                            </div>

                            {/* Services */}
                            {serviceNames.length > 0 && (
                              <div className="flex flex-wrap gap-1.5 mb-2">
                                {serviceNames.map((name, i) => (
                                  <span key={i} className="inline-flex items-center gap-1 text-xs bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full">
                                    <Wrench className="w-3 h-3" />
                                    {name}
                                  </span>
                                ))}
                              </div>
                            )}

                            {/* Description */}
                            {appt.problem_description && (
                              <p className="text-sm text-gray-600 mb-2 italic">
                                {appt.problem_description}
                              </p>
                            )}

                            {/* Détails service */}
                            <div className="flex flex-wrap items-center gap-4 text-xs text-gray-500">
                              {mechanicName && (
                                <span className="flex items-center gap-1">
                                  <User className="w-3 h-3" />
                                  {mechanicName}
                                </span>
                              )}
                              {service?.bay_label && (
                                <span className="flex items-center gap-1">
                                  📍 {service.bay_label}
                                </span>
                              )}
                              {items.length > 0 && (
                                <span className="flex items-center gap-1">
                                  <CheckSquare className="w-3 h-3" />
                                  {checkedItems}/{items.length} items
                                </span>
                              )}
                              <span className="flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                {appt.duration_minutes} min
                              </span>
                              <span className="capitalize">
                                {appt.created_via === 'vapi' ? '🤖 Agent IA' : appt.created_via === 'manual' ? '✍️ Manuel' : appt.created_via}
                              </span>
                            </div>

                            {/* Notes mécanicien */}
                            {service?.mechanic_summary && (
                              <div className="mt-3 bg-gray-50 rounded-lg px-3 py-2 text-xs text-gray-600 italic border-l-2 border-gray-300">
                                {service.mechanic_summary}
                              </div>
                            )}
                          </div>

                          {/* Satisfaction */}
                          {survey?.rating && (
                            <div className="shrink-0 flex flex-col items-center">
                              <div className="flex">
                                {[1, 2, 3, 4, 5].map((star) => (
                                  <Star
                                    key={star}
                                    className={`w-3.5 h-3.5 ${
                                      star <= Number(survey.rating)
                                        ? 'text-yellow-400 fill-yellow-400'
                                        : 'text-gray-200 fill-gray-200'
                                    }`}
                                  />
                                ))}
                              </div>
                              <span className="text-xs text-gray-400 mt-0.5">{survey.rating}/5</span>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>

        {/* Colonne droite — Infos + Communications */}
        <div className="space-y-6">
          {/* Formulaire d'édition */}
          <div className="bg-white rounded-xl border p-5">
            <h2 className="font-semibold text-gray-900 mb-4">Informations</h2>
            <ClientForm client={c} />
          </div>

          {/* Véhicules */}
          <VehiclesPanel
            clientId={c.id}
            entrepreneurId={entrepreneurData?.id ?? ''}
            initialVehicles={(vehicles ?? []) as Vehicle[]}
          />

          {/* Communications récentes */}
          {(communications?.length ?? 0) > 0 && (
            <div className="bg-white rounded-xl border p-5">
              <h2 className="font-semibold text-gray-900 mb-4">Communications</h2>
              <div className="space-y-2.5">
                {communications?.map((comm, i) => {
                  const Icon = CHANNEL_ICONS[comm.channel as keyof typeof CHANNEL_ICONS] ?? Phone
                  const notifLabels: Record<string, string> = {
                    reminder: 'Rappel',
                    survey: 'Sondage',
                    approval_request: 'Demande approbation',
                    client_notification: 'Véhicule prêt',
                    google_review: 'Avis Google',
                  }
                  return (
                    <div key={i} className="flex items-start gap-2.5 text-sm">
                      <div className="mt-0.5 w-6 h-6 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
                        <Icon className="w-3 h-3 text-gray-500" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <span className="text-gray-700">
                          {notifLabels[comm.notification_type ?? ''] ?? CHANNEL_LABELS[comm.channel as keyof typeof CHANNEL_LABELS]}
                        </span>
                        {comm.sent_at && (
                          <span className="text-gray-400 text-xs ml-2">
                            {format(new Date(comm.sent_at), 'd MMM yyyy', { locale: fr })}
                          </span>
                        )}
                        <div className={`text-xs mt-0.5 ${comm.status === 'delivered' || comm.status === 'answered' ? 'text-green-600' : comm.status === 'failed' ? 'text-red-500' : 'text-gray-400'}`}>
                          {comm.status === 'delivered' ? '✓ Livré'
                            : comm.status === 'answered' ? '✓ Répondu'
                            : comm.status === 'failed' ? '✗ Échec'
                            : comm.status === 'sent' ? '→ Envoyé'
                            : comm.status}
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-white border rounded-xl px-5 py-3 text-center min-w-[100px]">
      <div className="text-lg font-bold text-gray-900">{value}</div>
      <div className="text-xs text-gray-500 mt-0.5">{label}</div>
    </div>
  )
}
