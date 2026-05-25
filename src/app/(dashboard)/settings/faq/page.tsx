import { createClient } from '@/lib/supabase/server'
import FaqClient from './faq-client'

export default async function FaqSettingsPage() {
  const supabase = await createClient()
  const { data: entries } = await supabase
    .from('faq_entries')
    .select('*')
    .order('sort_order', { ascending: true })

  return (
    <div>
      <div className="mb-6">
        <h2 className="font-semibold text-gray-900">Base de connaissances</h2>
        <p className="text-sm text-gray-500 mt-1">
          Ces informations sont utilisées par l'agent IA pour répondre aux questions des clients lors des appels.
        </p>
      </div>
      <FaqClient initialEntries={entries ?? []} />
    </div>
  )
}
