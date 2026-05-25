'use client'

import { useState, useEffect } from 'react'
import { Plus, Trash2, Clock, DollarSign } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import type { ServiceType, ChecklistTemplate } from '@/types/database'

export default function ServiceTypesPage() {
  const [services, setServices] = useState<ServiceType[]>([])
  const [templates, setTemplates] = useState<ChecklistTemplate[]>([])
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState<Partial<ServiceType> | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const supabase = createClient()
    Promise.all([
      supabase.from('service_types').select('*').order('sort_order'),
      supabase.from('checklist_templates').select('*').eq('is_active', true),
    ]).then(([{ data: s }, { data: t }]) => {
      setServices((s ?? []) as ServiceType[])
      setTemplates((t ?? []) as ChecklistTemplate[])
    })
  }, [])

  const EMPTY: Partial<ServiceType> = {
    name_fr: '',
    name_en: '',
    name_es: '',
    description_fr: '',
    estimated_duration: 60,
    requires_quote: false,
    requires_approval: false,
    checklist_template_id: null,
    is_active: true,
    sort_order: services.length,
  }

  function startNew() {
    setEditing({ ...EMPTY, sort_order: services.length })
    setShowForm(true)
  }

  function startEdit(s: ServiceType) {
    setEditing({ ...s })
    setShowForm(true)
  }

  async function save() {
    if (!editing?.name_fr) return
    setSaving(true)
    const supabase = createClient()

    if (editing.id) {
      const { data } = await supabase
        .from('service_types')
        .update(editing)
        .eq('id', editing.id)
        .select('*')
        .single()
      if (data) setServices((prev) => prev.map((s) => (s.id === data.id ? data as ServiceType : s)))
    } else {
      const { data } = await supabase
        .from('service_types')
        .insert(editing)
        .select('*')
        .single()
      if (data) setServices((prev) => [...prev, data as ServiceType])
    }

    setSaving(false)
    setShowForm(false)
    setEditing(null)
  }

  async function deleteService(id: string) {
    if (!confirm('Supprimer ce type de service ?')) return
    const supabase = createClient()
    await supabase.from('service_types').delete().eq('id', id)
    setServices((prev) => prev.filter((s) => s.id !== id))
  }

  const inputClass = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500'

  return (
    <div className="max-w-3xl">
      <div className="mb-6">
        <h2 className="font-semibold text-gray-900">Types de services</h2>
        <p className="text-sm text-gray-500 mt-1">
          Définissez les services que vous offrez. L'agent IA s'y référera pour estimer la durée des rendez-vous.
        </p>
      </div>

      <button
        onClick={startNew}
        className="flex items-center gap-2 text-sm bg-blue-600 hover:bg-blue-700 text-white font-medium px-4 py-2.5 rounded-lg mb-5 transition-colors"
      >
        <Plus className="w-4 h-4" />
        Ajouter un service
      </button>

      {/* Formulaire */}
      {showForm && editing && (
        <div className="bg-blue-50 border-2 border-blue-200 rounded-xl p-5 mb-5 space-y-4">
          <h3 className="font-medium text-gray-900">{editing.id ? 'Modifier le service' : 'Nouveau service'}</h3>

          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2">
              <label className="block text-xs font-medium text-gray-600 mb-1">Nom (Français) *</label>
              <input value={editing.name_fr ?? ''} onChange={(e) => setEditing({ ...editing, name_fr: e.target.value })} className={inputClass} placeholder="Ex: Vidange d'huile" />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Nom (English)</label>
              <input value={editing.name_en ?? ''} onChange={(e) => setEditing({ ...editing, name_en: e.target.value })} className={inputClass} placeholder="Ex: Oil change" />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Nombre (Español)</label>
              <input value={editing.name_es ?? ''} onChange={(e) => setEditing({ ...editing, name_es: e.target.value })} className={inputClass} placeholder="Ex: Cambio de aceite" />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">
                <Clock className="inline w-3.5 h-3.5 mr-1" />Durée estimée (minutes)
              </label>
              <input
                type="number"
                min="15"
                step="15"
                value={editing.estimated_duration ?? 60}
                onChange={(e) => setEditing({ ...editing, estimated_duration: parseInt(e.target.value) })}
                className={inputClass}
              />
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
                checked={editing.requires_quote ?? false}
                onChange={(e) => setEditing({ ...editing, requires_quote: e.target.checked })}
                className="rounded border-gray-300 text-blue-600"
              />
              <DollarSign className="w-4 h-4 text-gray-400" />
              Devis requis
            </label>
            <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
              <input
                type="checkbox"
                checked={editing.requires_approval ?? false}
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
            <button onClick={() => { setShowForm(false); setEditing(null) }} className="text-gray-600 text-sm px-4 py-2 rounded-lg hover:bg-gray-100">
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
          services.map((service) => (
            <div key={service.id} className={`flex items-center gap-4 px-5 py-4 ${!service.is_active ? 'opacity-60' : ''}`}>
              <div className="flex-1 min-w-0">
                <div className="font-medium text-sm text-gray-900">{service.name_fr}</div>
                <div className="flex items-center gap-3 mt-1 text-xs text-gray-500">
                  <span className="flex items-center gap-1">
                    <Clock className="w-3 h-3" />{service.estimated_duration} min
                  </span>
                  {service.requires_quote && (
                    <span className="flex items-center gap-1">
                      <DollarSign className="w-3 h-3" />Devis requis
                    </span>
                  )}
                  {service.requires_approval && (
                    <span className="bg-yellow-100 text-yellow-700 px-1.5 py-0.5 rounded">Approbation client</span>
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
          ))
        )}
      </div>
    </div>
  )
}
