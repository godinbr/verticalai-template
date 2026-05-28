import { NextResponse } from 'next/server'
import twilio from 'twilio'
import { createClient } from '@/lib/supabase/server'

export async function POST() {
  try {
    const supabase = await createClient()
    const { data: entrepreneur, error: entErr } = await supabase
      .from('entrepreneurs')
      .select('id, twilio_phone_number')
      .single()

    if (entErr || !entrepreneur) {
      return NextResponse.json({ error: 'Entrepreneur introuvable' }, { status: 401 })
    }

    // Déjà un numéro — retourner sans racheter
    if (entrepreneur.twilio_phone_number) {
      return NextResponse.json({ phone_number: entrepreneur.twilio_phone_number })
    }

    const client = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN)

    // Chercher un numéro disponible au Canada d'abord, sinon USA
    let available = null
    for (const country of ['CA', 'US']) {
      const results = await client.availablePhoneNumbers(country).local.list({
        smsEnabled: true,
        voiceEnabled: true,
        limit: 1,
      })
      if (results.length > 0) {
        available = results[0]
        break
      }
    }

    if (!available) {
      return NextResponse.json({ error: 'Aucun numéro disponible' }, { status: 503 })
    }

    // Acheter le numéro
    const purchased = await client.incomingPhoneNumbers.create({
      phoneNumber: available.phoneNumber,
      voiceUrl: 'https://api.vapi.ai/twilio',
      voiceMethod: 'POST',
      smsUrl: 'https://api.vapi.ai/twilio/sms',
      smsMethod: 'POST',
    })

    // Sauvegarder en DB
    await supabase
      .from('entrepreneurs')
      .update({ twilio_phone_number: purchased.phoneNumber })
      .eq('id', entrepreneur.id)

    return NextResponse.json({ phone_number: purchased.phoneNumber })
  } catch (err) {
    console.error('Twilio provision error:', err)
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erreur lors du provisionnement' },
      { status: 500 }
    )
  }
}
