'use client'

import { useState } from 'react'
import { Plus, Trash2, UserCircle } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import type { EntrepreneurUser, UserRole } from '@/types/database'

const ROLE_LABELS: Record<UserRole, string> = {
  owner: 'Propriétaire',
  receptionist: 'Réceptionniste',
  mechanic: 'Mécanicien / Employé',
  admin: 'Administrateur',
}

const ROLE_DESCRIPTIONS: Record<UserRole, string> = {
  owner: 'Accès complet, approbations, paramètres',
  receptionist: 'Check-in/out des clients, agenda',
  mechanic: 'App tablette, checklists',
  admin: 'Accès système complet',
}

interface Props {
  members: EntrepreneurUser[]
  currentUserId: string
}

export default function TeamClient({ members: initialMembers, currentUserId }: Props) {
  const [members, setMembers] = useState(initialMembers)
  const [showInvite, setShowInvite] = useState(false)
  const [invite, setInvite] = useState({ email: '', first_name: '', last_name: '', role: 'mechanic' as UserRole })
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function sendInvite(e: React.FormEvent) {
    e.preventDefault()
    setSending(true)
    setError(null)

    const supabase = createClient()

    // Créer l'utilisateur via invitation Supabase Auth
    const res = await fetch('/api/team/invite', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(invite),
    })

    if (!res.ok) {
      const data = await res.json()
      setError(data.error ?? 'Erreur lors de l\'invitation')
      setSending(false)
      return
    }

    const { member } = await res.json()
    setMembers((prev) => [...prev, member])
    setInvite({ email: '', first_name: '', last_name: '', role: 'mechanic' })
    setShowInvite(false)
    setSending(false)
  }

  async function removeMember(id: string) {
    if (id === currentUserId) return
    if (!confirm('Retirer ce membre de l\'équipe ?')) return
    const supabase = createClient()
    await supabase.from('entrepreneur_users').update({ is_active: false }).eq('id', id)
    setMembers((prev) => prev.map((m) => (m.id === id ? { ...m, is_active: false } : m)))
  }

  const inputClass = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500'

  return (
    <div className="max-w-2xl space-y-5">
      <button
        onClick={() => setShowInvite(!showInvite)}
        className="flex items-center gap-2 text-sm bg-blue-600 hover:bg-blue-700 text-white font-medium px-4 py-2.5 rounded-lg transition-colors"
      >
        <Plus className="w-4 h-4" />
        Inviter un membre
      </button>

      {showInvite && (
        <form onSubmit={sendInvite} className="bg-blue-50 border-2 border-blue-200 rounded-xl p-5 space-y-4">
          <h3 className="font-medium text-gray-900">Inviter un membre</h3>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Prénom</label>
              <input required value={invite.first_name} onChange={(e) => setInvite({ ...invite, first_name: e.target.value })} className={inputClass} />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Nom</label>
              <input required value={invite.last_name} onChange={(e) => setInvite({ ...invite, last_name: e.target.value })} className={inputClass} />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Courriel</label>
            <input type="email" required value={invite.email} onChange={(e) => setInvite({ ...invite, email: e.target.value })} className={inputClass} />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Rôle</label>
            <select value={invite.role} onChange={(e) => setInvite({ ...invite, role: e.target.value as UserRole })} className={inputClass}>
              <option value="receptionist">{ROLE_LABELS.receptionist}</option>
              <option value="mechanic">{ROLE_LABELS.mechanic}</option>
            </select>
            <p className="text-xs text-gray-400 mt-1">{ROLE_DESCRIPTIONS[invite.role]}</p>
          </div>
          {error && <div className="text-sm text-red-600 bg-red-50 border border-red-200 rounded px-3 py-2">{error}</div>}
          <div className="flex gap-2">
            <button type="submit" disabled={sending} className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-medium px-4 py-2 rounded-lg">
              {sending ? 'Envoi...' : 'Envoyer l\'invitation'}
            </button>
            <button type="button" onClick={() => setShowInvite(false)} className="text-gray-600 text-sm px-4 py-2 rounded-lg hover:bg-gray-100">
              Annuler
            </button>
          </div>
        </form>
      )}

      <div className="bg-white rounded-xl border divide-y">
        {members.map((member) => (
          <div key={member.id} className={`flex items-center gap-4 px-5 py-4 ${!member.is_active ? 'opacity-50' : ''}`}>
            <div className="w-9 h-9 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
              <UserCircle className="w-5 h-5 text-gray-400" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="font-medium text-sm text-gray-900">
                {member.first_name} {member.last_name}
                {member.id === currentUserId && (
                  <span className="ml-2 text-xs text-blue-600 font-normal">(vous)</span>
                )}
              </div>
              <div className="text-xs text-gray-500">{member.email}</div>
            </div>
            <div className="shrink-0">
              <span className={`text-xs font-medium px-2.5 py-1 rounded-full ${
                member.role === 'owner' ? 'bg-blue-100 text-blue-700' :
                member.role === 'receptionist' ? 'bg-green-100 text-green-700' :
                'bg-gray-100 text-gray-600'
              }`}>
                {ROLE_LABELS[member.role]}
              </span>
            </div>
            {member.id !== currentUserId && member.role !== 'owner' && member.is_active && (
              <button onClick={() => removeMember(member.id)} className="text-gray-300 hover:text-red-500 transition-colors shrink-0">
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
