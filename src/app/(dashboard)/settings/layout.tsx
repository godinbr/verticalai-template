import Link from 'next/link'
import { headers } from 'next/headers'

const SETTINGS_NAV = [
  { href: '/settings', label: 'Général', exact: true },
  { href: '/settings/modules', label: 'Fonctionnalités' },
  { href: '/settings/schedule', label: 'Horaires & Capacité' },
  { href: '/settings/services', label: 'Types de services' },
  { href: '/settings/faq', label: 'Base de connaissances' },
  { href: '/settings/checklists', label: 'Checklists' },
  { href: '/settings/team', label: 'Équipe' },
  { href: '/settings/integrations', label: 'Intégrations' },
]

export default async function SettingsLayout({ children }: { children: React.ReactNode }) {
  const headersList = await headers()
  const pathname = headersList.get('x-pathname') ?? ''

  return (
    <div className="p-8">
      <h1 className="text-2xl font-bold text-gray-900 mb-8">Paramètres</h1>
      <div className="flex gap-8">
        {/* Nav latérale */}
        <nav className="w-52 shrink-0">
          <ul className="space-y-1">
            {SETTINGS_NAV.map((item) => {
              const isActive = item.exact
                ? pathname === item.href
                : pathname.startsWith(item.href)
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className={`block px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-blue-50 text-blue-700'
                        : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
                    }`}
                  >
                    {item.label}
                  </Link>
                </li>
              )
            })}
          </ul>
        </nav>

        {/* Contenu */}
        <div className="flex-1 min-w-0">{children}</div>
      </div>
    </div>
  )
}
