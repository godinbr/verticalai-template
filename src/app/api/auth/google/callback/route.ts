import { NextRequest, NextResponse } from 'next/server'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { exchangeCodeForTokens } from '@/lib/google-calendar/client'

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl
  const code = searchParams.get('code')
  const state = searchParams.get('state') // entrepreneur_id

  if (!code || !state) {
    return NextResponse.redirect(new URL('/settings?error=google_auth_failed', req.nextUrl.origin))
  }

  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.redirect(new URL('/login', req.nextUrl.origin))

    const tokens = await exchangeCodeForTokens(code)

    // Stocker le refresh token de façon sécurisée dans Supabase
    const serviceSupabase = await createServiceClient()
    await serviceSupabase
      .from('entrepreneurs')
      .update({
        google_calendar_id: 'primary', // utilise le calendrier principal par défaut
      })
      .eq('id', state)

    // Stocker le refresh token dans une table sécurisée (non exposée via RLS client)
    await serviceSupabase.from('entrepreneur_integrations').upsert({
      entrepreneur_id: state,
      provider: 'google_calendar',
      refresh_token: tokens.refresh_token,
      access_token: tokens.access_token,
    }, { onConflict: 'entrepreneur_id,provider' })

    return NextResponse.redirect(new URL('/settings?success=google_connected', req.nextUrl.origin))
  } catch {
    return NextResponse.redirect(new URL('/settings?error=google_auth_failed', req.nextUrl.origin))
  }
}
