'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import {
  Plus, FileText, CheckCircle, Clock, AlertCircle, XCircle,
  ChevronDown, ChevronUp, Trash2, X, CreditCard, Link,
  Banknote, Smartphone, Building2, Copy, Check, Printer,
} from 'lucide-react'
import { format } from 'date-fns'
import { fr } from 'date-fns/locale'

// ─── Types ────────────────────────────────────────────────────────────────────

interface Client { id: string; first_name: string; last_name: string; email: string | null; phone: string | null }
interface LineItem { label: string; qty: number; unit_price: number; total: number }
interface EntrepreneurInfo { id: string; business_name: string | null; address: string | null; city: string | null; phone: string | null; logo_url: string | null; tps_number: string | null; tvq_number: string | null; enabled_payment_methods: string[] | null }
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Invoice = any
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type CompletedService = any

interface Props {
  invoices: Invoice[]
  clients: Client[]
  completedServices: CompletedService[]
  entrepreneur: EntrepreneurInfo | null
}

// ─── Méthodes de paiement ─────────────────────────────────────────────────────

const PAYMENT_METHODS = [
  { value: 'cash',             label: 'Comptant',                    icon: Banknote   },
  { value: 'debit',            label: 'Carte de débit / Interac',    icon: CreditCard },
  { value: 'credit_card',      label: 'Carte de crédit',             icon: CreditCard },
  { value: 'interac_transfer', label: 'Virement Interac par courriel', icon: Smartphone },
  { value: 'bank_transfer',    label: 'Virement bancaire',           icon: Building2  },
  { value: 'check',            label: 'Chèque',                      icon: FileText   },
] as const

const METHOD_LABELS: Record<string, string> = {
  cash: 'Comptant', debit: 'Débit / Interac', credit_card: 'Carte de crédit',
  interac_transfer: 'Virement Interac', bank_transfer: 'Virement bancaire',
  check: 'Chèque', stripe: 'Paiement en ligne (Stripe)',
}

// ─── Statuts ──────────────────────────────────────────────────────────────────

const STATUS_CONFIG: Record<string, { label: string; color: string; icon: React.ElementType }> = {
  draft:     { label: 'Brouillon',        color: 'bg-gray-100 text-gray-600',   icon: FileText    },
  sent:      { label: 'Envoyée',          color: 'bg-blue-100 text-blue-700',    icon: Clock       },
  partial:   { label: 'Paiement partiel', color: 'bg-orange-100 text-orange-700', icon: AlertCircle },
  paid:      { label: 'Payée',            color: 'bg-green-100 text-green-700',  icon: CheckCircle },
  overdue:   { label: 'En retard',        color: 'bg-red-100 text-red-700',      icon: AlertCircle },
  cancelled: { label: 'Annulée',          color: 'bg-gray-100 text-gray-400',    icon: XCircle     },
}

const FILTERS = ['all', 'draft', 'sent', 'partial', 'paid', 'overdue'] as const
const FILTER_LABELS: Record<string, string> = {
  all: 'Toutes', draft: 'Brouillons', sent: 'Envoyées',
  partial: 'Partiel', paid: 'Payées', overdue: 'En retard',
}

// ─── Composant principal ──────────────────────────────────────────────────────

export default function InvoicesClient({ invoices: initial, clients, completedServices, entrepreneur }: Props) {
  const router = useRouter()
  const [invoices, setInvoices] = useState<Invoice[]>(initial)
  const [filter, setFilter] = useState<string>('all')
  const [showForm, setShowForm] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const inputClass = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500'

  const [form, setForm] = useState({
    client_id: '', service_id: '',
    issued_at: new Date().toISOString().slice(0, 10),
    due_at: '', tax_rate: 0.14975, notes: '',
  })
  const [lineItems, setLineItems] = useState<LineItem[]>([
    { label: '', qty: 1, unit_price: 0, total: 0 },
  ])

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

  function serviceHasInvoice(svc: CompletedService): boolean {
    const invs = svc.invoices
    return Array.isArray(invs) ? invs.length > 0 : !!invs
  }

  function prefillFromService(serviceId: string) {
    const svc = completedServices.find((s: CompletedService) => s.id === serviceId)
    if (!svc) return
    const clientId = svc.clients?.id ?? ''
    setForm(f => ({ ...f, service_id: serviceId, client_id: clientId }))
    const amount = svc.final_amount ?? svc.quote_amount ?? 0
    const appt = Array.isArray(svc.appointments) ? svc.appointments[0] : svc.appointments
    const serviceName = appt?.service_types?.name_fr ?? appt?.problem_description ?? 'Service'
    if (amount > 0) setLineItems([{ label: serviceName, qty: 1, unit_price: amount, total: amount }])
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!form.client_id) { setError('Sélectionnez un client.'); return }
    if (lineItems.every(li => !li.label)) { setError('Ajoutez au moins une ligne de service.'); return }

    setSaving(true); setError(null)
    const supabase = createClient()

    const [{ data: entData }, serviceAppt] = await Promise.all([
      supabase.from('entrepreneurs').select('id').single(),
      form.service_id
        ? supabase.from('services').select('appointment_id').eq('id', form.service_id).single()
        : Promise.resolve({ data: null }),
    ])
    const entrepreneurId = entData?.id ?? ''
    const { data: numData } = await supabase.rpc('next_invoice_number', { p_entrepreneur_id: entrepreneurId })

    const { data: created, error: err } = await supabase
      .from('invoices')
      .insert({
        entrepreneur_id: entrepreneurId,
        client_id: form.client_id,
        service_id: form.service_id || null,
        appointment_id: serviceAppt.data?.appointment_id ?? null,
        invoice_number: numData ?? `${new Date().getFullYear()}-???`,
        status: 'draft',
        issued_at: form.issued_at,
        due_at: form.due_at || null,
        line_items: lineItems.filter(li => li.label),
        subtotal, tax_rate: form.tax_rate, tax_amount: taxAmount, total,
        amount_paid: 0,
        tps_number: entrepreneur?.tps_number || null,
        tvq_number: entrepreneur?.tvq_number || null,
        notes: form.notes || null,
      })
      .select(`
        id, invoice_number, status, issued_at, due_at, paid_at,
        subtotal, tax_rate, tax_amount, total, amount_paid,
        notes, line_items, stripe_payment_link_url,
        clients(id, first_name, last_name),
        services(id, bay_label, work_completed_at),
        invoice_payments(id, amount, method, reference, notes, paid_at)
      `)
      .single()

    setSaving(false)
    if (err || !created) { setError(err?.message ?? 'Erreur'); return }
    setInvoices(prev => [created, ...prev])
    setShowForm(false); resetForm(); router.refresh()
  }

  function resetForm() {
    setForm({ client_id: '', service_id: '', issued_at: new Date().toISOString().slice(0, 10), due_at: '', tax_rate: 0.14975, notes: '' })
    setLineItems([{ label: '', qty: 1, unit_price: 0, total: 0 }])
    setError(null)
  }

  function updateInvoice(id: string, changes: Partial<Invoice>) {
    setInvoices(prev => prev.map(inv => inv.id === id ? { ...inv, ...changes } : inv))
  }

  async function deleteInvoice(id: string) {
    if (!confirm('Supprimer cette facture ?')) return
    const supabase = createClient()
    await supabase.from('invoices').delete().eq('id', id)
    setInvoices(prev => prev.filter(inv => inv.id !== id))
  }

  // Filtrage + stats
  const filtered = filter === 'all' ? invoices : invoices.filter(inv => {
    if (filter === 'overdue') return inv.status === 'overdue' || (inv.status === 'sent' && inv.due_at && new Date(inv.due_at) < new Date())
    return inv.status === filter
  })
  const totals = {
    all: invoices.length,
    draft: invoices.filter(i => i.status === 'draft').length,
    sent: invoices.filter(i => i.status === 'sent').length,
    partial: invoices.filter(i => i.status === 'partial').length,
    paid: invoices.filter(i => i.status === 'paid').length,
    overdue: invoices.filter(i => i.status === 'overdue' || (i.status === 'sent' && i.due_at && new Date(i.due_at) < new Date())).length,
  }
  const paidTotal = invoices.filter(i => i.status === 'paid').reduce((s: number, i: Invoice) => s + Number(i.total), 0)
  const pendingTotal = invoices.filter(i => ['sent', 'partial', 'overdue'].includes(i.status)).reduce((s: number, i: Invoice) => s + (Number(i.total) - Number(i.amount_paid ?? 0)), 0)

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
          <Plus className="w-4 h-4" /> Nouvelle facture
        </button>
      </div>

      {/* Résumé */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6">
        <SummaryCard label="Factures" value={invoices.length.toString()} />
        <SummaryCard label="Reçu" value={`${paidTotal.toFixed(2)} $`} green />
        <SummaryCard label="Solde à recevoir" value={`${pendingTotal.toFixed(2)} $`} amber />
        <SummaryCard label="Brouillons" value={totals.draft.toString()} />
      </div>

      {/* Formulaire nouvelle facture */}
      {showForm && (
        <div className="bg-white border-2 border-blue-200 rounded-xl p-6 mb-6 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-gray-900">Nouvelle facture</h2>
            <button onClick={() => { setShowForm(false); resetForm() }}><X className="w-5 h-5 text-gray-400" /></button>
          </div>
          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Service complété <span className="text-gray-400 font-normal">(optionnel — pré-remplit)</span>
              </label>
              <select value={form.service_id} onChange={e => prefillFromService(e.target.value)} className={inputClass}>
                <option value="">— Sélectionner un service —</option>
                {completedServices.map((svc: CompletedService) => {
                  const c = svc.clients
                  const appt = Array.isArray(svc.appointments) ? svc.appointments[0] : svc.appointments
                  const name = appt?.service_types?.name_fr ?? appt?.problem_description ?? 'Service'
                  const date = svc.work_completed_at ? format(new Date(svc.work_completed_at), 'd MMM yyyy', { locale: fr }) : ''
                  const alreadyInvoiced = serviceHasInvoice(svc)
                  return (
                    <option key={svc.id} value={svc.id}>
                      {alreadyInvoiced ? '✓ ' : ''}{c?.last_name}, {c?.first_name} — {name}{date ? ` (${date})` : ''}{alreadyInvoiced ? ' — DÉJÀ FACTURÉ' : ''}
                    </option>
                  )
                })}
              </select>
              {form.service_id && serviceHasInvoice(completedServices.find((s: CompletedService) => s.id === form.service_id)) && (
                <p className="mt-1.5 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                  ⚠️ Ce service a déjà une facture. Vous pouvez continuer pour en créer une autre, ou retrouver la facture existante dans la liste.
                </p>
              )}
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Client *</label>
                <select value={form.client_id} onChange={e => setForm(f => ({ ...f, client_id: e.target.value }))} required className={inputClass}>
                  <option value="">— Sélectionner —</option>
                  {clients.map(c => <option key={c.id} value={c.id}>{c.last_name}, {c.first_name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Taxes</label>
                <select value={form.tax_rate} onChange={e => setForm(f => ({ ...f, tax_rate: parseFloat(e.target.value) }))} className={inputClass}>
                  <option value={0.14975}>TPS + TVQ (14,975 %)</option>
                  <option value={0.05}>TPS seulement (5 %)</option>
                  <option value={0}>Sans taxe</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Date de facturation</label>
                <input type="date" value={form.issued_at} onChange={e => setForm(f => ({ ...f, issued_at: e.target.value }))} className={inputClass} required />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Échéance <span className="text-gray-400 font-normal">(optionnel)</span></label>
                <input type="date" value={form.due_at} onChange={e => setForm(f => ({ ...f, due_at: e.target.value }))} className={inputClass} />
              </div>
            </div>

            {/* Lignes */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Lignes de service</label>
              <div className="space-y-2">
                <div className="grid grid-cols-12 gap-2 text-xs font-medium text-gray-500 px-1">
                  <span className="col-span-6">Description</span><span className="col-span-2 text-right">Qté</span>
                  <span className="col-span-2 text-right">Prix unit.</span><span className="col-span-2 text-right">Total</span>
                </div>
                {lineItems.map((li, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                    <input className={`${inputClass} col-span-6`} placeholder="Ex: Main-d'œuvre, Pièce…" value={li.label} onChange={e => updateLineItem(idx, 'label', e.target.value)} />
                    <input type="number" min={0.5} step={0.5} className={`${inputClass} col-span-2 text-right`} value={li.qty} onChange={e => updateLineItem(idx, 'qty', parseFloat(e.target.value) || 1)} />
                    <input type="number" min={0} step={0.01} className={`${inputClass} col-span-2 text-right`} value={li.unit_price} onChange={e => updateLineItem(idx, 'unit_price', parseFloat(e.target.value) || 0)} />
                    <div className="col-span-1 text-right text-sm font-medium text-gray-700">{li.total.toFixed(2)} $</div>
                    {lineItems.length > 1 && <button type="button" onClick={() => setLineItems(p => p.filter((_, i) => i !== idx))} className="col-span-1 text-gray-300 hover:text-red-400"><Trash2 className="w-3.5 h-3.5" /></button>}
                  </div>
                ))}
              </div>
              <button type="button" onClick={() => setLineItems(p => [...p, { label: '', qty: 1, unit_price: 0, total: 0 }])} className="mt-2 text-xs text-blue-600 hover:underline">+ Ajouter une ligne</button>
            </div>

            {/* Totaux */}
            <div className="bg-gray-50 rounded-lg p-4 text-sm space-y-1.5 border">
              <div className="flex justify-between text-gray-600"><span>Sous-total</span><span>{subtotal.toFixed(2)} $</span></div>
              <div className="flex justify-between text-gray-600"><span>Taxes ({(form.tax_rate * 100).toFixed(3).replace(/\.?0+$/, '')} %)</span><span>{taxAmount.toFixed(2)} $</span></div>
              <div className="flex justify-between font-semibold text-gray-900 border-t pt-1.5 mt-1.5"><span>Total</span><span>{total.toFixed(2)} $</span></div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Notes <span className="text-gray-400 font-normal">(optionnel)</span></label>
              <textarea value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} rows={2} className={inputClass} placeholder="Conditions de paiement, remarques…" />
            </div>

            {error && <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-4 py-3">{error}</div>}

            <div className="flex gap-3">
              <button type="submit" disabled={saving} className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-medium px-5 py-2.5 rounded-lg text-sm">{saving ? 'Création…' : 'Créer la facture'}</button>
              <button type="button" onClick={() => { setShowForm(false); resetForm() }} className="text-gray-600 text-sm px-4 py-2.5 rounded-lg hover:bg-gray-100">Annuler</button>
            </div>
          </form>
        </div>
      )}

      {/* Filtres */}
      <div className="flex flex-wrap gap-1 mb-4">
        {FILTERS.map(f => (
          <button key={f} onClick={() => setFilter(f)} className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${filter === f ? 'bg-blue-600 text-white' : 'bg-white border text-gray-600 hover:bg-gray-50'}`}>
            {FILTER_LABELS[f]}
            {totals[f as keyof typeof totals] > 0 && <span className={`ml-1.5 px-1.5 py-0.5 rounded-full text-xs ${filter === f ? 'bg-blue-500' : 'bg-gray-100 text-gray-500'}`}>{totals[f as keyof typeof totals]}</span>}
          </button>
        ))}
      </div>

      {/* Liste */}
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
                <th className="text-right px-4 py-3 text-xs font-medium text-gray-500">Reçu</th>
                <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">Statut</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filtered.map((inv: Invoice) => (
                <InvoiceRow
                  key={inv.id}
                  invoice={inv}
                  clients={clients}
                  enabledMethods={entrepreneur?.enabled_payment_methods ?? null}
                  onUpdate={updateInvoice}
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

function InvoiceRow({ invoice: inv, enabledMethods, onUpdate, onDelete }: {
  invoice: Invoice; clients: Client[]
  enabledMethods: string[] | null
  onUpdate: (id: string, changes: Partial<Invoice>) => void
  onDelete: (id: string) => void
}) {
  const [expanded, setExpanded] = useState(false)
  const [showPaymentForm, setShowPaymentForm] = useState(false)
  const defaultMethod = enabledMethods?.find(m => m !== 'stripe') ?? enabledMethods?.[0] ?? 'cash'
  const [payForm, setPayForm] = useState({ amount: '', method: defaultMethod, reference: '', notes: '', paid_at: new Date().toISOString().slice(0, 10) })
  const [savingPay, setSavingPay] = useState(false)
  const [payError, setPayError] = useState<string | null>(null)
  const [generatingLink, setGeneratingLink] = useState(false)
  const [copied, setCopied] = useState(false)

  const isOverdue = ['sent', 'partial'].includes(inv.status) && inv.due_at && new Date(inv.due_at) < new Date()
  const effectiveStatus = isOverdue ? 'overdue' : inv.status
  const statusCfg = STATUS_CONFIG[effectiveStatus] ?? STATUS_CONFIG.draft
  const StatusIcon = statusCfg.icon
  const client = inv.clients
  const payments = inv.invoice_payments ?? []
  const amountPaid = Number(inv.amount_paid ?? payments.reduce((s: number, p: { amount: number }) => s + Number(p.amount), 0))
  const balance = Number(inv.total) - amountPaid

  async function addPayment(e: React.FormEvent) {
    e.preventDefault()
    const amount = parseFloat(payForm.amount)
    if (!amount || amount <= 0) { setPayError('Montant invalide'); return }
    if (amount > balance + 0.01) { setPayError(`Montant dépasse le solde restant (${balance.toFixed(2)} $)`); return }

    setSavingPay(true); setPayError(null)
    const supabase = createClient()
    const { data: entData } = await supabase.from('entrepreneurs').select('id').single()
    const entrepreneurId = entData?.id ?? ''

    const newAmountPaid = amountPaid + amount
    const newStatus: string = newAmountPaid >= Number(inv.total) - 0.01 ? 'paid' : 'partial'

    const [{ error: payErr }, { error: invErr }] = await Promise.all([
      supabase.from('invoice_payments').insert({
        invoice_id: inv.id,
        entrepreneur_id: entrepreneurId,
        amount,
        method: payForm.method,
        reference: payForm.reference || null,
        notes: payForm.notes || null,
        paid_at: new Date(payForm.paid_at).toISOString(),
      }),
      supabase.from('invoices').update({
        amount_paid: newAmountPaid,
        status: newStatus,
        paid_at: newStatus === 'paid' ? new Date().toISOString() : null,
      }).eq('id', inv.id),
    ])

    setSavingPay(false)
    if (payErr || invErr) { setPayError(payErr?.message ?? invErr?.message ?? 'Erreur'); return }

    const newPayment = { id: crypto.randomUUID(), amount, method: payForm.method, reference: payForm.reference || null, notes: payForm.notes || null, paid_at: new Date(payForm.paid_at).toISOString() }
    onUpdate(inv.id, {
      amount_paid: newAmountPaid,
      status: newStatus,
      paid_at: newStatus === 'paid' ? new Date().toISOString() : null,
      invoice_payments: [...payments, newPayment],
    })
    setShowPaymentForm(false)
    setPayForm({ amount: '', method: 'cash', reference: '', notes: '', paid_at: new Date().toISOString().slice(0, 10) })
  }

  async function generatePaymentLink() {
    setGeneratingLink(true)
    try {
      const res = await fetch(`/api/invoices/${inv.id}/payment-link`, { method: 'POST' })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error)
      onUpdate(inv.id, { stripe_payment_link_url: json.url, status: inv.status === 'draft' ? 'sent' : inv.status })
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Erreur')
    }
    setGeneratingLink(false)
  }

  async function copyLink() {
    if (inv.stripe_payment_link_url) {
      await navigator.clipboard.writeText(inv.stripe_payment_link_url)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }

  async function markStatus(status: string) {
    const supabase = createClient()
    const extra: Record<string, unknown> = {}
    if (status === 'paid') { extra.paid_at = new Date().toISOString(); extra.amount_paid = Number(inv.total) }
    await supabase.from('invoices').update({ status, ...extra }).eq('id', inv.id)
    onUpdate(inv.id, { status, ...extra })
  }

  const inputClass = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500'

  return (
    <>
      <tr className="hover:bg-gray-50 transition-colors">
        <td className="px-4 py-3 font-mono text-gray-700 font-medium text-xs">{inv.invoice_number}</td>
        <td className="px-4 py-3 text-gray-900">{client ? `${client.last_name}, ${client.first_name}` : '—'}</td>
        <td className="px-4 py-3 text-gray-500 text-xs">{inv.issued_at ? format(new Date(inv.issued_at), 'd MMM yyyy', { locale: fr }) : '—'}</td>
        <td className={`px-4 py-3 text-xs ${isOverdue ? 'text-red-600 font-medium' : 'text-gray-500'}`}>
          {inv.due_at ? format(new Date(inv.due_at), 'd MMM yyyy', { locale: fr }) : '—'}
          {isOverdue && ' ⚠️'}
        </td>
        <td className="px-4 py-3 text-right font-semibold text-gray-900">{Number(inv.total).toFixed(2)} $</td>
        <td className={`px-4 py-3 text-right text-xs ${amountPaid > 0 ? 'text-green-600 font-medium' : 'text-gray-400'}`}>
          {amountPaid > 0 ? `${amountPaid.toFixed(2)} $` : '—'}
        </td>
        <td className="px-4 py-3">
          <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${statusCfg.color}`}>
            <StatusIcon className="w-3 h-3" />{statusCfg.label}
          </span>
        </td>
        <td className="px-4 py-3">
          <div className="flex items-center gap-1 justify-end">
            <button onClick={() => { setExpanded(e => !e); setShowPaymentForm(false) }} className="text-gray-400 hover:text-gray-600 p-1 rounded" title="Détails">
              {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            <button onClick={() => onDelete(inv.id)} className="text-gray-300 hover:text-red-400 p-1 rounded"><Trash2 className="w-3.5 h-3.5" /></button>
          </div>
        </td>
      </tr>

      {expanded && (
        <tr>
          <td colSpan={8} className="bg-gray-50 px-4 py-4 border-t">
            <div className="space-y-4">
              {/* Détail des lignes */}
              {Array.isArray(inv.line_items) && inv.line_items.length > 0 && (
                <div>
                  <div className="text-xs font-semibold text-gray-500 mb-2 uppercase tracking-wide">Détail</div>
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
                    <div className="flex justify-between"><span>Sous-total</span><span>{Number(inv.subtotal).toFixed(2)} $</span></div>
                    <TaxLines invoice={inv} />
                    <div className="flex justify-between font-semibold text-gray-900 border-t pt-1"><span>Total</span><span>{Number(inv.total).toFixed(2)} $</span></div>
                    {amountPaid > 0 && <>
                      <div className="flex justify-between text-green-600"><span>Reçu</span><span>− {amountPaid.toFixed(2)} $</span></div>
                      <div className="flex justify-between font-semibold text-orange-700"><span>Solde</span><span>{balance.toFixed(2)} $</span></div>
                    </>}
                  </div>
                </div>
              )}

              {inv.notes && <p className="text-xs text-gray-500 italic">{inv.notes}</p>}

              {/* Historique des paiements */}
              {payments.length > 0 && (
                <div>
                  <div className="text-xs font-semibold text-gray-500 mb-2 uppercase tracking-wide">Paiements reçus</div>
                  <div className="space-y-1.5">
                    {payments.map((p: { id: string; method: string; amount: number; reference: string | null; paid_at: string; notes: string | null }) => (
                      <div key={p.id} className="flex items-center gap-3 text-sm bg-white rounded-lg px-3 py-2 border">
                        <span className="text-green-600 font-semibold shrink-0">{Number(p.amount).toFixed(2)} $</span>
                        <span className="text-gray-600">{METHOD_LABELS[p.method] ?? p.method}</span>
                        {p.reference && <span className="text-gray-400 text-xs">Réf: {p.reference}</span>}
                        <span className="ml-auto text-gray-400 text-xs shrink-0">{format(new Date(p.paid_at), 'd MMM yyyy', { locale: fr })}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Formulaire d'ajout de paiement */}
              {showPaymentForm && !['paid', 'cancelled'].includes(inv.status) && (
                <div className="bg-white border-2 border-blue-200 rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-gray-900">Enregistrer un paiement</span>
                    <button onClick={() => { setShowPaymentForm(false); setPayError(null) }}><X className="w-4 h-4 text-gray-400" /></button>
                  </div>
                  <form onSubmit={addPayment} className="space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-gray-600 mb-1">Montant *</label>
                        <div className="relative">
                          <input type="number" min={0.01} step={0.01} max={balance} value={payForm.amount} onChange={e => setPayForm(f => ({ ...f, amount: e.target.value }))} className={inputClass} placeholder={balance.toFixed(2)} required />
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400">$</span>
                        </div>
                        <p className="text-xs text-gray-400 mt-0.5">Solde restant : {balance.toFixed(2)} $</p>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-gray-600 mb-1">Date</label>
                        <input type="date" value={payForm.paid_at} onChange={e => setPayForm(f => ({ ...f, paid_at: e.target.value }))} className={inputClass} />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">Méthode de paiement *</label>
                      <div className="grid grid-cols-3 gap-2">
                        {PAYMENT_METHODS.filter(m => !enabledMethods || enabledMethods.includes(m.value)).map(({ value, label }) => (
                          <label key={value} className={`flex items-center gap-2 px-3 py-2 rounded-lg border-2 cursor-pointer text-xs transition-colors ${payForm.method === value ? 'border-blue-500 bg-blue-50 text-blue-700' : 'border-gray-200 hover:border-gray-300 text-gray-600'}`}>
                            <input type="radio" name="method" value={value} checked={payForm.method === value} onChange={() => setPayForm(f => ({ ...f, method: value }))} className="hidden" />
                            {label}
                          </label>
                        ))}
                      </div>
                    </div>
                    {['check', 'interac_transfer', 'bank_transfer'].includes(payForm.method) && (
                      <div>
                        <label className="block text-xs font-medium text-gray-600 mb-1">Référence / # de chèque <span className="text-gray-400">(optionnel)</span></label>
                        <input value={payForm.reference} onChange={e => setPayForm(f => ({ ...f, reference: e.target.value }))} className={inputClass} placeholder="Ex: 00234, CONF-ABC123…" />
                      </div>
                    )}
                    {payError && <p className="text-xs text-red-600">{payError}</p>}
                    <div className="flex gap-2">
                      <button type="submit" disabled={savingPay} className="bg-green-600 hover:bg-green-700 disabled:opacity-50 text-white text-sm font-medium px-4 py-2 rounded-lg">
                        {savingPay ? 'Enregistrement…' : 'Confirmer le paiement'}
                      </button>
                      <button type="button" onClick={() => { setShowPaymentForm(false); setPayError(null) }} className="text-gray-600 text-sm px-3 py-2 rounded-lg hover:bg-gray-100">Annuler</button>
                    </div>
                  </form>
                </div>
              )}

              {/* Lien de paiement Stripe */}
              {inv.stripe_payment_link_url && (
                <div className="flex items-center gap-2 bg-purple-50 border border-purple-200 rounded-lg px-3 py-2">
                  <Link className="w-3.5 h-3.5 text-purple-500 shrink-0" />
                  <span className="text-xs text-purple-700 truncate flex-1">{inv.stripe_payment_link_url}</span>
                  <button onClick={copyLink} className="shrink-0 text-purple-600 hover:text-purple-800 flex items-center gap-1 text-xs font-medium">
                    {copied ? <><Check className="w-3.5 h-3.5" /> Copié</> : <><Copy className="w-3.5 h-3.5" /> Copier</>}
                  </button>
                </div>
              )}

              {/* Actions */}
              <div className="flex flex-wrap gap-2 pt-1">
                {/* Imprimer — toujours visible */}
                <a
                  href={`/print/invoices/${inv.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs bg-white border text-gray-600 px-3 py-1.5 rounded-lg hover:bg-gray-50 font-medium"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Imprimer
                </a>

                {!['paid', 'cancelled'].includes(inv.status) && <>
                  {/* Enregistrer un paiement — visible tant que la facture n'est pas entièrement payée */}
                  {balance >= 0.01 && (
                    <button
                      onClick={() => { setShowPaymentForm(p => !p); if (!expanded) setExpanded(true) }}
                      className="inline-flex items-center gap-1.5 text-xs bg-green-600 text-white px-3 py-1.5 rounded-lg hover:bg-green-700 font-medium"
                    >
                      <CheckCircle className="w-3.5 h-3.5" />
                      Enregistrer un paiement
                    </button>
                  )}
                  {(!enabledMethods || enabledMethods.includes('stripe')) && (
                    <button
                      onClick={generatePaymentLink}
                      disabled={generatingLink}
                      className="inline-flex items-center gap-1.5 text-xs bg-purple-600 text-white px-3 py-1.5 rounded-lg hover:bg-purple-700 disabled:opacity-50 font-medium"
                    >
                      <Link className="w-3.5 h-3.5" />
                      {generatingLink ? 'Génération…' : inv.stripe_payment_link_url ? 'Nouveau lien Stripe' : 'Lien de paiement Stripe'}
                    </button>
                  )}
                  {inv.status === 'draft' && (
                    <button onClick={() => markStatus('sent')} className="text-xs bg-blue-600 text-white px-3 py-1.5 rounded-lg hover:bg-blue-700 font-medium">
                      Marquer comme envoyée
                    </button>
                  )}
                  <button onClick={() => markStatus('cancelled')} className="text-xs bg-white border text-gray-600 px-3 py-1.5 rounded-lg hover:bg-gray-50 font-medium">
                    Annuler la facture
                  </button>
                </>}
              </div>
              {inv.status === 'paid' && inv.paid_at && (
                <p className="text-xs text-green-600 flex items-center gap-1">
                  <CheckCircle className="w-3.5 h-3.5" />
                  Payée le {format(new Date(inv.paid_at), 'd MMMM yyyy', { locale: fr })}
                </p>
              )}
            </div>
          </td>
        </tr>
      )}
    </>
  )
}

// ─── Décomposition TPS / TVQ ─────────────────────────────────────────────────

function TaxLines({ invoice: inv }: { invoice: Invoice }) {
  const taxRate = Number(inv.tax_rate)
  const subtotal = Number(inv.subtotal)
  const taxAmount = Number(inv.tax_amount)

  // Taux combiné QC (14.975%) → afficher TPS + TVQ séparément
  if (Math.abs(taxRate - 0.14975) < 0.0001) {
    const tpsAmt = Math.round(subtotal * 0.05 * 100) / 100
    const tvqAmt = Math.round(subtotal * 0.09975 * 100) / 100
    return (
      <>
        <div className="flex justify-between">
          <span>
            TPS (5 %)
            {inv.tps_number && <span className="ml-1.5 text-xs text-gray-400">#{inv.tps_number}</span>}
          </span>
          <span>{tpsAmt.toFixed(2)} $</span>
        </div>
        <div className="flex justify-between">
          <span>
            TVQ (9,975 %)
            {inv.tvq_number && <span className="ml-1.5 text-xs text-gray-400">#{inv.tvq_number}</span>}
          </span>
          <span>{tvqAmt.toFixed(2)} $</span>
        </div>
      </>
    )
  }

  // TPS seulement (5%)
  if (Math.abs(taxRate - 0.05) < 0.0001) {
    return (
      <div className="flex justify-between">
        <span>
          TPS (5 %)
          {inv.tps_number && <span className="ml-1.5 text-xs text-gray-400">#{inv.tps_number}</span>}
        </span>
        <span>{taxAmount.toFixed(2)} $</span>
      </div>
    )
  }

  // Taux custom ou 0%
  if (taxAmount === 0) return null
  return (
    <div className="flex justify-between">
      <span>Taxes ({(taxRate * 100).toFixed(3).replace(/\.?0+$/, '')} %)</span>
      <span>{taxAmount.toFixed(2)} $</span>
    </div>
  )
}

function SummaryCard({ label, value, green, amber }: { label: string; value: string; green?: boolean; amber?: boolean }) {
  return (
    <div className="bg-white border rounded-xl px-4 py-3">
      <div className="text-xs text-gray-500 mb-1">{label}</div>
      <div className={`text-xl font-bold ${green ? 'text-green-700' : amber ? 'text-amber-700' : 'text-gray-900'}`}>{value}</div>
    </div>
  )
}
