import { type NextRequest, NextResponse } from 'next/server'
import { updateSession } from '@/lib/supabase/middleware'
import { REFERRAL_COOKIE_NAME, REFERRAL_COOKIE_DAYS } from '@/lib/referral'

export async function middleware(request: NextRequest) {
  // ── Capturer le code de référence (?ref=CODE) ──────────────────────────────
  // Si l'URL contient ?ref=XXX et que le cookie n'est pas déjà positionné,
  // on le stocke pour 30 jours afin de l'associer lors de l'inscription.
  const refCode = request.nextUrl.searchParams.get('ref')
  const existingRef = request.cookies.get(REFERRAL_COOKIE_NAME)?.value

  const response = await updateSession(request)

  // Transmettre le pathname au layout via un header (pour la restriction referrer_only)
  response.headers.set('x-pathname', request.nextUrl.pathname)

  if (refCode && !existingRef) {
    // Valider : alphanumérique, 4–12 caractères
    const clean = refCode.replace(/[^A-Z0-9a-z]/g, '').toUpperCase().slice(0, 12)
    if (clean.length >= 4) {
      response.cookies.set(REFERRAL_COOKIE_NAME, clean, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 60 * 60 * 24 * REFERRAL_COOKIE_DAYS,
        path: '/',
      })
    }
  }

  // ── Enregistrer le clic en arrière-plan ───────────────────────────────────
  // Fire-and-forget: ne bloque pas la requête
  if (refCode) {
    const trackUrl = new URL('/api/referral/track', request.nextUrl.origin)
    fetch(trackUrl.toString(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: refCode.toUpperCase() }),
    }).catch(() => null) // ignorer les erreurs silencieusement
  }

  return response
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|manifest\\.json|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
}
