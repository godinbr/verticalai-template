'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import type { Client, ContactChannel, LanguageCode } from '@/types/database'

interface Props {
  client?: Client
  entrepreneurId?: string
}

export default function ClientForm({ client, entrepreneurId }: Props) {
  const router = useRouter()
  const isEdit = !!client

  const [form, setForm] = useState({
    first_name: client?.first_name ?? '',
    last_name: client?.last_name ?? '',
    email: client?.email ?? '',
    phone: client?.phone ?? '',
    preferred_channel: (client?.preferred_channel ?? 'sms') as ContactChannel,
    preferred_language: (client?.preferred_language ?? 'fr') as LanguageCode,
    notes: client?.notes ?? '',
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function handleChange(e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError(null)

    const supabase = createClient()

    // Les champs optionnels vides doivent être null, jamais une chaîne vide.
    // La contrainte unique (entrepreneur_id, email) autorise plusieurs NULL
    // mais bloquerait plusieurs '' identiques.
    const payload = {
      ...form,
      email: form.email.trim() || null,
      phone: form.phone.trim() || null,
      notes: form.notes.trim() || null,
    }

    if (isEdit) {
      const { error } = await supabase
        .from('clients')
        .update(payload)
        .eq('id', client.id)

      if (error) { setError(error.message); setSaving(false); return }
    } else {
      const { error } = await supabase
        .from('clients')
        .insert({ ...payload, entrepreneur_id: entrepreneurId })

      if (error) { setError(error.message); setSaving(false); return }
    }

    router.push('/clients')
    router.refresh()
  }

  const inputClass = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent'
  const labelClass = 'block text-sm font-medium text-gray-700 mb-1'

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className={labelClass}>Prénom</label>
          <input name="first_name" value={form.first_name} onChange={handleChange} required className={inputClass} />
        </div>
        <div>
          <label className={labelClass}>Nom</label>
          <input name="last_name" value={form.last_name} onChange={handleChange} required className={inputClass} />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className={labelClass}>Téléphone</label>
          <input name="phone" type="tel" value={form.phone} onChange={handleChange} className={inputClass} placeholder="+1 514 000-0000" />
        </div>
        <div>
          <label className={labelClass}>Courriel</label>
          <input name="email" type="email" value={form.email} onChange={handleChange} className={inputClass} />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className={labelClass}>Canal de communication préféré</label>
          <select name="preferred_channel" value={form.preferred_channel} onChange={handleChange} className={inputClass}>
            <option value="sms">Texto (SMS)</option>
            <option value="call">Appel téléphonique</option>
            <option value="email">Courriel</option>
          </select>
        </div>
        <div>
          <label className={labelClass}>Langue préférée</label>
          <select name="preferred_language" value={form.preferred_language} onChange={handleChange} className={inputClass}>
            <option value="fr">Français</option>
            <option value="en">English</option>
            <option value="es">Español</option>
          </select>
        </div>
      </div>

      <div>
        <label className={labelClass}>Notes internes</label>
        <textarea
          name="notes"
          value={form.notes}
          onChange={handleChange}
          rows={3}
          className={inputClass}
          placeholder="Notes visibles uniquement par l'équipe..."
        />
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-4 py-3">{error}</div>
      )}

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={saving}
          className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-medium px-5 py-2.5 rounded-lg text-sm transition-colors"
        >
          {saving ? 'Enregistrement...' : isEdit ? 'Sauvegarder' : 'Créer le client'}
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
