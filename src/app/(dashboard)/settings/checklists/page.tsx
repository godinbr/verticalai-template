import { createClient } from '@/lib/supabase/server'
import ChecklistsClient from './checklists-client'
import type { ChecklistTemplate, ChecklistTemplateItem } from '@/types/database'

interface TemplateWithItems extends ChecklistTemplate {
  checklist_template_items: ChecklistTemplateItem[]
}

export default async function ChecklistsPage() {
  const supabase = await createClient()

  const [{ data: entrepreneur }, { data: templates }] = await Promise.all([
    supabase.from('entrepreneurs').select('id').single(),
    supabase
      .from('checklist_templates')
      .select('*, checklist_template_items(*)')
      .eq('is_active', true)
      .order('created_at'),
  ])

  const sorted = (templates ?? []).map((t) => ({
    ...t,
    checklist_template_items: [...(t.checklist_template_items ?? [])].sort(
      (a: ChecklistTemplateItem, b: ChecklistTemplateItem) => a.sort_order - b.sort_order
    ),
  })) as TemplateWithItems[]

  return (
    <div>
      <div className="mb-6">
        <h2 className="font-semibold text-gray-900">Checklists de service</h2>
        <p className="text-sm text-gray-500 mt-1">
          Créez des checklists que vos employés utiliseront sur tablette lors des services.
        </p>
      </div>
      <ChecklistsClient
        initialTemplates={sorted}
        entrepreneurId={entrepreneur?.id ?? ''}
      />
    </div>
  )
}
