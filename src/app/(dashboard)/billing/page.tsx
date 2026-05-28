import { createClient } from '@/lib/supabase/server'
import InvoicesClient from './invoices-client'

export const dynamic = 'force-dynamic'

export default async function BillingPage() {
  const supabase = await createClient()

  const [
    { data: invoices },
    { data: clients },
    { data: services },
  ] = await Promise.all([
    supabase
      .from('invoices')
      .select(`
        id, invoice_number, status, issued_at, due_at, paid_at,
        subtotal, tax_rate, tax_amount, total, notes, line_items,
        clients(id, first_name, last_name),
        services(id, bay_label, work_completed_at)
      `)
      .order('issued_at', { ascending: false })
      .order('invoice_number', { ascending: false }),
    supabase
      .from('clients')
      .select('id, first_name, last_name, email, phone')
      .eq('is_active', true)
      .order('last_name'),
    supabase
      .from('services')
      .select(`
        id, status, final_amount, quote_amount, bay_label, work_completed_at,
        appointments(id, scheduled_at, problem_description, service_types(name_fr, code)),
        clients(id, first_name, last_name)
      `)
      .in('status', ['client_notified', 'returned', 'survey_sent', 'completed'])
      .order('work_completed_at', { ascending: false })
      .limit(100),
  ])

  return (
    <InvoicesClient
      invoices={invoices ?? []}
      clients={clients ?? []}
      completedServices={services ?? []}
    />
  )
}
