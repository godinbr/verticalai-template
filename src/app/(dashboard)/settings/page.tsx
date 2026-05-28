'use client'

import { useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { useLocale } from '@/lib/i18n/locale-context'
import { ImageIcon, Upload, X } from 'lucide-react'
import Image from 'next/image'
import type { Entrepreneur } from '@/types/database'

export default function SettingsGeneralPage() {
  const router = useRouter()
  const { t } = useLocale()
  const fileInputRef = useRef<HTMLInputElement>(null)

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
    agent_language: 'fr',
    google_review_url: '',
    tps_number: '',
    tvq_number: '',
  })
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  // Méthodes de paiement
  const ALL_PAYMENT_METHODS = [
    { value: 'cash',             label: 'Comptant' },
    { value: 'debit',            label: 'Carte de débit / Interac (terminal)' },
    { value: 'credit_card',      label: 'Carte de crédit (terminal)' },
    { value: 'interac_transfer', label: 'Virement Interac par courriel' },
    { value: 'bank_transfer',    label: 'Virement bancaire' },
    { value: 'check',            label: 'Chèque' },
    { value: 'stripe',           label: 'Paiement en ligne (lien Stripe)' },
  ]
  const [enabledMethods, setEnabledMethods] = useState<string[]>(
    ALL_PAYMENT_METHODS.map(m => m.value)
  )

  // Logo
  const [logoUrl, setLogoUrl] = useState<string | null>(null)
  const [uploadingLogo, setUploadingLogo] = useState(false)
  const [logoError, setLogoError] = useState<string | null>(null)

  useEffect(() => {
    const supabase = createClient()
    supabase.from('entrepreneurs').select('*').single().then(({ data }) => {
      if (data) {
        setEntrepreneur(data as Entrepreneur)
        setLogoUrl(data.logo_url ?? null)
        setForm({
          business_name: data.business_name ?? '',
          phone: data.phone ?? '',
          forwarding_phone_number: data.forwarding_phone_number ?? '',
          address: data.address ?? '',
          city: data.city ?? '',
          country: data.country ?? 'CA',
          timezone: data.timezone ?? 'America/Toronto',
          locale: data.locale ?? 'fr',
          agent_language: data.agent_language ?? data.locale ?? 'fr',
          google_review_url: data.google_review_url ?? '',
          tps_number: data.tps_number ?? '',
          tvq_number: data.tvq_number ?? '',
        })
        if (data.enabled_payment_methods?.length) {
          setEnabledMethods(data.enabled_payment_methods)
        }
      }
    })
  }, [])

  function handleChange(e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }))
  }

  function handlePhoneBlur(e: React.FocusEvent<HTMLInputElement>) {
    const raw = e.target.value.replace(/[\s\-().]/g, '')
    if (!raw) return
    let formatted = raw
    if (!raw.startsWith('+')) {
      if (raw.length === 10) formatted = `+1${raw}`
      else if (raw.length === 11 && raw.startsWith('1')) formatted = `+${raw}`
    }
    setForm((prev) => ({ ...prev, forwarding_phone_number: formatted }))
  }

  function isValidE164(phone: string) {
    return /^\+[1-9]\d{7,14}$/.test(phone)
  }

  async function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file || !entrepreneur) return

    if (file.size > 2 * 1024 * 1024) {
      setLogoError('Le fichier dépasse 2 MB.')
      return
    }

    setUploadingLogo(true)
    setLogoError(null)
    const supabase = createClient()

    const ext = file.name.split('.').pop()?.toLowerCase() ?? 'png'
    const path = `${entrepreneur.id}/logo.${ext}`

    const { error: uploadError } = await supabase.storage
      .from('entrepreneur-logos')
      .upload(path, file, { upsert: true, contentType: file.type })

    if (uploadError) {
      setLogoError(uploadError.message)
      setUploadingLogo(false)
      return
    }

    const { data: { publicUrl } } = supabase.storage
      .from('entrepreneur-logos')
      .getPublicUrl(path)

    // Ajouter un cache-buster pour forcer le rechargement de l'image
    const urlWithCacheBust = `${publicUrl}?t=${Date.now()}`

    await supabase
      .from('entrepreneurs')
      .update({ logo_url: urlWithCacheBust })
      .eq('id', entrepreneur.id)

    setLogoUrl(urlWithCacheBust)
    setUploadingLogo(false)

    // Rafraîchir le layout (sidebar) pour afficher le nouveau logo
    router.refresh()
  }

  async function handleLogoRemove() {
    if (!entrepreneur) return
    const supabase = createClient()
    await supabase.from('entrepreneurs').update({ logo_url: null }).eq('id', entrepreneur.id)
    setLogoUrl(null)
    if (fileInputRef.current) fileInputRef.current.value = ''
    router.refresh()
  }

  function toggleMethod(value: string) {
    setEnabledMethods(prev =>
      prev.includes(value) ? prev.filter(m => m !== value) : [...prev, value]
    )
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    const supabase = createClient()
    await supabase
      .from('entrepreneurs')
      .update({ ...form, enabled_payment_methods: enabledMethods })
      .eq('id', entrepreneur!.id)
    setSaving(false)
    setSaved(true)
    setTimeout(() => setSaved(false), 3000)
    router.refresh()
  }

  const inputClass = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500'
  const labelClass = 'block text-sm font-medium text-gray-700 mb-1'

  return (
    <div className="bg-white rounded-xl border p-6 max-w-2xl">
      <h2 className="font-semibold text-gray-900 mb-6">{t.settings.subtitle}</h2>

      {/* ─── Logo ─────────────────────────────────────────────── */}
      <div className="pb-6 mb-6 border-b">
        <label className={labelClass}>Logo de l&apos;entreprise</label>
        <div className="flex items-center gap-5 mt-2">
          {/* Aperçu */}
          <div className="w-20 h-20 rounded-xl border-2 border-dashed border-gray-200 flex items-center justify-center overflow-hidden bg-gray-50 shrink-0">
            {logoUrl ? (
              <Image
                src={logoUrl}
                alt="Logo"
                width={80}
                height={80}
                className="w-full h-full object-contain"
                unoptimized
              />
            ) : (
              <ImageIcon className="w-8 h-8 text-gray-300" />
            )}
          </div>

          <div className="space-y-2">
            <label className="cursor-pointer">
              <span className={`inline-flex items-center gap-2 text-sm bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 font-medium px-4 py-2 rounded-lg transition-colors ${uploadingLogo ? 'opacity-60 cursor-not-allowed' : ''}`}>
                <Upload className="w-4 h-4" />
                {uploadingLogo ? 'Téléversement…' : 'Choisir un logo'}
              </span>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/svg+xml"
                className="hidden"
                disabled={uploadingLogo}
                onChange={handleLogoUpload}
              />
            </label>

            <p className="text-xs text-gray-400">JPG, PNG, WebP, SVG — max 2 Mo</p>

            {logoUrl && (
              <button
                type="button"
                onClick={handleLogoRemove}
                className="inline-flex items-center gap-1 text-xs text-red-500 hover:text-red-700 transition-colors"
              >
                <X className="w-3 h-3" />
                Supprimer le logo
              </button>
            )}

            {logoError && (
              <p className="text-xs text-red-600">{logoError}</p>
            )}
          </div>
        </div>
      </div>

      {/* ─── Formulaire principal ─────────────────────────────── */}
      <form onSubmit={handleSave} className="space-y-5">
        <div>
          <label className={labelClass}>{t.settings.fields.businessName}</label>
          <input name="business_name" value={form.business_name} onChange={handleChange} required className={inputClass} />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>{t.settings.fields.mainPhone}</label>
            <input name="phone" value={form.phone} onChange={handleChange} className={inputClass} placeholder="+15149954736" />
            <p className="text-xs text-gray-400 mt-1">
              Format international requis : <code className="font-mono">+15149954736</code><br />
              Affiché sur les communications envoyées aux clients.
            </p>
          </div>
          <div>
            <label className={labelClass}>{t.settings.fields.city}</label>
            <input name="city" value={form.city} onChange={handleChange} className={inputClass} />
          </div>
        </div>

        <div className="border rounded-lg p-4 bg-blue-50 space-y-2">
          <label className={labelClass}>
            📞 {t.settings.fields.forwardingPhone}
          </label>
          <div className="relative">
            <input
              name="forwarding_phone_number"
              value={form.forwarding_phone_number}
              onChange={handleChange}
              onBlur={handlePhoneBlur}
              className={`${inputClass} pr-24`}
              placeholder="+15149954736"
            />
            {form.forwarding_phone_number && (
              <span className={`absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium ${
                isValidE164(form.forwarding_phone_number) ? 'text-green-600' : 'text-red-500'
              }`}>
                {isValidE164(form.forwarding_phone_number) ? '✓ Format valide' : '✗ Format invalide'}
              </span>
            )}
          </div>
          <div className="bg-blue-100 rounded-lg px-3 py-2 text-xs text-blue-800 space-y-1">
            <p className="font-semibold">Format requis : +15149954736</p>
            <ul className="list-disc list-inside space-y-0.5 text-blue-700">
              <li>Commencer par <code className="font-mono bg-blue-200 px-1 rounded">+1</code> (Canada / États-Unis) suivi de 10 chiffres</li>
              <li>Aucun espace, tiret ou parenthèse — chiffres seulement</li>
            </ul>
            <p className="text-blue-600 italic">Si vous entrez 10 chiffres sans le +1, la correction est automatique.</p>
          </div>
          <p className="text-xs text-blue-700">
            Quand un client demande à parler à un humain, l&apos;agent IA transfère l&apos;appel vers ce numéro (votre cellulaire ou ligne directe).
            Après avoir modifié ce numéro, resynchronisez l&apos;agent dans{' '}
            <a href="/settings/integrations" className="underline font-medium">Intégrations</a>.
          </p>
        </div>

        <div>
          <label className={labelClass}>{t.settings.fields.address}</label>
          <input name="address" value={form.address} onChange={handleChange} className={inputClass} />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>{t.settings.fields.timezone}</label>
            <select name="timezone" value={form.timezone} onChange={handleChange} className={inputClass}>
              <option value="America/Toronto">Est (Toronto)</option>
              <option value="America/Montreal">Est (Montréal)</option>
              <option value="America/Vancouver">Pacifique (Vancouver)</option>
              <option value="America/Winnipeg">Centre (Winnipeg)</option>
              <option value="America/Halifax">Atlantique (Halifax)</option>
            </select>
          </div>
          <div>
            <label className={labelClass}>{t.settings.fields.uiLanguage}</label>
            <select name="locale" value={form.locale} onChange={handleChange} className={inputClass}>
              <option value="fr">Français</option>
              <option value="en">English</option>
              <option value="es">Español</option>
            </select>
            <p className="text-xs text-gray-400 mt-1">{t.settings.fields.uiLanguageHint}</p>
          </div>
        </div>

        <div>
          <label className={labelClass}>{t.settings.fields.agentLanguage}</label>
          <select name="agent_language" value={form.agent_language} onChange={handleChange} className={inputClass}>
            <option value="fr">Français</option>
            <option value="en">English</option>
            <option value="es">Español</option>
          </select>
          <p className="text-xs text-gray-400 mt-1">{t.settings.fields.agentLanguageHint}</p>
        </div>

        <div className="border-t pt-5">
          <label className={labelClass}>{t.settings.fields.googleReview}</label>
          <input
            name="google_review_url"
            value={form.google_review_url}
            onChange={handleChange}
            className={inputClass}
            placeholder="https://g.page/r/..."
          />
          <p className="text-xs text-gray-400 mt-1">
            {t.settings.fields.googleReviewHint}
          </p>
        </div>

        {/* ─── Méthodes de paiement ────────────────────────── */}
        <div className="border-t pt-5 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-gray-800 mb-0.5">Méthodes de paiement acceptées</h3>
            <p className="text-xs text-gray-400">Seules les méthodes cochées apparaîtront lors de l&apos;enregistrement d&apos;un paiement sur une facture.</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {ALL_PAYMENT_METHODS.map(({ value, label }) => (
              <label
                key={value}
                className={`flex items-center gap-3 px-4 py-3 rounded-lg border-2 cursor-pointer transition-colors ${
                  enabledMethods.includes(value)
                    ? 'border-blue-500 bg-blue-50'
                    : 'border-gray-200 hover:border-gray-300 bg-white'
                }`}
              >
                <input
                  type="checkbox"
                  checked={enabledMethods.includes(value)}
                  onChange={() => toggleMethod(value)}
                  className="w-4 h-4 accent-blue-600"
                />
                <span className={`text-sm ${enabledMethods.includes(value) ? 'text-blue-800 font-medium' : 'text-gray-600'}`}>
                  {label}
                </span>
              </label>
            ))}
          </div>
          {enabledMethods.length === 0 && (
            <p className="text-xs text-amber-600">⚠️ Aucune méthode sélectionnée — les clients ne pourront pas payer leurs factures.</p>
          )}
        </div>

        {/* ─── Informations fiscales ─────────────────────────── */}
        <div className="border-t pt-5 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-gray-800 mb-0.5">Informations fiscales</h3>
            <p className="text-xs text-gray-400">Ces numéros apparaîtront sur vos factures clients, à côté des montants de taxes.</p>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Numéro TPS (fédéral)</label>
              <input
                name="tps_number"
                value={form.tps_number}
                onChange={handleChange}
                className={inputClass}
                placeholder="Ex : 123456789 RT0001"
              />
              <p className="text-xs text-gray-400 mt-1">Taxe sur les produits et services — 5 %</p>
            </div>
            <div>
              <label className={labelClass}>Numéro TVQ (provincial)</label>
              <input
                name="tvq_number"
                value={form.tvq_number}
                onChange={handleChange}
                className={inputClass}
                placeholder="Ex : 1234567890 TQ0001"
              />
              <p className="text-xs text-gray-400 mt-1">Taxe de vente du Québec — 9,975 %</p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={saving}
            className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-medium px-5 py-2.5 rounded-lg text-sm transition-colors"
          >
            {saving ? t.common.saving : t.common.save}
          </button>
          {saved && <span className="text-sm text-green-600 font-medium">{t.common.saved}</span>}
        </div>
      </form>
    </div>
  )
}
