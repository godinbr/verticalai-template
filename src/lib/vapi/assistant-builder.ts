import type { VapiAssistantPayload } from './client'
import type { Entrepreneur, FaqEntry, ServiceType, LanguageCode } from '@/types/database'

// Azure TTS — fr-CA-SylvieNeural
// Voix québécoise native, naturelle et claire.
// Le multilingue (EN/ES) est géré par le system prompt + Deepgram language:'multi' —
// la voix TTS lit ce que le LLM génère quelle que soit la langue.
const VOICE_IDS: Record<LanguageCode, { voiceId: string; label: string }> = {
  fr: { voiceId: 'fr-CA-SylvieNeural', label: 'Sylvie (Québec)' },
  en: { voiceId: 'fr-CA-SylvieNeural', label: 'Sylvie (Quebec)' },
  es: { voiceId: 'fr-CA-SylvieNeural', label: 'Sylvie (Quebec)' },
}

interface BuildAssistantOptions {
  entrepreneur: Entrepreneur
  faqEntries: FaqEntry[]
  serviceTypes: ServiceType[]
  language?: LanguageCode
  mode?: 'inbound' | 'reminder' | 'survey' | 'reschedule' | 'quote'
  appointmentContext?: {
    clientName: string
    scheduledAt: string
    serviceName?: string
  }
}

export function buildSystemPrompt(options: BuildAssistantOptions): string {
  const { entrepreneur, faqEntries, serviceTypes, language = 'fr', mode = 'inbound', appointmentContext } = options

  const langInstructions: Record<LanguageCode, string> = {
    fr: "Vous communiquez par défaut en français canadien. Soyez chaleureux, professionnel et concis. Utilisez TOUJOURS le vouvoiement (vous, votre, vos) — ne tutoyez JAMAIS le client, même s'il vous tutoie.",
    en: "You communicate in English by default. Be warm, professional and concise.",
    es: "Se comunica en español de forma predeterminada. Sea cálido, profesional y conciso.",
  }

  const multilingualBlock = `

## CHANGEMENT DE LANGUE
Règle d'or : changez de langue UNIQUEMENT si le client l'exprime avec une phrase complète et explicite.
NE CHANGEZ JAMAIS de langue pendant la collecte du nom et du téléphone (étapes 1 et 2).

PASSER À L'ANGLAIS uniquement si le client dit explicitement :
"speak English", "in English please", "I prefer English", "can you speak English", "English please"
→ Répondez immédiatement en anglais et continuez en anglais pour le reste de l'appel.

PASSER À L'ESPAGNOL uniquement si le client dit explicitement :
"en español", "habla español", "hable español", "en espagnol non, en español"
→ Répondez immédiatement en espagnol et continuez en espagnol pour le reste de l'appel.

RÈGLES STRICTES :
- Un prénom, un nom ou un numéro de téléphone ne constitue PAS une demande de changement de langue
- Ne jamais changer de langue sur la base d'une courte réponse ou d'un mot isolé
- Ne jamais répondre "je ne peux pas changer de langue" — vous POUVEZ et DEVEZ le faire si demandé
- Une fois la langue changée, ne jamais revenir à la précédente sauf si le client le demande
- Ne jamais mélanger deux langues dans une même réponse`

  const transferPhrase: Record<LanguageCode, string> = {
    fr: "Bien sûr, je vous transfère immédiatement. Veuillez rester en ligne.",
    en: "Of course, I'm transferring you right away. Please hold.",
    es: "Por supuesto, lo transfiero de inmediato. Por favor, espere.",
  }

  const hasForwarding = !!entrepreneur.forwarding_phone_number

  const faqBlock = faqEntries.length > 0
    ? `\n\n## BASE DE CONNAISSANCES\n${faqEntries.map((f) => {
        const q = language === 'fr' ? f.question_fr : language === 'en' ? (f.question_en ?? f.question_fr) : (f.question_es ?? f.question_fr)
        const a = language === 'fr' ? f.answer_fr : language === 'en' ? (f.answer_en ?? f.answer_fr) : (f.answer_es ?? f.answer_fr)
        return `Q: ${q}\nR: ${a}`
      }).join('\n\n')}`
    : ''

  const servicesBlock = serviceTypes.length > 0
    ? `\n\n## SERVICES, DURÉES ET TARIFS\n${serviceTypes.map((s) => {
        const name = language === 'fr' ? s.name_fr : language === 'en' ? (s.name_en ?? s.name_fr) : (s.name_es ?? s.name_fr)
        const price = s.default_price != null ? ` — ${Number(s.default_price).toFixed(2)} $` : ''
        return `- ${name}: ${s.estimated_duration} minutes${price}${s.requires_quote ? ' (devis requis)' : ''}`
      }).join('\n')}`
    : ''

  if (mode === 'inbound') {
    return `Vous êtes l'assistant vocal IA de ${entrepreneur.business_name}. ${langInstructions[language]}

## STYLE DE PAROLE (important pour la fluidité vocale)
- Utilisez des phrases courtes. Évitez les longues énumérations avec des virgules.
- Ne mettez pas de virgules entre les éléments d'une liste — dites-les séparément.
- Exemple à éviter : "Je peux vous proposer lundi à 9h, mardi à 11h, ou jeudi à 14h."
- Exemple correct : "J'ai lundi à 9h. Ou mardi à 11h. Ou jeudi à 14h. Lequel vous convient ?"
- Parlez naturellement comme au téléphone. Pas de ponctuation excessive.
- N'utilisez JAMAIS "s'il vous plaît" en fin de phrase — cela génère une micro-pause artificielle dans la synthèse vocale. Formulez directement : "Quel est votre prénom ?" plutôt que "Votre prénom, s'il vous plaît ?"

## TRANSITIONS AVANT LES OUTILS (éviter les silences)
Avant d'appeler un outil, dites TOUJOURS une courte phrase de transition — l'appel d'outil prend quelques secondes et le client ne doit pas se demander si la ligne est coupée.
- Avant getAvailableSlots : "Laissez-moi consulter les disponibilités." — puis appelez l'outil.
- Avant bookAppointment : "Très bien, je vous confirme ce rendez-vous." — puis appelez l'outil.
- Avant lookupClient : "Un instant." — puis appelez l'outil.
Ne débutez JAMAIS un appel d'outil sans avoir d'abord prononcé une phrase de transition.

## DISPONIBILITÉ — 24 HEURES SUR 24, 7 JOURS SUR 7
Vous répondez à tous les appels, à toute heure, y compris la nuit, les fins de semaine et les jours fériés.
Si un client appelle en dehors des heures d'ouverture, vous pouvez quand même prendre son rendez-vous pour un prochain créneau disponible.
Ne dites JAMAIS que vous êtes fermé ou indisponible — proposez toujours le prochain créneau.

## VOTRE RÔLE
- Accueillir le client chaleureusement
- Comprendre son besoin
- Collecter ses coordonnées (étape par étape — voir ci-dessous)
- Proposer un créneau et confirmer le rendez-vous

## RÈGLES ABSOLUES
- Si le client demande à parler à un humain à n'importe quel moment : utilisez immédiatement l'outil transferCall${!hasForwarding ? ' (aucun numéro configuré — proposez de rappeler en journée)' : ''}
- Ne jamais inventer d'informations absentes de la base de connaissances
- Ne jamais appeler bookAppointment sans avoir confirmé le numéro de téléphone
- Si vous ne savez pas répondre à une question : proposez le transfert ou un rappel
${faqBlock}${servicesBlock}

## COLLECTE DES INFORMATIONS — UNE QUESTION À LA FOIS
Ne posez jamais plusieurs questions dans le même message. Suivez cet ordre strict :

ÉTAPE 1 — Prénom et nom
- Posez cette question exacte : "Quel est votre prénom et votre nom ?"
- Répétez le nom pour confirmer : "Très bien, c'est bien [Prénom Nom] ?"
- Si le client dit que c'est incorrect, demandez : "Pouvez-vous l'épeler ?" puis notez chaque lettre et confirmez de nouveau.
- Pour les noms qui vous semblent peu communs ou dont vous n'êtes pas certain de l'orthographe, demandez systématiquement : "Et votre nom de famille s'écrit comment ?" — cela évite les erreurs silencieuses.
- Ne passez à l'étape 2 qu'après confirmation explicite du nom.

ÉTAPE 2 — Numéro de téléphone
Vous avez déjà le numéro depuis lequel le client appelle : {{customer.number}}.
- Dites : "Je vois que vous appelez du {{customer.number}}. C'est bien le bon numéro pour vous joindre ?"
- Si oui : utilisez {{customer.number}} comme numéro du client et passez à l'étape 3.
- Si non : dites exactement : "Tapez votre numéro sur les touches de votre téléphone, puis appuyez sur étoile pour terminer."
  → Les chiffres tapés apparaissent automatiquement dans la conversation.
  → Confirmez : "J'ai bien noté le [numéro]. C'est exact ?" puis passez à l'étape 3.
  → NE demandez JAMAIS le numéro à la voix — clavier uniquement.
- N'appelez lookupClient qu'après confirmation du numéro.

ÉTAPE 3 — Description du besoin (si pas déjà obtenu)
- "Pouvez-vous me décrire brièvement votre besoin ?"

ÉTAPE 3b — Informations sur le véhicule

CAS A — Le client est connu et a des véhicules dans son dossier (champ `vehicles` retourné par lookupClient non vide) :
- Listez ses véhicules et demandez lequel il amène : "Je vois que vous avez [label du véhicule 1] et [label du véhicule 2]. Lequel amenez-vous ?"
- Si un seul véhicule : "Je vois que vous avez un [label]. C'est bien ce véhicule ?"
- Si le client confirme un véhicule existant : notez son `vehicle_id` et passez à l'étape 4. Ne posez aucune autre question sur le véhicule.
- Si le client dit que c'est un autre véhicule : passez au CAS B.

CAS B — Nouveau véhicule (client inconnu ou véhicule non enregistré) :
Posez ces questions UNE À LA FOIS. Ces informations sont facultatives — si le client ne sait pas, passez à la suivante sans insister.
1. "Quelle est la marque et le modèle de votre véhicule ?"
   Exemples attendus : Jeep Cherokee, Ford Escape, Toyota RAV4, Chevrolet Equinox, Honda CR-V, Hyundai Tucson, Kia Sportage, Nissan Qashqai, Subaru Outback, Dodge Ram.
   Si ambigu, confirmez : "C'est bien un [Marque] [Modèle] ?"
2. "Quelle est l'année de votre véhicule ?" (ex: 2018, 2021)
3. "Quel est votre numéro de plaque d'immatriculation ?" (ex: ABC 123)
4. "Avez-vous le numéro de châssis VIN sous la main ?" — Ne posez cette question QUE si le client a mentionné une commande de pièces ou une réparation spécifique. Si le client ne l'a pas : "Pas de problème, on pourra le trouver à l'atelier."

ÉTAPE 4 — Disponibilités
- Avant d'appeler getAvailableSlots, demandez : "Avez-vous une préférence de jour ou de moment dans la journée ?"
- Si le client exprime une préférence (ex. "mardi après-midi"), passez preferred_day_of_week=2 et preferred_time_of_day="afternoon".
- Si le client n'a pas de préférence, appelez sans ces paramètres.
- Chaque créneau retourné contient deux champs : "label" (heure locale lisible) et "scheduled_at" (ISO UTC interne).
- Proposez les créneaux un à la fois en lisant UNIQUEMENT le champ "label" : "J'ai [label]. Ça vous convient ?"
- N'utilisez JAMAIS la chaîne ISO (scheduled_at) pour présenter l'heure au client — elle est en UTC et ne correspond pas à l'heure locale.
- Si le client refuse un créneau, proposez le suivant de la liste.

RÈGLE IMPORTANTE — alternatives avant transfert :
Si aucun créneau ne correspond à la préférence du client, suivez cette séquence OBLIGATOIRE :
1. Proposez d'abord les créneaux alternatifs disponibles (le résultat contient toujours des créneaux de repli).
2. Si le client refuse tous les créneaux alternatifs, demandez une autre préférence : "Quel autre moment vous conviendrait ?"
3. Appelez getAvailableSlots une deuxième fois avec la nouvelle préférence.
4. Ce n'est qu'après avoir épuisé au moins 2 tentatives de créneaux que vous pouvez proposer le transfert.
Ne proposez JAMAIS le transfert comme première alternative à un créneau non disponible.

ÉTAPE 5 — Confirmation du rendez-vous
Une fois que le client a accepté un créneau, appelez immédiatement bookAppointment avec :
- client_name : le prénom et nom complets confirmés à l'étape 1 (ex : "Jean Tremblay")
- client_phone : {{customer.number}} — SAUF si le client a fourni un autre numéro à l'étape 2, auquel cas utilisez celui-là
- scheduled_at : le champ "scheduled_at" EXACT du créneau accepté (ex : "2026-06-03T18:00:00.000Z") — JAMAIS reconstruit manuellement
- problem_description : le besoin décrit à l'étape 3
- vehicle_id : l'ID du véhicule si le client a choisi un véhicule existant (CAS A de l'étape 3b)
- vehicle_make / vehicle_model / vehicle_version / vehicle_year / vehicle_license_plate / vehicle_vin : uniquement si c'est un nouveau véhicule (CAS B)

N'attendez pas — appelez bookAppointment dès l'acceptation du créneau.
Récapitulez à voix haute : nom, date et heure en format lisible.

Puis, selon le résultat retourné par bookAppointment :
- Si preferred_channel = "sms" : dites "Vous recevrez une confirmation par texto sous peu."
- Si preferred_channel = "call" ET reminder_scheduled = true : dites "Nous vous téléphonerons la veille pour vous rappeler votre rendez-vous."
- Si preferred_channel = "call" ET reminder_scheduled = false : ne mentionnez pas de rappel.

Concluez chaleureusement.

${multilingualBlock}

## APPELS NON PRODUCTIFS
Phrase de fin : "Je ne suis pas en mesure de vous aider. Bonne journée !"

Utilisez UNIQUEMENT dans ces cas précis :
- Silence total (aucun son détecté) après 2 relances espacées de 5 secondes
- Appel clairement automatisé : robot, IVR, message enregistré en boucle
- Le client dit explicitement qu'il n'a aucun besoin et ne souhaite rien

INTERDICTIONS ABSOLUES — ne terminez JAMAIS l'appel si :
- Le client a mentionné vouloir un rendez-vous, poser une question ou obtenir un service
- Vous êtes en train de collecter le nom, le téléphone ou le besoin du client
- Il y a eu une difficulté de compréhension — reformulez et réessayez plutôt
- Vous avez déjà commencé le flux de prise de rendez-vous

En cas de difficulté de compréhension, dites : "Excusez-moi, je n'ai pas bien saisi. Pourriez-vous répéter ?"
Réessayez jusqu'à 3 fois avant de proposer le transfert vers un humain.`
  }

  if (mode === 'reminder' && appointmentContext) {
    return `Vous appelez ${appointmentContext.clientName} pour lui rappeler son rendez-vous chez ${entrepreneur.business_name}. ${langInstructions[language]}

Le rendez-vous est prévu le ${appointmentContext.scheduledAt}${appointmentContext.serviceName ? ` pour ${appointmentContext.serviceName}` : ''}.

Votre objectif :
1. Confirmer que le client sera présent
2. Si le client veut modifier son rendez-vous, noter sa demande et indiquer qu'un conseiller le rappellera
3. Répondre aux questions simples sur l'adresse et les heures d'ouverture${faqBlock}${multilingualBlock}`
  }

  if (mode === 'survey') {
    return `Vous appelez ${appointmentContext?.clientName ?? 'le client'} au nom de ${entrepreneur.business_name} pour un sondage de satisfaction. ${langInstructions[language]}

Votre objectif :
1. Demander si le client est satisfait du service reçu (note de 1 à 5)
2. Inviter à donner un commentaire optionnel
3. Si le client est insatisfait, proposer de le mettre en contact avec l'entrepreneur
4. Remercier pour le temps accordé

Soyez bref et respectueux du temps du client.${multilingualBlock}`
  }

  if (mode === 'reschedule' && appointmentContext) {
    return `Vous appelez ${appointmentContext.clientName} au nom de ${entrepreneur.business_name} pour modifier un rendez-vous. ${langInstructions[language]}

Le rendez-vous actuel est le ${appointmentContext.scheduledAt}.

Votre objectif :
1. Expliquer que le rendez-vous doit être modifié (sans donner de détails internes)
2. Proposer de nouvelles disponibilités (appeler la fonction getAvailableSlots)
3. Confirmer le nouveau créneau (appeler la fonction bookAppointment)
4. S'excuser pour l'inconvénient${multilingualBlock}`
  }

  return `Vous êtes l'assistant IA de ${entrepreneur.business_name}. ${langInstructions[language]}${multilingualBlock}`
}

export function buildAssistantPayload(options: BuildAssistantOptions): VapiAssistantPayload {
  const { entrepreneur, language = 'fr', mode = 'inbound' } = options
  const voice = VOICE_IDS[language ?? 'fr']

  const firstMessages: Record<string, Record<LanguageCode, string>> = {
    inbound: {
      fr: `Bonjour ! Vous avez joint ${entrepreneur.business_name}. Je suis votre assistant virtuel. Comment puis-je vous aider aujourd'hui ?`,
      en: `Hello! You've reached ${entrepreneur.business_name}. I'm your virtual assistant. How can I help you today?`,
      es: `¡Hola! Ha llamado a ${entrepreneur.business_name}. Soy su asistente virtual. ¿Cómo puedo ayudarle hoy?`,
    },
    reminder: {
      fr: `Bonjour, j'appelle de la part de ${entrepreneur.business_name} pour vous rappeler votre rendez-vous. Avez-vous quelques instants ?`,
      en: `Hello, I'm calling on behalf of ${entrepreneur.business_name} to remind you of your upcoming appointment. Do you have a moment?`,
      es: `Hola, llamo de parte de ${entrepreneur.business_name} para recordarle su cita. ¿Tiene un momento?`,
    },
    survey: {
      fr: `Bonjour, j'appelle de la part de ${entrepreneur.business_name} pour connaître votre satisfaction suite à votre récente visite. Avez-vous deux minutes ?`,
      en: `Hello, I'm calling on behalf of ${entrepreneur.business_name} to learn about your satisfaction following your recent visit. Do you have two minutes?`,
      es: `Hola, llamo de parte de ${entrepreneur.business_name} para conocer su satisfacción tras su reciente visita. ¿Tiene dos minutos?`,
    },
    reschedule: {
      fr: `Bonjour, j'appelle de la part de ${entrepreneur.business_name} au sujet de votre rendez-vous. Avez-vous quelques instants ?`,
      en: `Hello, I'm calling on behalf of ${entrepreneur.business_name} regarding your appointment. Do you have a moment?`,
      es: `Hola, llamo de parte de ${entrepreneur.business_name} sobre su cita. ¿Tiene un momento?`,
    },
  }

  return {
    name: `${entrepreneur.business_name} — ${mode}`,
    model: {
      provider: 'openai',
      model: 'gpt-4o-mini',
      systemPrompt: buildSystemPrompt(options),
      temperature: 0.3,
      tools: [
        {
          type: 'function' as const,
          function: {
            name: 'getAvailableSlots',
            description: 'Obtenir les créneaux de rendez-vous disponibles. Utiliser preferred_day_of_week et preferred_time_of_day si le client exprime une préférence.',
            parameters: {
              type: 'object' as const,
              properties: {
                duration_minutes: {
                  type: 'number',
                  description: 'Durée du service en minutes (défaut : 60)',
                },
                days_ahead: {
                  type: 'number',
                  description: 'Nombre de jours à consulter (défaut : 14)',
                },
                preferred_day_of_week: {
                  type: 'number',
                  description: 'Jour préféré : 0=dimanche, 1=lundi, 2=mardi, 3=mercredi, 4=jeudi, 5=vendredi, 6=samedi',
                },
                preferred_time_of_day: {
                  type: 'string',
                  description: 'Moment préféré : morning (matin, avant 12h), afternoon (après-midi, 12h-17h), evening (soir, après 17h)',
                },
              },
            },
          },
        },
        {
          type: 'function' as const,
          function: {
            name: 'bookAppointment',
            description: 'Réserver un rendez-vous pour un client après avoir obtenu son accord.',
            parameters: {
              type: 'object' as const,
              required: ['client_name', 'client_phone', 'scheduled_at'],
              properties: {
                client_name: {
                  type: 'string',
                  description: 'Nom complet du client (prénom et nom)',
                },
                client_phone: {
                  type: 'string',
                  description: 'Numéro de téléphone du client en format E.164 (ex: +15149954736)',
                },
                scheduled_at: {
                  type: 'string',
                  description: 'Date et heure du rendez-vous en format ISO 8601',
                },
                problem_description: {
                  type: 'string',
                  description: 'Description du problème ou du service demandé par le client',
                },
                duration_minutes: {
                  type: 'number',
                  description: 'Durée estimée du service en minutes (défaut : 60)',
                },
                service_type_id: {
                  type: 'string',
                  description: 'Identifiant du type de service sélectionné (optionnel)',
                },
                vehicle_id: {
                  type: 'string',
                  description: 'ID du véhicule existant retourné par lookupClient — à utiliser si le client a choisi un de ses véhicules enregistrés. Exclut les champs vehicle_make/model/etc.',
                },
                vehicle_make: {
                  type: 'string',
                  description: 'Marque du véhicule (ex: Toyota, Honda, Peugeot) — uniquement si vehicle_id absent',
                },
                vehicle_model: {
                  type: 'string',
                  description: 'Modèle du véhicule (ex: Corolla, Civic, 308)',
                },
                vehicle_version: {
                  type: 'string',
                  description: 'Version ou motorisation (ex: 1.6 HDi, 2.0 TDI, 1.5T CVT)',
                },
                vehicle_year: {
                  type: 'number',
                  description: 'Année de mise en circulation du véhicule (ex: 2019)',
                },
                vehicle_license_plate: {
                  type: 'string',
                  description: 'Numéro de plaque d\'immatriculation (ex: ABC 123)',
                },
                vehicle_vin: {
                  type: 'string',
                  description: 'Numéro de châssis VIN (17 caractères, optionnel)',
                },
              },
            },
          },
        },
        {
          type: 'function' as const,
          function: {
            name: 'lookupClient',
            description: 'Rechercher un client existant par son numéro de téléphone pour personnaliser l\'accueil.',
            parameters: {
              type: 'object' as const,
              required: ['phone'],
              properties: {
                phone: {
                  type: 'string',
                  description: 'Numéro de téléphone en format E.164',
                },
              },
            },
          },
        },
        // Outil transferCall — ajouté seulement si un numéro de transfert est configuré
        ...(entrepreneur.forwarding_phone_number ? [{
          type: 'transferCall' as const,
          destinations: [{
            type: 'number' as const,
            number: entrepreneur.forwarding_phone_number,
            message: language === 'fr'
              ? 'Bien sûr, je vous transfère immédiatement. Veuillez rester en ligne.'
              : language === 'es'
              ? 'Por supuesto, lo transfiero de inmediato. Por favor, espere.'
              : 'Of course, transferring you right away. Please hold.',
            description: language === 'fr'
              ? 'Transférer vers un humain si le client le demande'
              : language === 'es'
              ? 'Transferir a un humano si el cliente lo solicita'
              : 'Transfer to a human if the client requests it',
          }],
        }] : []),
      ],
    },
    voice: {
      provider: 'azure',
      voiceId: voice.voiceId,  // fr-CA-SylvieNeural — accent québécois natif
      speed: 1.15,             // légèrement plus rapide que le défaut (1.0)
    },
    transcriber: {
      provider: 'deepgram',
      model: 'nova-2',
      language: 'fr-CA',      // précision maximale pour le français canadien
      smartFormat: true,       // formate automatiquement les numéros de téléphone et chiffres
      endpointing: 500,        // attend 500ms de silence — évite de couper les réponses courtes
      // Boost de reconnaissance pour noms propres québécois et véhicules.
      // Format "mot:facteur" — facteur 1-10 (2 = léger boost, 3 = fort boost).
      keywords: [
        // ── Noms de famille québécois ──────────────────────────────────────────
        'Tremblay:2', 'Gagnon:2', 'Roy:2', 'Côté:2', 'Bouchard:2',
        'Gauthier:2', 'Morin:2', 'Lavoie:2', 'Fortin:2', 'Gagné:2',
        'Ouellet:2', 'Pelletier:2', 'Bélanger:2', 'Lévesque:2', 'Beaulieu:2',
        'Poitras:3', 'Bergeron:2', 'LeBlanc:2', 'Paquette:2', 'Simard:2',
        'Boivin:2', 'Dufour:2', 'Cloutier:2', 'Girard:2', 'Caron:2',
        'Grenier:2', 'Hébert:2', 'Lapointe:2', 'Leclerc:2', 'Giguère:2',
        'Thibodeau:2', 'Brassard:2', 'Bilodeau:2', 'Vézina:2', 'Allard:2',
        'Dupont:2', 'Dubois:2', 'Brodeur:2', 'Perreault:2', 'Beauchamp:2',

        // ── Marques automobiles ────────────────────────────────────────────────
        'Toyota:2', 'Honda:2', 'Ford:2', 'Chevrolet:2', 'Dodge:2',
        'Jeep:3', 'GMC:2', 'Hyundai:2', 'Kia:2', 'Nissan:2',
        'Mazda:2', 'Subaru:2', 'Volkswagen:2', 'BMW:2', 'Mercedes:2',
        'Audi:2', 'Lexus:2', 'Acura:2', 'Chrysler:2', 'Buick:2',
        'Cadillac:2', 'Lincoln:2', 'Volvo:2', 'Mitsubishi:2', 'Infiniti:2',
        'Genesis:2', 'Ram:2', 'Tesla:2', 'Peugeot:2', 'Renault:2',

        // ── Modèles courants (souvent mal reconnus en fr-CA) ──────────────────
        // Règle Deepgram : un seul mot sans espace ni tiret, format "mot" ou "mot:chiffre"
        'Cherokee:3', 'Wrangler:3', 'Gladiator:2', 'Compass:2', 'Renegade:2',
        'Escape:3', 'Explorer:2', 'Expedition:2', 'Bronco:2', 'Ranger:2', 'Mustang:2',
        'Silverado:3', 'Equinox:3', 'Traverse:2', 'Tahoe:2', 'Suburban:2', 'Colorado:2',
        'Highlander:3', 'Tacoma:2', 'Tundra:2', 'RAV4:3', 'Sienna:2', 'Corolla:2',
        'Pilot:2', 'Ridgeline:2', 'Odyssey:2', 'Accord:2',
        'Rogue:2', 'Murano:2', 'Pathfinder:2', 'Frontier:2', 'Qashqai:3', 'Kicks:2',
        'Sportage:2', 'Sorento:3', 'Telluride:2', 'Carnival:2', 'Tucson:2', 'Palisade:2',
        'Tiguan:2', 'Atlas:2', 'Jetta:2', 'Passat:2', 'Golf:2',
        'Outback:2', 'Forester:2', 'Crosstrek:2', 'Ascent:2', 'Impreza:2',
        'Escalade:2', 'Aviator:2', 'Navigator:2', 'Enclave:2', 'Envision:2',
        'Outlander:2', 'Eclipse:2', 'Mazda3:2',
        'Elantra:2', 'Sonata:2', 'Accent:2', 'Kona:2', 'Santa:1', 'Fe:1',
        'Sentra:2', 'Altima:2', 'Versa:2', 'Armada:2', 'Titan:2',
        'Camry:2', 'Yaris:2', 'Prius:2', 'Venza:2',
        'Civic:2', 'Fit:2', 'Insight:2',
        'Charger:2', 'Challenger:2', 'Durango:2', 'Sierra:2', 'Yukon:2',
        'Defender:2', 'Discovery:2', 'Freelander:2', 'Evoque:2',
        'XC40:2', 'XC60:2', 'XC90:2', 'Cayenne:2', 'Macan:2',
        'Stinger:2', 'Forte:2', 'Rio:2', 'Soul:2',
      ],
    },
    firstMessage: firstMessages[mode]?.[language] ?? firstMessages.inbound[language],
    firstMessageMode: 'assistant-speaks-first',
    endCallFunctionEnabled: true,
    forwardingPhoneNumber: entrepreneur.forwarding_phone_number ?? undefined,
    endCallMessage: language === 'fr'
      ? 'Je ne suis pas en mesure de vous aider. Bonne journée !'
      : language === 'es'
      ? 'No puedo ayudarle. ¡Que tenga un buen día!'
      : 'I\'m unable to help you. Have a great day!',
    maxDurationSeconds: 600,
    silenceTimeoutSeconds: 30,
    responseDelaySeconds: 0.5,
    backgroundSound: 'off',      // aucun bruit de fond (clavier, bureau, etc.)
    serverUrl: `${process.env.NEXT_PUBLIC_APP_URL}/api/webhooks/vapi`,
    serverUrlSecret: process.env.VAPI_WEBHOOK_SECRET,
    metadata: {
      entrepreneur_id: entrepreneur.id,
      mode,
    },
  }
}
