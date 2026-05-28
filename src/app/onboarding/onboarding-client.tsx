'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  Car, Scissors, Wrench, Heart, Stethoscope, Settings,
  Check, ChevronRight, ChevronLeft
} from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import type { IndustryProfile, Module } from '@/types/database'

const PROFILE_ICONS: Record<string, React.ElementType> = {
  car: Car,
  scissors: Scissors,
  wrench: Wrench,
  heart: Heart,
  stethoscope: Stethoscope,
  settings: Settings,
}

interface Props {
  profiles: IndustryProfile[]
  modules: Module[]
}

export default function OnboardingClient({ profiles, modules }: Props) {
  const router = useRouter()
  const [step, setStep] = useState<'profile' | 'modules' | 'saving'>('profile')
  const [selectedProfile, setSelectedProfile] = useState<IndustryProfile | null>(null)
  const [activeModules, setActiveModules] = useState<Set<string>>(new Set())
  const [saving, setSaving] = useState(false)
  const [savingStep, setSavingStep] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  function selectProfile(profile: IndustryProfile) {
    setSelectedProfile(profile)
    setActiveModules(new Set(profile.modules_default as string[]))
  }

  function toggleModule(slug: string, isCore: boolean) {
    if (isCore) return // modules core non modifiables
    setActiveModules((prev) => {
      const next = new Set(prev)
      if (next.has(slug)) {
        next.delete(slug)
      } else {
        next.add(slug)
      }
      return next
    })
  }

  async function handleSave() {
    if (!selectedProfile) return
    setSaving(true)
    setError(null)

    try {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) throw new Error('Non authentifié')

      // Récupérer l'entrepreneur lié
      const { data: entrepreneur, error: entErr } = await supabase
        .from('entrepreneurs')
        .select('id')
        .single()
      if (entErr || !entrepreneur) throw new Error('Entrepreneur introuvable')

      const entrepreneurId = entrepreneur.id

      // Mettre à jour le profil de l'entrepreneur
      await supabase
        .from('entrepreneurs')
        .update({
          industry_profile_id: selectedProfile.id,
          onboarding_completed: true,
        })
        .eq('id', entrepreneurId)

      // Insérer les modules configurés
      setSavingStep('Configuration des fonctionnalités...')
      const moduleRows = modules.map((mod) => ({
        entrepreneur_id: entrepreneurId,
        module_slug: mod.slug,
        is_active: mod.is_core || activeModules.has(mod.slug),
        config: (selectedProfile.config_default as Record<string, unknown>)[mod.slug] ?? {},
      }))

      await supabase
        .from('entrepreneur_modules')
        .upsert(moduleRows, { onConflict: 'entrepreneur_id,module_slug' })

      // Provisionner un numéro Twilio dédié
      setSavingStep('Attribution de votre numéro de téléphone...')
      await fetch('/api/twilio/provision', { method: 'POST' })

      router.push('/dashboard')
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Une erreur est survenue.')
      setSaving(false)
    }
  }

  const optionalModules = modules.filter((m) => !m.is_core)
  const coreModules = modules.filter((m) => m.is_core)

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b px-6 py-4">
        <div className="max-w-3xl mx-auto flex items-center justify-between">
          <h1 className="text-xl font-bold text-gray-900">ServAI</h1>
          <div className="flex items-center gap-3 text-sm">
            <span className={`font-medium ${step === 'profile' ? 'text-blue-600' : 'text-gray-400'}`}>
              1. Type d'activité
            </span>
            <ChevronRight className="w-4 h-4 text-gray-300" />
            <span className={`font-medium ${step === 'modules' ? 'text-blue-600' : 'text-gray-400'}`}>
              2. Fonctionnalités
            </span>
          </div>
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-6 py-10">

        {/* ÉTAPE 1 — Sélection du profil */}
        {step === 'profile' && (
          <>
            <div className="mb-8">
              <h2 className="text-2xl font-bold text-gray-900">Quel type de service offrez-vous ?</h2>
              <p className="text-gray-500 mt-2">
                Nous activerons automatiquement les fonctionnalités recommandées pour votre secteur.
                Vous pourrez tout ajuster ensuite.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {profiles.map((profile) => {
                const Icon = PROFILE_ICONS[profile.icon ?? 'settings'] ?? Settings
                const isSelected = selectedProfile?.id === profile.id

                return (
                  <button
                    key={profile.id}
                    onClick={() => selectProfile(profile)}
                    className={`flex items-center gap-4 p-5 rounded-xl border-2 text-left transition-all ${
                      isSelected
                        ? 'border-blue-600 bg-blue-50'
                        : 'border-gray-200 bg-white hover:border-gray-300'
                    }`}
                  >
                    <div className={`p-3 rounded-lg ${isSelected ? 'bg-blue-100' : 'bg-gray-100'}`}>
                      <Icon className={`w-6 h-6 ${isSelected ? 'text-blue-600' : 'text-gray-600'}`} />
                    </div>
                    <div>
                      <div className="font-medium text-gray-900">{profile.name_fr}</div>
                      <div className="text-sm text-gray-500 mt-0.5">
                        {(profile.modules_default as string[]).length} fonctionnalités incluses
                      </div>
                    </div>
                    {isSelected && (
                      <Check className="w-5 h-5 text-blue-600 ml-auto shrink-0" />
                    )}
                  </button>
                )
              })}
            </div>

            <div className="mt-8 flex justify-end">
              <button
                onClick={() => setStep('modules')}
                disabled={!selectedProfile}
                className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white font-medium px-6 py-2.5 rounded-lg text-sm transition-colors"
              >
                Continuer
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </>
        )}

        {/* ÉTAPE 2 — Configuration des modules */}
        {step === 'modules' && (
          <>
            <div className="mb-8">
              <h2 className="text-2xl font-bold text-gray-900">Fonctionnalités actives</h2>
              <p className="text-gray-500 mt-2">
                Les modules recommandés pour <strong>{selectedProfile?.name_fr}</strong> sont
                déjà sélectionnés. Vous pouvez ajuster selon vos besoins.
              </p>
            </div>

            {/* Modules core */}
            <div className="mb-6">
              <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3">
                Fonctionnalités incluses (toujours actives)
              </h3>
              <div className="space-y-2">
                {coreModules.map((mod) => (
                  <div
                    key={mod.slug}
                    className="flex items-center gap-4 p-4 bg-white border rounded-lg opacity-75"
                  >
                    <div className="w-5 h-5 rounded bg-blue-600 flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3 text-white" />
                    </div>
                    <div>
                      <div className="text-sm font-medium text-gray-900">{mod.name_fr}</div>
                      {mod.description_fr && (
                        <div className="text-xs text-gray-500 mt-0.5">{mod.description_fr}</div>
                      )}
                    </div>
                    <span className="ml-auto text-xs text-gray-400 shrink-0">Inclus</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Modules optionnels */}
            <div>
              <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3">
                Fonctionnalités optionnelles
              </h3>
              <div className="space-y-2">
                {optionalModules.map((mod) => {
                  const isActive = activeModules.has(mod.slug)
                  return (
                    <button
                      key={mod.slug}
                      onClick={() => toggleModule(mod.slug, mod.is_core)}
                      className={`w-full flex items-center gap-4 p-4 rounded-lg border-2 text-left transition-all ${
                        isActive
                          ? 'border-blue-200 bg-blue-50'
                          : 'border-gray-200 bg-white hover:border-gray-300'
                      }`}
                    >
                      <div className={`w-5 h-5 rounded border-2 flex items-center justify-center shrink-0 transition-colors ${
                        isActive ? 'bg-blue-600 border-blue-600' : 'border-gray-300'
                      }`}>
                        {isActive && <Check className="w-3 h-3 text-white" />}
                      </div>
                      <div>
                        <div className="text-sm font-medium text-gray-900">{mod.name_fr}</div>
                        {mod.description_fr && (
                          <div className="text-xs text-gray-500 mt-0.5">{mod.description_fr}</div>
                        )}
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>

            {error && (
              <div className="mt-6 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-4 py-3">
                {error}
              </div>
            )}

            <div className="mt-8 flex items-center justify-between">
              <button
                onClick={() => setStep('profile')}
                className="flex items-center gap-2 text-gray-600 hover:text-gray-900 text-sm font-medium"
              >
                <ChevronLeft className="w-4 h-4" />
                Retour
              </button>
              <button
                onClick={handleSave}
                disabled={saving}
                className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-medium px-6 py-2.5 rounded-lg text-sm transition-colors"
              >
                {saving ? (savingStep ?? 'Enregistrement...') : 'Accéder à mon tableau de bord'}
                {!saving && <ChevronRight className="w-4 h-4" />}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
