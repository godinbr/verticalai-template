'use client'

import { useState, useEffect } from 'react'
import { Plus, Trash2, GripVertical, CheckSquare } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import type { ChecklistTemplate, ChecklistTemplateItem } from '@/types/database'

interface TemplateWithItems extends ChecklistTemplate {
  checklist_template_items: ChecklistTemplateItem[]
}

export default function ChecklistsPage() {
  const [templates, setTemplates] = useState<TemplateWithItems[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [entrepreneurId, setEntrepreneurId] = useState<string | null>(null)
  const [newTemplateName, setNewTemplateName] = useState('')
  const [newItemLabel, setNewItemLabel] = useState('')
  const [showNewTemplate, setShowNewTemplate] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const supabase = createClient()
    supabase
      .from('entrepreneurs')
      .select('id')
      .single()
      .then(({ data: ent }) => {
        if (ent) setEntrepreneurId(ent.id)
      })
    supabase
      .from('checklist_templates')
      .select('*, checklist_template_items(*)')
      .eq('is_active', true)
      .order('created_at')
      .then(({ data }) => {
        const sorted = (data ?? []).map((t) => ({
          ...t,
          checklist_template_items: [...(t.checklist_template_items ?? [])].sort(
            (a: ChecklistTemplateItem, b: ChecklistTemplateItem) => a.sort_order - b.sort_order
          ),
        }))
        setTemplates(sorted as TemplateWithItems[])
        if (sorted.length > 0) setActiveId(sorted[0].id)
      })
  }, [])

  const activeTemplate = templates.find((t) => t.id === activeId)

  async function createTemplate() {
    if (!newTemplateName.trim() || !entrepreneurId) return
    setSaving(true)
    const supabase = createClient()
    const { data, error } = await supabase
      .from('checklist_templates')
      .insert({ entrepreneur_id: entrepreneurId, name: newTemplateName.trim(), sort_order: templates.length })
      .select('*, checklist_template_items(*)')
      .single()
    if (error) console.error('[checklists] createTemplate error:', error)

    if (data) {
      const t = { ...data, checklist_template_items: [] } as TemplateWithItems
      setTemplates((prev) => [...prev, t])
      setActiveId(t.id)
    }
    setNewTemplateName('')
    setShowNewTemplate(false)
    setSaving(false)
  }

  async function deleteTemplate(id: string) {
    if (!confirm('Supprimer cette checklist et tous ses items ?')) return
    const supabase = createClient()
    await supabase.from('checklist_templates').update({ is_active: false }).eq('id', id)
    setTemplates((prev) => prev.filter((t) => t.id !== id))
    if (activeId === id) setActiveId(templates.find((t) => t.id !== id)?.id ?? null)
  }

  async function addItem() {
    if (!newItemLabel.trim() || !activeId) return
    setSaving(true)
    const supabase = createClient()
    const sortOrder = activeTemplate?.checklist_template_items.length ?? 0

    const { data } = await supabase
      .from('checklist_template_items')
      .insert({ template_id: activeId, label: newItemLabel.trim(), sort_order: sortOrder })
      .select('*')
      .single()

    if (data) {
      setTemplates((prev) =>
        prev.map((t) =>
          t.id !== activeId ? t : {
            ...t,
            checklist_template_items: [...t.checklist_template_items, data as ChecklistTemplateItem],
          }
        )
      )
    }
    setNewItemLabel('')
    setSaving(false)
  }

  async function deleteItem(templateId: string, itemId: string) {
    const supabase = createClient()
    await supabase.from('checklist_template_items').delete().eq('id', itemId)
    setTemplates((prev) =>
      prev.map((t) =>
        t.id !== templateId ? t : {
          ...t,
          checklist_template_items: t.checklist_template_items.filter((i) => i.id !== itemId),
        }
      )
    )
  }

  async function updateItemLabel(templateId: string, itemId: string, label: string) {
    const supabase = createClient()
    await supabase.from('checklist_template_items').update({ label }).eq('id', itemId)
    setTemplates((prev) =>
      prev.map((t) =>
        t.id !== templateId ? t : {
          ...t,
          checklist_template_items: t.checklist_template_items.map((i) =>
            i.id !== itemId ? i : { ...i, label }
          ),
        }
      )
    )
  }

  return (
    <div className="max-w-3xl">
      <div className="mb-6">
        <h2 className="font-semibold text-gray-900">Checklists de service</h2>
        <p className="text-sm text-gray-500 mt-1">
          Créez des checklists que vos employés utiliseront sur tablette lors des services.
        </p>
      </div>

      <div className="flex gap-5">
        {/* Colonne gauche — liste des templates */}
        <div className="w-52 shrink-0">
          <div className="space-y-1 mb-3">
            {templates.map((t) => (
              <div key={t.id} className="flex items-center gap-1">
                <button
                  onClick={() => setActiveId(t.id)}
                  className={`flex-1 text-left text-sm px-3 py-2 rounded-lg transition-colors truncate ${
                    activeId === t.id ? 'bg-blue-50 text-blue-700 font-medium' : 'text-gray-600 hover:bg-gray-100'
                  }`}
                >
                  <CheckSquare className="inline w-3.5 h-3.5 mr-1.5" />
                  {t.name}
                </button>
                <button onClick={() => deleteTemplate(t.id)} className="shrink-0 text-gray-300 hover:text-red-500 transition-colors p-1">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          {showNewTemplate ? (
            <div className="space-y-2">
              <input
                value={newTemplateName}
                onChange={(e) => setNewTemplateName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && createTemplate()}
                placeholder="Nom de la checklist"
                className="w-full px-2 py-1.5 border border-gray-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                autoFocus
              />
              <div className="flex gap-1">
                <button onClick={createTemplate} disabled={saving} className="text-xs bg-blue-600 text-white px-2 py-1 rounded">
                  Créer
                </button>
                <button onClick={() => setShowNewTemplate(false)} className="text-xs text-gray-500 px-2 py-1 rounded hover:bg-gray-100">
                  Annuler
                </button>
              </div>
            </div>
          ) : (
            <button
              onClick={() => setShowNewTemplate(true)}
              className="flex items-center gap-1.5 text-xs text-blue-600 hover:text-blue-800 font-medium"
            >
              <Plus className="w-3.5 h-3.5" />
              Nouvelle checklist
            </button>
          )}
        </div>

        {/* Colonne droite — items */}
        <div className="flex-1 min-w-0">
          {!activeTemplate ? (
            <div className="text-center py-12 text-gray-400 bg-white rounded-xl border">
              <p className="text-sm">Sélectionnez ou créez une checklist</p>
            </div>
          ) : (
            <div className="bg-white rounded-xl border">
              <div className="px-5 py-4 border-b flex items-center justify-between">
                <h3 className="font-medium text-gray-900">{activeTemplate.name}</h3>
                <span className="text-xs text-gray-400">
                  {activeTemplate.checklist_template_items.length} item{activeTemplate.checklist_template_items.length > 1 ? 's' : ''}
                </span>
              </div>

              <div className="divide-y">
                {activeTemplate.checklist_template_items.map((item) => (
                  <ItemRow
                    key={item.id}
                    item={item}
                    onDelete={() => deleteItem(activeTemplate.id, item.id)}
                    onLabelChange={(label) => updateItemLabel(activeTemplate.id, item.id, label)}
                  />
                ))}
              </div>

              {/* Ajouter un item */}
              <div className="px-5 py-4 border-t flex gap-2">
                <input
                  value={newItemLabel}
                  onChange={(e) => setNewItemLabel(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && addItem()}
                  placeholder="Ajouter un item (ex: Vérifier la pression des pneus)"
                  className="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <button
                  onClick={addItem}
                  disabled={!newItemLabel.trim() || saving}
                  className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white px-3 py-2 rounded-lg text-sm transition-colors"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function ItemRow({
  item,
  onDelete,
  onLabelChange,
}: {
  item: ChecklistTemplateItem
  onDelete: () => void
  onLabelChange: (label: string) => void
}) {
  const [editing, setEditing] = useState(false)
  const [label, setLabel] = useState(item.label)

  function save() {
    if (label.trim() && label !== item.label) onLabelChange(label.trim())
    setEditing(false)
  }

  return (
    <div className="flex items-center gap-3 px-5 py-3">
      <GripVertical className="w-4 h-4 text-gray-300 shrink-0" />
      {editing ? (
        <input
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          onBlur={save}
          onKeyDown={(e) => e.key === 'Enter' && save()}
          className="flex-1 px-2 py-1 border border-blue-400 rounded text-sm focus:outline-none"
          autoFocus
        />
      ) : (
        <span
          className="flex-1 text-sm text-gray-800 cursor-text"
          onDoubleClick={() => setEditing(true)}
        >
          {item.label}
        </span>
      )}
      <button onClick={onDelete} className="shrink-0 text-gray-300 hover:text-red-500 transition-colors">
        <Trash2 className="w-3.5 h-3.5" />
      </button>
    </div>
  )
}
