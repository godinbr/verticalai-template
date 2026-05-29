import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: serviceId } = await params
  const { vehicle_id, odometer_km, vin } = await req.json() as {
    vehicle_id: string
    odometer_km: number | null
    vin: string | null
  }

  const supabase = await createClient()
  const serviceClient = createServiceClient()

  // Vérifier que l'utilisateur est bien mécanicien/owner de cette entreprise
  const { data: currentUser } = await supabase
    .from('entrepreneur_users')
    .select('entrepreneur_id, role')
    .single()

  if (!currentUser || !['mechanic', 'owner'].includes(currentUser.role)) {
    return NextResponse.json({ error: 'Non autorisé' }, { status: 403 })
  }

  // Vérifier que le service appartient à cette entreprise
  const { data: service } = await serviceClient
    .from('services')
    .select('id')
    .eq('id', serviceId)
    .eq('entrepreneur_id', currentUser.entrepreneur_id)
    .single()

  if (!service) {
    return NextResponse.json({ error: 'Service introuvable' }, { status: 404 })
  }

  const errors: string[] = []

  // 1. Enregistrer le kilométrage dans l'historique
  if (odometer_km != null && !isNaN(odometer_km)) {
    const { error } = await serviceClient
      .from('vehicle_odometer_readings')
      .insert({
        vehicle_id,
        service_id: serviceId,
        reading_km: odometer_km,
      })
    if (error) errors.push(`Kilométrage: ${error.message}`)
  }

  // 2. Mettre à jour le VIN si fourni
  if (vin && vin.trim().length > 0) {
    const { error } = await serviceClient
      .from('vehicles')
      .update({ vin: vin.trim() })
      .eq('id', vehicle_id)
    if (error) errors.push(`VIN: ${error.message}`)
  }

  if (errors.length > 0) {
    return NextResponse.json({ error: errors.join('; ') }, { status: 500 })
  }

  return NextResponse.json({ ok: true })
}
