import { createClient } from '@/lib/supabase/server'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, Phone, Mail, MessageSquare, Calendar, Star } from 'lucide-react'
import { format } from 'date-fns'
import { fr } from 'date-fns/locale'
import ClientForm from '../client-form'
import type { Client, Appointment, Survey } from '@/types/database'

export default async function ClientDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()

  const [
    { data: client },
    { data: appointments },
    { data: surveys },
    { data: communications },
  ] = await Promise.all([
    supabase.from('clients').select('*').eq('id', id).single(),
    supabase
      .from('appointments')
      .select('*, service_types(name_fr)')
      .eq('client_id', id)
      .order('scheduled_at', { ascending: false })
      .limit(10),
    supabase
      .from('surveys')
      .select('*')
      .eq('client_id', id)
      .order('created_at', { ascending: false })
      .limit(5),
    supabase
      .from('communications')
      .select('*')
      .eq('client_id', id)
      .order('created_at', { ascending: false })
      .limit(10),
  ])

  if (!client) notFound()

  const avgRating =
    surveys && surveys.length > 0
      ? (surveys.reduce((sum, s) => sum + Number(s.rating ?? 0), 0) / surveys.length).toFixed(1)
      : null

  const CHANNEL_ICONS = { call: Phone, sms: MessageSquare, email: Mail }
  const CHANNEL_LABELS = { call: 'Appel', sms: 'Texto', email: 'Courriel' }
  const PreferredIcon = CHANNEL_ICONS[(client as Client).preferred_channel]

  return (
    <div className="p-8">
      <Link href="/clients" className="inline-flex items-center gap-2 text-gray-500 hover:text-gray-900 text-sm mb-6">
        <ArrowLeft className="w-4 h-4" />
        Retour aux clients
      </Link>

      <div className="flex items-start gap-6 mb-8">
        <div className="w-16 h-16 rounded-full bg-blue-100 flex items-center justify-center text-xl font-bold text-blue-600">
          {(client as Client).first_name[0]}{(client as Client).last_name[0]}
        </div>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            {(client as Client).first_name} {(client as Client).last_name}
          </h1>
          <div className="flex items-center gap-4 mt-2 text-sm text-gray-500">
            {(client as Client).phone && (
              <span className="flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5" />
                {(client as Client).phone}
              </span>
            )}
            {(client as Client).email && (
              <span className="flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5" />
                {(client as Client).email}
              </span>
            )}
            <span className="flex items-center gap-1.5">
              <PreferredIcon className="w-3.5 h-3.5" />
              Préfère : {CHANNEL_LABELS[(client as Client).preferred_channel]}
            </span>
            {avgRating && (
              <span className="flex items-center gap-1">
                <Star className="w-3.5 h-3.5 text-yellow-400 fill-yellow-400" />
                {avgRating} / 5
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-6">
        {/* Formulaire d'édition */}
        <div className="col-span-2 bg-white rounded-xl border p-6">
          <h2 className="font-semibold text-gray-900 mb-5">Informations</h2>
          <ClientForm client={client as Client} />
        </div>

        {/* Historique RDV */}
        <div className="space-y-6">
          <div className="bg-white rounded-xl border p-5">
            <h2 className="font-semibold text-gray-900 mb-4 flex items-center gap-2">
              <Calendar className="w-4 h-4" />
              Rendez-vous ({appointments?.length ?? 0})
            </h2>
            {!appointments?.length ? (
              <p className="text-sm text-gray-400">Aucun rendez-vous</p>
            ) : (
              <div className="space-y-3">
                {appointments.map((appt: Appointment & { service_types: { name_fr: string } | null }) => (
                  <div key={appt.id} className="text-sm">
                    <div className="font-medium text-gray-900">
                      {format(new Date(appt.scheduled_at), 'd MMM yyyy, HH:mm', { locale: fr })}
                    </div>
                    <div className="text-gray-500">
                      {appt.service_types?.name_fr ?? appt.problem_description ?? 'Service'}
                    </div>
                    <StatusPill status={appt.status} />
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Sondages */}
          {(surveys?.length ?? 0) > 0 && (
            <div className="bg-white rounded-xl border p-5">
              <h2 className="font-semibold text-gray-900 mb-4 flex items-center gap-2">
                <Star className="w-4 h-4" />
                Satisfaction
              </h2>
              <div className="space-y-3">
                {surveys?.map((survey: Survey) => (
                  <div key={survey.id} className="text-sm">
                    <div className="flex items-center gap-1 mb-1">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <Star
                          key={star}
                          className={`w-3 h-3 ${
                            star <= Number(survey.rating ?? 0)
                              ? 'text-yellow-400 fill-yellow-400'
                              : 'text-gray-200 fill-gray-200'
                          }`}
                        />
                      ))}
                    </div>
                    {survey.comment && (
                      <p className="text-gray-600 italic">"{survey.comment}"</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Communications récentes */}
          {(communications?.length ?? 0) > 0 && (
            <div className="bg-white rounded-xl border p-5">
              <h2 className="font-semibold text-gray-900 mb-4">Communications</h2>
              <div className="space-y-2">
                {communications?.map((comm) => {
                  const Icon = CHANNEL_ICONS[comm.channel as keyof typeof CHANNEL_ICONS] ?? Phone
                  return (
                    <div key={comm.id} className="flex items-start gap-2 text-sm">
                      <Icon className="w-3.5 h-3.5 text-gray-400 mt-0.5 shrink-0" />
                      <div>
                        <span className="text-gray-500 capitalize">{comm.notification_type ?? comm.direction}</span>
                        {comm.sent_at && (
                          <span className="text-gray-400 ml-2">
                            {format(new Date(comm.sent_at), 'd MMM', { locale: fr })}
                          </span>
                        )}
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

function StatusPill({ status }: { status: string }) {
  const map: Record<string, string> = {
    scheduled: 'bg-blue-100 text-blue-700',
    completed: 'bg-green-100 text-green-700',
    cancelled: 'bg-red-100 text-red-700',
    in_progress: 'bg-orange-100 text-orange-700',
  }
  return (
    <span className={`inline-block mt-1 text-xs px-2 py-0.5 rounded-full font-medium ${map[status] ?? 'bg-gray-100 text-gray-600'}`}>
      {status}
    </span>
  )
}
