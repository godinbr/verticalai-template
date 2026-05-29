'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  LayoutDashboard, Users, CalendarDays, Wrench,
  BarChart2, Settings, Phone, LogOut, Tablet, CreditCard, Gift, UserCircle
} from 'lucide-react'
import Image from 'next/image'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import { isModuleActive, MODULE_SLUGS } from '@/utils/modules'
import { useLocale } from '@/lib/i18n/locale-context'
import type { Entrepreneur, EntrepreneurUser, EntrepreneurModule, UserRole } from '@/types/database'

type NavKey = 'dashboard' | 'appointments' | 'clients' | 'services' | 'tablet' | 'analytics' | 'billing' | 'referral' | 'settings' | 'account'

interface NavItem {
  href: string
  labelKey: NavKey
  icon: React.ElementType
  roles?: UserRole[]
  moduleRequired?: string
}

const NAV_ITEMS: NavItem[] = [
  {
    href: '/dashboard',
    labelKey: 'dashboard',
    icon: LayoutDashboard,
    roles: ['owner', 'receptionist'],
  },
  {
    href: '/appointments',
    labelKey: 'appointments',
    icon: CalendarDays,
    roles: ['owner', 'receptionist'],
  },
  {
    href: '/clients',
    labelKey: 'clients',
    icon: Users,
    roles: ['owner', 'receptionist'],
  },
  {
    href: '/services',
    labelKey: 'services',
    icon: Wrench,
    roles: ['owner', 'receptionist'],
    moduleRequired: MODULE_SLUGS.CHECKLIST,
  },
  {
    href: '/tablet',
    labelKey: 'tablet',
    icon: Tablet,
    roles: ['mechanic', 'owner'],
    moduleRequired: MODULE_SLUGS.TABLET_APP,
  },
  {
    href: '/analytics',
    labelKey: 'analytics',
    icon: BarChart2,
    roles: ['owner'],
    moduleRequired: MODULE_SLUGS.PRODUCTIVITY_STATS,
  },
  {
    href: '/billing',
    labelKey: 'billing',
    icon: CreditCard,
    roles: ['owner'],
  },
  {
    href: '/referral',
    labelKey: 'referral',
    icon: Gift,
    roles: ['owner'],
  },
  {
    href: '/settings',
    labelKey: 'settings',
    icon: Settings,
    roles: ['owner'],
  },
  // Note : l'abonnement ServAI est dans /settings/subscription
]

interface Props {
  entrepreneur: Entrepreneur & { referrer_only?: boolean }
  currentUser: EntrepreneurUser
  activeModules: EntrepreneurModule[]
}

export default function Sidebar({ entrepreneur, currentUser, activeModules }: Props) {
  const pathname = usePathname()
  const router = useRouter()
  const { t } = useLocale()

  async function handleSignOut() {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push('/login')
    router.refresh()
  }

  const REFERRER_ONLY_ITEMS = [
    { href: '/referral',         labelKey: 'referral' as NavKey, icon: Gift },
    { href: '/referral/profile', labelKey: 'account'  as NavKey, icon: UserCircle },
  ]

  const visibleItems = entrepreneur.referrer_only
    // Compte parrain : Parrainage + Mon compte seulement
    ? REFERRER_ONLY_ITEMS
    : NAV_ITEMS.filter((item) => {
        if (item.roles && !item.roles.includes(currentUser.role)) return false
        if (item.moduleRequired && !isModuleActive(activeModules, item.moduleRequired)) return false
        return true
      })

  return (
    <aside className="w-64 bg-white border-r flex flex-col shrink-0">
      {/* Logo + entreprise */}
      <div className="px-6 py-5 border-b">
        <div className="flex items-center gap-3">
          {entrepreneur.logo_url ? (
            <div className="w-8 h-8 rounded-lg overflow-hidden border bg-gray-50 shrink-0 flex items-center justify-center">
              <Image
                src={entrepreneur.logo_url}
                alt={entrepreneur.business_name}
                width={32}
                height={32}
                className="w-full h-full object-contain"
                unoptimized
              />
            </div>
          ) : (
            <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center shrink-0">
              <Phone className="w-4 h-4 text-white" />
            </div>
          )}
          <div>
            <div className="text-sm font-semibold text-gray-900 leading-tight">
              {entrepreneur.business_name}
            </div>
            <div className="text-xs text-gray-400 capitalize">{currentUser.role}</div>
          </div>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-4 space-y-1">
        {visibleItems.map((item) => {
          const Icon = item.icon
          const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`)

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-blue-50 text-blue-700'
                  : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              {item.labelKey === 'account'
                ? (t as typeof t & { nav: { account?: string } }).nav.account ?? 'Mon compte'
                : t.nav[item.labelKey as Exclude<NavKey, 'account'>]}
            </Link>
          )
        })}
      </nav>

      {/* Utilisateur connecté + déconnexion */}
      <div className="px-3 py-4 border-t">
        <div className="flex items-center gap-3 px-3 py-2 mb-1">
          <div className="w-7 h-7 rounded-full bg-gray-200 flex items-center justify-center text-xs font-semibold text-gray-600">
            {currentUser.first_name[0]}{currentUser.last_name[0]}
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-sm font-medium text-gray-900 truncate">
              {currentUser.first_name} {currentUser.last_name}
            </div>
            <div className="text-xs text-gray-400 truncate">{currentUser.email}</div>
          </div>
        </div>
        <button
          onClick={handleSignOut}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-gray-500 hover:bg-gray-100 hover:text-gray-900 transition-colors"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          {t.nav.signOut}
        </button>
      </div>
    </aside>
  )
}
