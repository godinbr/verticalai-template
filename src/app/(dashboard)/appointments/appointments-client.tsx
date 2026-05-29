'use client'

import { useState, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { format, isToday, isTomorrow } from 'date-fns'
import { fr } from 'date-fns/locale'
import { CalendarDays, Phone, Plus, LogIn, X, User, Wrench, Search } from 'lucide-react'

interface MechanicOption {
  id: string
  first_name: string
  last_name: string
  role: string
}

interface ApptRow {
  id: string
  scheduled_at: string
  duration_minutes: number
  status: string
  problem_description: string | null
  created_via: string
  assigned_user_id: string | null
  client_id: string | null
  clients: { id: string; first_name: string; last_name: string; phone: string | null; preferred_channel: string } | null
  service_types: { name_fr: string } | null
  services: { id: string; assigned_user_id: string | null; bay_label: string | null } | null
}

interface GroupedDay {
  dateLabel: string
  dateISO: string
  items: ApptRow[]
}

interface Props {
  grouped: GroupedDay[]
  mechanics: MechanicOption[]
  totalCount: number
}

const CHECKIN_STATUSES = new Set(['scheduled', 'reminded'])
const ACTIVE_STATUSES = new Set(['checked_in', 'in_progress', 'awaiting_approval', 'approved', 'client_notified'])

export default function AppointmentsClient({ grouped, mechanics, totalCount }: Props) {
  const router = useRouter()
  const [search, setSearch] = useState('')
  const [checkinAppt, setCheckinAppt] = useState<ApptRow | null>(null)

  // Filtrage par recherche (nom client, téléphone, type de service)
  const filteredGrouped = useMemo(() => {
    if (!search.trim()) return grouped
    const q = search.toLowerCase().trim()
    return grouped
      .map((group) => ({
        ...group,
        items: group.items.filter((appt) => {
          const clientName = `${appt.clients?.first_name ?? ''} ${appt.clients?.last_name ?? ''}`.toLowerCase()
          const phone = appt.clients?.phone ?? ''
          const service = appt.service_types?.name_fr?.toLowerCase() ?? ''
          const desc = appt.problem_description?.toLowerCase() ?? ''
          return clientName.includes(q) || phone.includes(q) || service.includes(q) || desc.includes(q)
        }),
      }))
      .filter((group) => group.items.length > 0)
  }, [grouped, search])

  const [assignedUserId, setAssignedUserId] = useState('')
  const [bayLabel, setBayLabel] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [checkinError, setCheckinError] = useState<string | null>(null)

  function openCheckin(appt: ApptRow) {
    setCheckinAppt(appt)
    setAssignedUserId(mechanics.length === 1 ? mechanics[0].id : '')
    setBayLabel('')
    setCheckinError(null)
  }

  function closeCheckin() {
    setCheckinAppt(null)
    setSubmitting(false)
    setCheckinError(null)
  }

  async function submitCheckin(e: React.FormEvent) {
    e.preventDefault()
    if (!checkinAppt) return
    setSubmitting(true)
    setCheckinError(null)

    try {
      const res = await fetch(`/api/appointments/${checkinAppt.id}/checkin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          assigned_user_id: assignedUserId || null,
          bay_label: bayLabel || null,
        }),
      })
      const json = await res.json() as { error?: string; service_id?: string }

      if (!res.ok && res.status !== 409) {
        setCheckinError(json.error ?? `Erreur ${res.status}`)
        setSubmitting(false)
        return
      }

      closeCheckin()
      router.refresh()
    } catch (err) {
      setCheckinError(err instanceof Error ? err.message : 'Erreur inattendue')
      setSubmitting(false)
    }
  }

  return (
    <>
      <div className="p-8">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Rendez-vous</h1>
            <p className="text-gray-500 mt-1">{totalCount} à venir</p>
          </div>
          <Link
            href="/appointments/new"
            className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium px-4 py-2.5 rounded-lg transition-colors"
          >
            <Plus className="w-4 h-4" />
            Nouveau RDV
          </Link>
        </div>

        {/* Barre de recherche */}
        <div className="relative mb-6">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Rechercher par nom, téléphone ou type de service…"
            className="w-full pl-10 pr-4 py-2.5 border border-gray-200 rounded-xl text-sm bg-white shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          {search && (
            <button
              onClick={() => setSearch('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {filteredGrouped.length === 0 ? (
          <div className="bg-white rounded-xl border p-12 text-center text-gray-500">
            <CalendarDays className="w-10 h-10 mx-auto mb-3 text-gray-300" />
            <p className="font-medium">{search ? 'Aucun résultat pour cette recherche' : 'Aucun rendez-vous à venir'}</p>
            <p className="text-sm mt-1">{search ? '' : "Les rendez-vous pris via l'agent IA apparaîtront ici"}</p>
          </div>
        ) : (
          <div className="space-y-6">
            {filteredGrouped.map(({ dateLabel, items }) => (
              <div key={dateLabel}>
                <h2 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3">
                  {dateLabel}
                </h2>
                <div className="bg-white rounded-xl border divide-y overflow-hidden">
                  {items.map((appt) => {
                    const client = appt.clients
                    const serviceType = appt.service_types
                    const service = appt.services
                    const canCheckin = CHECKIN_STATUSES.has(appt.status)
                    const isActive = ACTIVE_STATUSES.has(appt.status)

                    // Find mechanic name (from service or appointment's assigned_user_id)
                    const mechanicId = service?.assigned_user_id ?? appt.assigned_user_id
                    const mechanic = mechanicId ? mechanics.find((m) => m.id === mechanicId) : null

                    return (
                      <div key={appt.id} className="flex items-center gap-4 px-6 py-4 hover:bg-gray-50 transition-colors">
                        {/* Heure */}
                        <div className="text-sm font-semibold text-gray-900 w-14 shrink-0">
                          {format(new Date(appt.scheduled_at), 'HH:mm')}
                        </div>

                        {/* Info client + service */}
                        <div className="flex-1 min-w-0">
                          <div className="font-medium text-gray-900">
                            {client?.id ? (
                              <Link
                                href={`/clients/${client.id}`}
                                className="hover:text-blue-600 hover:underline transition-colors"
                              >
                                {client.first_name} {client.last_name}
                              </Link>
                            ) : (
                              <span>{client?.first_name} {client?.last_name}</span>
                            )}
                          </div>
                          <div className="text-sm text-gray-500 truncate mt-0.5">
                            {serviceType?.name_fr ?? appt.problem_description ?? 'Service'}
                            {' · '}{appt.duration_minutes} min
                          </div>
                          {/* Mécanicien + porte */}
                          {(mechanic || service?.bay_label) && (
                            <div className="flex items-center gap-3 mt-1">
                              {mechanic && (
                                <span className="inline-flex items-center gap-1 text-xs text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full">
                                  <User className="w-3 h-3" />
                                  {mechanic.first_name} {mechanic.last_name}
                                </span>
                              )}
                              {service?.bay_label && (
                                <span className="inline-flex items-center gap-1 text-xs text-orange-700 bg-orange-50 px-2 py-0.5 rounded-full">
                                  <Wrench className="w-3 h-3" />
                                  {service.bay_label}
                                </span>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Téléphone */}
                        {client?.phone && (
                          <div className="flex items-center gap-1.5 text-sm text-gray-500 shrink-0">
                            <Phone className="w-3.5 h-3.5" />
                            {client.phone}
                          </div>
                        )}

                        {/* Statut */}
                        <StatusBadge status={appt.status} />

                        {/* Source IA */}
                        {appt.created_via === 'ai_call' && (
                          <span className="text-xs bg-purple-50 text-purple-700 px-2 py-1 rounded-full shrink-0">
                            Agent IA
                          </span>
                        )}

                        {/* Bouton check-in */}
                        {canCheckin && (
                          <button
                            onClick={() => openCheckin(appt)}
                            className="shrink-0 inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg bg-green-600 hover:bg-green-700 text-white transition-colors"
                          >
                            <LogIn className="w-3.5 h-3.5" />
                            Arrivée client
                          </button>
                        )}

                        {/* Lien vers le service si actif */}
                        {isActive && service?.id && (
                          <Link
                            href={`/services/${service.id}`}
                            className="shrink-0 text-xs font-medium text-blue-600 hover:underline"
                          >
                            Voir service
                          </Link>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modal check-in */}
      {checkinAppt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
            <div className="flex items-center justify-between px-6 py-4 border-b">
              <h2 className="font-semibold text-gray-900">Enregistrer l'arrivée du client</h2>
              <button onClick={closeCheckin} className="text-gray-400 hover:text-gray-700 transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={submitCheckin} className="px-6 py-5 space-y-4">
              {/* Résumé RDV */}
              <div className="bg-gray-50 rounded-lg px-4 py-3 text-sm space-y-1">
                <div className="font-medium text-gray-900">
                  {checkinAppt.clients?.first_name} {checkinAppt.clients?.last_name}
                </div>
                <div className="text-gray-500">
                  {checkinAppt.service_types?.name_fr ?? checkinAppt.problem_description ?? 'Service'}
                  {' · '}{format(new Date(checkinAppt.scheduled_at), "HH:mm 'le' d MMM", { locale: fr })}
                </div>
              </div>

              {/* Assignation mécanicien */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Mécanicien assigné
                </label>
                {mechanics.length === 0 ? (
                  <p className="text-sm text-amber-600 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                    Aucun mécanicien enregistré.{' '}
                    <Link href="/settings/team" className="underline font-medium">
                      Ajouter un membre
                    </Link>
                  </p>
                ) : (
                  <select
                    value={assignedUserId}
                    onChange={(e) => setAssignedUserId(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">— Non assigné —</option>
                    {mechanics.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.first_name} {m.last_name}
                        {m.role === 'owner' ? ' (propriétaire)' : ''}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {/* Porte de garage */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Porte / baie <span className="text-gray-400 font-normal">(optionnel)</span>
                </label>
                <input
                  type="text"
                  value={bayLabel}
                  onChange={(e) => setBayLabel(e.target.value)}
                  placeholder="Ex : Porte 1, Baie A, Fosse 3…"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {checkinError && (
                <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {checkinError}
                </p>
              )}

              <div className="flex gap-3 pt-1">
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 bg-green-600 hover:bg-green-700 disabled:opacity-50 text-white font-medium py-2.5 rounded-lg text-sm transition-colors"
                >
                  {submitting ? 'Enregistrement…' : 'Enregistrer l\'arrivée'}
                </button>
                <button
                  type="button"
                  onClick={closeCheckin}
                  className="px-4 py-2.5 text-sm text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors"
                >
                  Annuler
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  )
}

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; className: string }> = {
    scheduled:          { label: 'Planifié',         className: 'bg-blue-100 text-blue-700' },
    reminded:           { label: 'Rappelé',           className: 'bg-cyan-100 text-cyan-700' },
    checked_in:         { label: 'Arrivé',            className: 'bg-green-100 text-green-700' },
    in_progress:        { label: 'En cours',          className: 'bg-orange-100 text-orange-700' },
    awaiting_approval:  { label: 'À approuver',       className: 'bg-yellow-100 text-yellow-700' },
    approved:           { label: 'Approuvé',          className: 'bg-emerald-100 text-emerald-700' },
    client_notified:    { label: 'Client avisé',      className: 'bg-teal-100 text-teal-700' },
    returned:           { label: 'Remis',             className: 'bg-gray-100 text-gray-600' },
    completed:          { label: 'Terminé',           className: 'bg-gray-100 text-gray-600' },
    cancelled:          { label: 'Annulé',            className: 'bg-red-100 text-red-700' },
  }
  const cfg = map[status] ?? { label: status, className: 'bg-gray-100 text-gray-600' }
  return (
    <span className={`shrink-0 text-xs font-medium px-2.5 py-1 rounded-full ${cfg.className}`}>
      {cfg.label}
    </span>
  )
}
