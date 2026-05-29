'use client'

import React, { useState, useTransition } from 'react'
import { CheckCircle2, Circle, ChevronDown, ChevronUp, Clock, User, AlertCircle, CalendarDays, Car, Gauge, Save } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { format, isToday, isTomorrow } from 'date-fns'
import { fr } from 'date-fns/locale'
import type { UserRole } from '@/types/database'

interface ChecklistItem {
  id: string
  label: string
  section_label: string | null
  is_checked: boolean
  mechanic_note: string | null
  sort_order: number
}

interface Vehicle {
  id: string
  make: string
  model: string | null
  version: string | null
  year: number | null
  license_plate: string | null
  vin: string | null
}

interface Service {
  id: string
  status: string
  progress_percent: number
  bay_label: string | null
  appointments: {
    scheduled_at: string
    problem_description: string | null
    duration_minutes: number
    clients: { first_name: string; last_name: string; phone: string | null } | null
    vehicles: Vehicle | null
  } | null
  service_checklist_items: ChecklistItem[]
}

interface UpcomingAppointment {
  id: string
  scheduled_at: string
  duration_minutes: number
  problem_description: string | null
  clients: { first_name: string; last_name: string; phone: string | null } | null
  service_types: { name_fr: string } | null
}

interface Props {
  services: Service[]
  upcomingAppointments: UpcomingAppointment[]
  currentUserId: string
  userRole: UserRole
  checklistTemplates: { id: string; name: string }[]
}

type TabId = 'services' | 'agenda'

export default function TabletClient({ services: initialServices, upcomingAppointments, currentUserId, userRole, checklistTemplates }: Props) {
  const [services, setServices] = useState(initialServices)
  const [activeTab, setActiveTab] = useState<TabId>(initialServices.length > 0 ? 'services' : 'agenda')
  const [activeServiceId, setActiveServiceId] = useState<string | null>(() => {
    if (typeof window !== 'undefined') {
      const saved = sessionStorage.getItem('activeServiceId')
      if (saved && initialServices.find((s) => s.id === saved)) {
        sessionStorage.removeItem('activeServiceId')
        return saved
      }
    }
    return initialServices[0]?.id ?? null
  })
  const [mounted, setMounted] = useState(false)
  const [applyingChecklist, setApplyingChecklist] = useState(false)
  const [applyChecklistError, setApplyChecklistError] = useState<string | null>(null)

  // Odometer + VIN state (per service)
  const [odometerValue, setOdometerValue] = useState('')
  const [vinValue, setVinValue] = useState('')
  const [savingVehicleData, setSavingVehicleData] = useState(false)
  const [vehicleDataSaved, setVehicleDataSaved] = useState<string | null>(null) // serviceId of last save

  React.useEffect(() => { setMounted(true) }, [])
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null)
  const [noteText, setNoteText] = useState('')
  const [saving, setSaving] = useState(false)
  const [, startTransition] = useTransition()

  const activeService = services.find((s) => s.id === activeServiceId)

  async function toggleItem(serviceId: string, itemId: string, currentChecked: boolean) {
    const supabase = createClient()
    const newChecked = !currentChecked

    // Calculer le progress AVANT l'optimistic update (on connaît le nouveau état de cet item)
    const service = services.find((s) => s.id === serviceId)
    if (!service) return

    const updatedItems = service.service_checklist_items.map((item) =>
      item.id !== itemId ? item : { ...item, is_checked: newChecked }
    )
    const total = updatedItems.length
    const checked = updatedItems.filter((i) => i.is_checked).length
    const percent = total === 0 ? 0 : Math.round((checked / total) * 100)

    // Optimistic update (état UI + progress)
    setServices((prev) =>
      prev.map((s) =>
        s.id !== serviceId ? s : {
          ...s,
          progress_percent: percent,
          status: 'in_progress',
          service_checklist_items: s.service_checklist_items.map((item) =>
            item.id !== itemId ? item : { ...item, is_checked: newChecked }
          ),
        }
      )
    )

    // Persister en DB
    await Promise.all([
      supabase
        .from('service_checklist_items')
        .update({
          is_checked: newChecked,
          checked_at: newChecked ? new Date().toISOString() : null,
          checked_by: newChecked ? currentUserId : null,
        })
        .eq('id', itemId),
      supabase
        .from('services')
        .update({ progress_percent: percent, status: 'in_progress' })
        .eq('id', serviceId),
    ])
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

  async function applyChecklist(serviceId: string) {
    setApplyingChecklist(true)
    setApplyChecklistError(null)
    try {
      const res = await fetch(`/api/services/${serviceId}/apply-checklist`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      })
      const json = await res.json().catch(() => ({}))
      if (res.ok) {
        sessionStorage.setItem('activeServiceId', serviceId)
        window.location.reload()
      } else {
        setApplyChecklistError(json.error ?? `Erreur ${res.status}`)
      }
    } catch (e) {
      setApplyChecklistError(String(e))
    } finally {
      setApplyingChecklist(false)
    }
  }

  async function saveVehicleData(serviceId: string, vehicleId: string) {
    if (!odometerValue && !vinValue) return
    setSavingVehicleData(true)
    try {
      const res = await fetch(`/api/services/${serviceId}/vehicle-data`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vehicle_id: vehicleId,
          odometer_km: odometerValue ? parseInt(odometerValue, 10) : null,
          vin: vinValue || null,
        }),
      })
      if (res.ok) {
        setVehicleDataSaved(serviceId)
        // Update local VIN if set
        if (vinValue) {
          setServices((prev) =>
            prev.map((s) => {
              if (s.id !== serviceId || !s.appointments?.vehicles) return s
              return {
                ...s,
                appointments: {
                  ...s.appointments,
                  vehicles: { ...s.appointments.vehicles, vin: vinValue },
                },
              }
            })
          )
        }
        setOdometerValue('')
        setVinValue('')
      }
    } finally {
      setSavingVehicleData(false)
    }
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

  const hasServices = services.length > 0
  const hasAgenda = upcomingAppointments.length > 0

  if (!mounted) return <div className="min-h-screen bg-gray-900" />

  return (
    <div className="min-h-screen bg-gray-900 text-white flex flex-col">
      {/* Onglets */}
      <div className="flex border-b border-gray-700 bg-gray-800 px-4 pt-3 gap-1 shrink-0">
        <TabButton
          active={activeTab === 'services'}
          onClick={() => setActiveTab('services')}
          badge={services.length}
        >
          <span className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-orange-400 inline-block" />
            Services en cours
          </span>
        </TabButton>
        <TabButton
          active={activeTab === 'agenda'}
          onClick={() => setActiveTab('agenda')}
          badge={upcomingAppointments.length}
        >
          <span className="flex items-center gap-2">
            <CalendarDays className="w-4 h-4" />
            Agenda
          </span>
        </TabButton>
      </div>

      {/* ── Onglet Services ── */}
      {activeTab === 'services' && (
        <div className="flex flex-1 overflow-hidden">
          {/* Sidebar liste des services */}
          <div className="w-72 bg-gray-800 border-r border-gray-700 flex flex-col shrink-0 overflow-y-auto">
            {!hasServices ? (
              <div className="flex-1 flex items-center justify-center p-6 text-center text-gray-400">
                <div>
                  <CheckCircle2 className="w-10 h-10 mx-auto mb-3 opacity-30" />
                  <p className="text-sm">Aucun véhicule en ce moment</p>
                </div>
              </div>
            ) : (
              <div className="py-2">
                {services.map((service) => {
                  const client = service.appointments?.clients
                  const total = service.service_checklist_items.length
                  const checked = service.service_checklist_items.filter((i) => i.is_checked).length
                  const pct = total === 0 ? service.progress_percent : Math.round((checked / total) * 100)
                  const isActive = service.id === activeServiceId

                  return (
                    <button
                      key={service.id}
                      onClick={() => { setActiveServiceId(service.id); setOdometerValue(''); setVinValue(''); setVehicleDataSaved(null) }}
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
                      <p className="text-xs text-gray-400 truncate mb-1">
                        {service.appointments?.problem_description ?? 'Service'}
                      </p>
                      {service.bay_label && (
                        <p className="text-xs text-orange-400 mb-1">📍 {service.bay_label}</p>
                      )}
                      {total > 0 && (
                        <div className="flex items-center gap-2 mt-1">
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
            )}
          </div>

          {/* Zone principale service actif */}
          {activeService ? (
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
                    {activeService.bay_label && (
                      <p className="text-sm text-orange-400 mt-1 font-medium">
                        📍 {activeService.bay_label}
                      </p>
                    )}
                  </div>

                  <div className="text-right">
                    <div className="text-3xl font-bold text-blue-400 mb-1">
                      {activeService.progress_percent}%
                    </div>
                    <button
                      onClick={() => applyChecklist(activeService.id)}
                      disabled={applyingChecklist}
                      className="text-xs text-gray-500 hover:text-gray-300 underline mb-2 block ml-auto disabled:opacity-50"
                    >
                      {applyingChecklist ? 'Application...' : '↺ Checklists'}
                    </button>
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

                {/* Véhicule + kilométrage */}
                {activeService.appointments?.vehicles && (
                  <div className="mt-4 bg-gray-750 border border-gray-700 rounded-xl px-5 py-4">
                    <div className="flex items-center gap-2 mb-3">
                      <Car className="w-4 h-4 text-gray-400" />
                      <span className="text-sm font-semibold text-gray-200">
                        {activeService.appointments.vehicles.year && `${activeService.appointments.vehicles.year} `}
                        {activeService.appointments.vehicles.make} {activeService.appointments.vehicles.model}
                        {activeService.appointments.vehicles.version && ` · ${activeService.appointments.vehicles.version}`}
                      </span>
                      {activeService.appointments.vehicles.license_plate && (
                        <span className="ml-2 text-xs bg-gray-700 text-gray-300 px-2 py-0.5 rounded font-mono">
                          {activeService.appointments.vehicles.license_plate}
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      {/* Kilométrage */}
                      <div>
                        <label className="block text-xs text-gray-400 mb-1 flex items-center gap-1">
                          <Gauge className="w-3 h-3" /> Kilométrage actuel
                        </label>
                        <input
                          type="number"
                          value={odometerValue}
                          onChange={(e) => setOdometerValue(e.target.value)}
                          placeholder="ex: 87 500"
                          className="w-full bg-gray-800 border border-gray-600 text-white text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>

                      {/* VIN — seulement si non encore enregistré */}
                      {!activeService.appointments.vehicles.vin ? (
                        <div>
                          <label className="block text-xs text-gray-400 mb-1">VIN (châssis)</label>
                          <input
                            type="text"
                            value={vinValue}
                            onChange={(e) => setVinValue(e.target.value.toUpperCase())}
                            placeholder="17 caractères"
                            maxLength={17}
                            className="w-full bg-gray-800 border border-gray-600 text-white text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono uppercase"
                          />
                        </div>
                      ) : (
                        <div>
                          <label className="block text-xs text-gray-400 mb-1">VIN (châssis)</label>
                          <div className="text-xs font-mono text-gray-300 bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 tracking-wider">
                            {activeService.appointments.vehicles.vin}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Bouton sauvegarder */}
                    {(odometerValue || vinValue) && (
                      <div className="mt-3 flex items-center gap-3">
                        <button
                          onClick={() => saveVehicleData(activeService.id, activeService.appointments!.vehicles!.id)}
                          disabled={savingVehicleData}
                          className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors"
                        >
                          <Save className="w-3.5 h-3.5" />
                          {savingVehicleData ? 'Sauvegarde…' : 'Sauvegarder'}
                        </button>
                        {vehicleDataSaved === activeService.id && (
                          <span className="text-xs text-green-400 flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Sauvegardé
                          </span>
                        )}
                      </div>
                    )}
                    {vehicleDataSaved === activeService.id && !odometerValue && !vinValue && (
                      <p className="mt-2 text-xs text-green-400 flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Kilométrage enregistré
                      </p>
                    )}
                  </div>
                )}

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
                  <div className="text-center text-gray-500 py-12 space-y-3">
                    <p>Aucune checklist assignée à ce service</p>
                    <button
                      onClick={() => applyChecklist(activeService.id)}
                      disabled={applyingChecklist}
                      className="text-sm bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white px-5 py-2.5 rounded-lg transition-colors"
                    >
                      {applyingChecklist ? 'Application...' : 'Appliquer les checklists du service'}
                    </button>
                    {applyChecklistError && (
                      <p className="text-red-400 text-sm px-4">{applyChecklistError}</p>
                    )}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {(() => {
                      const sorted = [...activeService.service_checklist_items].sort((a, b) => a.sort_order - b.sort_order)
                      const elements: React.ReactNode[] = []
                      let lastSection: string | null = undefined as unknown as null

                      sorted.forEach((item) => {
                        // Afficher le header de section si section_label change
                        if (item.section_label !== lastSection && item.section_label) {
                          elements.push(
                            <div key={`section-${item.section_label}`} className="flex items-center gap-3 pt-2 first:pt-0">
                              <span className="text-xs font-semibold uppercase tracking-wider text-blue-400 whitespace-nowrap">
                                {item.section_label}
                              </span>
                              <div className="flex-1 border-t border-gray-700" />
                            </div>
                          )
                        }
                        lastSection = item.section_label

                        elements.push(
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

                          {item.mechanic_note && editingNoteId !== item.id && (
                            <div className="px-4 pb-3 border-t border-gray-700 pt-2">
                              <p className="text-xs text-yellow-300 italic">"{item.mechanic_note}"</p>
                            </div>
                          )}
                        </div>
                        )
                      })
                      return elements
                    })()}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="flex-1 flex items-center justify-center text-gray-500">
              <div className="text-center">
                <CheckCircle2 className="w-16 h-16 mx-auto mb-4 opacity-20" />
                <p className="text-xl font-medium text-gray-300">Aucun service actif</p>
                <p className="text-sm mt-2">Consultez l'agenda pour vos prochains rendez-vous</p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── Onglet Agenda ── */}
      {activeTab === 'agenda' && (
        <div className="flex-1 overflow-y-auto px-6 py-6">
          {!hasAgenda ? (
            <div className="flex flex-col items-center justify-center py-20 text-center text-gray-400">
              <CalendarDays className="w-14 h-14 mx-auto mb-4 opacity-30" />
              <p className="text-lg font-medium text-gray-300">Aucun rendez-vous assigné</p>
              <p className="text-sm mt-2">Vos rendez-vous des prochaines 48 heures apparaîtront ici</p>
            </div>
          ) : (
            <div className="space-y-3 max-w-2xl mx-auto">
              <h2 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-4">
                Prochains 48 heures
              </h2>
              {upcomingAppointments.map((appt) => {
                const client = appt.clients
                const d = new Date(appt.scheduled_at)
                let dayLabel = format(d, 'EEEE d MMM', { locale: fr })
                if (isToday(d)) dayLabel = "Aujourd'hui"
                else if (isTomorrow(d)) dayLabel = 'Demain'

                return (
                  <div key={appt.id} className="bg-gray-800 border border-gray-700 rounded-xl p-4">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1 min-w-0">
                        <div className="font-medium text-white">
                          {client ? `${client.first_name} ${client.last_name}` : 'Client'}
                        </div>
                        <div className="text-sm text-gray-400 mt-0.5 truncate">
                          {appt.service_types?.name_fr ?? appt.problem_description ?? 'Service'}
                          {' · '}{appt.duration_minutes} min
                        </div>
                        {client?.phone && (
                          <div className="text-xs text-gray-500 mt-1">{client.phone}</div>
                        )}
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-base font-bold text-blue-400">
                          {format(d, 'HH:mm')}
                        </div>
                        <div className="text-xs text-gray-400 capitalize" suppressHydrationWarning>
                          {dayLabel}
                        </div>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function TabButton({
  active,
  onClick,
  badge,
  children,
}: {
  active: boolean
  onClick: () => void
  badge: number
  children: React.ReactNode
}) {
  return (
    <button
      onClick={onClick}
      className={`relative flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-t-lg transition-colors ${
        active
          ? 'bg-gray-900 text-white border-b-2 border-blue-400'
          : 'text-gray-400 hover:text-gray-200 hover:bg-gray-700'
      }`}
    >
      {children}
      {badge > 0 && (
        <span className="ml-1 text-xs bg-blue-600 text-white px-1.5 py-0.5 rounded-full min-w-[20px] text-center">
          {badge}
        </span>
      )}
    </button>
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
