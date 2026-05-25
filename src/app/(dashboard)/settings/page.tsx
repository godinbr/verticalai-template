'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import type { Entrepreneur } from '@/types/database'

export default function SettingsGeneralPage() {
  const [entrepreneur, setEntrepreneur] = useState<Entrepreneur | null>(null)
  const [form, setForm] = useState({
    business_name: '',
    phone: '',
    forwarding_phone_number: '',
    address: '',
    city: '',
    country: 'CA',
    timezone: 'America/Toronto',
    locale: 'fr',
    google_review_url: '',
  })
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    const supabase = createClient()
    supabase.from('entrepreneurs').select('*').single().then(({ data }) => {
      if (data) {
        setEntrepreneur(data as Entrepreneur)
        setForm({
          business_name: data.business_name ?? '',
          phone: data.phone ?? '',
          forwarding_phone_number: data.forwarding_phone_number ?? '',
          address: data.address ?? '',
          city: data.city ?? '',
          country: data.country ?? 'CA',
          timezone: data.timezone ?? 'America/Toronto',
          locale: data.locale ?? 'fr',
          google_review_url: data.google_review_url ?? '',
        })
      }
    })
  }, [])

  function handleChange(e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }))
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    const supabase = createClient()
    await supabase.from('entrepreneurs').update(form).eq('id', entrepreneur!.id)
    setSaving(false)
    setSaved(true)
    setTimeout(() => setSaved(false), 3000)
  }

  const inputClass = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500'
  const labelClass = 'block text-sm font-medium text-gray-700 mb-1'

  return (
    <div className="bg-white rounded-xl border p-6 max-w-2xl">
      <h2 className="font-semibold text-gray-900 mb-6">Informations de l'entreprise</h2>
      <form onSubmit={handleSave} className="space-y-5">
        <div>
          <label className={labelClass}>Nom de l'entreprise</label>
          <input name="business_name" value={form.business_name} onChange={handleChange} required className={inputClass} />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>Téléphone principal</label>
            <input name="phone" value={form.phone} onChange={handleChange} className={inputClass} placeholder="+1 514 000-0000" />
            <p className="text-xs text-gray-400 mt-1">Affiché sur les communications envoyées aux clients (factures, confirmations).</p>
          </div>
          <div>
            <label className={labelClass}>Ville</label>
            <input name="city" value={form.city} onChange={handleChange} className={inputClass} />
          </div>
        </div>

        <div className="border rounded-lg p-4 bg-blue-50 space-y-2">
          <label className={labelClass}>
            📞 Numéro de transfert d'appel
          </label>
          <input
            name="forwarding_phone_number"
            value={form.forwarding_phone_number}
            onChange={handleChange}
            className={inputClass}
            placeholder="+1 514 000-0000"
          />
          <p className="text-xs text-blue-700">
            Quand un client demande à parler à un humain, l'agent IA transfère l'appel vers ce numéro (votre cellulaire ou ligne directe).
            Après avoir modifié ce numéro, resynchronisez l'agent dans{' '}
            <a href="/settings/integrations" className="underline font-medium">Intégrations</a>.
          </p>
        </div>
        <div>
          <label className={labelClass}>Adresse</label>
          <input name="address" value={form.address} onChange={handleChange} className={inputClass} />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>Fuseau horaire</label>
            <select name="timezone" value={form.timezone} onChange={handleChange} className={inputClass}>
              <option value="America/Toronto">Est (Toronto)</option>
              <option value="America/Montreal">Est (Montréal)</option>
              <option value="America/Vancouver">Pacifique (Vancouver)</option>
              <option value="America/Winnipeg">Centre (Winnipeg)</option>
              <option value="America/Halifax">Atlantique (Halifax)</option>
            </select>
          </div>
          <div>
            <label className={labelClass}>Langue par défaut</label>
            <select name="locale" value={form.locale} onChange={handleChange} className={inputClass}>
              <option value="fr">Français</option>
              <option value="en">English</option>
              <option value="es">Español</option>
            </select>
          </div>
        </div>

        <div className="border-t pt-5">
          <label className={labelClass}>Lien Google Business (pour les avis)</label>
          <input
            name="google_review_url"
            value={form.google_review_url}
            onChange={handleChange}
            className={inputClass}
            placeholder="https://g.page/r/..."
          />
          <p className="text-xs text-gray-400 mt-1">
            Ce lien est envoyé aux clients satisfaits après le sondage de satisfaction.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={saving}
            className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-medium px-5 py-2.5 rounded-lg text-sm transition-colors"
          >
            {saving ? 'Enregistrement...' : 'Sauvegarder'}
          </button>
          {saved && <span className="text-sm text-green-600 font-medium">Sauvegardé ✓</span>}
        </div>
      </form>
    </div>
  )
}
