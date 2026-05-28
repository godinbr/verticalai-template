'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { CheckCircle, Send, DollarSign, Truck } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'

type ApprovalAction = 'vehicle_ready' | 'quote' | 'repair_approval'

interface Props {
  service: Record<string, unknown>
  client: Record<string, string> | null
  isOwner: boolean
}

export default function ApprovalPanel({ service, client, isOwner }: Props) {
  const router = useRouter()
  const [action, setAction] = useState<ApprovalAction>('vehicle_ready')
  const [notes, setNotes] = useState((service.entrepreneur_notes as string) ?? '')
  const [quoteAmount, setQuoteAmount] = useState(
    service.quote_amount ? String(service.quote_amount) : ''
  )
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const status = service.status as string
  const isAwaitingApproval = status === 'awaiting_approval'
  const isApproved = ['approved', 'client_notified', 'awaiting_client', 'client_approved', 'returned'].includes(status)

  async function handleApprove() {
    setSaving(true)
    setError(null)
    const supabase = createClient()

    try {
      // Mettre à jour le service
      await supabase
        .from('services')
        .update({
          status: 'approved',
          approved_at: new Date().toISOString(),
          entrepreneur_notes: notes || null,
          quote_amount: quoteAmount ? parseFloat(quoteAmount) : null,
        })
        .eq('id', service.id)

      // Planifier la communication client selon l'action choisie
      const notifType = action === 'vehicle_ready' ? 'client_notification'
        : action === 'quote' ? 'client_notification'
        : 'client_notification'

      const { data: entrepreneur } = await supabase
        .from('entrepreneurs')
        .select('id, tps_number, tvq_number')
        .single()

      if (entrepreneur && client) {
        const { data: clientData } = await supabase
          .from('clients')
          .select('id')
          .eq('phone', client.phone ?? '')
          .single()

        if (clientData) {
          await supabase.from('scheduled_notifications').insert({
            entrepreneur_id: entrepreneur.id,
            client_id: clientData.id,
            service_id: service.id,
            notification_type: notifType,
            scheduled_at: new Date().toISOString(),
            channel: (client.preferred_channel ?? 'sms') as 'call' | 'sms' | 'email',
            payload: {
              action,
              quote_amount: quoteAmount || null,
              notes: notes || null,
            },
          })
        }
      }

      // ── Créer automatiquement une facture brouillon ──────────────────────────
      if (entrepreneur) {
        // Vérifier qu'une facture n'existe pas déjà pour ce service
        const { data: existingInvoice } = await supabase
          .from('invoices')
          .select('id')
          .eq('service_id', service.id as string)
          .maybeSingle()

        if (!existingInvoice) {
          // Déduire le nom du service et le prix depuis le RDV lié
          const appt = service.appointments as Record<string, unknown> | null
          const serviceType = appt?.service_types as { name_fr?: string; default_price?: number } | null
          const serviceName =
            serviceType?.name_fr ??
            (appt?.problem_description as string | null) ??
            'Service'

          // Priorité : 1) prix du catalogue, 2) devis saisi, 3) 0
          const catalogPrice = serviceType?.default_price ?? null
          const amount = catalogPrice != null
            ? Number(catalogPrice)
            : parseFloat(quoteAmount || '0')
          const subtotal = amount

          const TAX_RATE = 0.14975
          const taxAmount = Math.round(subtotal * TAX_RATE * 100) / 100
          const total = subtotal + taxAmount

          const { data: numData } = await supabase.rpc('next_invoice_number', {
            p_entrepreneur_id: entrepreneur.id,
          })

          await supabase.from('invoices').insert({
            entrepreneur_id: entrepreneur.id,
            client_id: service.client_id as string,
            service_id: service.id as string,
            invoice_number: numData ?? `${new Date().getFullYear()}-???`,
            status: 'draft',
            issued_at: new Date().toISOString().slice(0, 10),
            line_items: subtotal > 0
              ? [{ label: serviceName, qty: 1, unit_price: subtotal, total: subtotal }]
              : [],
            subtotal,
            tax_rate: TAX_RATE,
            tax_amount: taxAmount,
            total,
            amount_paid: 0,
            tps_number: (entrepreneur as Record<string, unknown>).tps_number as string ?? null,
            tvq_number: (entrepreneur as Record<string, unknown>).tvq_number as string ?? null,
          })
        }
      }
      // ────────────────────────────────────────────────────────────────────────

      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de l\'approbation')
    } finally {
      setSaving(false)
    }
  }

  async function handleMarkReturned() {
    setSaving(true)
    const supabase = createClient()

    await supabase
      .from('services')
      .update({
        status: 'returned',
        returned_at: new Date().toISOString(),
      })
      .eq('id', service.id)

    // Planifier sondage 1h après
    const { data: entrepreneur } = await supabase
      .from('entrepreneurs')
      .select('id')
      .single()

    const { data: surveyModule } = await supabase
      .from('entrepreneur_modules')
      .select('is_active, config')
      .eq('module_slug', 'satisfaction_survey')
      .single()

    if (entrepreneur && surveyModule?.is_active) {
      const delayMinutes = (surveyModule.config as Record<string, number>)?.delay_minutes ?? 60
      const surveyAt = new Date(Date.now() + delayMinutes * 60 * 1000)

      const clientId = service.client_id as string
      await supabase.from('scheduled_notifications').insert({
        entrepreneur_id: entrepreneur.id,
        client_id: clientId,
        service_id: service.id,
        notification_type: 'survey',
        scheduled_at: surveyAt.toISOString(),
        channel: (client?.preferred_channel ?? 'call') as 'call' | 'sms' | 'email',
      })
    }

    setSaving(false)
    router.refresh()
  }

  if (!isOwner) {
    return (
      <div className="bg-white rounded-xl border p-5">
        <h2 className="font-semibold text-gray-900 mb-3">Statut</h2>
        <StatusDisplay status={status} />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Statut actuel */}
      <div className="bg-white rounded-xl border p-5">
        <h2 className="font-semibold text-gray-900 mb-3">Statut du service</h2>
        <StatusDisplay status={status} />
      </div>

      {/* Panneau d'approbation */}
      {isAwaitingApproval && (
        <div className="bg-white rounded-xl border p-5">
          <h2 className="font-semibold text-gray-900 mb-4">Approuver et aviser le client</h2>

          {/* Choix de l'action */}
          <div className="space-y-2 mb-5">
            <ActionOption
              icon={Truck}
              value="vehicle_ready"
              current={action}
              onChange={setAction}
              label="Véhicule / service prêt"
              description="Aviser le client que c'est prêt"
            />
            <ActionOption
              icon={DollarSign}
              value="quote"
              current={action}
              onChange={setAction}
              label="Envoyer un devis"
              description="Envoyer le prix pour approbation"
            />
            <ActionOption
              icon={CheckCircle}
              value="repair_approval"
              current={action}
              onChange={setAction}
              label="Demander autorisation"
              description="Demander l'accord avant de commencer"
            />
          </div>

          {/* Montant si devis */}
          {action === 'quote' && (
            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Montant du devis (CAD)
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm">$</span>
                <input
                  type="number"
                  value={quoteAmount}
                  onChange={(e) => setQuoteAmount(e.target.value)}
                  placeholder="0.00"
                  min="0"
                  step="0.01"
                  className="w-full pl-7 pr-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
          )}

          {/* Notes */}
          <div className="mb-4">
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Notes pour le client (optionnel)
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              placeholder="Détails à transmettre au client..."
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
            />
          </div>

          {error && (
            <div className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2 mb-4">
              {error}
            </div>
          )}

          <button
            onClick={handleApprove}
            disabled={saving || (action === 'quote' && !quoteAmount)}
            className="w-full flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-medium py-2.5 rounded-lg text-sm transition-colors"
          >
            <Send className="w-4 h-4" />
            {saving ? 'Envoi en cours...' : 'Approuver et aviser le client'}
          </button>
        </div>
      )}

      {/* Bouton "Véhicule remis" */}
      {isApproved && status !== 'returned' && (
        <div className="bg-white rounded-xl border p-5">
          <h2 className="font-semibold text-gray-900 mb-3">Remise du service</h2>
          <p className="text-sm text-gray-500 mb-4">
            Confirmez que le client a récupéré son véhicule ou que le service a été livré.
            Un sondage de satisfaction sera envoyé automatiquement.
          </p>
          <button
            onClick={handleMarkReturned}
            disabled={saving}
            className="w-full flex items-center justify-center gap-2 bg-green-600 hover:bg-green-700 disabled:opacity-50 text-white font-medium py-2.5 rounded-lg text-sm transition-colors"
          >
            <CheckCircle className="w-4 h-4" />
            {saving ? 'Mise à jour...' : 'Marquer comme remis'}
          </button>
        </div>
      )}
    </div>
  )
}

function ActionOption({
  icon: Icon,
  value,
  current,
  onChange,
  label,
  description,
}: {
  icon: React.ElementType
  value: ApprovalAction
  current: ApprovalAction
  onChange: (v: ApprovalAction) => void
  label: string
  description: string
}) {
  const isSelected = current === value
  return (
    <button
      onClick={() => onChange(value)}
      className={`w-full flex items-center gap-3 p-3 rounded-lg border-2 text-left transition-colors ${
        isSelected ? 'border-blue-500 bg-blue-50' : 'border-gray-200 hover:border-gray-300'
      }`}
    >
      <Icon className={`w-4 h-4 shrink-0 ${isSelected ? 'text-blue-600' : 'text-gray-400'}`} />
      <div>
        <div className={`text-sm font-medium ${isSelected ? 'text-blue-700' : 'text-gray-900'}`}>{label}</div>
        <div className="text-xs text-gray-500">{description}</div>
      </div>
    </button>
  )
}

function StatusDisplay({ status }: { status: string }) {
  const map: Record<string, { label: string; color: string; description: string }> = {
    checked_in: { label: 'Véhicule arrivé', color: 'text-blue-600', description: 'En attente de démarrage' },
    in_progress: { label: 'Service en cours', color: 'text-orange-600', description: 'Le mécanicien travaille' },
    awaiting_approval: { label: 'En attente d\'approbation', color: 'text-yellow-600', description: 'Votre approbation est requise' },
    approved: { label: 'Approuvé', color: 'text-green-600', description: 'Client en cours d\'avisage' },
    client_notified: { label: 'Client avisé', color: 'text-cyan-600', description: 'En attente de récupération' },
    returned: { label: 'Service remis', color: 'text-gray-600', description: 'Sondage envoyé' },
    completed: { label: 'Complété', color: 'text-gray-600', description: 'Cycle terminé' },
  }
  const cfg = map[status] ?? { label: status, color: 'text-gray-600', description: '' }
  return (
    <div>
      <span className={`font-semibold ${cfg.color}`}>{cfg.label}</span>
      {cfg.description && <p className="text-sm text-gray-500 mt-0.5">{cfg.description}</p>}
    </div>
  )
}
