'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import { Plus, FileText, CheckCircle, Clock, AlertCircle, XCircle, ChevronDown, ChevronUp, Trash2, X } from 'lucide-react'
import { format } from 'date-fns'
import { fr } from 'date-fns/locale'

// ─── Types ────────────────────────────────────────────────────────────────────

interface Client {
  id: string
  first_name: string
  last_name: string
  email: string | null
  phone: string | null
}

interface LineItem {
  label: string
  qty: number
  unit_price: number
  total: number
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Invoice = any
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type CompletedService = any

interface Props {
  invoices: Invoice[]
  clients: Client[]
  completedServices: CompletedService[]
}

// ─── Statuts ──────────────────────────────────────────────────────────────────

const STATUS_CONFIG: Record<string, { label: string; color: string; icon: React.ElementType }> = {
  draft:     { label: 'Brouillon',  color: 'bg-gray-100 text-gray-600',   icon: FileText    },
  sent:      { label: 'Envoyée',    color: 'bg-blue-100 text-blue-700',    icon: Clock       },
  paid:      { label: 'Payée',      color: 'bg-green-100 text-green-700',  icon: CheckCircle },
  overdue:   { label: 'En retard',  color: 'bg-red-100 text-red-700',      icon: AlertCircle },
  cancelled: { label: 'Annulée',    color: 'bg-gray-100 text-gray-400',    icon: XCircle     },
}

const FILTERS = ['all', 'draft', 'sent', 'paid', 'overdue'] as const
const FILTER_LABELS: Record<string, string> = {
  all: 'Toutes', draft: 'Brouillons', sent: 'Envoyées', paid: 'Payées', overdue: 'En retard',
}

// ─── Composant principal ──────────────────────────────────────────────────────

export default function InvoicesClient({ invoices: initial, clients, completedServices }: Props) {
  const router = useRouter()
  const [invoices, setInvoices] = useState<Invoice[]>(initial)
  const [filter, setFilter] = useState<string>('all')
  const [showForm, setShowForm] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Formulaire nouvelle facture
  const [form, setForm] = useState({
    client_id: '',
    service_id: '',
    issued_at: new Date().toISOString().slice(0, 10),
    due_at: '',
    tax_rate: 0.14975,
    notes: '',
  })
  const [lineItems, setLineItems] = useState<LineItem[]>([
    { label: '', qty: 1, unit_price: 0, total: 0 },
  ])

  const inputClass = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500'

  // ── Calculs ────────────────────────────────────────────────────────────────

  const subtotal = lineItems.reduce((sum, li) => sum + li.total, 0)
  const taxAmount = Math.round(subtotal * form.tax_rate * 100) / 100
  const total = subtotal + taxAmount

  function updateLineItem(idx: number, field: keyof LineItem, value: string | number) {
    setLineItems(prev => prev.map((li, i) => {
      if (i !== idx) return li
      const updated = { ...li, [field]: value }
      updated.total = Math.round(updated.qty * updated.unit_price * 100) / 100
      return updated
    }))
  }

  function addLineItem() {
    setLineItems(prev => [...prev, { label: '', qty: 1, unit_price: 0, total: 0 }])
  }

  function removeLineItem(idx: number) {
    setLineItems(prev => prev.filter((_, i) => i !== idx))
  }

  // ── Pré-remplir depuis un service ─────────────────────────────────────────

  function prefillFromService(serviceId: string) {
    const svc = completedServices.find((s: CompletedService) => s.id === serviceId)
    if (!svc) return

    // Client
    const clientId = svc.clients?.id ?? ''
    setForm(f => ({ ...f, service_id: serviceId, client_id: clientId }))

    // Ligne de base depuis le montant final ou devis
    const amount = svc.final_amount ?? svc.quote_amount ?? 0
    const appt = Array.isArray(svc.appointments) ? svc.appointments[0] : svc.appointments
    const serviceName = appt?.service_types?.name_fr ?? appt?.problem_description ?? 'Service'
    if (amount > 0) {
      setLineItems([{ label: serviceName, qty: 1, unit_price: amount, total: amount }])
    }
  }

  // ── Soumettre ──────────────────────────────────────────────────────────────

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!form.client_id) { setError('Sélectionnez un client.'); return }
    if (lineItems.every(li => !li.label)) { setError('Ajoutez au moins une ligne de service.'); return }

    setSaving(true)
    setError(null)
    const supabase = createClient()

    // Récupérer entrepreneur_id + prochain numéro en parallèle
    const [{ data: entData }, serviceAppt] = await Promise.all([
      supabase.from('entrepreneurs').select('id').single(),
      form.service_id
        ? supabase.from('services').select('appointment_id').eq('id', form.service_id).single()
        : Promise.resolve({ data: null }),
    ])

    const entrepreneurId = entData?.id ?? ''
    const { data: numData } = await supabase.rpc('next_invoice_number', {
      p_entrepreneur_id: entrepreneurId,
    })

    const appt_id = serviceAppt.data

    const { data: created, error: err } = await supabase
      .from('invoices')
      .insert({
        entrepreneur_id: entrepreneurId,
        client_id: form.client_id,
        service_id: form.service_id || null,
        appointment_id: appt_id?.appointment_id ?? null,
        invoice_number: numData ?? `${new Date().getFullYear()}-???`,
        status: 'draft',
        issued_at: form.issued_at,
        due_at: form.due_at || null,
        line_items: lineItems.filter(li => li.label),
        subtotal,
        tax_rate: form.tax_rate,
        tax_amount: taxAmount,
        total,
        notes: form.notes || null,
      })
      .select(`
        id, invoice_number, status, issued_at, due_at, paid_at,
        subtotal, tax_rate, tax_amount, total, notes, line_items,
        clients(id, first_name, last_name),
        services(id, bay_label, work_completed_at)
      `)
      .single()

    setSaving(false)
    if (err || !created) { setError(err?.message ?? 'Erreur'); return }

    setInvoices(prev => [created, ...prev])
    setShowForm(false)
    resetForm()
    router.refresh()
  }

  function resetForm() {
    setForm({
      client_id: '', service_id: '',
      issued_at: new Date().toISOString().slice(0, 10),
      due_at: '', tax_rate: 0.14975, notes: '',
    })
    setLineItems([{ label: '', qty: 1, unit_price: 0, total: 0 }])
    setError(null)
  }

  async function updateStatus(id: string, status: string) {
    const supabase = createClient()
    const extra: Record<string, unknown> = {}
    if (status === 'paid') extra.paid_at = new Date().toISOString()
    const { error: err } = await supabase.from('invoices').update({ status, ...extra }).eq('id', id)
    if (!err) {
      setInvoices(prev => prev.map(inv => inv.id === id ? { ...inv, status, ...extra } : inv))
    }
  }

  async function deleteInvoice(id: string) {
    if (!confirm('Supprimer cette facture ?')) return
    const supabase = createClient()
    await supabase.from('invoices').delete().eq('id', id)
    setInvoices(prev => prev.filter(inv => inv.id !== id))
  }

  // ── Filtrage ───────────────────────────────────────────────────────────────

  const filtered = filter === 'all' ? invoices : invoices.filter(inv => inv.status === filter)

  const totals = {
    all: invoices.length,
    draft: invoices.filter(i => i.status === 'draft').length,
    sent: invoices.filter(i => i.status === 'sent').length,
    paid: invoices.filter(i => i.status === 'paid').length,
    overdue: invoices.filter(i => i.status === 'overdue').length,
  }

  const paidTotal = invoices
    .filter(i => i.status === 'paid')
    .reduce((sum: number, i: Invoice) => sum + Number(i.total), 0)

  const pendingTotal = invoices
    .filter(i => ['sent', 'overdue'].includes(i.status))
    .reduce((sum: number, i: Invoice) => sum + Number(i.total), 0)

  // ── Rendu ──────────────────────────────────────────────────────────────────

  return (
    <div className="p-8 max-w-5xl">
      {/* En-tête */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Facturation clients</h1>
          <p className="text-sm text-gray-500 mt-1">Factures pour les services rendus</p>
        </div>
        <button
          onClick={() => { setShowForm(true); setError(null) }}
          className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium px-4 py-2.5 rounded-lg transition-colors"
        >
          <Plus className="w-4 h-4" />
          Nouvelle facture
        </button>
      </div>

      {/* Cartes résumé */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6">
        <SummaryCard label="Factures totales" value={invoices.length.toString()} />
        <SummaryCard label="Reçu" value={`${paidTotal.toFixed(2)} $`} green />
        <SummaryCard label="En attente" value={`${pendingTotal.toFixed(2)} $`} amber />
        <SummaryCard label="Brouillons" value={totals.draft.toString()} />
      </div>

      {/* Formulaire nouvelle facture */}
      {showForm && (
        <div className="bg-white border-2 border-blue-200 rounded-xl p-6 mb-6 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-gray-900">Nouvelle facture</h2>
            <button onClick={() => { setShowForm(false); resetForm() }} className="text-gray-400 hover:text-gray-600">
              <X className="w-5 h-5" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Service complété (optionnel — pré-remplit) */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Service complété <span className="text-gray-400 font-normal">(optionnel — pré-remplit la facture)</span>
              </label>
              <select
                value={form.service_id}
                onChange={e => prefillFromService(e.target.value)}
                className={inputClass}
              >
                <option value="">— Sélectionner un service —</option>
                {completedServices.map((svc: CompletedService) => {
                  const client = svc.clients
                  const appt = Array.isArray(svc.appointments) ? svc.appointments[0] : svc.appointments
                  const svcName = appt?.service_types?.name_fr ?? appt?.problem_description ?? 'Service'
                  const date = svc.work_completed_at
                    ? format(new Date(svc.work_completed_at), 'd MMM yyyy', { locale: fr })
                    : ''
                  return (
                    <option key={svc.id} value={svc.id}>
                      {client?.last_name}, {client?.first_name} — {svcName} {date && `(${date})`}
                    </option>
                  )
                })}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Client *</label>
                <select
                  value={form.client_id}
                  onChange={e => setForm(f => ({ ...f, client_id: e.target.value }))}
                  required
                  className={inputClass}
                >
                  <option value="">— Sélectionner —</option>
                  {clients.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.last_name}, {c.first_name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Taux de taxes</label>
                <select
                  value={form.tax_rate}
                  onChange={e => setForm(f => ({ ...f, tax_rate: parseFloat(e.target.value) }))}
                  className={inputClass}
                >
                  <option value={0.14975}>TPS + TVQ (14,975 %)</option>
                  <option value={0.05}>TPS seulement (5 %)</option>
                  <option value={0}>Sans taxe (0 %)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Date de facturation</label>
                <input type="date" value={form.issued_at} onChange={e => setForm(f => ({ ...f, issued_at: e.target.value }))} className={inputClass} required />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Date d&apos;échéance <span className="text-gray-400 font-normal">(optionnel)</span>
                </label>
                <input type="date" value={form.due_at} onChange={e => setForm(f => ({ ...f, due_at: e.target.value }))} className={inputClass} />
              </div>
            </div>

            {/* Lignes de facturation */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Lignes de service</label>
              <div className="space-y-2">
                <div className="grid grid-cols-12 gap-2 text-xs font-medium text-gray-500 px-1">
                  <span className="col-span-6">Description</span>
                  <span className="col-span-2 text-right">Qté</span>
                  <span className="col-span-2 text-right">Prix unit.</span>
                  <span className="col-span-2 text-right">Total</span>
                </div>
                {lineItems.map((li, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                    <input
                      className={`${inputClass} col-span-6`}
                      placeholder="Ex: Main-d'œuvre, Pièce…"
                      value={li.label}
                      onChange={e => updateLineItem(idx, 'label', e.target.value)}
                    />
                    <input
                      type="number" min={0.5} step={0.5}
                      className={`${inputClass} col-span-2 text-right`}
                      value={li.qty}
                      onChange={e => updateLineItem(idx, 'qty', parseFloat(e.target.value) || 1)}
                    />
                    <input
                      type="number" min={0} step={0.01}
                      className={`${inputClass} col-span-2 text-right`}
                      value={li.unit_price}
                      onChange={e => updateLineItem(idx, 'unit_price', parseFloat(e.target.value) || 0)}
                    />
                    <div className="col-span-1 text-right text-sm font-medium text-gray-700">
                      {li.total.toFixed(2)} $
                    </div>
                    {lineItems.length > 1 && (
                      <button type="button" onClick={() => removeLineItem(idx)} className="col-span-1 text-gray-300 hover:text-red-400">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <button type="button" onClick={addLineItem} className="mt-2 text-xs text-blue-600 hover:underline">
                + Ajouter une ligne
              </button>
            </div>

            {/* Totaux */}
            <div className="bg-gray-50 rounded-lg p-4 text-sm space-y-1.5 border">
              <div className="flex justify-between text-gray-600">
                <span>Sous-total</span>
                <span>{subtotal.toFixed(2)} $</span>
              </div>
              <div className="flex justify-between text-gray-600">
                <span>Taxes ({(form.tax_rate * 100).toFixed(3).replace(/\.?0+$/, '')} %)</span>
                <span>{taxAmount.toFixed(2)} $</span>
              </div>
              <div className="flex justify-between font-semibold text-gray-900 border-t pt-1.5 mt-1.5">
                <span>Total</span>
                <span>{total.toFixed(2)} $</span>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Notes <span className="text-gray-400 font-normal">(optionnel)</span>
              </label>
              <textarea
                value={form.notes}
                onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
                rows={2}
                className={inputClass}
                placeholder="Conditions de paiement, remarques…"
              />
            </div>

            {error && (
              <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-4 py-3">{error}</div>
            )}

            <div className="flex gap-3">
              <button
                type="submit"
                disabled={saving}
                className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-medium px-5 py-2.5 rounded-lg text-sm"
              >
                {saving ? 'Création…' : 'Créer la facture'}
              </button>
              <button type="button" onClick={() => { setShowForm(false); resetForm() }} className="text-gray-600 hover:text-gray-900 text-sm px-4 py-2.5 rounded-lg hover:bg-gray-100">
                Annuler
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Filtres */}
      <div className="flex gap-1 mb-4">
        {FILTERS.map(f => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              filter === f
                ? 'bg-blue-600 text-white'
                : 'bg-white border text-gray-600 hover:bg-gray-50'
            }`}
          >
            {FILTER_LABELS[f]}
            {totals[f as keyof typeof totals] > 0 && (
              <span className={`ml-1.5 px-1.5 py-0.5 rounded-full text-xs ${filter === f ? 'bg-blue-500' : 'bg-gray-100 text-gray-500'}`}>
                {totals[f as keyof typeof totals]}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Liste des factures */}
      {filtered.length === 0 ? (
        <div className="bg-white rounded-xl border p-12 text-center text-gray-400">
          <FileText className="w-10 h-10 mx-auto mb-3 opacity-30" />
          <p className="font-medium">Aucune facture</p>
          <p className="text-sm mt-1">Créez votre première facture avec le bouton ci-dessus.</p>
        </div>
      ) : (
        <div className="bg-white rounded-xl border overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b">
              <tr>
                <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">Facture #</th>
                <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">Client</th>
                <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">Date</th>
                <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">Échéance</th>
                <th className="text-right px-4 py-3 text-xs font-medium text-gray-500">Total</th>
                <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">Statut</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filtered.map((inv: Invoice) => (
                <InvoiceRow
                  key={inv.id}
                  invoice={inv}
                  onStatusChange={updateStatus}
                  onDelete={deleteInvoice}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

// ─── Ligne de facture ─────────────────────────────────────────────────────────

function InvoiceRow({ invoice: inv, onStatusChange, onDelete }: {
  invoice: Invoice
  onStatusChange: (id: string, status: string) => void
  onDelete: (id: string) => void
}) {
  const [expanded, setExpanded] = useState(false)
  const status = STATUS_CONFIG[inv.status] ?? STATUS_CONFIG.draft
  const StatusIcon = status.icon
  const client = inv.clients

  const isOverdue = inv.status === 'sent' && inv.due_at && new Date(inv.due_at) < new Date()

  return (
    <>
      <tr className="hover:bg-gray-50 transition-colors">
        <td className="px-4 py-3 font-mono text-gray-700 font-medium">{inv.invoice_number}</td>
        <td className="px-4 py-3 text-gray-900">
          {client ? `${client.last_name}, ${client.first_name}` : '—'}
        </td>
        <td className="px-4 py-3 text-gray-500">
          {inv.issued_at ? format(new Date(inv.issued_at), 'd MMM yyyy', { locale: fr }) : '—'}
        </td>
        <td className={`px-4 py-3 ${isOverdue ? 'text-red-600 font-medium' : 'text-gray-500'}`}>
          {inv.due_at ? format(new Date(inv.due_at), 'd MMM yyyy', { locale: fr }) : '—'}
          {isOverdue && <span className="ml-1 text-xs">⚠️</span>}
        </td>
        <td className="px-4 py-3 text-right font-semibold text-gray-900">
          {Number(inv.total).toFixed(2)} $
        </td>
        <td className="px-4 py-3">
          <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${status.color}`}>
            <StatusIcon className="w-3 h-3" />
            {isOverdue ? 'En retard' : status.label}
          </span>
        </td>
        <td className="px-4 py-3">
          <div className="flex items-center gap-1 justify-end">
            <button
              onClick={() => setExpanded(e => !e)}
              className="text-gray-400 hover:text-gray-600 p-1 rounded"
              title="Détails"
            >
              {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            <button
              onClick={() => onDelete(inv.id)}
              className="text-gray-300 hover:text-red-400 p-1 rounded"
              title="Supprimer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </td>
      </tr>

      {/* Détails expandables */}
      {expanded && (
        <tr>
          <td colSpan={7} className="bg-gray-50 px-4 py-4 border-t">
            <div className="space-y-3">
              {/* Lignes */}
              {Array.isArray(inv.line_items) && inv.line_items.length > 0 && (
                <div>
                  <div className="text-xs font-medium text-gray-500 mb-2">Détail des services</div>
                  <div className="space-y-1">
                    {inv.line_items.map((li: LineItem, i: number) => (
                      <div key={i} className="grid grid-cols-12 gap-2 text-sm text-gray-700">
                        <span className="col-span-6">{li.label}</span>
                        <span className="col-span-2 text-right text-gray-500">{li.qty} ×</span>
                        <span className="col-span-2 text-right text-gray-500">{Number(li.unit_price).toFixed(2)} $</span>
                        <span className="col-span-2 text-right font-medium">{Number(li.total).toFixed(2)} $</span>
                      </div>
                    ))}
                  </div>
                  <div className="border-t mt-2 pt-2 text-sm text-gray-600 space-y-0.5">
                    <div className="flex justify-between">
                      <span>Sous-total</span><span>{Number(inv.subtotal).toFixed(2)} $</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Taxes ({(Number(inv.tax_rate) * 100).toFixed(3).replace(/\.?0+$/, '')} %)</span>
                      <span>{Number(inv.tax_amount).toFixed(2)} $</span>
                    </div>
                    <div className="flex justify-between font-semibold text-gray-900">
                      <span>Total</span><span>{Number(inv.total).toFixed(2)} $</span>
                    </div>
                  </div>
                </div>
              )}
              {inv.notes && <p className="text-xs text-gray-500 italic">{inv.notes}</p>}

              {/* Actions de statut */}
              <div className="flex gap-2 pt-1">
                {inv.status === 'draft' && (
                  <button
                    onClick={() => onStatusChange(inv.id, 'sent')}
                    className="text-xs bg-blue-600 text-white px-3 py-1.5 rounded-lg hover:bg-blue-700 font-medium"
                  >
                    Marquer comme envoyée
                  </button>
                )}
                {['sent', 'overdue'].includes(inv.status) && (
                  <button
                    onClick={() => onStatusChange(inv.id, 'paid')}
                    className="text-xs bg-green-600 text-white px-3 py-1.5 rounded-lg hover:bg-green-700 font-medium"
                  >
                    Marquer comme payée
                  </button>
                )}
                {['draft', 'sent'].includes(inv.status) && (
                  <button
                    onClick={() => onStatusChange(inv.id, 'cancelled')}
                    className="text-xs bg-white border text-gray-600 px-3 py-1.5 rounded-lg hover:bg-gray-50 font-medium"
                  >
                    Annuler
                  </button>
                )}
                {inv.status === 'paid' && inv.paid_at && (
                  <span className="text-xs text-green-600 flex items-center gap-1">
                    <CheckCircle className="w-3.5 h-3.5" />
                    Payée le {format(new Date(inv.paid_at), 'd MMM yyyy', { locale: fr })}
                  </span>
                )}
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  )
}

// ─── Carte résumé ─────────────────────────────────────────────────────────────

function SummaryCard({ label, value, green, amber }: { label: string; value: string; green?: boolean; amber?: boolean }) {
  return (
    <div className="bg-white border rounded-xl px-4 py-3">
      <div className="text-xs text-gray-500 mb-1">{label}</div>
      <div className={`text-xl font-bold ${green ? 'text-green-700' : amber ? 'text-amber-700' : 'text-gray-900'}`}>
        {value}
      </div>
    </div>
  )
}
