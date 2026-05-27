import type { Appointment, Client, ServiceType } from '@/types/database'

const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token'
const CALENDAR_BASE = 'https://www.googleapis.com/calendar/v3'

interface GoogleTokens {
  access_token: string
  refresh_token?: string
  expires_in: number
}

interface CalendarEvent {
  id?: string
  summary: string
  description?: string
  start: { dateTime: string; timeZone: string }
  end: { dateTime: string; timeZone: string }
  attendees?: { email: string }[]
  reminders?: {
    useDefault: boolean
    overrides?: { method: string; minutes: number }[]
  }
}

async function refreshAccessToken(refreshToken: string): Promise<string> {
  const res = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }),
  })
  const tokens: GoogleTokens = await res.json()
  return tokens.access_token
}

async function calendarRequest<T>(
  path: string,
  accessToken: string,
  options: RequestInit = {}
): Promise<T> {
  const res = await fetch(`${CALENDAR_BASE}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...options.headers,
    },
  })

  if (!res.ok) {
    const body = await res.text()
    throw new Error(`Google Calendar ${res.status}: ${body}`)
  }

  if (res.status === 204) return {} as T
  return res.json()
}

export async function createCalendarEvent(
  calendarId: string,
  refreshToken: string,
  appointment: Appointment,
  client: Client,
  serviceType?: ServiceType,
  timezone = 'America/Toronto'
): Promise<string> {
  const accessToken = await refreshAccessToken(refreshToken)

  const startDt = new Date(appointment.scheduled_at)
  const endDt = new Date(startDt.getTime() + appointment.duration_minutes * 60 * 1000)

  const event: CalendarEvent = {
    summary: `${client.first_name} ${client.last_name} — ${serviceType?.name_fr ?? appointment.problem_description ?? 'Service'}`,
    description: [
      appointment.problem_description ? `Problème : ${appointment.problem_description}` : null,
      client.phone ? `Tél : ${client.phone}` : null,
      client.email ? `Courriel : ${client.email}` : null,
      `Créé via ServAI`,
    ].filter(Boolean).join('\n'),
    start: { dateTime: startDt.toISOString(), timeZone: timezone },
    end: { dateTime: endDt.toISOString(), timeZone: timezone },
    reminders: {
      useDefault: false,
      overrides: [
        { method: 'popup', minutes: 30 },
      ],
    },
  }

  if (client.email) {
    event.attendees = [{ email: client.email }]
  }

  const created = await calendarRequest<{ id: string }>(
    `/calendars/${encodeURIComponent(calendarId)}/events`,
    accessToken,
    { method: 'POST', body: JSON.stringify(event) }
  )

  return created.id
}

export async function updateCalendarEvent(
  calendarId: string,
  eventId: string,
  refreshToken: string,
  updates: Partial<CalendarEvent>,
  timezone = 'America/Toronto'
): Promise<void> {
  const accessToken = await refreshAccessToken(refreshToken)

  await calendarRequest(
    `/calendars/${encodeURIComponent(calendarId)}/events/${eventId}`,
    accessToken,
    { method: 'PATCH', body: JSON.stringify({ ...updates, timeZone: timezone }) }
  )
}

export async function deleteCalendarEvent(
  calendarId: string,
  eventId: string,
  refreshToken: string
): Promise<void> {
  const accessToken = await refreshAccessToken(refreshToken)

  await calendarRequest(
    `/calendars/${encodeURIComponent(calendarId)}/events/${eventId}`,
    accessToken,
    { method: 'DELETE' }
  )
}

export async function getAvailableSlotsFromCalendar(
  calendarId: string,
  refreshToken: string,
  durationMinutes: number,
  daysAhead = 7,
  timezone = 'America/Toronto'
): Promise<Date[]> {
  const accessToken = await refreshAccessToken(refreshToken)

  const now = new Date()
  const timeMax = new Date(now.getTime() + daysAhead * 24 * 60 * 60 * 1000)

  const { items } = await calendarRequest<{ items: CalendarEvent[] }>(
    `/calendars/${encodeURIComponent(calendarId)}/events?` +
      new URLSearchParams({
        timeMin: now.toISOString(),
        timeMax: timeMax.toISOString(),
        singleEvents: 'true',
        orderBy: 'startTime',
        timeZone: timezone,
      }),
    accessToken
  )

  // Construire des créneaux disponibles (lundi-vendredi, 8h-17h)
  const busySlots = (items ?? []).map((ev) => ({
    start: new Date(ev.start.dateTime),
    end: new Date(ev.end.dateTime),
  }))

  const available: Date[] = []
  const cursor = new Date(now)
  cursor.setMinutes(0, 0, 0)
  cursor.setHours(cursor.getHours() + 1)

  while (cursor < timeMax && available.length < 10) {
    const day = cursor.getDay()
    const hour = cursor.getHours()

    if (day >= 1 && day <= 5 && hour >= 8 && hour < 17) {
      const slotEnd = new Date(cursor.getTime() + durationMinutes * 60 * 1000)

      const isBusy = busySlots.some(
        (b) => cursor < b.end && slotEnd > b.start
      )

      if (!isBusy) available.push(new Date(cursor))
    }

    cursor.setMinutes(cursor.getMinutes() + 30)
  }

  return available
}

// OAuth flow helpers
export function getGoogleAuthUrl(entrepreneurId: string): string {
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!,
    redirect_uri: process.env.GOOGLE_REDIRECT_URI!,
    response_type: 'code',
    scope: [
      'https://www.googleapis.com/auth/calendar',
      'https://www.googleapis.com/auth/userinfo.email',
    ].join(' '),
    access_type: 'offline',
    prompt: 'consent',
    state: entrepreneurId,
  })

  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`
}

export async function exchangeCodeForTokens(code: string): Promise<GoogleTokens> {
  const res = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      redirect_uri: process.env.GOOGLE_REDIRECT_URI!,
      code,
      grant_type: 'authorization_code',
    }),
  })

  return res.json()
}
