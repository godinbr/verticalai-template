'use client'

import { useState } from 'react'
import { Plus, Trash2, ChevronDown, ChevronUp, GripVertical } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import type { FaqEntry } from '@/types/database'
import CsvImportFaq from './csv-import-faq'

interface Props {
  initialEntries: FaqEntry[]
}

type EditingEntry = Omit<FaqEntry, 'id' | 'entrepreneur_id' | 'created_at' | 'updated_at'> & { id?: string }

const EMPTY_ENTRY: EditingEntry = {
  question_fr: '',
  question_en: '',
  question_es: '',
  answer_fr: '',
  answer_en: '',
  answer_es: '',
  tags: [],
  is_active: true,
  sort_order: 0,
}

export default function FaqClient({ initialEntries }: Props) {
  const [entries, setEntries] = useState<FaqEntry[]>(initialEntries)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [editing, setEditing] = useState<EditingEntry | null>(null)
  const [isNew, setIsNew] = useState(false)
  const [saving, setSaving] = useState(false)
  const [activeLang, setActiveLang] = useState<'fr' | 'en' | 'es'>('fr')

  function startNew() {
    setEditing({ ...EMPTY_ENTRY, sort_order: entries.length })
    setIsNew(true)
    setExpandedId(null)
  }

  function startEdit(entry: FaqEntry) {
    setEditing({ ...entry })
    setIsNew(false)
    setExpandedId(entry.id)
  }

  function cancelEdit() {
    setEditing(null)
    setIsNew(false)
  }

  async function saveEntry() {
    if (!editing) return
    if (!editing.question_fr || !editing.answer_fr) {
      alert('La question et la réponse en français sont obligatoires.')
      return
    }

    setSaving(true)
    const supabase = createClient()

    if (isNew) {
      const { data } = await supabase
        .from('faq_entries')
        .insert({
          question_fr: editing.question_fr,
          question_en: editing.question_en || null,
          question_es: editing.question_es || null,
          answer_fr: editing.answer_fr,
          answer_en: editing.answer_en || null,
          answer_es: editing.answer_es || null,
          tags: editing.tags,
          is_active: editing.is_active,
          sort_order: editing.sort_order,
        })
        .select('*')
        .single()

      if (data) setEntries((prev) => [...prev, data as FaqEntry])
    } else {
      const { data } = await supabase
        .from('faq_entries')
        .update({
          question_fr: editing.question_fr,
          question_en: editing.question_en || null,
          question_es: editing.question_es || null,
          answer_fr: editing.answer_fr,
          answer_en: editing.answer_en || null,
          answer_es: editing.answer_es || null,
          tags: editing.tags,
          is_active: editing.is_active,
        })
        .eq('id', editing.id!)
        .select('*')
        .single()

      if (data) {
        setEntries((prev) => prev.map((e) => (e.id === data.id ? (data as FaqEntry) : e)))
      }
    }

    setSaving(false)
    setEditing(null)
    setIsNew(false)
  }

  async function deleteEntry(id: string) {
    if (!confirm('Supprimer cette entrée ?')) return
    const supabase = createClient()
    await supabase.from('faq_entries').delete().eq('id', id)
    setEntries((prev) => prev.filter((e) => e.id !== id))
  }

  async function toggleActive(entry: FaqEntry) {
    const supabase = createClient()
    await supabase.from('faq_entries').update({ is_active: !entry.is_active }).eq('id', entry.id)
    setEntries((prev) =>
      prev.map((e) => (e.id === entry.id ? { ...e, is_active: !e.is_active } : e))
    )
  }

  const inputClass = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500'

  return (
    <div className="max-w-3xl">
      {/* Actions du haut */}
      {!isNew && (
        <div className="flex items-center gap-3 mb-5">
          <button
            onClick={startNew}
            className="flex items-center gap-2 text-sm bg-blue-600 hover:bg-blue-700 text-white font-medium px-4 py-2.5 rounded-lg transition-colors"
          >
            <Plus className="w-4 h-4" />
            Ajouter une entrée FAQ
          </button>
          <CsvImportFaq onImported={() => window.location.reload()} />
        </div>
      )}

      {/* Formulaire nouvelle entrée */}
      {isNew && editing && (
        <div className="bg-blue-50 border-2 border-blue-200 rounded-xl p-5 mb-5">
          <h3 className="font-medium text-gray-900 mb-4">Nouvelle entrée FAQ</h3>
          <FaqForm
            entry={editing}
            onChange={setEditing}
            activeLang={activeLang}
            onLangChange={setActiveLang}
            inputClass={inputClass}
          />
          <div className="flex gap-2 mt-4">
            <button onClick={saveEntry} disabled={saving} className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-medium px-4 py-2 rounded-lg">
              {saving ? 'Enregistrement...' : 'Ajouter'}
            </button>
            <button onClick={cancelEdit} className="text-gray-600 hover:text-gray-900 text-sm px-4 py-2 rounded-lg hover:bg-gray-100">
              Annuler
            </button>
          </div>
        </div>
      )}

      {/* Liste des entrées */}
      <div className="space-y-2">
        {entries.length === 0 && !isNew && (
          <div className="text-center py-12 text-gray-400 bg-white rounded-xl border">
            <p className="font-medium">Aucune entrée FAQ</p>
            <p className="text-sm mt-1">Ajoutez des questions fréquentes pour que l'agent IA puisse y répondre</p>
          </div>
        )}

        {entries.map((entry) => {
          const isExpanded = expandedId === entry.id && editing?.id === entry.id

          return (
            <div
              key={entry.id}
              className={`bg-white rounded-xl border transition-colors ${!entry.is_active ? 'opacity-60' : ''}`}
            >
              <div className="flex items-center gap-3 px-4 py-3">
                <GripVertical className="w-4 h-4 text-gray-300 shrink-0" />

                <button
                  onClick={() => {
                    if (isExpanded) {
                      cancelEdit()
                    } else {
                      startEdit(entry)
                    }
                  }}
                  className="flex-1 text-left"
                >
                  <div className="text-sm font-medium text-gray-900 truncate">{entry.question_fr}</div>
                  {!isExpanded && (
                    <div className="text-xs text-gray-400 truncate mt-0.5">{entry.answer_fr}</div>
                  )}
                </button>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => toggleActive(entry)}
                    className={`text-xs px-2 py-1 rounded-full font-medium ${
                      entry.is_active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'
                    }`}
                  >
                    {entry.is_active ? 'Actif' : 'Inactif'}
                  </button>
                  <button onClick={() => deleteEntry(entry.id)} className="text-gray-400 hover:text-red-500 transition-colors">
                    <Trash2 className="w-4 h-4" />
                  </button>
                  <button onClick={() => { isExpanded ? cancelEdit() : startEdit(entry) }}>
                    {isExpanded ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />}
                  </button>
                </div>
              </div>

              {isExpanded && editing && (
                <div className="border-t px-4 pb-4 pt-3">
                  <FaqForm
                    entry={editing}
                    onChange={setEditing}
                    activeLang={activeLang}
                    onLangChange={setActiveLang}
                    inputClass={inputClass}
                  />
                  <div className="flex gap-2 mt-4">
                    <button onClick={saveEntry} disabled={saving} className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-medium px-4 py-2 rounded-lg">
                      {saving ? 'Enregistrement...' : 'Sauvegarder'}
                    </button>
                    <button onClick={cancelEdit} className="text-gray-600 text-sm px-4 py-2 rounded-lg hover:bg-gray-100">
                      Annuler
                    </button>
                  </div>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

function FaqForm({
  entry,
  onChange,
  activeLang,
  onLangChange,
  inputClass,
}: {
  entry: EditingEntry
  onChange: (e: EditingEntry) => void
  activeLang: 'fr' | 'en' | 'es'
  onLangChange: (l: 'fr' | 'en' | 'es') => void
  inputClass: string
}) {
  const LANGS = [
    { code: 'fr' as const, label: 'Français' },
    { code: 'en' as const, label: 'English' },
    { code: 'es' as const, label: 'Español' },
  ]

  return (
    <div className="space-y-4">
      {/* Sélecteur de langue */}
      <div className="flex gap-1">
        {LANGS.map((lang) => (
          <button
            key={lang.code}
            type="button"
            onClick={() => onLangChange(lang.code)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
              activeLang === lang.code
                ? 'bg-blue-100 text-blue-700'
                : 'text-gray-500 hover:bg-gray-100'
            }`}
          >
            {lang.label}
            {lang.code === 'fr' && <span className="ml-1 text-red-400">*</span>}
          </button>
        ))}
      </div>

      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1">
          Question ({activeLang.toUpperCase()})
          {activeLang === 'fr' && <span className="text-red-400 ml-1">*</span>}
        </label>
        <input
          value={(entry[`question_${activeLang}` as keyof EditingEntry] as string) ?? ''}
          onChange={(e) => onChange({ ...entry, [`question_${activeLang}`]: e.target.value })}
          className={inputClass}
          placeholder="Ex: Quelles sont vos heures d'ouverture ?"
        />
      </div>

      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1">
          Réponse ({activeLang.toUpperCase()})
          {activeLang === 'fr' && <span className="text-red-400 ml-1">*</span>}
        </label>
        <textarea
          value={(entry[`answer_${activeLang}` as keyof EditingEntry] as string) ?? ''}
          onChange={(e) => onChange({ ...entry, [`answer_${activeLang}`]: e.target.value })}
          rows={3}
          className={inputClass}
          placeholder="Ex: Nous sommes ouverts du lundi au vendredi, de 8h à 17h."
        />
      </div>
    </div>
  )
}
