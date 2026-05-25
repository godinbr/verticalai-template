-- ============================================================
-- SERVAI — Schéma initial Supabase / PostgreSQL
-- Migration 001 — Fondations complètes
-- ============================================================

-- Extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================
-- TYPES ÉNUMÉRÉS
-- ============================================================

CREATE TYPE user_role AS ENUM ('owner', 'receptionist', 'mechanic', 'admin');
CREATE TYPE contact_channel AS ENUM ('call', 'sms', 'email');
CREATE TYPE communication_direction AS ENUM ('inbound', 'outbound');
CREATE TYPE communication_status AS ENUM ('pending', 'sent', 'delivered', 'failed', 'answered', 'no_answer');
CREATE TYPE service_status AS ENUM (
  'scheduled',         -- RDV pris
  'reminded',          -- Rappel envoyé
  'checked_in',        -- Véhicule/client arrivé
  'in_progress',       -- Service en cours (mécanicien actif)
  'awaiting_approval', -- Mécanicien a terminé, attend approbation entrepreneur
  'approved',          -- Entrepreneur a approuvé
  'client_notified',   -- Client avisé (devis / prêt / autorisation)
  'awaiting_client',   -- En attente de réponse du client (ex: approbation devis)
  'client_approved',   -- Client a approuvé le devis/travaux
  'returned',          -- Véhicule/service remis au client
  'survey_sent',       -- Sondage envoyé
  'completed',         -- Cycle complet terminé
  'cancelled'          -- Annulé
);
CREATE TYPE appointment_duration_unit AS ENUM ('minutes', 'hours');
CREATE TYPE survey_rating AS ENUM ('1', '2', '3', '4', '5');
CREATE TYPE module_category AS ENUM ('communication', 'service', 'analytics', 'workflow');
CREATE TYPE language_code AS ENUM ('fr', 'en', 'es');
CREATE TYPE notification_type AS ENUM ('reminder', 'survey', 'approval_request', 'client_notification', 'google_review');

-- ============================================================
-- PROFILS D'INDUSTRIE (données de référence)
-- ============================================================

CREATE TABLE industry_profiles (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  slug            TEXT UNIQUE NOT NULL,          -- 'garage', 'salon', 'plumber', etc.
  name_fr         TEXT NOT NULL,
  name_en         TEXT NOT NULL,
  name_es         TEXT NOT NULL,
  icon            TEXT,                          -- nom d'icône (Lucide)
  modules_default JSONB NOT NULL DEFAULT '[]',  -- liste de slugs de modules actifs par défaut
  config_default  JSONB NOT NULL DEFAULT '{}',  -- config par défaut pour ce profil
  sort_order      INTEGER DEFAULT 0,
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- MODULES DISPONIBLES
-- ============================================================

CREATE TABLE modules (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  slug            TEXT UNIQUE NOT NULL,   -- 'checklist', 'devis', 'approval', 'tablet', etc.
  name_fr         TEXT NOT NULL,
  name_en         TEXT NOT NULL,
  name_es         TEXT NOT NULL,
  description_fr  TEXT,
  description_en  TEXT,
  description_es  TEXT,
  category        module_category NOT NULL,
  is_core         BOOLEAN DEFAULT FALSE, -- modules toujours actifs
  requires        TEXT[] DEFAULT '{}',   -- slugs des modules requis
  config_schema   JSONB DEFAULT '{}',    -- schéma JSON des paramètres configurables
  sort_order      INTEGER DEFAULT 0,
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- ENTREPRENEURS (tenants)
-- ============================================================

CREATE TABLE entrepreneurs (
  id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  business_name       TEXT NOT NULL,
  industry_profile_id UUID REFERENCES industry_profiles(id),
  email               TEXT UNIQUE NOT NULL,
  phone               TEXT,
  address             TEXT,
  city                TEXT,
  country             TEXT DEFAULT 'CA',
  timezone            TEXT DEFAULT 'America/Toronto',
  locale              language_code DEFAULT 'fr',
  logo_url            TEXT,
  google_review_url   TEXT,              -- lien Google Business pour les avis
  google_calendar_id  TEXT,             -- ID du calendrier Google connecté
  twilio_phone_number TEXT,             -- numéro Twilio assigné
  vapi_assistant_id   TEXT,             -- ID de l'assistant Vapi.ai
  stripe_customer_id  TEXT,
  subscription_plan   TEXT DEFAULT 'trial',
  subscription_ends_at TIMESTAMPTZ,
  is_active           BOOLEAN DEFAULT TRUE,
  onboarding_completed BOOLEAN DEFAULT FALSE,
  created_at          TIMESTAMPTZ DEFAULT NOW(),
  updated_at          TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- MODULES PAR ENTREPRENEUR
-- ============================================================

CREATE TABLE entrepreneur_modules (
  id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  entrepreneur_id   UUID NOT NULL REFERENCES entrepreneurs(id) ON DELETE CASCADE,
  module_slug       TEXT NOT NULL REFERENCES modules(slug) ON DELETE CASCADE,
  is_active         BOOLEAN DEFAULT TRUE,
  config            JSONB DEFAULT '{}',  -- config spécifique à cet entrepreneur
  created_at        TIMESTAMPTZ DEFAULT NOW(),
  updated_at        TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (entrepreneur_id, module_slug)
);

-- ============================================================
-- UTILISATEURS (employés de l'entrepreneur)
-- ============================================================

CREATE TABLE entrepreneur_users (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  entrepreneur_id UUID NOT NULL REFERENCES entrepreneurs(id) ON DELETE CASCADE,
  auth_user_id    UUID UNIQUE NOT NULL, -- référence à auth.users de Supabase
  role            user_role NOT NULL DEFAULT 'mechanic',
  first_name      TEXT NOT NULL,
  last_name       TEXT NOT NULL,
  email           TEXT NOT NULL,
  phone           TEXT,
  is_active       BOOLEAN DEFAULT TRUE,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- CLIENTS
-- ============================================================

CREATE TABLE clients (
  id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  entrepreneur_id     UUID NOT NULL REFERENCES entrepreneurs(id) ON DELETE CASCADE,
  first_name          TEXT NOT NULL,
  last_name           TEXT NOT NULL,
  email               TEXT,
  phone               TEXT,
  preferred_channel   contact_channel DEFAULT 'sms',
  preferred_language  language_code DEFAULT 'fr',
  notes               TEXT,
  google_review_sent  BOOLEAN DEFAULT FALSE,
  google_review_at    TIMESTAMPTZ,
  is_active           BOOLEAN DEFAULT TRUE,
  created_at          TIMESTAMPTZ DEFAULT NOW(),
  updated_at          TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (entrepreneur_id, phone),
  UNIQUE (entrepreneur_id, email)
);

-- ============================================================
-- TYPES DE PROBLÈMES / SERVICES (configurés par l'entrepreneur)
-- ============================================================

CREATE TABLE service_types (
  id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  entrepreneur_id     UUID NOT NULL REFERENCES entrepreneurs(id) ON DELETE CASCADE,
  name_fr             TEXT NOT NULL,
  name_en             TEXT,
  name_es             TEXT,
  description_fr      TEXT,
  estimated_duration  INTEGER NOT NULL DEFAULT 60,  -- en minutes
  requires_quote      BOOLEAN DEFAULT FALSE,         -- module devis requis ?
  requires_approval   BOOLEAN DEFAULT FALSE,         -- approbation client requise ?
  checklist_template_id UUID,                        -- référence ajoutée plus bas
  is_active           BOOLEAN DEFAULT TRUE,
  sort_order          INTEGER DEFAULT 0,
  created_at          TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- RENDEZ-VOUS
-- ============================================================

CREATE TABLE appointments (
  id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  entrepreneur_id       UUID NOT NULL REFERENCES entrepreneurs(id) ON DELETE CASCADE,
  client_id             UUID NOT NULL REFERENCES clients(id),
  service_type_id       UUID REFERENCES service_types(id),
  assigned_user_id      UUID REFERENCES entrepreneur_users(id), -- mécanicien assigné
  scheduled_at          TIMESTAMPTZ NOT NULL,
  duration_minutes      INTEGER NOT NULL DEFAULT 60,
  google_calendar_event_id TEXT,
  notes                 TEXT,                        -- notes prises lors de l'appel IA
  problem_description   TEXT,                        -- description du problème (capturée par IA)
  reminder_24h_sent     BOOLEAN DEFAULT FALSE,
  reminder_48h_sent     BOOLEAN DEFAULT FALSE,
  status                service_status DEFAULT 'scheduled',
  cancelled_at          TIMESTAMPTZ,
  cancellation_reason   TEXT,
  created_via           TEXT DEFAULT 'ai_call',      -- 'ai_call', 'manual', 'web'
  vapi_call_id          TEXT,                        -- ID de l'appel Vapi
  created_at            TIMESTAMPTZ DEFAULT NOW(),
  updated_at            TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- SERVICES (instance de service liée à un RDV)
-- ============================================================

CREATE TABLE services (
  id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  appointment_id        UUID UNIQUE NOT NULL REFERENCES appointments(id) ON DELETE CASCADE,
  entrepreneur_id       UUID NOT NULL REFERENCES entrepreneurs(id) ON DELETE CASCADE,
  client_id             UUID NOT NULL REFERENCES clients(id),
  assigned_user_id      UUID REFERENCES entrepreneur_users(id),
  status                service_status DEFAULT 'checked_in',
  checked_in_at         TIMESTAMPTZ,
  checked_in_by         UUID REFERENCES entrepreneur_users(id),
  work_started_at       TIMESTAMPTZ,
  work_completed_at     TIMESTAMPTZ,
  approved_at           TIMESTAMPTZ,
  approved_by           UUID REFERENCES entrepreneur_users(id),
  client_notified_at    TIMESTAMPTZ,
  returned_at           TIMESTAMPTZ,
  returned_by           UUID REFERENCES entrepreneur_users(id),
  progress_percent      INTEGER DEFAULT 0 CHECK (progress_percent BETWEEN 0 AND 100),
  quote_amount          DECIMAL(10,2),
  final_amount          DECIMAL(10,2),
  entrepreneur_notes    TEXT,           -- notes de l'entrepreneur lors de la révision
  mechanic_summary      TEXT,           -- résumé final du mécanicien
  created_at            TIMESTAMPTZ DEFAULT NOW(),
  updated_at            TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- TEMPLATES DE CHECKLIST (configurés par l'entrepreneur)
-- ============================================================

CREATE TABLE checklist_templates (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  entrepreneur_id UUID NOT NULL REFERENCES entrepreneurs(id) ON DELETE CASCADE,
  name            TEXT NOT NULL,
  description     TEXT,
  is_default      BOOLEAN DEFAULT FALSE,
  is_active       BOOLEAN DEFAULT TRUE,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);

-- Référence circulaire résolue après création
ALTER TABLE service_types
  ADD CONSTRAINT fk_service_types_checklist
  FOREIGN KEY (checklist_template_id)
  REFERENCES checklist_templates(id);

CREATE TABLE checklist_template_items (
  id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  template_id         UUID NOT NULL REFERENCES checklist_templates(id) ON DELETE CASCADE,
  label               TEXT NOT NULL,
  description         TEXT,
  requires_note       BOOLEAN DEFAULT FALSE,  -- note obligatoire si coché
  sort_order          INTEGER DEFAULT 0,
  created_at          TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- ITEMS DE CHECKLIST PAR SERVICE (copie du template)
-- ============================================================

CREATE TABLE service_checklist_items (
  id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  service_id          UUID NOT NULL REFERENCES services(id) ON DELETE CASCADE,
  template_item_id    UUID REFERENCES checklist_template_items(id),
  label               TEXT NOT NULL,          -- copie au moment du service
  is_checked          BOOLEAN DEFAULT FALSE,
  mechanic_note       TEXT,
  checked_at          TIMESTAMPTZ,
  checked_by          UUID REFERENCES entrepreneur_users(id),
  sort_order          INTEGER DEFAULT 0,
  created_at          TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- FAQ (base de connaissances de l'entrepreneur pour l'IA)
-- ============================================================

CREATE TABLE faq_entries (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  entrepreneur_id UUID NOT NULL REFERENCES entrepreneurs(id) ON DELETE CASCADE,
  question_fr     TEXT NOT NULL,
  question_en     TEXT,
  question_es     TEXT,
  answer_fr       TEXT NOT NULL,
  answer_en       TEXT,
  answer_es       TEXT,
  tags            TEXT[] DEFAULT '{}',
  is_active       BOOLEAN DEFAULT TRUE,
  sort_order      INTEGER DEFAULT 0,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- COMMUNICATIONS (journal de tous les échanges)
-- ============================================================

CREATE TABLE communications (
  id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  entrepreneur_id     UUID NOT NULL REFERENCES entrepreneurs(id) ON DELETE CASCADE,
  client_id           UUID REFERENCES clients(id),
  appointment_id      UUID REFERENCES appointments(id),
  service_id          UUID REFERENCES services(id),
  channel             contact_channel NOT NULL,
  direction           communication_direction NOT NULL,
  status              communication_status DEFAULT 'pending',
  notification_type   notification_type,
  subject             TEXT,                  -- pour les emails
  body                TEXT,                  -- contenu du message / résumé appel
  language            language_code DEFAULT 'fr',
  external_id         TEXT,                  -- ID Twilio / Vapi / Resend
  vapi_call_id        TEXT,
  twilio_sid          TEXT,
  resend_id           TEXT,
  duration_seconds    INTEGER,               -- durée des appels
  transcript          TEXT,                  -- transcription de l'appel
  scheduled_at        TIMESTAMPTZ,           -- pour communications programmées
  sent_at             TIMESTAMPTZ,
  delivered_at        TIMESTAMPTZ,
  failed_reason       TEXT,
  created_at          TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- SONDAGES DE SATISFACTION
-- ============================================================

CREATE TABLE surveys (
  id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  entrepreneur_id     UUID NOT NULL REFERENCES entrepreneurs(id) ON DELETE CASCADE,
  service_id          UUID UNIQUE NOT NULL REFERENCES services(id),
  client_id           UUID NOT NULL REFERENCES clients(id),
  channel             contact_channel NOT NULL,
  sent_at             TIMESTAMPTZ,
  responded_at        TIMESTAMPTZ,
  rating              survey_rating,
  comment             TEXT,
  wants_callback      BOOLEAN DEFAULT FALSE,   -- client veut parler à l'entrepreneur
  callback_completed  BOOLEAN DEFAULT FALSE,
  google_review_sent  BOOLEAN DEFAULT FALSE,
  google_review_at    TIMESTAMPTZ,
  created_at          TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- NOTIFICATIONS PLANIFIÉES (file de traitement)
-- ============================================================

CREATE TABLE scheduled_notifications (
  id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  entrepreneur_id     UUID NOT NULL REFERENCES entrepreneurs(id) ON DELETE CASCADE,
  client_id           UUID REFERENCES clients(id),
  appointment_id      UUID REFERENCES appointments(id),
  service_id          UUID REFERENCES services(id),
  notification_type   notification_type NOT NULL,
  scheduled_at        TIMESTAMPTZ NOT NULL,
  channel             contact_channel NOT NULL,
  language            language_code DEFAULT 'fr',
  payload             JSONB DEFAULT '{}',   -- données additionnelles pour le template
  processed           BOOLEAN DEFAULT FALSE,
  processed_at        TIMESTAMPTZ,
  communication_id    UUID REFERENCES communications(id),
  created_at          TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- INDEX
-- ============================================================

CREATE INDEX idx_appointments_entrepreneur ON appointments(entrepreneur_id);
CREATE INDEX idx_appointments_client ON appointments(client_id);
CREATE INDEX idx_appointments_scheduled_at ON appointments(scheduled_at);
CREATE INDEX idx_appointments_status ON appointments(status);
CREATE INDEX idx_services_entrepreneur ON services(entrepreneur_id);
CREATE INDEX idx_services_status ON services(status);
CREATE INDEX idx_services_assigned_user ON services(assigned_user_id);
CREATE INDEX idx_clients_entrepreneur ON clients(entrepreneur_id);
CREATE INDEX idx_clients_phone ON clients(phone);
CREATE INDEX idx_communications_entrepreneur ON communications(entrepreneur_id);
CREATE INDEX idx_communications_client ON communications(client_id);
CREATE INDEX idx_communications_appointment ON communications(appointment_id);
CREATE INDEX idx_faq_entrepreneur ON faq_entries(entrepreneur_id);
CREATE INDEX idx_checklist_items_service ON service_checklist_items(service_id);
CREATE INDEX idx_scheduled_notifications_scheduled_at ON scheduled_notifications(scheduled_at) WHERE processed = FALSE;
CREATE INDEX idx_entrepreneur_users_auth ON entrepreneur_users(auth_user_id);
CREATE INDEX idx_entrepreneur_users_entrepreneur ON entrepreneur_users(entrepreneur_id);

-- ============================================================
-- TRIGGERS — updated_at automatique
-- ============================================================

CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_entrepreneurs_updated_at
  BEFORE UPDATE ON entrepreneurs
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER trg_entrepreneur_users_updated_at
  BEFORE UPDATE ON entrepreneur_users
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER trg_clients_updated_at
  BEFORE UPDATE ON clients
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER trg_appointments_updated_at
  BEFORE UPDATE ON appointments
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER trg_services_updated_at
  BEFORE UPDATE ON services
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER trg_checklist_templates_updated_at
  BEFORE UPDATE ON checklist_templates
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER trg_entrepreneur_modules_updated_at
  BEFORE UPDATE ON entrepreneur_modules
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER trg_faq_updated_at
  BEFORE UPDATE ON faq_entries
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ============================================================
-- ROW LEVEL SECURITY (isolation multi-tenant)
-- ============================================================

ALTER TABLE entrepreneurs ENABLE ROW LEVEL SECURITY;
ALTER TABLE entrepreneur_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE entrepreneur_modules ENABLE ROW LEVEL SECURITY;
ALTER TABLE clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE service_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE services ENABLE ROW LEVEL SECURITY;
ALTER TABLE checklist_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE checklist_template_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE service_checklist_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE faq_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE communications ENABLE ROW LEVEL SECURITY;
ALTER TABLE surveys ENABLE ROW LEVEL SECURITY;
ALTER TABLE scheduled_notifications ENABLE ROW LEVEL SECURITY;

-- Fonction utilitaire : retourne l'entrepreneur_id de l'utilisateur connecté
CREATE OR REPLACE FUNCTION auth_entrepreneur_id()
RETURNS UUID AS $$
  SELECT entrepreneur_id
  FROM entrepreneur_users
  WHERE auth_user_id = auth.uid()
  LIMIT 1;
$$ LANGUAGE sql SECURITY DEFINER STABLE;

-- Fonction utilitaire : retourne le rôle de l'utilisateur connecté
CREATE OR REPLACE FUNCTION auth_user_role()
RETURNS user_role AS $$
  SELECT role
  FROM entrepreneur_users
  WHERE auth_user_id = auth.uid()
  LIMIT 1;
$$ LANGUAGE sql SECURITY DEFINER STABLE;

-- Politiques RLS — entrepreneurs
CREATE POLICY "entrepreneurs: accès propre compte"
  ON entrepreneurs FOR ALL
  USING (id = auth_entrepreneur_id());

-- Politiques RLS — entrepreneur_users
CREATE POLICY "entrepreneur_users: accès même entreprise"
  ON entrepreneur_users FOR ALL
  USING (entrepreneur_id = auth_entrepreneur_id());

-- Politiques RLS — entrepreneur_modules
CREATE POLICY "entrepreneur_modules: accès même entreprise"
  ON entrepreneur_modules FOR ALL
  USING (entrepreneur_id = auth_entrepreneur_id());

-- Politiques RLS — clients
CREATE POLICY "clients: accès même entreprise"
  ON clients FOR ALL
  USING (entrepreneur_id = auth_entrepreneur_id());

-- Politiques RLS — service_types
CREATE POLICY "service_types: accès même entreprise"
  ON service_types FOR ALL
  USING (entrepreneur_id = auth_entrepreneur_id());

-- Politiques RLS — appointments
CREATE POLICY "appointments: accès même entreprise"
  ON appointments FOR ALL
  USING (entrepreneur_id = auth_entrepreneur_id());

-- Politiques RLS — services
CREATE POLICY "services: accès même entreprise"
  ON services FOR ALL
  USING (entrepreneur_id = auth_entrepreneur_id());

-- Politiques RLS — checklist_templates
CREATE POLICY "checklist_templates: accès même entreprise"
  ON checklist_templates FOR ALL
  USING (entrepreneur_id = auth_entrepreneur_id());

-- Politiques RLS — checklist_template_items (via jointure template)
CREATE POLICY "checklist_template_items: accès même entreprise"
  ON checklist_template_items FOR ALL
  USING (
    template_id IN (
      SELECT id FROM checklist_templates
      WHERE entrepreneur_id = auth_entrepreneur_id()
    )
  );

-- Politiques RLS — service_checklist_items (via jointure service)
CREATE POLICY "service_checklist_items: accès même entreprise"
  ON service_checklist_items FOR ALL
  USING (
    service_id IN (
      SELECT id FROM services
      WHERE entrepreneur_id = auth_entrepreneur_id()
    )
  );

-- Politiques RLS — faq_entries
CREATE POLICY "faq_entries: accès même entreprise"
  ON faq_entries FOR ALL
  USING (entrepreneur_id = auth_entrepreneur_id());

-- Politiques RLS — communications
CREATE POLICY "communications: accès même entreprise"
  ON communications FOR ALL
  USING (entrepreneur_id = auth_entrepreneur_id());

-- Politiques RLS — surveys
CREATE POLICY "surveys: accès même entreprise"
  ON surveys FOR ALL
  USING (entrepreneur_id = auth_entrepreneur_id());

-- Politiques RLS — scheduled_notifications
CREATE POLICY "scheduled_notifications: accès même entreprise"
  ON scheduled_notifications FOR ALL
  USING (entrepreneur_id = auth_entrepreneur_id());

-- ============================================================
-- VUE : progression des services en temps réel
-- ============================================================

CREATE OR REPLACE VIEW service_progress AS
SELECT
  s.id AS service_id,
  s.entrepreneur_id,
  s.status,
  s.progress_percent,
  s.assigned_user_id,
  eu.first_name || ' ' || eu.last_name AS mechanic_name,
  a.scheduled_at,
  a.problem_description,
  c.first_name || ' ' || c.last_name AS client_name,
  c.phone AS client_phone,
  COUNT(sci.id) AS total_items,
  COUNT(sci.id) FILTER (WHERE sci.is_checked = TRUE) AS completed_items,
  CASE
    WHEN COUNT(sci.id) = 0 THEN 0
    ELSE ROUND(
      (COUNT(sci.id) FILTER (WHERE sci.is_checked = TRUE)::DECIMAL / COUNT(sci.id)) * 100
    )
  END AS checklist_progress_percent,
  s.work_started_at,
  s.work_completed_at,
  s.updated_at
FROM services s
JOIN appointments a ON a.id = s.appointment_id
JOIN clients c ON c.id = s.client_id
LEFT JOIN entrepreneur_users eu ON eu.id = s.assigned_user_id
LEFT JOIN service_checklist_items sci ON sci.service_id = s.id
GROUP BY s.id, eu.first_name, eu.last_name, a.scheduled_at,
         a.problem_description, c.first_name, c.last_name, c.phone;
