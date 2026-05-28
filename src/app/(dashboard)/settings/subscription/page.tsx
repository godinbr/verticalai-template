import { Suspense } from 'react'
import BillingClient from '@/app/(dashboard)/billing/billing-client'

export default function SubscriptionPage() {
  return (
    <div className="max-w-2xl">
      <Suspense fallback={<div className="text-sm text-gray-400 py-4">Chargement...</div>}>
        <BillingClient />
      </Suspense>
    </div>
  )
}
