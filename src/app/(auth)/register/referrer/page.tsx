'use client'

import { Suspense, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { Gift } from 'lucide-react'

function ReferrerRegisterForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const refFromUrl = searchParams.get('ref')?.toUpperCase() ?? ''

  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    businessName: '',
    email: '',
    password: '',
    confirmPassword: '',
  })
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [emailSent, setEmailSent] = useState(false)

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)

    if (form.password !== form.confirmPassword) {
      setError('Les mots de passe ne correspondent pas.')
      return
    }
    if (form.password.length < 8) {
      setError('Le mot de passe doit contenir au moins 8 caractères.')
      return
    }
    if (!form.businessName.trim()) {
      setError('Le nom est requis.')
      return
    }

    setLoading(true)
    const supabase = createClient()

    // 1. Créer l'utilisateur Supabase Auth
    // businessName inclus dans les metadata pour que handle_new_user le récupère
    const { data, error: signUpError } = await supabase.auth.signUp({
      email: form.email,
      password: form.password,
      options: {
        emailRedirectTo: `${window.location.origin}/referral`,
        data: {
          first_name:    form.firstName,
          last_name:     form.lastName,
          business_name: form.businessName,
          referrer_only: true,
        },
      },
    })

    if (signUpError) {
      setError(signUpError.message)
      setLoading(false)
      return
    }

    if (!data.user) {
      setError('Erreur lors de la création du compte.')
      setLoading(false)
      return
    }

    if (!data.session) {
      // Confirmation d'email requise → afficher message
      setEmailSent(true)
      setLoading(false)
      return
    }

    // Confirmation désactivée (dev) → continuer le flux normal
    const res = await fetch('/api/auth/register-referrer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        firstName:    form.firstName,
        lastName:     form.lastName,
        businessName: form.businessName,
      }),
    })

    if (!res.ok) {
      const data = await res.json() as { error: string }
      setError(data.error ?? 'Erreur lors de la création du compte.')
      setLoading(false)
      return
    }

    await fetch('/api/referral/register', { method: 'POST' }).catch(() => null)
    router.push('/referral')
    router.refresh()
  }

  if (emailSent) {
    return (
      <div className="bg-white rounded-xl shadow-sm border p-8 text-center space-y-4">
        <div className="text-4xl">📬</div>
        <h2 className="text-lg font-semibold text-gray-900">Vérifiez votre courriel</h2>
        <p className="text-sm text-gray-600">
          Un lien de confirmation a été envoyé à <strong>{form.email}</strong>.
          Cliquez le lien pour activer votre compte parrain.
        </p>
        <p className="text-xs text-gray-400">
          Le courriel peut prendre quelques minutes. Vérifiez vos courriels indésirables.
        </p>
      </div>
    )
  }

  return (
    <div className="bg-white rounded-xl shadow-sm border p-8">
      {/* Bandeau parrain */}
      <div className="flex items-center gap-3 bg-blue-50 border border-blue-200 rounded-lg px-4 py-3 mb-6">
        <Gift className="w-5 h-5 text-blue-600 shrink-0" />
        <div>
          <div className="text-sm font-semibold text-blue-900">Compte parrain gratuit</div>
          <div className="text-xs text-blue-700 mt-0.5">
            Parrainez des garages et recevez 20 % de commission récurrente. Aucun abonnement requis.
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label htmlFor="firstName" className="block text-sm font-medium text-gray-700 mb-1">
              Prénom
            </label>
            <input
              id="firstName"
              name="firstName"
              type="text"
              value={form.firstName}
              onChange={handleChange}
              required
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>
          <div>
            <label htmlFor="lastName" className="block text-sm font-medium text-gray-700 mb-1">
              Nom
            </label>
            <input
              id="lastName"
              name="lastName"
              type="text"
              value={form.lastName}
              onChange={handleChange}
              required
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>
        </div>

        <div>
          <label htmlFor="businessName" className="block text-sm font-medium text-gray-700 mb-1">
            Votre nom ou entreprise
          </label>
          <input
            id="businessName"
            name="businessName"
            type="text"
            value={form.businessName}
            onChange={handleChange}
            required
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            placeholder="Jean Tremblay ou Tremblay Marketing"
          />
        </div>

        <div>
          <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1">
            Courriel
          </label>
          <input
            id="email"
            name="email"
            type="email"
            value={form.email}
            onChange={handleChange}
            required
            autoComplete="email"
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            placeholder="vous@example.com"
          />
        </div>

        <div>
          <label htmlFor="password" className="block text-sm font-medium text-gray-700 mb-1">
            Mot de passe
          </label>
          <input
            id="password"
            name="password"
            type="password"
            value={form.password}
            onChange={handleChange}
            required
            autoComplete="new-password"
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            placeholder="Minimum 8 caractères"
          />
        </div>

        <div>
          <label htmlFor="confirmPassword" className="block text-sm font-medium text-gray-700 mb-1">
            Confirmer le mot de passe
          </label>
          <input
            id="confirmPassword"
            name="confirmPassword"
            type="password"
            value={form.confirmPassword}
            onChange={handleChange}
            required
            autoComplete="new-password"
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            placeholder="••••••••"
          />
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-4 py-3">
            {error}
          </div>
        )}

        {refFromUrl && (
          <div className="bg-green-50 border border-green-200 rounded-lg px-4 py-3 text-sm text-green-800">
            🎉 Vous avez été invité par un partenaire ServAI — code <strong>{refFromUrl}</strong>
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-medium py-2.5 rounded-lg text-sm transition-colors"
        >
          {loading ? 'Création du compte...' : 'Créer mon compte parrain'}
        </button>
      </form>

      <p className="text-center text-sm text-gray-500 mt-6">
        Vous êtes un garage ?{' '}
        <Link href="/register" className="text-blue-600 hover:underline font-medium">
          Créer un compte client ServAI
        </Link>
      </p>

      <p className="text-center text-sm text-gray-500 mt-2">
        Déjà un compte ?{' '}
        <Link href="/login" className="text-blue-600 hover:underline font-medium">
          Se connecter
        </Link>
      </p>
    </div>
  )
}

export default function ReferrerRegisterPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4 py-12">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-gray-900">ServAI</h1>
          <p className="text-gray-500 mt-2">Programme de parrainage</p>
        </div>
        <Suspense fallback={
          <div className="bg-white rounded-xl shadow-sm border p-8 text-center text-gray-400 text-sm">
            Chargement...
          </div>
        }>
          <ReferrerRegisterForm />
        </Suspense>
      </div>
    </div>
  )
}
