'use client'

import { useState } from 'react'
import { Plus, Trash2, Clock, DollarSign } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import type { ServiceType, ChecklistTemplate } from '@/types/database'
import CsvImport from './csv-import'

interface Props {
  initialServices: ServiceType[]
  initialTemplates: ChecklistTemplate[]
  entrepreneurId: string
}

interface EditingService {
  id?: string
  code: string
  name_fr: string
  name_en: string
  name_es: string
  description_fr: string
  estimated_duration: number
  default_price: string          // chaîne pour le champ <input> (vide = null)
  requires_quote: boolean
  requires_approval: boolean
  checklist_template_id: string | null
  is_active: boolean
  sort_order: number
}

export default function ServiceTypesClient({ initialServices, initialTemplates, entrepreneurId }: Props) {
  const [services, setServices] = useState<ServiceType[]>(initialServices)
  const [templates] = useState<ChecklistTemplate[]>(initialTemplates)
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState<EditingService | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const EMPTY: EditingService = {
    code: '',
    name_fr: '',
    name_en: '',
    name_es: '',
    description_fr: '',
    estimated_duration: 60,
    default_price: '',
    requires_quote: false,
    requires_approval: false,
    checklist_template_id: null,
    is_active: true,
    sort_order: services.length,
  }

  function startNew() {
    setEditing({ ...EMPTY, sort_order: services.length })
    setShowForm(true)
    setError(null)
  }

  function startEdit(s: ServiceType) {
    setEditing({
      id: s.id,
      code: s.code ?? '',
      name_fr: s.name_fr,
      name_en: s.name_en ?? '',
      name_es: s.name_es ?? '',
      description_fr: s.description_fr ?? '',
      estimated_duration: s.estimated_duration,
      default_price: s.default_price != null ? String(s.default_price) : '',
      requires_quote: s.requires_quote,
      requires_approval: s.requires_approval,
      checklist_template_id: s.checklist_template_id,
      is_active: s.is_active,
      sort_order: s.sort_order,
    })
    setShowForm(true)
    setError(null)
  }

  async function save() {
    if (!editing?.name_fr) return
    setSaving(true)
    setError(null)
    const supabase = createClient()

    if (editing.id) {
      // Mise à jour d'un service existant
      const { data, error: err } = await supabase
        .from('service_types')
        .update({
          code: editing.code.trim().toUpperCase() || null,
          name_fr: editing.name_fr,
          name_en: editing.name_en || null,
          name_es: editing.name_es || null,
          description_fr: editing.description_fr || null,
          estimated_duration: editing.estimated_duration,
          default_price: editing.default_price ? parseFloat(editing.default_price) : null,
          requires_quote: editing.requires_quote,
          requires_approval: editing.requires_approval,
          checklist_template_id: editing.checklist_template_id || null,
          is_active: editing.is_active,
          sort_order: editing.sort_order,
        })
        .eq('id', editing.id)
        .select('*')
        .single()

      if (err) {
        setError(err.message)
        setSaving(false)
        return
      }
      if (data) setServices((prev) => prev.map((s) => (s.id === data.id ? data as ServiceType : s)))
    } else {
      // Création d'un nouveau service
      const { data, error: err } = await supabase
        .from('service_types')
        .insert({
          entrepreneur_id: entrepreneurId,
          code: editing.code.trim().toUpperCase() || null,
          name_fr: editing.name_fr,
          name_en: editing.name_en || null,
          name_es: editing.name_es || null,
          description_fr: editing.description_fr || null,
          estimated_duration: editing.estimated_duration,
          default_price: editing.default_price ? parseFloat(editing.default_price) : null,
          requires_quote: editing.requires_quote,
          requires_approval: editing.requires_approval,
          checklist_template_id: editing.checklist_template_id || null,
          is_active: editing.is_active,
          sort_order: editing.sort_order,
        })
        .select('*')
        .single()

      if (err) {
        setError(err.message)
        setSaving(false)
        return
      }
      if (data) setServices((prev) => [...prev, data as ServiceType])
    }

    setSaving(false)
    setShowForm(false)
    setEditing(null)
  }

  async function deleteService(id: string) {
    if (!confirm('Supprimer ce type de service ?')) return
    const res = await fetch(`/api/settings/service-types/${id}`, { method: 'DELETE' })
    if (!res.ok) {
      const json = await res.json().catch(() => ({}))
      setError(json.error ?? 'Erreur lors de la suppression')
      return
    }
    setServices((prev) => prev.filter((s) => s.id !== id))
  }

  const inputClass = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500'

  return (
    <div className="max-w-3xl">
      {error && (
        <div className="mb-4 px-4 py-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
          Erreur : {error}
        </div>
      )}

      <div className="flex items-center gap-3 mb-5">
        <button
          onClick={startNew}
          className="flex items-center gap-2 text-sm bg-blue-600 hover:bg-blue-700 text-white font-medium px-4 py-2.5 rounded-lg transition-colors"
        >
          <Plus className="w-4 h-4" />
          Ajouter un service
        </button>
      </div>

      <CsvImport onImported={() => window.location.reload()} />

      {/* Formulaire */}
      {showForm && editing && (
        <div className="bg-blue-50 border-2 border-blue-200 rounded-xl p-5 mb-5 space-y-4">
          <h3 className="font-medium text-gray-900">{editing.id ? 'Modifier le service' : 'Nouveau service'}</h3>

          <div className="grid grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Code</label>
              <input
                value={editing.code}
                onChange={(e) => setEditing({ ...editing, code: e.target.value.toUpperCase() })}
                className={`${inputClass} font-mono uppercase`}
                placeholder="HO"
                maxLength={10}
              />
              <p className="text-xs text-gray-400 mt-0.5">Court, unique</p>
            </div>
            <div className="col-span-3">
              <label className="block text-xs font-medium text-gray-600 mb-1">Nom (Français) *</label>
              <input value={editing.name_fr} onChange={(e) => setEditing({ ...editing, name_fr: e.target.value })} className={inputClass} placeholder="Ex: Vidange d'huile" />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Nom (English)</label>
              <input value={editing.name_en} onChange={(e) => setEditing({ ...editing, name_en: e.target.value })} className={inputClass} placeholder="Ex: Oil change" />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Nombre (Español)</label>
              <input value={editing.name_es} onChange={(e) => setEditing({ ...editing, name_es: e.target.value })} className={inputClass} placeholder="Ex: Cambio de aceite" />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">
                <Clock className="inline w-3.5 h-3.5 mr-1" />Durée estimée (minutes)
              </label>
              <input
                type="number"
                min="15"
                step="15"
                value={editing.estimated_duration}
                onChange={(e) => setEditing({ ...editing, estimated_duration: parseInt(e.target.value) })}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">
                <DollarSign className="inline w-3.5 h-3.5 mr-1" />Prix de base ($)
              </label>
              <div className="relative">
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={editing.default_price}
                  onChange={(e) => setEditing({ ...editing, default_price: e.target.value })}
                  className={`${inputClass} pr-8`}
                  placeholder="Ex: 89.99"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400">$</span>
              </div>
              <p className="text-xs text-gray-400 mt-0.5">Auto-rempli dans la facture</p>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Checklist associée</label>
              <select
                value={editing.checklist_template_id ?? ''}
                onChange={(e) => setEditing({ ...editing, checklist_template_id: e.target.value || null })}
                className={inputClass}
              >
                <option value="">Aucune checklist</option>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex gap-6">
            <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
              <input
                type="checkbox"
                checked={editing.requires_quote}
                onChange={(e) => setEditing({ ...editing, requires_quote: e.target.checked })}
                className="rounded border-gray-300 text-blue-600"
              />
              <DollarSign className="w-4 h-4 text-gray-400" />
              Devis requis
            </label>
            <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
              <input
                type="checkbox"
                checked={editing.requires_approval}
                onChange={(e) => setEditing({ ...editing, requires_approval: e.target.checked })}
                className="rounded border-gray-300 text-blue-600"
              />
              Approbation client requise
            </label>
          </div>

          <div className="flex gap-2">
            <button onClick={save} disabled={saving || !editing.name_fr} className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-medium px-4 py-2 rounded-lg">
              {saving ? 'Enregistrement...' : 'Sauvegarder'}
            </button>
            <button onClick={() => { setShowForm(false); setEditing(null); setError(null) }} className="text-gray-600 text-sm px-4 py-2 rounded-lg hover:bg-gray-100">
              Annuler
            </button>
          </div>
        </div>
      )}

      {/* Liste */}
      <div className="bg-white rounded-xl border divide-y overflow-hidden">
        {services.length === 0 ? (
          <div className="text-center py-12 text-gray-400">
            <p className="font-medium">Aucun type de service</p>
            <p className="text-sm mt-1">Ajoutez vos services pour que l'agent IA puisse les proposer</p>
          </div>
        ) : (
          services.map((service) => {
            const linkedTemplate = templates.find((t) => t.id === service.checklist_template_id)
            return (
              <div key={service.id} className={`flex items-center gap-4 px-5 py-4 ${!service.is_active ? 'opacity-60' : ''}`}>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    {service.code && (
                      <span className="font-mono text-xs bg-gray-100 text-gray-600 px-1.5 py-0.5 rounded border">
                        {service.code}
                      </span>
                    )}
                    <span className="font-medium text-sm text-gray-900">{service.name_fr}</span>
                  </div>
                  <div className="flex items-center gap-3 mt-1 text-xs text-gray-500 flex-wrap">
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3" />{service.estimated_duration} min
                    </span>
                    {service.default_price != null && (
                      <span className="flex items-center gap-1 bg-emerald-50 text-emerald-700 px-1.5 py-0.5 rounded font-medium">
                        <DollarSign className="w-3 h-3" />{Number(service.default_price).toFixed(2)} $
                      </span>
                    )}
                    {service.requires_quote && (
                      <span className="flex items-center gap-1">
                        <DollarSign className="w-3 h-3" />Devis requis
                      </span>
                    )}
                    {service.requires_approval && (
                      <span className="bg-yellow-100 text-yellow-700 px-1.5 py-0.5 rounded">Approbation client</span>
                    )}
                    {linkedTemplate && (
                      <span className="bg-green-100 text-green-700 px-1.5 py-0.5 rounded">✓ {linkedTemplate.name}</span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button onClick={() => startEdit(service)} className="text-xs text-blue-600 hover:underline font-medium">
                    Modifier
                  </button>
                  <button onClick={() => deleteService(service.id)} className="text-gray-400 hover:text-red-500 transition-colors">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
