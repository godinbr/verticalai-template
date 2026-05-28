import { createClient } from '@/lib/supabase/server'
import { notFound } from 'next/navigation'
import { ArrowLeft, CheckCircle2, Circle, User, Clock, Car } from 'lucide-react'
import Link from 'next/link'
import { format } from 'date-fns'
import { fr } from 'date-fns/locale'
import ApprovalPanel from './approval-panel'
import DeleteServiceButton from './delete-button'

export default async function ServiceDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()

  const { data: service } = await supabase
    .from('services')
    .select(`
      *,
      appointments(
        scheduled_at, problem_description, duration_minutes, created_via,
        vehicle_make, vehicle_model, vehicle_version, vehicle_year,
        vehicle_license_plate, vehicle_vin,
        service_types(name_fr, default_price),
        clients(first_name, last_name, phone, email, preferred_channel, preferred_language)
      ),
      service_checklist_items(*),
      entrepreneur_users!assigned_user_id(first_name, last_name)
    `)
    .eq('id', id)
    .single()

  if (!service) notFound()

  const { data: currentUser } = await supabase
    .from('entrepreneur_users')
    .select('role')
    .single()

  const appt = service.appointments as Record<string, unknown>
  const client = appt?.clients as Record<string, string> | null
  const mechanic = service.entrepreneur_users as { first_name: string; last_name: string } | null
  const items = (service.service_checklist_items as Record<string, unknown>[]).sort(
    (a, b) => (a.sort_order as number) - (b.sort_order as number)
  )
  const checked = items.filter((i) => i.is_checked).length

  return (
    <div className="p-8">
      <div className="flex items-center justify-between mb-6">
        <Link href="/services" className="inline-flex items-center gap-2 text-gray-500 hover:text-gray-900 text-sm">
          <ArrowLeft className="w-4 h-4" />
          Retour aux services
        </Link>
        {currentUser?.role === 'owner' && (
          <DeleteServiceButton serviceId={service.id} />
        )}
      </div>

      <div className="grid grid-cols-3 gap-6">
        {/* Info client + checklist */}
        <div className="col-span-2 space-y-5">
          {/* En-tête */}
          <div className="bg-white rounded-xl border p-6">
            <div className="flex items-start justify-between mb-4">
              <div>
                <h1 className="text-xl font-bold text-gray-900 flex items-center gap-2">
                  <User className="w-5 h-5 text-gray-400" />
                  {client ? `${client.first_name} ${client.last_name}` : 'Client inconnu'}
                </h1>
                <p className="text-gray-500 mt-1">
                  {(appt?.problem_description as string) ?? 'Service'}
                </p>
                {(appt?.scheduled_at as string) && (
                  <p className="text-xs text-gray-400 mt-1 flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {format(new Date(appt.scheduled_at as string), "d MMMM yyyy 'à' HH:mm", { locale: fr })}
                  </p>
                )}
                {mechanic && (
                  <p className="text-xs text-gray-400 mt-0.5">
                    Mécanicien : {mechanic.first_name} {mechanic.last_name}
                  </p>
                )}
              </div>

              <div className="text-right">
                <div className="text-4xl font-bold text-blue-600">{service.progress_percent}%</div>
                <div className="text-xs text-gray-400 mt-1">{checked} / {items.length} items</div>
              </div>
            </div>

            <div className="w-full bg-gray-100 rounded-full h-2">
              <div
                className="bg-blue-500 h-2 rounded-full transition-all"
                style={{ width: `${service.progress_percent}%` }}
              />
            </div>
          </div>

          {/* Véhicule */}
          {(appt?.vehicle_make || appt?.vehicle_license_plate) && (
            <div className="bg-white rounded-xl border p-5">
              <h2 className="font-semibold text-gray-900 flex items-center gap-2 mb-3">
                <Car className="w-4 h-4 text-gray-400" />
                Véhicule
              </h2>
              {(() => {
                const vMake = appt.vehicle_make as string | null
                const vModel = appt.vehicle_model as string | null
                const vVersion = appt.vehicle_version as string | null
                const vYear = appt.vehicle_year as number | null
                const vPlate = appt.vehicle_license_plate as string | null
                const vVin = appt.vehicle_vin as string | null
                return (
                  <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm">
                    {(vMake || vModel) && (
                      <div>
                        <span className="text-gray-500 text-xs">Marque / Modèle</span>
                        <p className="font-medium text-gray-900">
                          {[vMake, vModel, vVersion].filter(Boolean).join(' ')}
                        </p>
                      </div>
                    )}
                    {vYear && (
                      <div>
                        <span className="text-gray-500 text-xs">Année</span>
                        <p className="font-medium text-gray-900">{vYear}</p>
                      </div>
                    )}
                    {vPlate && (
                      <div>
                        <span className="text-gray-500 text-xs">Plaque</span>
                        <p className="font-medium font-mono text-gray-900 uppercase">{vPlate}</p>
                      </div>
                    )}
                    {vVin && (
                      <div className="col-span-2">
                        <span className="text-gray-500 text-xs">VIN</span>
                        <p className="font-medium font-mono text-gray-900 text-xs tracking-wider">{vVin}</p>
                      </div>
                    )}
                  </div>
                )
              })()}
            </div>
          )}

          {/* Checklist */}
          {items.length > 0 && (
            <div className="bg-white rounded-xl border">
              <div className="px-6 py-4 border-b">
                <h2 className="font-semibold text-gray-900">Checklist d'inspection</h2>
              </div>
              <div className="divide-y">
                {items.map((item) => (
                  <div key={item.id as string} className="px-6 py-4">
                    <div className="flex items-start gap-3">
                      {item.is_checked ? (
                        <CheckCircle2 className="w-5 h-5 text-green-500 mt-0.5 shrink-0" />
                      ) : (
                        <Circle className="w-5 h-5 text-gray-300 mt-0.5 shrink-0" />
                      )}
                      <div>
                        <span className={`text-sm ${item.is_checked ? 'text-gray-400 line-through' : 'text-gray-900'}`}>
                          {item.label as string}
                        </span>
                        {(item.mechanic_note as string) && (
                          <p className="text-xs text-yellow-700 bg-yellow-50 border border-yellow-200 rounded px-2 py-1 mt-1 italic">
                            "{item.mechanic_note as string}"
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Panneau d'approbation */}
        <div>
          <ApprovalPanel
            service={service}
            client={client}
            isOwner={currentUser?.role === 'owner'}
          />
        </div>
      </div>
    </div>
  )
}
