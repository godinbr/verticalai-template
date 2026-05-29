'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Mail, Lock, CheckCircle2, AlertCircle } from 'lucide-react'

interface Props {
  currentEmail: string
}

export default function EmailPasswordForm({ currentEmail }: Props) {
  const inputClass = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500'

  // ── Email ────────────────────────────────────────────────────
  const [newEmail, setNewEmail]         = useState('')
  const [emailStatus, setEmailStatus]   = useState<'idle' | 'loading' | 'sent' | 'error'>('idle')
  const [emailError, setEmailError]     = useState('')

  async function handleEmailChange(e: React.FormEvent) {
    e.preventDefault()
    if (!newEmail || newEmail === currentEmail) return
    setEmailStatus('loading')
    setEmailError('')

    const res = await fetch('/api/auth/update-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: newEmail }),
    })
    const data = await res.json() as { ok?: boolean; error?: string }

    if (data.ok) {
      setEmailStatus('sent')
      setNewEmail('')
    } else {
      setEmailStatus('error')
      setEmailError(data.error ?? 'Erreur inconnue.')
    }
  }

  // ── Mot de passe ─────────────────────────────────────────────
  const [passwords, setPasswords]       = useState({ current: '', next: '', confirm: '' })
  const [pwStatus, setPwStatus]         = useState<'idle' | 'loading' | 'done' | 'error'>('idle')
  const [pwError, setPwError]           = useState('')

  async function handlePasswordChange(e: React.FormEvent) {
    e.preventDefault()
    if (passwords.next !== passwords.confirm) {
      setPwError('Les mots de passe ne correspondent pas.')
      setPwStatus('error')
      return
    }
    if (passwords.next.length < 8) {
      setPwError('Le mot de passe doit contenir au moins 8 caractères.')
      setPwStatus('error')
      return
    }
    setPwStatus('loading')
    setPwError('')

    const supabase = createClient()
    const { error } = await supabase.auth.updateUser({ password: passwords.next })

    if (error) {
      setPwStatus('error')
      setPwError(error.message)
    } else {
      setPwStatus('done')
      setPasswords({ current: '', next: '', confirm: '' })
      setTimeout(() => setPwStatus('idle'), 4000)
    }
  }

  return (
    <div className="space-y-8">

      {/* ── Changer l'adresse courriel ─────────────────────── */}
      <div className="bg-white rounded-xl border p-6 max-w-2xl">
        <div className="flex items-center gap-2 mb-5">
          <Mail className="w-4 h-4 text-gray-500" />
          <h3 className="font-semibold text-gray-900">Adresse courriel</h3>
        </div>

        <p className="text-sm text-gray-500 mb-4">
          Courriel actuel : <span className="font-medium text-gray-800">{currentEmail}</span>
        </p>

        {emailStatus === 'sent' ? (
          <div className="flex items-start gap-3 bg-green-50 border border-green-200 rounded-lg px-4 py-3">
            <CheckCircle2 className="w-5 h-5 text-green-600 mt-0.5 shrink-0" />
            <div>
              <p className="text-sm font-semibold text-green-800">Courriel de vérification envoyé</p>
              <p className="text-xs text-green-700 mt-0.5">
                Cliquez le lien dans le courriel pour confirmer votre nouvelle adresse.
                Jusqu'à confirmation, votre ancienne adresse reste active.
              </p>
            </div>
          </div>
        ) : (
          <form onSubmit={handleEmailChange} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Nouvelle adresse courriel
              </label>
              <input
                type="email"
                value={newEmail}
                onChange={e => setNewEmail(e.target.value)}
                required
                className={inputClass}
                placeholder="nouvelle@adresse.com"
              />
            </div>
            {emailStatus === 'error' && (
              <div className="flex items-center gap-2 text-sm text-red-600">
                <AlertCircle className="w-4 h-4 shrink-0" />
                {emailError}
              </div>
            )}
            <button
              type="submit"
              disabled={emailStatus === 'loading' || !newEmail}
              className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-medium px-5 py-2.5 rounded-lg text-sm transition-colors"
            >
              {emailStatus === 'loading' ? 'Envoi...' : 'Changer le courriel'}
            </button>
          </form>
        )}
      </div>

      {/* ── Changer le mot de passe ────────────────────────── */}
      <div className="bg-white rounded-xl border p-6 max-w-2xl">
        <div className="flex items-center gap-2 mb-5">
          <Lock className="w-4 h-4 text-gray-500" />
          <h3 className="font-semibold text-gray-900">Mot de passe</h3>
        </div>

        {pwStatus === 'done' ? (
          <div className="flex items-center gap-3 bg-green-50 border border-green-200 rounded-lg px-4 py-3">
            <CheckCircle2 className="w-5 h-5 text-green-600 shrink-0" />
            <p className="text-sm font-semibold text-green-800">Mot de passe modifié avec succès.</p>
          </div>
        ) : (
          <form onSubmit={handlePasswordChange} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Nouveau mot de passe
              </label>
              <input
                type="password"
                value={passwords.next}
                onChange={e => setPasswords(p => ({ ...p, next: e.target.value }))}
                required
                minLength={8}
                className={inputClass}
                placeholder="Minimum 8 caractères"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Confirmer le nouveau mot de passe
              </label>
              <input
                type="password"
                value={passwords.confirm}
                onChange={e => setPasswords(p => ({ ...p, confirm: e.target.value }))}
                required
                className={inputClass}
                placeholder="••••••••"
              />
            </div>
            {pwStatus === 'error' && (
              <div className="flex items-center gap-2 text-sm text-red-600">
                <AlertCircle className="w-4 h-4 shrink-0" />
                {pwError}
              </div>
            )}
            <button
              type="submit"
              disabled={pwStatus === 'loading'}
              className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-medium px-5 py-2.5 rounded-lg text-sm transition-colors"
            >
              {pwStatus === 'loading' ? 'Enregistrement...' : 'Changer le mot de passe'}
            </button>
          </form>
        )}
      </div>

    </div>
  )
}
