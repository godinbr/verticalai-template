import { createClient } from '@/lib/supabase/server'
import Link from 'next/link'
import { Plus, Search, Phone, Mail, MessageSquare } from 'lucide-react'
import type { Client } from '@/types/database'

const CHANNEL_ICONS = {
  call: Phone,
  sms: MessageSquare,
  email: Mail,
}

const CHANNEL_LABELS = {
  call: 'Appel',
  sms: 'Texto',
  email: 'Courriel',
}

const LANG_LABELS = {
  fr: 'FR',
  en: 'EN',
  es: 'ES',
}

export default async function ClientsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>
}) {
  const { q } = await searchParams
  const supabase = await createClient()

  let query = supabase
    .from('clients')
    .select('*')
    .eq('is_active', true)
    .order('last_name', { ascending: true })

  if (q) {
    query = query.or(
      `first_name.ilike.%${q}%,last_name.ilike.%${q}%,email.ilike.%${q}%,phone.ilike.%${q}%`
    )
  }

  const { data: clients } = await query.limit(50)

  return (
    <div className="p-8">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Clients</h1>
          <p className="text-gray-500 mt-1">{clients?.length ?? 0} client{(clients?.length ?? 0) > 1 ? 's' : ''}</p>
        </div>
        <Link
          href="/clients/new"
          className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium px-4 py-2.5 rounded-lg transition-colors"
        >
          <Plus className="w-4 h-4" />
          Nouveau client
        </Link>
      </div>

      {/* Recherche */}
      <form method="GET" className="mb-6">
        <div className="relative max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            name="q"
            defaultValue={q}
            type="search"
            placeholder="Rechercher par nom, courriel ou téléphone..."
            className="w-full pl-9 pr-4 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
        </div>
      </form>

      {/* Liste */}
      <div className="bg-white rounded-xl border overflow-hidden">
        {!clients?.length ? (
          <div className="text-center py-16 text-gray-500">
            <p className="font-medium">Aucun client trouvé</p>
            {q && <p className="text-sm mt-1">Essayez une autre recherche</p>}
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-gray-50">
                <th className="text-left px-6 py-3 font-medium text-gray-500">Client</th>
                <th className="text-left px-6 py-3 font-medium text-gray-500">Téléphone</th>
                <th className="text-left px-6 py-3 font-medium text-gray-500">Courriel</th>
                <th className="text-left px-6 py-3 font-medium text-gray-500">Canal préféré</th>
                <th className="text-left px-6 py-3 font-medium text-gray-500">Langue</th>
                <th className="px-6 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y">
              {clients.map((client: Client) => {
                const Icon = CHANNEL_ICONS[client.preferred_channel]
                return (
                  <tr key={client.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-gray-200 flex items-center justify-center text-xs font-semibold text-gray-600 shrink-0">
                          {client.first_name[0]}{client.last_name[0]}
                        </div>
                        <div>
                          <div className="font-medium text-gray-900">
                            {client.first_name} {client.last_name}
                          </div>
                          {client.notes && (
                            <div className="text-xs text-gray-400 truncate max-w-[200px]">{client.notes}</div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-gray-600">{client.phone ?? '—'}</td>
                    <td className="px-6 py-4 text-gray-600">{client.email ?? '—'}</td>
                    <td className="px-6 py-4">
                      <span className="inline-flex items-center gap-1.5 text-gray-600">
                        <Icon className="w-3.5 h-3.5" />
                        {CHANNEL_LABELS[client.preferred_channel]}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <span className="text-xs font-medium bg-gray-100 text-gray-700 px-2 py-1 rounded">
                        {LANG_LABELS[client.preferred_language]}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <Link
                        href={`/clients/${client.id}`}
                        className="text-blue-600 hover:underline text-sm font-medium"
                      >
                        Voir
                      </Link>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
