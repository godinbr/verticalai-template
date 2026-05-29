'use client'

import { useState, useRef } from 'react'
import { Upload, X, Check, AlertCircle } from 'lucide-react'

interface ParsedItem {
  checklist_name: string
  section_label: string
  item_label: string
  sort_order: number
  error?: string
}

interface Props {
  onImported: () => void
}

export default function CsvImportChecklist({ onImported }: Props) {
  const [showPanel, setShowPanel] = useState(false)
  const [rows, setRows] = useState<ParsedItem[]>([])
  const [importing, setImporting] = useState(false)
  const [result, setResult] = useState<{ inserted: number } | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  function parseFile(file: File) {
    const reader = new FileReader()
    reader.onload = (e) => {
      const text = e.target?.result as string
      const lines = text.split(/\r?\n/).filter(Boolean)
      const header = lines[0]?.toLowerCase()
      const startIdx = header?.includes('checklist') ? 1 : 0

      const parsed: ParsedItem[] = lines.slice(startIdx).map((line, i) => {
        const cols = line.split(',').map((c) => c.trim().replace(/^"|"$/g, ''))
        const [checklist_name = '', section_label = '', item_label = '', sort_order_str = ''] = cols
        const sort_order = parseInt(sort_order_str, 10) || i
        const error = !checklist_name
          ? 'Nom de checklist manquant'
          : !item_label
          ? "Libellé d'item manquant"
          : undefined
        return { checklist_name, section_label, item_label, sort_order, error }
      })

      setRows(parsed)
      setResult(null)
    }
    reader.readAsText(file, 'utf-8')
  }

  async function doImport() {
    const valid = rows.filter((r) => !r.error)
    if (!valid.length) return
    setImporting(true)
    try {
      const res = await fetch('/api/settings/checklists/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rows: valid }),
      })
      const json = await res.json() as { inserted?: number; error?: string }
      if (!res.ok) throw new Error(json.error ?? 'Erreur')
      setResult({ inserted: json.inserted ?? valid.length })
      setTimeout(() => { setShowPanel(false); setRows([]); setResult(null); onImported() }, 1500)
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Erreur')
    } finally {
      setImporting(false)
    }
  }

  const validRows = rows.filter((r) => !r.error)
  const errorRows = rows.filter((r) => r.error)

  return (
    <div>
      <button
        onClick={() => setShowPanel(!showPanel)}
        className="flex items-center gap-2 text-sm text-gray-600 hover:text-gray-900 border border-gray-200 hover:border-gray-300 px-3 py-2 rounded-lg transition-colors"
      >
        <Upload className="w-4 h-4" />
        Importer CSV
      </button>

      {showPanel && (
        <div className="mt-4 bg-gray-50 border border-gray-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-medium text-gray-900 text-sm">Importer des checklists via CSV</h3>
            <button onClick={() => { setShowPanel(false); setRows([]) }} className="text-gray-400 hover:text-gray-600">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="text-xs text-gray-500 bg-white border rounded-lg px-3 py-2 font-mono">
            Format : <strong>checklist_name,section_label,item_label,sort_order</strong><br />
            Exemple : Vidange,Inspection visuelle,Vérifier le niveau d'huile,1
          </div>

          <div
            className="border-2 border-dashed border-gray-300 rounded-lg p-6 text-center cursor-pointer hover:border-blue-400 transition-colors"
            onClick={() => fileRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) parseFile(f) }}
          >
            <Upload className="w-6 h-6 text-gray-400 mx-auto mb-2" />
            <p className="text-sm text-gray-500">Glissez un fichier CSV ou cliquez pour choisir</p>
            <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) parseFile(f) }} />
          </div>

          {rows.length > 0 && (
            <div className="space-y-3">
              <div className="flex gap-4 text-xs">
                <span className="text-green-700 font-medium">✓ {validRows.length} items valides</span>
                {errorRows.length > 0 && <span className="text-red-600">✗ {errorRows.length} erreurs</span>}
              </div>

              <div className="max-h-48 overflow-y-auto rounded-lg border bg-white divide-y text-xs">
                {rows.map((row, i) => (
                  <div key={i} className={`flex items-start gap-3 px-3 py-2 ${row.error ? 'bg-red-50' : ''}`}>
                    {row.error
                      ? <AlertCircle className="w-3.5 h-3.5 text-red-500 mt-0.5 shrink-0" />
                      : <Check className="w-3.5 h-3.5 text-green-500 mt-0.5 shrink-0" />}
                    <div className="min-w-0">
                      <span className="font-medium text-gray-800">{row.checklist_name}</span>
                      {row.section_label && <span className="text-gray-400"> › {row.section_label}</span>}
                      <span className="text-gray-600"> › {row.item_label || '—'}</span>
                      {row.error && <div className="text-red-500 mt-0.5">{row.error}</div>}
                    </div>
                  </div>
                ))}
              </div>

              {result ? (
                <div className="flex items-center gap-2 text-sm text-green-700 bg-green-50 border border-green-200 rounded-lg px-4 py-2.5">
                  <Check className="w-4 h-4" />
                  {result.inserted} items importés avec succès
                </div>
              ) : (
                <button
                  onClick={doImport}
                  disabled={importing || validRows.length === 0}
                  className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors"
                >
                  {importing ? 'Import en cours…' : `Importer ${validRows.length} items`}
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
