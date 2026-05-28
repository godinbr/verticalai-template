'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Trash2 } from 'lucide-react'

export default function DeleteServiceButton({ serviceId }: { serviceId: string }) {
  const router = useRouter()
  const [deleting, setDeleting] = useState(false)

  async function handleDelete() {
    if (!confirm('Supprimer ce service définitivement ?')) return
    setDeleting(true)
    const res = await fetch(`/api/services/${serviceId}`, { method: 'DELETE' })
    if (res.ok) {
      router.push('/services')
      router.refresh()
    } else {
      const json = await res.json()
      alert(json.error ?? 'Erreur lors de la suppression')
      setDeleting(false)
    }
  }

  return (
    <button
      onClick={handleDelete}
      disabled={deleting}
      className="flex items-center gap-2 text-sm text-red-600 hover:text-red-800 hover:bg-red-50 disabled:opacity-50 px-3 py-2 rounded-lg transition-colors"
    >
      <Trash2 className="w-4 h-4" />
      {deleting ? 'Suppression...' : 'Supprimer le service'}
    </button>
  )
}
