'use client'

import { useRef, useState } from 'react'
import { Upload, X, CheckCircle2, AlertCircle } from 'lucide-react'

interface ParsedRow {
  code: string
  name_fr: string
  estimated_duration: number
  default_price: number | null
  requires_quote: boolean
  requires_approval: boolean
  error?: string
}

interface Props {
  onImported: () => void
}

function parseBool(val: string): boolean {
  return ['oui', 'yes', '1', 'true'].includes(val.toLowerCase().trim())
}

function parseCSV(text: string): ParsedRow[] {
  const lines = text.trim().split(/\r?\n/)
  if (lines.length < 2) return []

  // Ignorer la ligne d'en-tête
  return lines.slice(1).map((line) => {
    const cols = line.split(',').map((c) => c.trim().replace(/^"|"$/g, ''))
    const [code, name_fr, duration, price, quote, approval] = cols

    const row: ParsedRow = {
      code: code ?? '',
      name_fr: name_fr ?? '',
      estimated_duration: parseInt(duration) || 60,
      default_price: price ? parseFloat(price) : null,
      requires_quote: parseBool(quote ?? ''),
      requires_approval: parseBool(approval ?? ''),
    }

    if (!row.code) row.error = 'Code manquant'
    else if (!row.name_fr) row.error = 'Nom manquant'
    else if (isNaN(row.estimated_duration) || row.estimated_duration < 5) row.error = 'Durée invalide'

    return row
  }).filter((r) => r.code || r.name_fr)
}

export default function CsvImport({ onImported }: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [rows, setRows] = useState<ParsedRow[] | null>(null)
  const [importing, setImporting] = useState(false)
  const [result, setResult] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  function handleFile(file: File) {
    setResult(null)
    setError(null)
    const reader = new FileReader()
    reader.onload = (e) => {
      const text = e.target?.result as string
      setRows(parseCSV(text))
    }
    reader.readAsText(file, 'UTF-8')
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault()
    const file = e.dataTransfer.files[0]
    if (file) handleFile(file)
  }

  async function handleImport() {
    if (!rows) return
    const valid = rows.filter((r) => !r.error)
    if (!valid.length) return

    setImporting(true)
    setError(null)
    const res = await fetch('/api/settings/service-types/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rows: valid }),
    })
    const json = await res.json()
    setImporting(false)

    if (!res.ok) {
      setError(json.error ?? 'Erreur lors de l\'import')
    } else {
      setResult(`${json.imported} service(s) importé(s) avec succès.`)
      setRows(null)
      onImported()
    }
  }

  const validRows = rows?.filter((r) => !r.error) ?? []
  const invalidRows = rows?.filter((r) => r.error) ?? []

  return (
    <div className="mb-5">
      {!rows ? (
        <div>
          <button
            onClick={() => inputRef.current?.click()}
            onDrop={handleDrop}
            onDragOver={(e) => e.preventDefault()}
            className="flex items-center gap-2 text-sm text-gray-600 hover:text-blue-600 border border-dashed border-gray-300 hover:border-blue-400 px-4 py-2.5 rounded-lg transition-colors"
          >
            <Upload className="w-4 h-4" />
            Importer un fichier CSV
          </button>
          <input
            ref={inputRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
          />
          <p className="text-xs text-gray-400 mt-1.5">
            Colonnes : <code className="bg-gray-100 px-1 rounded">code, nom, durée_minutes, prix, devis_requis, approbation_requise</code>
          </p>
        </div>
      ) : (
        <div className="bg-gray-50 border rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-gray-700">
              Prévisualisation — {validRows.length} valide(s){invalidRows.length > 0 ? `, ${invalidRows.length} erreur(s)` : ''}
            </span>
            <button onClick={() => setRows(null)} className="text-gray-400 hover:text-gray-600">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="bg-white border rounded-lg divide-y max-h-64 overflow-y-auto">
            {rows.map((row, i) => (
              <div key={i} className={`flex items-center gap-3 px-4 py-2.5 text-sm ${row.error ? 'bg-red-50' : ''}`}>
                {row.error
                  ? <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                  : <CheckCircle2 className="w-4 h-4 text-green-500 shrink-0" />
                }
                <span className="font-mono text-xs text-gray-500 w-12 shrink-0">{row.code}</span>
                <span className="flex-1 text-gray-800 truncate">{row.name_fr}</span>
                <span className="text-gray-400 text-xs shrink-0">{row.estimated_duration} min</span>
                {row.default_price != null && (
                  <span className="text-emerald-600 text-xs shrink-0">{row.default_price.toFixed(2)} $</span>
                )}
                {row.error && (
                  <span className="text-red-500 text-xs shrink-0">{row.error}</span>
                )}
              </div>
            ))}
          </div>

          {error && (
            <p className="text-sm text-red-600">{error}</p>
          )}

          <div className="flex gap-2">
            <button
              onClick={handleImport}
              disabled={importing || validRows.length === 0}
              className="flex items-center gap-2 text-sm bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-medium px-4 py-2 rounded-lg transition-colors"
            >
              <Upload className="w-3.5 h-3.5" />
              {importing ? 'Import en cours...' : `Importer ${validRows.length} service(s)`}
            </button>
            <button
              onClick={() => setRows(null)}
              className="text-sm text-gray-500 hover:text-gray-700 px-4 py-2 rounded-lg hover:bg-gray-100 transition-colors"
            >
              Annuler
            </button>
          </div>
        </div>
      )}

      {result && (
        <div className="flex items-center gap-2 mt-2 text-sm text-green-700 bg-green-50 border border-green-200 rounded-lg px-3 py-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {result}
        </div>
      )}
    </div>
  )
}
