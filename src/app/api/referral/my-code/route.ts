/**
 * GET /api/referral/my-code
 * Retourne le code et l'URL de référence de l'entrepreneur connecté.
 */
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { buildReferralUrl } from '@/lib/referral'

export async function GET() {
  const supabase = await createClient()

  const { data: entrepreneur } = await supabase
    .from('entrepreneurs')
    .select('id, referral_code, stripe_connect_account_id, stripe_connect_onboarded')
    .single()

  if (!entrepreneur) {
    return NextResponse.json({ error: 'Non authentifié' }, { status: 401 })
  }

  return NextResponse.json({
    code:               entrepreneur.referral_code,
    url:                entrepreneur.referral_code ? buildReferralUrl(entrepreneur.referral_code) : null,
    connect_onboarded:  entrepreneur.stripe_connect_onboarded ?? false,
    connect_account_id: entrepreneur.stripe_connect_account_id,
  })
}
