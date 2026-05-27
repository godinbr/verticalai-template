import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import AppointmentForm from '../appointment-form'

// Toujours recalculer la liste clients/services (évite le cache stale après création d'un nouveau client)
export const dynamic = 'force-dynamic'

export default async function NewAppointmentPage() {
  const supabase = await createClient()

  const [{ data: entrepreneur }, { data: clients }, { data: serviceTypes }] = await Promise.all([
    supabase.from('entrepreneurs').select('id, timezone').single(),
    supabase
      .from('clients')
      .select('id, first_name, last_name, phone')
      .eq('is_active', true)
      .order('last_name', { ascending: true }),
    supabase
      .from('service_types')
      .select('id, name_fr, estimated_duration')
      .eq('is_active', true)
      .order('sort_order', { ascending: true }),
  ])

  if (!entrepreneur) redirect('/onboarding')

  return (
    <div className="p-8 max-w-2xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-2">Nouveau rendez-vous</h1>
      <p className="text-gray-500 text-sm mb-8">Créer un rendez-vous manuellement pour un client existant.</p>
      <AppointmentForm
        entrepreneurId={entrepreneur.id}
        clients={clients ?? []}
        serviceTypes={serviceTypes ?? []}
      />
    </div>
  )
}
