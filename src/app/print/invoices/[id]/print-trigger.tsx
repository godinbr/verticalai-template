'use client'

import { useEffect } from 'react'

// Déclenche window.print() automatiquement au chargement
export default function PrintTrigger() {
  useEffect(() => {
    const timer = setTimeout(() => window.print(), 500)
    return () => clearTimeout(timer)
  }, [])
  return null
}

// Bouton Imprimer (manuel)
export function PrintButton() {
  return (
    <button
      onClick={() => window.print()}
      style={{
        background: '#2563eb', color: '#fff', border: 'none',
        borderRadius: 7, padding: '8px 18px', fontSize: 13, fontWeight: 600, cursor: 'pointer',
      }}
    >
      🖨 Imprimer / PDF
    </button>
  )
}

// Bouton Fermer
export function CloseButton() {
  return (
    <button
      onClick={() => window.close()}
      style={{
        background: 'transparent', color: '#94a3b8',
        border: '1px solid #334155', borderRadius: 7,
        padding: '8px 14px', fontSize: 13, cursor: 'pointer',
      }}
    >
      Fermer
    </button>
  )
}
