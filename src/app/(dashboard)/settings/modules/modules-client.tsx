'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import type { Module, EntrepreneurModule, ModuleCategory } from '@/types/database'

const CATEGORY_LABELS: Record<ModuleCategory, string> = {
  communication: 'Communication',
  service: 'Service & Opérations',
  workflow: 'Flux de travail',
  analytics: 'Analytiques',
}

const CATEGORY_ORDER: ModuleCategory[] = ['communication', 'service', 'workflow', 'analytics']

interface Props {
  allModules: Module[]
  activeModules: EntrepreneurModule[]
}

export default function ModulesClient({ allModules, activeModules }: Props) {
  const [moduleStates, setModuleStates] = useState<Record<string, boolean>>(
    Object.fromEntries(
      allModules.map((m) => [
        m.slug,
        m.is_core || (activeModules.find((a) => a.module_slug === m.slug)?.is_active ?? false),
      ])
    )
  )
  const [saving, setSaving] = useState<string | null>(null)
  const [saved, setSaved] = useState<string | null>(null)

  async function toggleModule(slug: string, isCore: boolean) {
    if (isCore) return
    const newValue = !moduleStates[slug]

    // Vérifier les dépendances
    const mod = allModules.find((m) => m.slug === slug)
    if (mod?.requires?.length) {
      for (const req of mod.requires) {
        if (!moduleStates[req]) {
          alert(`Ce module nécessite "${allModules.find((m) => m.slug === req)?.name_fr}" d'être activé d'abord.`)
          return
        }
      }
    }

    // Si on désactive, vérifier qu'aucun module actif ne dépend de celui-ci
    if (!newValue) {
      const dependents = allModules.filter(
        (m) => m.requires?.includes(slug) && moduleStates[m.slug]
      )
      if (dependents.length) {
        alert(`Impossible de désactiver : "${dependents.map((d) => d.name_fr).join('", "')}" dépend de ce module.`)
        return
      }
    }

    setModuleStates((prev) => ({ ...prev, [slug]: newValue }))
    setSaving(slug)

    const supabase = createClient()
    await supabase
      .from('entrepreneur_modules')
      .upsert(
        { module_slug: slug, is_active: newValue },
        { onConflict: 'entrepreneur_id,module_slug' }
      )

    setSaving(null)
    setSaved(slug)
    setTimeout(() => setSaved(null), 2000)
  }

  const grouped = CATEGORY_ORDER.map((cat) => ({
    category: cat,
    label: CATEGORY_LABELS[cat],
    modules: allModules.filter((m) => m.category === cat),
  }))

  return (
    <div className="space-y-8 max-w-2xl">
      <div>
        <h2 className="font-semibold text-gray-900">Fonctionnalités actives</h2>
        <p className="text-sm text-gray-500 mt-1">
          Activez ou désactivez les modules selon les besoins de votre entreprise.
          Les fonctionnalités de base ne peuvent pas être désactivées.
        </p>
      </div>

      {grouped.map(({ category, label, modules }) => (
        <div key={category}>
          <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3">
            {label}
          </h3>
          <div className="bg-white rounded-xl border divide-y">
            {modules.map((mod) => {
              const isActive = moduleStates[mod.slug] ?? false
              const isSaving = saving === mod.slug
              const isSaved = saved === mod.slug

              return (
                <div key={mod.slug} className="flex items-start gap-4 px-5 py-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-gray-900">{mod.name_fr}</span>
                      {mod.is_core && (
                        <span className="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full">
                          Inclus
                        </span>
                      )}
                      {mod.requires?.length > 0 && (
                        <span className="text-xs text-gray-400">
                          · Nécessite : {mod.requires.join(', ')}
                        </span>
                      )}
                    </div>
                    {mod.description_fr && (
                      <p className="text-xs text-gray-500 mt-0.5">{mod.description_fr}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0 mt-0.5">
                    {isSaved && (
                      <span className="text-xs text-green-600 font-medium">Sauvegardé ✓</span>
                    )}
                    <button
                      onClick={() => toggleModule(mod.slug, mod.is_core)}
                      disabled={mod.is_core || isSaving}
                      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none disabled:opacity-50 ${
                        isActive ? 'bg-blue-600' : 'bg-gray-200'
                      }`}
                      aria-label={isActive ? 'Désactiver' : 'Activer'}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                          isActive ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}
