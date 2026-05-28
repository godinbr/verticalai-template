import { createClient } from '@/lib/supabase/server'
import Link from 'next/link'
import { Wrench, Clock, CheckCircle, AlertCircle } from 'lucide-react'

export default async function ServicesPage() {
  const supabase = await createClient()

  const { data: services } = await supabase
    .from('service_progress')
    .select('*')
    .order('updated_at', { ascending: false })
    .limit(30)

  const awaiting = services?.filter((s) => s.status === 'awaiting_approval') ?? []
  const inProgress = services?.filter((s) => ['checked_in', 'in_progress'].includes(s.status)) ?? []
  const others = services?.filter((s) => !['checked_in', 'in_progress', 'awaiting_approval'].includes(s.status)) ?? []

  return (
    <div className="p-8">
      <h1 className="text-2xl font-bold text-gray-900 mb-8">Services</h1>

      {/* À approuver — priorité haute */}
      {awaiting.length > 0 && (
        <section className="mb-8">
          <div className="flex items-center gap-2 mb-4">
            <AlertCircle className="w-5 h-5 text-yellow-500" />
            <h2 className="font-semibold text-gray-900">À approuver ({awaiting.length})</h2>
          </div>
          <div className="space-y-3">
            {awaiting.map((service) => (
              <ServiceCard key={service.service_id} service={service} highlight />
            ))}
          </div>
        </section>
      )}

      {/* En cours */}
      {inProgress.length > 0 && (
        <section className="mb-8">
          <div className="flex items-center gap-2 mb-4">
            <Wrench className="w-5 h-5 text-orange-500" />
            <h2 className="font-semibold text-gray-900">En cours ({inProgress.length})</h2>
          </div>
          <div className="space-y-3">
            {inProgress.map((service) => (
              <ServiceCard key={service.service_id} service={service} />
            ))}
          </div>
        </section>
      )}

      {/* Récents */}
      {others.length > 0 && (
        <section>
          <div className="flex items-center gap-2 mb-4">
            <Clock className="w-5 h-5 text-gray-400" />
            <h2 className="font-semibold text-gray-900">Récents</h2>
          </div>
          <div className="space-y-3">
            {others.map((service) => (
              <ServiceCard key={service.service_id} service={service} />
            ))}
          </div>
        </section>
      )}

      {!services?.length && (
        <div className="text-center py-16 text-gray-500">
          <CheckCircle className="w-10 h-10 mx-auto mb-3 text-gray-300" />
          <p className="font-medium">Aucun service en cours</p>
        </div>
      )}
    </div>
  )
}

function ServiceCard({ service, highlight = false }: { service: Record<string, unknown>; highlight?: boolean }) {
  return (
    <Link
      href={`/services/${service.service_id}`}
      className={`flex items-center gap-5 p-5 rounded-xl border transition-all hover:shadow-sm ${
        highlight ? 'bg-yellow-50 border-yellow-200' : 'bg-white border-gray-200'
      }`}
    >
      <div className="flex-1 min-w-0">
        <div className="font-medium text-gray-900">{service.client_name as string}</div>
        <div className="text-sm text-gray-500 mt-0.5 truncate">
          {(service.problem_description as string) ?? 'Service'}
        </div>
        {(service.mechanic_name as string) && (
          <div className="text-xs text-gray-400 mt-1">Mécanicien : {service.mechanic_name as string}</div>
        )}
      </div>

      <div className="shrink-0 w-32 text-right">
        <div className="flex items-center justify-end gap-2 mb-1.5">
          <span className="text-sm font-semibold text-gray-900">
            {service.checklist_progress_percent as number}%
          </span>
          <span className="text-xs text-gray-500">
            ({service.completed_items as number}/{service.total_items as number})
          </span>
        </div>
        <div className="w-full bg-gray-100 rounded-full h-1.5">
          <div
            className={`h-1.5 rounded-full transition-all ${highlight ? 'bg-yellow-500' : 'bg-blue-500'}`}
            style={{ width: `${service.checklist_progress_percent as number}%` }}
          />
        </div>
      </div>

      <StatusBadge status={service.status as string} />
    </Link>
  )
}

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; className: string }> = {
    checked_in: { label: 'Arrivé', className: 'bg-blue-100 text-blue-700' },
    in_progress: { label: 'En cours', className: 'bg-orange-100 text-orange-700' },
    awaiting_approval: { label: 'À approuver', className: 'bg-yellow-100 text-yellow-700' },
    approved: { label: 'Approuvé', className: 'bg-green-100 text-green-700' },
    client_notified: { label: 'Client avisé', className: 'bg-cyan-100 text-cyan-700' },
    returned: { label: 'Remis', className: 'bg-gray-100 text-gray-600' },
  }
  const cfg = map[status] ?? { label: status, className: 'bg-gray-100 text-gray-600' }
  return (
    <span className={`shrink-0 text-xs font-medium px-2.5 py-1 rounded-full ${cfg.className}`}>
      {cfg.label}
    </span>
  )
}
