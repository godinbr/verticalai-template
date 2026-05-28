'use client'

import { useState } from 'react'
import { Car, Plus, Pencil, Trash2, Check, X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import type { Vehicle } from '@/types/database'

interface Props {
  clientId: string
  entrepreneurId: string
  initialVehicles: Vehicle[]
}

interface EditingVehicle {
  id?: string
  make: string
  model: string
  version: string
  year: string
  license_plate: string
  vin: string
  notes: string
}

const EMPTY: EditingVehicle = {
  make: '', model: '', version: '', year: '',
  license_plate: '', vin: '', notes: '',
}

export default function VehiclesPanel({ clientId, entrepreneurId, initialVehicles }: Props) {
  const [vehicles, setVehicles] = useState<Vehicle[]>(initialVehicles)
  const [editing, setEditing] = useState<EditingVehicle | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function startNew() {
    setEditing({ ...EMPTY })
    setError(null)
  }

  function startEdit(v: Vehicle) {
    setEditing({
      id: v.id,
      make: v.make,
      model: v.model ?? '',
      version: v.version ?? '',
      year: v.year ? String(v.year) : '',
      license_plate: v.license_plate ?? '',
      vin: v.vin ?? '',
      notes: v.notes ?? '',
    })
    setError(null)
  }

  function cancel() {
    setEditing(null)
    setError(null)
  }

  async function save() {
    if (!editing?.make.trim()) return
    setSaving(true)
    setError(null)
    const supabase = createClient()

    const payload = {
      make: editing.make.trim(),
      model: editing.model.trim() || null,
      version: editing.version.trim() || null,
      year: editing.year ? parseInt(editing.year) : null,
      license_plate: editing.license_plate.trim().toUpperCase() || null,
      vin: editing.vin.trim().toUpperCase() || null,
      notes: editing.notes.trim() || null,
    }

    if (editing.id) {
      const { data, error: err } = await supabase
        .from('vehicles')
        .update(payload)
        .eq('id', editing.id)
        .select('*')
        .single()

      if (err) { setError(err.message); setSaving(false); return }
      if (data) setVehicles((prev) => prev.map((v) => v.id === data.id ? data as Vehicle : v))
    } else {
      const { data, error: err } = await supabase
        .from('vehicles')
        .insert({ ...payload, entrepreneur_id: entrepreneurId, client_id: clientId })
        .select('*')
        .single()

      if (err) { setError(err.message); setSaving(false); return }
      if (data) setVehicles((prev) => [...prev, data as Vehicle])
    }

    setSaving(false)
    setEditing(null)
  }

  async function remove(id: string) {
    if (!confirm('Supprimer ce véhicule ?')) return
    const supabase = createClient()
    await supabase.from('vehicles').delete().eq('id', id)
    setVehicles((prev) => prev.filter((v) => v.id !== id))
  }

  const inp = 'w-full px-2.5 py-1.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500'

  return (
    <div className="bg-white rounded-xl border p-5">
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-semibold text-gray-900 flex items-center gap-2">
          <Car className="w-4 h-4 text-gray-400" />
          Véhicules ({vehicles.filter((v) => v.is_active).length})
        </h2>
        {!editing && (
          <button
            onClick={startNew}
            className="flex items-center gap-1.5 text-xs text-blue-600 hover:text-blue-700 font-medium"
          >
            <Plus className="w-3.5 h-3.5" />
            Ajouter
          </button>
        )}
      </div>

      {/* Formulaire d'ajout / modification */}
      {editing && (
        <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 mb-4 space-y-3">
          <p className="text-xs font-medium text-blue-700">
            {editing.id ? 'Modifier le véhicule' : 'Nouveau véhicule'}
          </p>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs text-gray-600 mb-0.5">Marque *</label>
              <input
                value={editing.make}
                onChange={(e) => setEditing({ ...editing, make: e.target.value })}
                className={inp}
                placeholder="Ford, Toyota, Jeep…"
              />
            </div>
            <div>
              <label className="block text-xs text-gray-600 mb-0.5">Modèle</label>
              <input
                value={editing.model}
                onChange={(e) => setEditing({ ...editing, model: e.target.value })}
                className={inp}
                placeholder="Escape, RAV4…"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs text-gray-600 mb-0.5">Version / motorisation</label>
              <input
                value={editing.version}
                onChange={(e) => setEditing({ ...editing, version: e.target.value })}
                className={inp}
                placeholder="2.0 TDI, AWD…"
              />
            </div>
            <div>
              <label className="block text-xs text-gray-600 mb-0.5">Année</label>
              <input
                type="number"
                value={editing.year}
                onChange={(e) => setEditing({ ...editing, year: e.target.value })}
                className={inp}
                placeholder="2021"
                min={1970}
                max={new Date().getFullYear() + 1}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs text-gray-600 mb-0.5">Plaque</label>
              <input
                value={editing.license_plate}
                onChange={(e) => setEditing({ ...editing, license_plate: e.target.value.toUpperCase() })}
                className={`${inp} font-mono uppercase`}
                placeholder="ABC 123"
              />
            </div>
            <div>
              <label className="block text-xs text-gray-600 mb-0.5">VIN</label>
              <input
                value={editing.vin}
                onChange={(e) => setEditing({ ...editing, vin: e.target.value.toUpperCase() })}
                className={`${inp} font-mono uppercase`}
                placeholder="17 caractères"
                maxLength={17}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-gray-600 mb-0.5">Notes internes</label>
            <input
              value={editing.notes}
              onChange={(e) => setEditing({ ...editing, notes: e.target.value })}
              className={inp}
              placeholder="Ex: pneus d'été en stock…"
            />
          </div>

          {error && (
            <p className="text-xs text-red-600">{error}</p>
          )}

          <div className="flex gap-2">
            <button
              onClick={save}
              disabled={saving || !editing.make.trim()}
              className="flex items-center gap-1.5 text-xs bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-medium px-3 py-1.5 rounded-lg"
            >
              <Check className="w-3.5 h-3.5" />
              {saving ? 'Enregistrement…' : 'Sauvegarder'}
            </button>
            <button
              onClick={cancel}
              className="flex items-center gap-1.5 text-xs text-gray-500 hover:text-gray-700 px-3 py-1.5 rounded-lg hover:bg-gray-100"
            >
              <X className="w-3.5 h-3.5" />
              Annuler
            </button>
          </div>
        </div>
      )}

      {/* Liste des véhicules */}
      {vehicles.filter((v) => v.is_active).length === 0 && !editing ? (
        <p className="text-sm text-gray-400 text-center py-4">
          Aucun véhicule enregistré
        </p>
      ) : (
        <div className="space-y-2">
          {vehicles.filter((v) => v.is_active).map((v) => (
            <div key={v.id} className="flex items-start justify-between gap-3 p-3 rounded-lg bg-gray-50 border border-gray-100">
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-gray-900">
                  {[v.make, v.model, v.version].filter(Boolean).join(' ')}
                  {v.year && <span className="text-gray-400 font-normal"> · {v.year}</span>}
                </p>
                <div className="flex flex-wrap gap-x-3 gap-y-0.5 mt-0.5">
                  {v.license_plate && (
                    <span className="text-xs font-mono text-gray-500 uppercase">{v.license_plate}</span>
                  )}
                  {v.vin && (
                    <span className="text-xs font-mono text-gray-400">VIN: {v.vin}</span>
                  )}
                  {v.notes && (
                    <span className="text-xs text-gray-400 italic">{v.notes}</span>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={() => startEdit(v)}
                  className="text-gray-400 hover:text-blue-600 transition-colors"
                  title="Modifier"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => remove(v.id)}
                  className="text-gray-400 hover:text-red-500 transition-colors"
                  title="Supprimer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
