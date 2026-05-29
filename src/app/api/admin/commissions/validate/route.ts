/**
 * POST /api/admin/commissions/validate
 * Valide ou invalide manuellement une commission.
 * Body: { commission_id, action: 'validate' | 'invalidate', notes? }
 */
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'

export async function POST(req: NextRequest) {
  const supabase = await createClient()

  const { data: currentUser } = await supabase
    .from('entrepreneur_users')
    .select('role')
    .single()

  if (currentUser?.role !== 'admin') {
    return NextResponse.json({ error: 'Non autorisé' }, { status: 403 })
  }

  const { commission_id, action, notes } = await req.json() as {
    commission_id: string
    action: 'validate' | 'invalidate'
    notes?: string
  }

  const admin = createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )

  if (action === 'validate') {
    const { error } = await admin
      .from('commissions')
      .update({
        status:       'validated',
        validated_at: new Date().toISOString(),
        notes:        notes ?? null,
      })
      .eq('id', commission_id)
      .eq('status', 'pending') // On ne re-valide pas ce qui est déjà validé

    if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  } else if (action === 'invalidate') {
    // Remettre en pending avec note explicative
    const { error } = await admin
      .from('commissions')
      .update({
        status:       'pending',
        validated_at: null,
        notes:        notes ?? 'Invalidé manuellement par un admin',
      })
      .eq('id', commission_id)
      .in('status', ['pending', 'validated'])

    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ ok: true })
}
