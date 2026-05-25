-- ============================================================
-- Migration 003 — Table pour les tokens d'intégrations OAuth
--                 (non accessible par le client RLS)
-- ============================================================

CREATE TABLE entrepreneur_integrations (
  id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  entrepreneur_id   UUID NOT NULL REFERENCES entrepreneurs(id) ON DELETE CASCADE,
  provider          TEXT NOT NULL,          -- 'google_calendar', 'twilio', etc.
  access_token      TEXT,
  refresh_token     TEXT,
  token_expires_at  TIMESTAMPTZ,
  metadata          JSONB DEFAULT '{}',
  created_at        TIMESTAMPTZ DEFAULT NOW(),
  updated_at        TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (entrepreneur_id, provider)
);

-- Pas de RLS client — accès uniquement via service role
ALTER TABLE entrepreneur_integrations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "integrations: aucun accès client direct"
  ON entrepreneur_integrations FOR ALL
  USING (false);

CREATE TRIGGER trg_integrations_updated_at
  BEFORE UPDATE ON entrepreneur_integrations
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();
