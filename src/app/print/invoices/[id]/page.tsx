import { createClient } from '@/lib/supabase/server'
import { notFound } from 'next/navigation'
import { format } from 'date-fns'
import { fr } from 'date-fns/locale'
import PrintTrigger, { PrintButton, CloseButton } from './print-trigger'

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { data } = await supabase.from('invoices').select('invoice_number').eq('id', id).single()
  return { title: `Facture ${data?.invoice_number ?? id}` }
}

const STATUS_FR: Record<string, string> = {
  draft: 'Brouillon', sent: 'Envoyée', partial: 'Paiement partiel',
  paid: 'Payée', overdue: 'En retard', cancelled: 'Annulée',
}

const METHOD_FR: Record<string, string> = {
  cash: 'Comptant', debit: 'Débit / Interac', credit_card: 'Carte de crédit',
  interac_transfer: 'Virement Interac', bank_transfer: 'Virement bancaire',
  check: 'Chèque', stripe: 'Paiement en ligne',
}

function fmt(d: string | null) {
  return d ? format(new Date(d), 'd MMMM yyyy', { locale: fr }) : '—'
}

function fmtMoney(n: number | string | null) {
  return `${Number(n ?? 0).toFixed(2)} $`
}

export default async function PrintInvoicePage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const supabase = await createClient()

  const [{ data: inv }, { data: ent }] = await Promise.all([
    supabase
      .from('invoices')
      .select(`
        id, invoice_number, status, issued_at, due_at, paid_at,
        subtotal, tax_rate, tax_amount, total, amount_paid,
        tps_number, tvq_number, notes, line_items,
        clients(id, first_name, last_name, email, phone),
        services(id, bay_label, work_completed_at),
        invoice_payments(id, amount, method, reference, paid_at)
      `)
      .eq('id', id)
      .single(),
    supabase
      .from('entrepreneurs')
      .select('business_name, address, city, phone, logo_url, tps_number, tvq_number')
      .single(),
  ])

  if (!inv) notFound()

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const client = inv.clients as any
  const lineItems = (inv.line_items as { label: string; qty: number; unit_price: number; total: number }[]) ?? []
  const payments = (inv.invoice_payments as { id: string; amount: number; method: string; reference: string | null; paid_at: string }[]) ?? []

  const taxRate = Number(inv.tax_rate)
  const subtotal = Number(inv.subtotal)
  const taxAmount = Number(inv.tax_amount)
  const total = Number(inv.total)
  const amountPaid = Number(inv.amount_paid ?? 0)
  const balance = total - amountPaid

  // Snapshot tax numbers: priorité aux numéros snapshotés sur la facture
  const tpsNum = inv.tps_number ?? ent?.tps_number ?? null
  const tvqNum = inv.tvq_number ?? ent?.tvq_number ?? null

  const isCombined = Math.abs(taxRate - 0.14975) < 0.0001
  const isTpsOnly  = !isCombined && Math.abs(taxRate - 0.05) < 0.0001
  const tpsAmt = isCombined ? Math.round(subtotal * 0.05 * 100) / 100 : isTpsOnly ? taxAmount : 0
  const tvqAmt = isCombined ? Math.round(subtotal * 0.09975 * 100) / 100 : 0

  const css = `
    *{box-sizing:border-box;margin:0;padding:0}
    body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:13px;color:#1a1a1a;background:#fff}
    .page{max-width:720px;margin:0 auto;padding:40px}
    .hdr{display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:32px}
    .biz-name{font-size:20px;font-weight:700}
    .biz-sub{font-size:12px;color:#555;margin-top:3px;line-height:1.6}
    .tax-ids{margin-top:8px;font-size:11px;color:#6b7280;line-height:1.7}
    .inv-title{font-size:28px;font-weight:800;color:#2563eb;text-align:right}
    .inv-num{font-size:14px;font-weight:600;text-align:right;margin-top:4px}
    .inv-badge{display:inline-block;margin-top:6px;padding:2px 10px;border-radius:9999px;font-size:11px;font-weight:600;background:#dbeafe;color:#1d4ed8}
    .bill{display:grid;grid-template-columns:1fr 1fr;gap:24px;margin-bottom:28px;padding:18px;background:#f9fafb;border:1px solid #e5e7eb;border-radius:10px}
    .slabel{font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:#9ca3af;margin-bottom:6px}
    .sval{font-size:13px;color:#111;line-height:1.6}
    .detail-row{display:flex;justify-content:space-between;margin-bottom:3px}
    .detail-row .lbl{color:#6b7280}
    table{width:100%;border-collapse:collapse;margin-bottom:20px}
    th{text-align:left;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:#6b7280;padding:8px 10px;border-bottom:2px solid #e5e7eb}
    th.r,td.r{text-align:right}
    td{padding:9px 10px;border-bottom:1px solid #f3f4f6;color:#374151}
    tr:last-child td{border-bottom:none}
    .totals{margin-left:auto;width:280px}
    .trow{display:flex;justify-content:space-between;padding:4px 0;font-size:13px;color:#374151}
    .trow .lbl{color:#6b7280}
    .tnum{font-size:10px;color:#9ca3af;margin-left:6px}
    .tdiv{border-top:1.5px solid #e5e7eb;margin:6px 0}
    .ttotal{font-size:16px;font-weight:800}
    .tpaid{color:#16a34a}
    .tbal{color:#d97706;font-weight:700}
    .pay-row{display:flex;justify-content:space-between;align-items:center;padding:7px 12px;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;margin-bottom:5px;gap:12px}
    .notes{margin-top:24px;padding:13px 16px;background:#fffbeb;border:1px solid #fde68a;border-radius:8px;font-size:12px;color:#92400e}
    .footer{margin-top:40px;padding-top:20px;border-top:1px solid #e5e7eb;text-align:center;font-size:11px;color:#9ca3af;line-height:1.8}
    .toolbar{background:#1e293b;padding:10px 20px;display:flex;align-items:center;gap:14px}
    .btn-print{background:#2563eb;color:#fff;border:none;border-radius:7px;padding:8px 18px;font-size:13px;font-weight:600;cursor:pointer}
    .btn-close{background:transparent;color:#94a3b8;border:1px solid #334155;border-radius:7px;padding:8px 14px;font-size:13px;cursor:pointer}
    .inv-tag{color:#94a3b8;font-size:13px;flex:1}
    @media print{
      .toolbar{display:none!important}
      .page{padding:20px}
      body{print-color-adjust:exact;-webkit-print-color-adjust:exact}
    }
  `

  return (
    <>
      {/* eslint-disable-next-line react/no-danger */}
      <style dangerouslySetInnerHTML={{ __html: css }} />
      <PrintTrigger />

      {/* Barre d'outils (masquée à l'impression) */}
      <div className="toolbar">
        <span className="inv-tag">Facture {inv.invoice_number} — {ent?.business_name}</span>
        <PrintButton />
        <CloseButton />
      </div>

      <div className="page">
        {/* En-tête */}
        <div className="hdr">
          <div>
            {ent?.logo_url && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={ent.logo_url} alt="" style={{ maxHeight: 52, maxWidth: 170, objectFit: 'contain', marginBottom: 8, display: 'block' }} />
            )}
            <div className="biz-name">{ent?.business_name ?? ''}</div>
            <div className="biz-sub">
              {ent?.address}{ent?.address && ent?.city ? ', ' : ''}{ent?.city}
              {ent?.phone && <><br />{ent.phone}</>}
            </div>
            {(tpsNum || tvqNum) && (
              <div className="tax-ids">
                {tpsNum && <div>TPS / GST : {tpsNum}</div>}
                {tvqNum && <div>TVQ / QST : {tvqNum}</div>}
              </div>
            )}
          </div>
          <div style={{ textAlign: 'right' }}>
            <div className="inv-title">FACTURE</div>
            <div className="inv-num">#{inv.invoice_number}</div>
            <div style={{ textAlign: 'right' }}>
              <span className="inv-badge">{STATUS_FR[inv.status] ?? inv.status}</span>
            </div>
          </div>
        </div>

        {/* Client + dates */}
        <div className="bill">
          <div>
            <div className="slabel">Facturé à</div>
            <div className="sval">
              {client && (
                <>
                  <strong>{client.first_name} {client.last_name}</strong>
                  {client.email && <><br />{client.email}</>}
                  {client.phone && <><br />{client.phone}</>}
                </>
              )}
            </div>
          </div>
          <div>
            <div className="slabel">Détails</div>
            <div className="sval">
              <div className="detail-row"><span className="lbl">Date d&apos;émission</span><span>{fmt(inv.issued_at)}</span></div>
              {inv.due_at && <div className="detail-row"><span className="lbl">Échéance</span><span>{fmt(inv.due_at)}</span></div>}
              {inv.paid_at && <div className="detail-row"><span className="lbl">Payée le</span><span style={{ color: '#16a34a', fontWeight: 600 }}>{fmt(inv.paid_at)}</span></div>}
            </div>
          </div>
        </div>

        {/* Lignes de service */}
        <table>
          <thead>
            <tr>
              <th style={{ width: '52%' }}>Description</th>
              <th className="r">Qté</th>
              <th className="r">Prix unit.</th>
              <th className="r">Total</th>
            </tr>
          </thead>
          <tbody>
            {lineItems.map((li, i) => (
              <tr key={i}>
                <td>{li.label}</td>
                <td className="r">{li.qty}</td>
                <td className="r">{fmtMoney(li.unit_price)}</td>
                <td className="r" style={{ fontWeight: 600 }}>{fmtMoney(li.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Totaux */}
        <div className="totals">
          <div className="trow"><span className="lbl">Sous-total</span><span>{fmtMoney(subtotal)}</span></div>

          {isCombined && <>
            <div className="trow">
              <span className="lbl">TPS (5 %){tpsNum && <span className="tnum">#{tpsNum}</span>}</span>
              <span>{fmtMoney(tpsAmt)}</span>
            </div>
            <div className="trow">
              <span className="lbl">TVQ (9,975 %){tvqNum && <span className="tnum">#{tvqNum}</span>}</span>
              <span>{fmtMoney(tvqAmt)}</span>
            </div>
          </>}

          {isTpsOnly && (
            <div className="trow">
              <span className="lbl">TPS (5 %){tpsNum && <span className="tnum">#{tpsNum}</span>}</span>
              <span>{fmtMoney(tpsAmt)}</span>
            </div>
          )}

          {!isCombined && !isTpsOnly && taxAmount > 0 && (
            <div className="trow">
              <span className="lbl">Taxes ({(taxRate * 100).toFixed(3).replace(/\.?0+$/, '')} %)</span>
              <span>{fmtMoney(taxAmount)}</span>
            </div>
          )}

          <div className="tdiv" />
          <div className="trow ttotal"><span>Total</span><span>{fmtMoney(total)}</span></div>

          {amountPaid > 0 && <>
            <div className="trow tpaid"><span>Reçu</span><span>− {fmtMoney(amountPaid)}</span></div>
            {balance > 0.01 && <div className="trow tbal"><span>Solde dû</span><span>{fmtMoney(balance)}</span></div>}
          </>}
        </div>

        {/* Paiements reçus */}
        {payments.length > 0 && (
          <div style={{ marginTop: 24 }}>
            <div className="slabel" style={{ marginBottom: 10 }}>Paiements reçus</div>
            {payments.map(p => (
              <div key={p.id} className="pay-row">
                <span style={{ fontWeight: 600, color: '#16a34a' }}>{fmtMoney(p.amount)}</span>
                <span style={{ color: '#374151' }}>{METHOD_FR[p.method] ?? p.method}</span>
                {p.reference && <span style={{ color: '#9ca3af', fontSize: 11 }}>Réf : {p.reference}</span>}
                <span style={{ color: '#9ca3af', fontSize: 11, marginLeft: 'auto' }}>{fmt(p.paid_at)}</span>
              </div>
            ))}
          </div>
        )}

        {/* Notes */}
        {inv.notes && (
          <div className="notes">
            <div style={{ fontWeight: 700, marginBottom: 4 }}>Notes</div>
            <div>{inv.notes}</div>
          </div>
        )}

        {/* Pied de page */}
        <div className="footer">
          <div>Merci pour votre confiance !</div>
          {(tpsNum || tvqNum) && (
            <div>
              {tpsNum && <>TPS/GST : {tpsNum}</>}
              {tpsNum && tvqNum && ' · '}
              {tvqNum && <>TVQ/QST : {tvqNum}</>}
            </div>
          )}
        </div>
      </div>
    </>
  )
}
