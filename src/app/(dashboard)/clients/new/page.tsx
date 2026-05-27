import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import ClientForm from '../client-form'

export default async function NewClientPage() {
  const supabase = await createClient()
  const { data: entrepreneur } = await supabase
    .from('entrepreneurs')
    .select('id')
    .single()

  if (!entrepreneur) redirect('/onboarding')

  return (
    <div className="p-8 max-w-2xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-8">Nouveau client</h1>
      <ClientForm entrepreneurId={entrepreneur.id} />
    </div>
  )
}
