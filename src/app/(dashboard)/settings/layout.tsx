import Link from 'next/link'
import { headers } from 'next/headers'
import { createClient } from '@/lib/supabase/server'
import translations from '@/lib/i18n/translations'
import type { Locale } from '@/lib/i18n/translations'

export default async function SettingsLayout({ children }: { children: React.ReactNode }) {
  const [headersList, supabase] = await Promise.all([
    headers(),
    createClient(),
  ])
  const pathname = headersList.get('x-pathname') ?? ''

  const { data: ent } = await supabase.from('entrepreneurs').select('locale').single()
  const locale = ((ent?.locale ?? 'fr') as Locale)
  const t = translations[locale] ?? translations.fr

  const SETTINGS_NAV = [
    { href: '/settings', label: t.settings.nav.general, exact: true },
    { href: '/settings/modules', label: t.settings.nav.modules },
    { href: '/settings/schedule', label: t.settings.nav.schedule },
    { href: '/settings/services', label: t.settings.nav.services },
    { href: '/settings/faq', label: t.settings.nav.faq },
    { href: '/settings/checklists', label: t.settings.nav.checklists },
    { href: '/settings/team', label: t.settings.nav.team },
    { href: '/settings/integrations', label: t.settings.nav.integrations },
    { href: '/settings/subscription', label: t.settings.nav.subscription },
    { href: '/settings/account', label: locale === 'fr' ? 'Mon compte' : 'My account' },
  ]

  return (
    <div className="p-8">
      <h1 className="text-2xl font-bold text-gray-900 mb-8">{t.settings.title}</h1>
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
