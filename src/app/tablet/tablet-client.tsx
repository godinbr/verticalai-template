'use client'

import { useState, useOptimistic, useTransition } from 'react'
import { CheckCircle2, Circle, ChevronDown, ChevronUp, Clock, User, AlertCircle } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { format } from 'date-fns'
import { fr } from 'date-fns/locale'
import type { UserRole } from '@/types/database'

interface ChecklistItem {
  id: string
  label: string
  is_checked: boolean
  mechanic_note: string | null
  sort_order: number
}

interface Service {
  id: string
  status: string
  progress_percent: number
  appointments: {
    scheduled_at: string
    problem_description: string | null
    duration_minutes: number
    clients: { first_name: string; last_name: string; phone: string | null } | null
  } | null
  service_checklist_items: ChecklistItem[]
}

interface Props {
  services: Service[]
  currentUserId: string
  userRole: UserRole
}

export default function TabletClient({ services: initialServices, currentUserId, userRole }: Props) {
  const [services, setServices] = useState(initialServices)
  const [activeServiceId, setActiveServiceId] = useState<string | null>(
    initialServices[0]?.id ?? null
  )
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null)
  const [noteText, setNoteText] = useState('')
  const [saving, setSaving] = useState(false)
  const [, startTransition] = useTransition()

  const activeService = services.find((s) => s.id === activeServiceId)

  async function toggleItem(serviceId: string, itemId: string, currentChecked: boolean) {
    const supabase = createClient()

    // Optimistic update
    setServices((prev) =>
      prev.map((s) =>
        s.id !== serviceId ? s : {
          ...s,
          service_checklist_items: s.service_checklist_items.map((item) =>
            item.id !== itemId ? item : { ...item, is_checked: !currentChecked }
          ),
        }
      )
    )

    await supabase
      .from('service_checklist_items')
      .update({
        is_checked: !currentChecked,
        checked_at: !currentChecked ? new Date().toISOString() : null,
        checked_by: !currentChecked ? currentUserId : null,
      })
      .eq('id', itemId)

    // Recalculer la progression
    await updateProgress(supabase, serviceId)
  }

  async function saveNote(serviceId: string, itemId: string) {
    const supabase = createClient()

    setServices((prev) =>
      prev.map((s) =>
        s.id !== serviceId ? s : {
          ...s,
          service_checklist_items: s.service_checklist_items.map((item) =>
            item.id !== itemId ? item : { ...item, mechanic_note: noteText }
          ),
        }
      )
    )

    await supabase
      .from('service_checklist_items')
      .update({ mechanic_note: noteText || null })
      .eq('id', itemId)

    setEditingNoteId(null)
    setNoteText('')
  }

  async function updateProgress(supabase: ReturnType<typeof createClient>, serviceId: string) {
    const service = services.find((s) => s.id === serviceId)
    if (!service) return

    const total = service.service_checklist_items.length
    const checked = service.service_checklist_items.filter((i) => i.is_checked).length
    const percent = total === 0 ? 0 : Math.round((checked / total) * 100)

    await supabase
      .from('services')
      .update({ progress_percent: percent, status: 'in_progress' })
      .eq('id', serviceId)

    setServices((prev) =>
      prev.map((s) => s.id !== serviceId ? s : { ...s, progress_percent: percent, status: 'in_progress' })
    )
  }

  async function markComplete(serviceId: string) {
    setSaving(true)
    const supabase = createClient()

    await supabase
      .from('services')
      .update({
        status: 'awaiting_approval',
        work_completed_at: new Date().toISOString(),
        progress_percent: 100,
      })
      .eq('id', serviceId)

    setServices((prev) =>
      prev.map((s) => s.id !== serviceId ? s : { ...s, status: 'awaiting_approval', progress_percent: 100 })
    )
    setSaving(false)
  }

  async function markWorkStarted(serviceId: string) {
    const supabase = createClient()
    await supabase
      .from('services')
      .update({ status: 'in_progress', work_started_at: new Date().toISOString() })
      .eq('id', serviceId)

    setServices((prev) =>
      prev.map((s) => s.id !== serviceId ? s : { ...s, status: 'in_progress' })
    )
  }

  if (!services.length) {
    return (
      <div className="min-h-screen bg-gray-900 flex items-center justify-center">
        <div className="text-center text-gray-400">
          <CheckCircle2 className="w-16 h-16 mx-auto mb-4 opacity-30" />
          <p className="text-xl font-medium text-gray-300">Aucun service en cours</p>
          <p className="text-sm mt-2">Les véhicules arrivés apparaîtront ici</p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-900 text-white flex">
      {/* Sidebar — liste des services */}
      <div className="w-72 bg-gray-800 border-r border-gray-700 flex flex-col shrink-0">
        <div className="px-4 py-5 border-b border-gray-700">
          <h1 className="font-bold text-lg">Services en cours</h1>
          <p className="text-sm text-gray-400 mt-0.5">{services.length} véhicule{services.length > 1 ? 's' : ''}</p>
        </div>

        <div className="flex-1 overflow-y-auto py-2">
          {services.map((service) => {
            const client = service.appointments?.clients
            const total = service.service_checklist_items.length
            const checked = service.service_checklist_items.filter((i) => i.is_checked).length
            const pct = total === 0 ? service.progress_percent : Math.round((checked / total) * 100)
            const isActive = service.id === activeServiceId

            return (
              <button
                key={service.id}
                onClick={() => setActiveServiceId(service.id)}
                className={`w-full text-left px-4 py-4 border-b border-gray-700 transition-colors ${
                  isActive ? 'bg-blue-900/50 border-l-2 border-l-blue-400' : 'hover:bg-gray-700'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="font-medium text-sm">
                    {client ? `${client.first_name} ${client.last_name}` : 'Client'}
                  </span>
                  <StatusDot status={service.status} />
                </div>
                <p className="text-xs text-gray-400 truncate mb-2">
                  {service.appointments?.problem_description ?? 'Service'}
                </p>
                {total > 0 && (
                  <div className="flex items-center gap-2">
                    <div className="flex-1 bg-gray-600 rounded-full h-1">
                      <div
                        className="bg-blue-400 h-1 rounded-full transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="text-xs text-gray-400">{pct}%</span>
                  </div>
                )}
              </button>
            )
          })}
        </div>
      </div>

      {/* Zone principale */}
      {activeService && (
        <div className="flex-1 overflow-y-auto">
          {/* Header service */}
          <div className="bg-gray-800 border-b border-gray-700 px-8 py-6">
            <div className="flex items-start justify-between">
              <div>
                <div className="flex items-center gap-3 mb-1">
                  <User className="w-4 h-4 text-gray-400" />
                  <h2 className="text-xl font-bold">
                    {activeService.appointments?.clients
                      ? `${activeService.appointments.clients.first_name} ${activeService.appointments.clients.last_name}`
                      : 'Client'}
                  </h2>
                  {activeService.appointments?.clients?.phone && (
                    <span className="text-sm text-gray-400">{activeService.appointments.clients.phone}</span>
                  )}
                </div>
                <p className="text-gray-300">
                  {activeService.appointments?.problem_description ?? 'Service en cours'}
                </p>
                {activeService.appointments?.scheduled_at && (
                  <p className="text-xs text-gray-500 mt-1 flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    RDV : {format(new Date(activeService.appointments.scheduled_at), 'd MMMM, HH:mm', { locale: fr })}
                    {' · '}{activeService.appointments.duration_minutes} min prévues
                  </p>
                )}
              </div>

              <div className="text-right">
                <div className="text-3xl font-bold text-blue-400 mb-1">
                  {activeService.progress_percent}%
                </div>
                {activeService.status === 'checked_in' && (
                  <button
                    onClick={() => markWorkStarted(activeService.id)}
                    className="text-sm bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg transition-colors"
                  >
                    Démarrer le service
                  </button>
                )}
                {activeService.status === 'in_progress' && (
                  <button
                    onClick={() => markComplete(activeService.id)}
                    disabled={saving}
                    className="text-sm bg-green-600 hover:bg-green-700 disabled:opacity-50 text-white px-4 py-2 rounded-lg transition-colors"
                  >
                    {saving ? 'Envoi...' : 'Marquer terminé'}
                  </button>
                )}
                {activeService.status === 'awaiting_approval' && (
                  <div className="flex items-center gap-2 text-yellow-400 text-sm">
                    <AlertCircle className="w-4 h-4" />
                    En attente d'approbation
                  </div>
                )}
              </div>
            </div>

            {/* Barre de progression */}
            <div className="mt-4 bg-gray-700 rounded-full h-2">
              <div
                className="bg-blue-500 h-2 rounded-full transition-all duration-500"
                style={{ width: `${activeService.progress_percent}%` }}
              />
            </div>
          </div>

          {/* Checklist */}
          <div className="px-8 py-6">
            {activeService.service_checklist_items.length === 0 ? (
              <div className="text-center text-gray-500 py-12">
                <p>Aucun item dans la checklist</p>
                <p className="text-sm mt-1">L'entrepreneur peut configurer des checklists dans les paramètres</p>
              </div>
            ) : (
              <div className="space-y-3">
                {[...activeService.service_checklist_items]
                  .sort((a, b) => a.sort_order - b.sort_order)
                  .map((item) => (
                    <div
                      key={item.id}
                      className={`rounded-xl border transition-colors ${
                        item.is_checked
                          ? 'bg-green-900/20 border-green-800'
                          : 'bg-gray-800 border-gray-700'
                      }`}
                    >
                      <div className="flex items-center gap-4 p-4">
                        <button
                          onClick={() => toggleItem(activeService.id, item.id, item.is_checked)}
                          disabled={activeService.status === 'awaiting_approval'}
                          className="shrink-0 disabled:opacity-50"
                        >
                          {item.is_checked ? (
                            <CheckCircle2 className="w-7 h-7 text-green-400" />
                          ) : (
                            <Circle className="w-7 h-7 text-gray-500 hover:text-gray-300 transition-colors" />
                          )}
                        </button>

                        <span className={`flex-1 text-base ${item.is_checked ? 'text-gray-400 line-through' : 'text-white'}`}>
                          {item.label}
                        </span>

                        <button
                          onClick={() => {
                            if (editingNoteId === item.id) {
                              setEditingNoteId(null)
                            } else {
                              setEditingNoteId(item.id)
                              setNoteText(item.mechanic_note ?? '')
                            }
                          }}
                          className="shrink-0 text-xs text-gray-400 hover:text-gray-200 flex items-center gap-1"
                        >
                          {item.mechanic_note && (
                            <span className="w-2 h-2 rounded-full bg-yellow-400 inline-block" />
                          )}
                          Note
                          {editingNoteId === item.id ? (
                            <ChevronUp className="w-3 h-3" />
                          ) : (
                            <ChevronDown className="w-3 h-3" />
                          )}
                        </button>
                      </div>

                      {/* Zone de note */}
                      {editingNoteId === item.id && (
                        <div className="px-4 pb-4 border-t border-gray-700 pt-3">
                          <textarea
                            value={noteText}
                            onChange={(e) => setNoteText(e.target.value)}
                            placeholder="Ajouter une note (observations, pièces utilisées...)"
                            rows={3}
                            className="w-full bg-gray-900 border border-gray-600 rounded-lg px-3 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
                          />
                          <div className="flex gap-2 mt-2">
                            <button
                              onClick={() => saveNote(activeService.id, item.id)}
                              className="text-sm bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 rounded-lg transition-colors"
                            >
                              Sauvegarder
                            </button>
                            <button
                              onClick={() => setEditingNoteId(null)}
                              className="text-sm text-gray-400 hover:text-white px-3 py-1.5 rounded-lg transition-colors"
                            >
                              Annuler
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Note sauvegardée */}
                      {item.mechanic_note && editingNoteId !== item.id && (
                        <div className="px-4 pb-3 border-t border-gray-700 pt-2">
                          <p className="text-xs text-yellow-300 italic">"{item.mechanic_note}"</p>
                        </div>
                      )}
                    </div>
                  ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function StatusDot({ status }: { status: string }) {
  const colors: Record<string, string> = {
    checked_in: 'bg-blue-400',
    in_progress: 'bg-orange-400',
    awaiting_approval: 'bg-yellow-400',
    completed: 'bg-green-400',
  }
  return (
    <span className={`w-2 h-2 rounded-full shrink-0 ${colors[status] ?? 'bg-gray-400'}`} />
  )
}
