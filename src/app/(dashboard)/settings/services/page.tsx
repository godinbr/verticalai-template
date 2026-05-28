import { createClient } from '@/lib/supabase/server'
import ServiceTypesClient from './service-types-client'
import type { ServiceType, ChecklistTemplate } from '@/types/database'

export default async function ServiceTypesPage() {
  const supabase = await createClient()

  const [{ data: entrepreneur }, { data: services }, { data: templates }] = await Promise.all([
    supabase.from('entrepreneurs').select('id').single(),
    supabase.from('service_types').select('*').eq('is_active', true).order('sort_order'),
    supabase.from('checklist_templates').select('*').eq('is_active', true),
  ])

  return (
    <div>
      <div className="mb-6">
        <h2 className="font-semibold text-gray-900">Types de services</h2>
        <p className="text-sm text-gray-500 mt-1">
          Définissez les services que vous offrez. L'agent IA s'y référera pour estimer la durée des rendez-vous.
        </p>
      </div>
      <ServiceTypesClient
        initialServices={(services ?? []) as ServiceType[]}
        initialTemplates={(templates ?? []) as ChecklistTemplate[]}
        entrepreneurId={entrepreneur?.id ?? ''}
      />
    </div>
  )
}
