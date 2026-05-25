import { createClient } from '@/lib/supabase/server'
import ModulesClient from './modules-client'

export default async function ModulesSettingsPage() {
  const supabase = await createClient()

  const [{ data: modules }, { data: active }] = await Promise.all([
    supabase.from('modules').select('*').order('sort_order'),
    supabase.from('entrepreneur_modules').select('*'),
  ])

  return (
    <ModulesClient
      allModules={modules ?? []}
      activeModules={active ?? []}
    />
  )
}
