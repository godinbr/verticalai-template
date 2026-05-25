import type { LanguageCode } from '@/types/database'

interface ReminderTemplateData {
  clientName: string
  businessName: string
  scheduledAt: Date
  serviceName?: string
  businessPhone?: string
  timezone?: string
}

interface SurveyTemplateData {
  clientName: string
  businessName: string
  surveyUrl: string
}

interface GoogleReviewTemplateData {
  clientName: string
  businessName: string
  reviewUrl: string
}

interface QuoteTemplateData {
  clientName: string
  businessName: string
  serviceName: string
  amount: number
  approvalUrl: string
  notes?: string
}

interface ReadyTemplateData {
  clientName: string
  businessName: string
  businessPhone?: string
  businessAddress?: string
}

// ─── SMS Templates ────────────────────────────────────────────

export const smsTemplates = {
  reminder: (data: ReminderTemplateData, lang: LanguageCode): string => {
    const dateStr = data.scheduledAt.toLocaleString(
      lang === 'fr' ? 'fr-CA' : lang === 'es' ? 'es-MX' : 'en-CA',
      { weekday: 'long', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' }
    )
    const msgs: Record<LanguageCode, string> = {
      fr: `Bonjour ${data.clientName} ! Rappel : votre rendez-vous chez ${data.businessName} est le ${dateStr}${data.serviceName ? ` (${data.serviceName})` : ''}. Pour modifier : ${data.businessPhone ?? 'contactez-nous'}.`,
      en: `Hi ${data.clientName}! Reminder: your appointment at ${data.businessName} is on ${dateStr}${data.serviceName ? ` (${data.serviceName})` : ''}. To reschedule: ${data.businessPhone ?? 'contact us'}.`,
      es: `Hola ${data.clientName}! Recordatorio: su cita en ${data.businessName} es el ${dateStr}${data.serviceName ? ` (${data.serviceName})` : ''}. Para cambios: ${data.businessPhone ?? 'contáctenos'}.`,
    }
    return msgs[lang]
  },

  survey: (data: SurveyTemplateData, lang: LanguageCode): string => {
    const msgs: Record<LanguageCode, string> = {
      fr: `Bonjour ${data.clientName}, merci de votre visite chez ${data.businessName} ! Partagez votre expérience en 30 secondes : ${data.surveyUrl}`,
      en: `Hi ${data.clientName}, thank you for visiting ${data.businessName}! Share your experience in 30 seconds: ${data.surveyUrl}`,
      es: `Hola ${data.clientName}, ¡gracias por visitar ${data.businessName}! Comparta su experiencia en 30 segundos: ${data.surveyUrl}`,
    }
    return msgs[lang]
  },

  googleReview: (data: GoogleReviewTemplateData, lang: LanguageCode): string => {
    const msgs: Record<LanguageCode, string> = {
      fr: `Merci pour votre confiance, ${data.clientName} ! Si vous êtes satisfait de ${data.businessName}, un avis Google nous aiderait beaucoup : ${data.reviewUrl} Merci ! 🙏`,
      en: `Thank you for your trust, ${data.clientName}! If you're happy with ${data.businessName}, a Google review would mean a lot to us: ${data.reviewUrl} Thank you! 🙏`,
      es: `¡Gracias por su confianza, ${data.clientName}! Si está satisfecho con ${data.businessName}, una reseña de Google nos ayudaría mucho: ${data.reviewUrl} ¡Gracias! 🙏`,
    }
    return msgs[lang]
  },

  vehicleReady: (data: ReadyTemplateData, lang: LanguageCode): string => {
    const msgs: Record<LanguageCode, string> = {
      fr: `Bonjour ${data.clientName}, votre véhicule est prêt chez ${data.businessName}${data.businessAddress ? ` (${data.businessAddress})` : ''}. À bientôt !`,
      en: `Hi ${data.clientName}, your vehicle is ready at ${data.businessName}${data.businessAddress ? ` (${data.businessAddress})` : ''}. See you soon!`,
      es: `Hola ${data.clientName}, su vehículo está listo en ${data.businessName}${data.businessAddress ? ` (${data.businessAddress})` : ''}. ¡Hasta pronto!`,
    }
    return msgs[lang]
  },
}

// ─── Email HTML Templates ──────────────────────────────────────

function emailWrapper(businessName: string, content: string): string {
  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="font-family:system-ui,sans-serif;background:#f9fafb;margin:0;padding:24px">
  <div style="max-width:560px;margin:0 auto;background:#fff;border-radius:12px;overflow:hidden;border:1px solid #e5e7eb">
    <div style="background:#2563eb;padding:24px 32px">
      <h1 style="color:#fff;margin:0;font-size:20px;font-weight:600">${businessName}</h1>
    </div>
    <div style="padding:32px">
      ${content}
    </div>
    <div style="padding:16px 32px;background:#f9fafb;border-top:1px solid #e5e7eb;text-align:center">
      <p style="margin:0;font-size:12px;color:#9ca3af">Géré par ServAI · Vous recevez ce message car vous êtes client de ${businessName}</p>
    </div>
  </div>
</body>
</html>`
}

export const emailTemplates = {
  reminder: (data: ReminderTemplateData, lang: LanguageCode) => {
    const dateStr = data.scheduledAt.toLocaleString(
      lang === 'fr' ? 'fr-CA' : lang === 'es' ? 'es-MX' : 'en-CA',
      { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' }
    )

    const subjects: Record<LanguageCode, string> = {
      fr: `Rappel de rendez-vous — ${data.businessName}`,
      en: `Appointment Reminder — ${data.businessName}`,
      es: `Recordatorio de cita — ${data.businessName}`,
    }

    const bodies: Record<LanguageCode, string> = {
      fr: `<h2 style="color:#111827;font-size:18px;margin:0 0 16px">Votre rendez-vous approche</h2>
           <p style="color:#374151">Bonjour <strong>${data.clientName}</strong>,</p>
           <p style="color:#374151">Nous vous rappelons votre rendez-vous chez <strong>${data.businessName}</strong> :</p>
           <div style="background:#f0f9ff;border:1px solid #bae6fd;border-radius:8px;padding:16px;margin:20px 0">
             <p style="margin:0;color:#0369a1;font-weight:600;font-size:16px">${dateStr}</p>
             ${data.serviceName ? `<p style="margin:8px 0 0;color:#0369a1">${data.serviceName}</p>` : ''}
           </div>
           ${data.businessPhone ? `<p style="color:#374151">Pour modifier votre rendez-vous, appelez-nous au <strong>${data.businessPhone}</strong>.</p>` : ''}`,
      en: `<h2 style="color:#111827;font-size:18px;margin:0 0 16px">Your appointment is coming up</h2>
           <p style="color:#374151">Hello <strong>${data.clientName}</strong>,</p>
           <p style="color:#374151">This is a reminder of your appointment at <strong>${data.businessName}</strong>:</p>
           <div style="background:#f0f9ff;border:1px solid #bae6fd;border-radius:8px;padding:16px;margin:20px 0">
             <p style="margin:0;color:#0369a1;font-weight:600;font-size:16px">${dateStr}</p>
             ${data.serviceName ? `<p style="margin:8px 0 0;color:#0369a1">${data.serviceName}</p>` : ''}
           </div>
           ${data.businessPhone ? `<p style="color:#374151">To reschedule, call us at <strong>${data.businessPhone}</strong>.</p>` : ''}`,
      es: `<h2 style="color:#111827;font-size:18px;margin:0 0 16px">Su cita se acerca</h2>
           <p style="color:#374151">Hola <strong>${data.clientName}</strong>,</p>
           <p style="color:#374151">Le recordamos su cita en <strong>${data.businessName}</strong>:</p>
           <div style="background:#f0f9ff;border:1px solid #bae6fd;border-radius:8px;padding:16px;margin:20px 0">
             <p style="margin:0;color:#0369a1;font-weight:600;font-size:16px">${dateStr}</p>
             ${data.serviceName ? `<p style="margin:8px 0 0;color:#0369a1">${data.serviceName}</p>` : ''}
           </div>
           ${data.businessPhone ? `<p style="color:#374151">Para modificar su cita, llámenos al <strong>${data.businessPhone}</strong>.</p>` : ''}`,
    }

    return { subject: subjects[lang], html: emailWrapper(data.businessName, bodies[lang]) }
  },

  quote: (data: QuoteTemplateData, lang: LanguageCode) => {
    const amountStr = new Intl.NumberFormat(lang === 'fr' ? 'fr-CA' : 'en-CA', {
      style: 'currency', currency: 'CAD'
    }).format(data.amount)

    const subjects: Record<LanguageCode, string> = {
      fr: `Devis pour approbation — ${data.businessName}`,
      en: `Quote for Approval — ${data.businessName}`,
      es: `Cotización para aprobación — ${data.businessName}`,
    }

    const body = `<h2 style="color:#111827;font-size:18px;margin:0 0 16px">Devis / Quote</h2>
      <p>Bonjour <strong>${data.clientName}</strong>,</p>
      <div style="background:#f9fafb;border:1px solid #e5e7eb;border-radius:8px;padding:16px;margin:20px 0">
        <p style="margin:0;font-weight:600">${data.serviceName}</p>
        <p style="margin:8px 0 0;font-size:24px;font-weight:700;color:#2563eb">${amountStr}</p>
        ${data.notes ? `<p style="margin:8px 0 0;color:#6b7280;font-size:14px">${data.notes}</p>` : ''}
      </div>
      <a href="${data.approvalUrl}" style="display:inline-block;background:#2563eb;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600">
        Approuver / Approve
      </a>`

    return { subject: subjects[lang], html: emailWrapper(data.businessName, body) }
  },
}
