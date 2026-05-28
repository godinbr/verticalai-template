'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import Link from 'next/link'

interface ClientOption {
  id: string
  first_name: string
  last_name: string
  phone: string | null
}

interface ServiceTypeOption {
  id: string
  name_fr: string
  estimated_duration: number
}

interface MechanicOption {
  id: string
  first_name: string
  last_name: string
  role: string
}

interface Props {
  entrepreneurId: string
  clients: ClientOption[]
  serviceTypes: ServiceTypeOption[]
  mechanics: MechanicOption[]
}

// Plage de dates autorisée : 1 an dans le passé → 2 ans dans le futur
function dateLimit(offsetDays: number): string {
  const d = new Date(Date.now() + offsetDays * 24 * 60 * 60 * 1000)
  return d.toISOString().slice(0, 16) // format YYYY-MM-DDTHH:MM
}

export default function AppointmentForm({ entrepreneurId, clients, serviceTypes, mechanics }: Props) {
  const router = useRouter()

  const [form, setForm] = useState({
    client_id: '',
    service_type_id: '',
    assigned_user_id: '',
    scheduled_at: '',
    duration_minutes: 60,
    problem_description: '',
    notes: '',
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function handleChange(
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) {
    const { name, value } = e.target
    setForm((prev) => {
      const updated = { ...prev, [name]: value }
      // Auto-remplir la durée selon le type de service sélectionné
      if (name === 'service_type_id' && value) {
        const st = serviceTypes.find((s) => s.id === value)
        if (st) updated.duration_minutes = st.estimated_duration
      }
      return updated
    })
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError(null)

    try {
      // Valider la date avant la conversion
      if (!form.scheduled_at) {
        setError('Veuillez sélectionner une date et une heure.')
        setSaving(false)
        return
      }

      const parsed = new Date(form.scheduled_at)
      if (isNaN(parsed.getTime())) {
        setError('Date ou heure invalide. Veuillez la saisir à nouveau.')
        setSaving(false)
        return
      }

      const year = parsed.getFullYear()
      if (year < 2020 || year > 2099) {
        setError(`Année invalide (${year}). Utilisez une année entre 2020 et 2099.`)
        setSaving(false)
        return
      }

      const scheduledAtISO = parsed.toISOString()

      const supabase = createClient()
      const { error: dbError } = await supabase.from('appointments').insert({
        entrepreneur_id: entrepreneurId,
        client_id: form.client_id,
        service_type_id: form.service_type_id || null,
        assigned_user_id: form.assigned_user_id || null,
        scheduled_at: scheduledAtISO,
        duration_minutes: Number(form.duration_minutes),
        problem_description: form.problem_description || null,
        notes: form.notes || null,
        created_via: 'manual',
        status: 'scheduled',
      })

      if (dbError) {
        setError(dbError.message)
        setSaving(false)
        return
      }

      router.push('/appointments')
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Une erreur inattendue est survenue.')
      setSaving(false)
    }
  }

  const inputClass =
    'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent'
  const labelClass = 'block text-sm font-medium text-gray-700 mb-1'

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* Client */}
      <div>
        <div className="flex items-center justify-between mb-1">
          <label className="block text-sm font-medium text-gray-700">Client</label>
          <Link href="/clients/new" className="text-xs text-blue-600 hover:underline">
            + Nouveau client
          </Link>
        </div>
        {clients.length === 0 ? (
          <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 text-sm text-amber-700">
            Aucun client enregistré.{' '}
            <Link href="/clients/new" className="underline font-medium">
              Créez d'abord un client.
            </Link>
          </div>
        ) : (
          <select
            name="client_id"
            value={form.client_id}
            onChange={handleChange}
            required
            className={inputClass}
          >
            <option value="">— Sélectionner un client —</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.last_name}, {c.first_name}
                {c.phone ? ` — ${c.phone}` : ''}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Date et heure */}
      <div>
        <label className={labelClass}>Date et heure</label>
        <input
          name="scheduled_at"
          type="datetime-local"
          value={form.scheduled_at}
          onChange={handleChange}
          required
          min={dateLimit(-365)}
          max={dateLimit(730)}
          className={inputClass}
        />
      </div>

      {/* Service + Durée */}
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className={labelClass}>Type de service</label>
          <select
            name="service_type_id"
            value={form.service_type_id}
            onChange={handleChange}
            className={inputClass}
          >
            <option value="">— Optionnel —</option>
            {serviceTypes.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name_fr} ({s.estimated_duration} min)
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelClass}>Durée (minutes)</label>
          <input
            name="duration_minutes"
            type="number"
            min={15}
            step={15}
            value={form.duration_minutes}
            onChange={handleChange}
            required
            className={inputClass}
          />
        </div>
      </div>

      {/* Assignation mécanicien (optionnel) */}
      {mechanics.length > 0 && (
        <div>
          <label className={labelClass}>
            Mécanicien assigné <span className="text-gray-400 font-normal">(optionnel — peut être défini à l'arrivée)</span>
          </label>
          <select
            name="assigned_user_id"
            value={form.assigned_user_id}
            onChange={handleChange}
            className={inputClass}
          >
            <option value="">— À assigner à l'arrivée —</option>
            {mechanics.map((m) => (
              <option key={m.id} value={m.id}>
                {m.first_name} {m.last_name}
                {m.role === 'owner' ? ' (propriétaire)' : ''}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Description du problème */}
      <div>
        <label className={labelClass}>Description du problème</label>
        <textarea
          name="problem_description"
          value={form.problem_description}
          onChange={handleChange}
          rows={2}
          className={inputClass}
          placeholder="Ex : Changement d'huile, vérification des freins…"
        />
      </div>

      {/* Notes internes */}
      <div>
        <label className={labelClass}>Notes internes</label>
        <textarea
          name="notes"
          value={form.notes}
          onChange={handleChange}
          rows={2}
          className={inputClass}
          placeholder="Notes visibles uniquement par l'équipe…"
        />
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-4 py-3">
          {error}
        </div>
      )}

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={saving || clients.length === 0}
          className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-medium px-5 py-2.5 rounded-lg text-sm transition-colors"
        >
          {saving ? 'Enregistrement…' : 'Créer le rendez-vous'}
        </button>
        <button
          type="button"
          onClick={() => router.back()}
          className="text-gray-600 hover:text-gray-900 text-sm font-medium px-4 py-2.5 rounded-lg hover:bg-gray-100 transition-colors"
        >
          Annuler
        </button>
      </div>
    </form>
  )
}
