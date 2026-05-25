# Guide de déploiement — ServAI

## 1. Prérequis

### Installer Node.js
Télécharger et installer Node.js v20+ depuis https://nodejs.org

```bash
node --version   # doit afficher v20+
npm --version
```

### Installer les dépendances du projet
```bash
cd servai
npm install
```

---

## 2. Supabase — Base de données

### 2.1 Créer un projet
1. Aller sur https://supabase.com → Nouveau projet
2. Choisir une région (Canada est recommandé)
3. Copier l'**URL** et les **clés API** (Settings → API)

### 2.2 Exécuter les migrations
Dans l'éditeur SQL de Supabase (Dashboard → SQL Editor), exécuter dans l'ordre :
```
supabase/migrations/001_initial_schema.sql
supabase/migrations/002_auth_trigger.sql
supabase/migrations/003_integrations.sql
supabase/migrations/004_rls_service_role.sql
```

### 2.3 Insérer les données de départ
```
supabase/seed/001_modules.sql
```

### 2.4 Configurer l'authentification
Dans Supabase → Authentication → Settings :
- **Site URL** : `https://votre-domaine.vercel.app`
- **Redirect URLs** : `https://votre-domaine.vercel.app/**`

---

## 3. Comptes de services externes

### Vapi.ai (agent vocal IA)
1. Créer un compte sur https://vapi.ai
2. Dashboard → API Keys → Créer une clé
3. Copier `VAPI_API_KEY`
4. Créer un secret webhook → copier `VAPI_WEBHOOK_SECRET`

### Twilio (SMS + téléphonie)
1. Créer un compte sur https://twilio.com
2. Console → Dashboard → copier `ACCOUNT_SID` et `AUTH_TOKEN`
3. Phone Numbers → Buy a Number (choisir un numéro canadien)
4. Configurer le webhook du numéro :
   - **Voice URL** : `https://api.vapi.ai/call/phone?assistantId=VOTRE_ASSISTANT_ID`
   - **SMS URL** : `https://votre-domaine.vercel.app/api/webhooks/twilio`

### Resend (emails)
1. Créer un compte sur https://resend.com
2. API Keys → Créer une clé → copier `RESEND_API_KEY`
3. Domains → Ajouter votre domaine → suivre les instructions DNS

### Google Calendar API
1. Aller sur https://console.cloud.google.com
2. Créer un nouveau projet
3. Activer **Google Calendar API**
4. Credentials → Create Credentials → OAuth 2.0 Client ID
5. Application type : **Web application**
6. Authorized redirect URIs : `https://votre-domaine.vercel.app/api/auth/google/callback`
7. Copier `Client ID` et `Client Secret`

---

## 4. Variables d'environnement

### Développement local — créer `.env.local`
```env
# Supabase
NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...
SUPABASE_SERVICE_ROLE_KEY=eyJ...

# Vapi.ai
VAPI_API_KEY=vapi_...
VAPI_WEBHOOK_SECRET=un-secret-aleatoire-fort

# Twilio
TWILIO_ACCOUNT_SID=AC...
TWILIO_AUTH_TOKEN=...
TWILIO_PHONE_NUMBER=+15140000000

# Resend
RESEND_API_KEY=re_...
RESEND_FROM_EMAIL=noreply@votre-domaine.com

# Google Calendar
GOOGLE_CLIENT_ID=....apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=GOCSPX-...
GOOGLE_REDIRECT_URI=http://localhost:3000/api/auth/google/callback

# App
NEXT_PUBLIC_APP_URL=http://localhost:3000
CRON_SECRET=un-autre-secret-aleatoire-fort
```

---

## 5. Lancer en développement

```bash
npm run dev
# Ouvrir http://localhost:3000
```

---

## 6. Déploiement sur Vercel

### 6.1 Installer Vercel CLI
```bash
npm install -g vercel
vercel login
```

### 6.2 Déployer
```bash
vercel --prod
```

### 6.3 Configurer les variables d'environnement sur Vercel
Dashboard Vercel → Votre projet → Settings → Environment Variables

Ajouter toutes les variables du `.env.local` avec les valeurs de **production** :
- `GOOGLE_REDIRECT_URI` → `https://votre-domaine.vercel.app/api/auth/google/callback`
- `NEXT_PUBLIC_APP_URL` → `https://votre-domaine.vercel.app`

### 6.4 Cron job (rappels automatiques)
Le fichier `vercel.json` configure un cron job toutes les minutes :
```json
{
  "crons": [{
    "path": "/api/notifications/cron",
    "schedule": "* * * * *"
  }]
}
```
⚠️ Les cron jobs Vercel nécessitent le plan **Pro** ou supérieur.

**Alternative gratuite** — Utiliser un service externe (cron-job.org) :
1. Créer un compte sur https://cron-job.org
2. Créer un job : `GET https://votre-domaine.vercel.app/api/notifications/cron`
3. Header : `Authorization: Bearer VOTRE_CRON_SECRET`
4. Intervalle : toutes les minutes

---

## 7. Domaine personnalisé (optionnel)

Dans Vercel → Votre projet → Settings → Domains :
1. Ajouter votre domaine
2. Mettre à jour les enregistrements DNS chez votre registraire
3. Mettre à jour `NEXT_PUBLIC_APP_URL` et `GOOGLE_REDIRECT_URI`

---

## 8. Après le déploiement — checklist

- [ ] Migrations SQL exécutées dans Supabase
- [ ] Données seed insérées (`001_modules.sql`)
- [ ] Variables d'environnement configurées sur Vercel
- [ ] Webhook Twilio configuré (URL de votre domaine de production)
- [ ] Webhook Vapi configuré (URL de votre domaine de production)
- [ ] Premier compte entrepreneur créé
- [ ] Onboarding complété (profil + modules)
- [ ] Intégrations connectées (Paramètres → Intégrations)
  - [ ] Google Calendar → Connecter
  - [ ] Vapi → Créer l'assistant
- [ ] Test d'appel entrant (appeler votre numéro Twilio)
- [ ] Test de SMS de rappel

---

## 9. Architecture de production

```
Client → Vercel CDN → Next.js App (Vercel)
                           │
              ┌────────────┴────────────┐
              │                        │
         Supabase                   Services
         (DB + Auth)           Vapi · Twilio · Resend
                                Google Calendar
```

## 10. Sécurité — points importants

- Le `SUPABASE_SERVICE_ROLE_KEY` **ne doit jamais** être exposé côté client
- Le `CRON_SECRET` protège l'endpoint cron contre les appels non autorisés
- Le `VAPI_WEBHOOK_SECRET` vérifie que les webhooks proviennent bien de Vapi
- La politique RLS de Supabase isole les données entre entrepreneurs
- Les tokens Google OAuth sont stockés dans `entrepreneur_integrations` (non accessible via RLS client)
