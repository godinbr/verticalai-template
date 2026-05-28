'use client'

import { useState, useRef, useEffect } from 'react'
import { X, Search, ChevronDown } from 'lucide-react'

interface ServiceOption {
  id: string
  code: string | null
  name_fr: string
  estimated_duration: number
}

interface Props {
  services: ServiceOption[]
  selected: string[]
  onChange: (ids: string[]) => void
}

export default function ServiceSelect({ services, selected, onChange }: Props) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  // Fermer en cliquant à l'extérieur
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
        setQuery('')
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const selectedServices = services.filter((s) => selected.includes(s.id))

  const filtered = services.filter((s) => {
    if (selected.includes(s.id)) return false // déjà sélectionné
    const q = query.toLowerCase()
    if (!q) return true
    return (
      s.name_fr.toLowerCase().includes(q) ||
      (s.code?.toLowerCase().includes(q) ?? false)
    )
  })

  function addService(id: string) {
    onChange([...selected, id])
    setQuery('')
    inputRef.current?.focus()
  }

  function removeService(id: string) {
    onChange(selected.filter((x) => x !== id))
  }

  return (
    <div ref={containerRef} className="relative">
      {/* Chips des services sélectionnés */}
      {selectedServices.length > 0 && (
        <div className="flex flex-wrap gap-2 mb-2">
          {selectedServices.map((s) => (
            <span
              key={s.id}
              className="inline-flex items-center gap-1.5 bg-blue-100 text-blue-800 text-sm px-2.5 py-1 rounded-full"
            >
              {s.code && (
                <span className="font-mono text-xs bg-blue-200 px-1 rounded">{s.code}</span>
              )}
              {s.name_fr}
              <span className="text-xs text-blue-500 ml-0.5">{s.estimated_duration} min</span>
              <button
                type="button"
                onClick={() => removeService(s.id)}
                className="ml-0.5 text-blue-500 hover:text-blue-800 transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </span>
          ))}
        </div>
      )}

      {/* Champ de recherche */}
      <div
        className="flex items-center gap-2 w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus-within:ring-2 focus-within:ring-blue-500 focus-within:border-transparent bg-white cursor-text"
        onClick={() => { setOpen(true); inputRef.current?.focus() }}
      >
        <Search className="w-4 h-4 text-gray-400 shrink-0" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => { setQuery(e.target.value); setOpen(true) }}
          onFocus={() => setOpen(true)}
          placeholder={selected.length === 0 ? 'Rechercher par nom ou code…' : 'Ajouter un autre service…'}
          className="flex-1 outline-none bg-transparent text-sm placeholder-gray-400"
        />
        <ChevronDown className={`w-4 h-4 text-gray-400 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </div>

      {/* Dropdown */}
      {open && (
        <div className="absolute z-50 mt-1 w-full bg-white border border-gray-200 rounded-xl shadow-lg overflow-hidden">
          {filtered.length === 0 ? (
            <div className="px-4 py-3 text-sm text-gray-400 text-center">
              {query ? `Aucun résultat pour "${query}"` : 'Tous les services sont sélectionnés'}
            </div>
          ) : (
            <ul className="max-h-56 overflow-y-auto divide-y divide-gray-100">
              {filtered.map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()} // éviter blur avant click
                    onClick={() => addService(s.id)}
                    className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-blue-50 transition-colors"
                  >
                    {s.code ? (
                      <span className="font-mono text-xs bg-gray-100 text-gray-600 px-1.5 py-0.5 rounded border w-16 text-center shrink-0">
                        {s.code}
                      </span>
                    ) : (
                      <span className="w-16 shrink-0" />
                    )}
                    <span className="flex-1 text-sm text-gray-800">{s.name_fr}</span>
                    <span className="text-xs text-gray-400 shrink-0">{s.estimated_duration} min</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
