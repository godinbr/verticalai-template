/**
 * POST /api/referral/track
 * Enregistre un clic sur un lien de référence.
 * Appelé en fire-and-forget depuis le middleware.
 */
import { NextRequest, NextResponse } from 'next/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'
import { createHash } from 'crypto'

export async function POST(req: NextRequest) {
  try {
    const { code } = await req.json() as { code?: string }
    if (!code) return NextResponse.json({ ok: false })

    const admin = createAdminClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )

    // Vérifier que le code existe
    const { data: e } = await admin
      .from('entrepreneurs')
      .select('id')
      .eq('referral_code', code)
      .single()

    if (!e) return NextResponse.json({ ok: false })

    // Hash anonymisé de l'IP
    const ip = req.headers.get('x-forwarded-for') ?? req.headers.get('x-real-ip') ?? 'unknown'
    const ipHash = createHash('sha256').update(ip + process.env.SUPABASE_SERVICE_ROLE_KEY!).digest('hex').slice(0, 16)

    await admin.from('referral_clicks').insert({
      referral_code: code,
      ip_hash: ipHash,
      user_agent: req.headers.get('user-agent')?.slice(0, 200),
    })

    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ ok: false })
  }
}
