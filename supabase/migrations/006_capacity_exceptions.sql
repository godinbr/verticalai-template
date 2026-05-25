-- ============================================================
-- Migration 006 — Exceptions de capacité ponctuelles
-- Permet d'ajuster la capacité pour une date et plage horaire
-- spécifiques (mécanicien malade, remplaçant, fermeture partielle)
-- ============================================================

CREATE TABLE capacity_exceptions (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entrepreneur_id   UUID NOT NULL REFERENCES entrepreneurs(id) ON DELETE CASCADE,
  exception_date    DATE NOT NULL,
  time_from         TIME NOT NULL,
  time_to           TIME NOT NULL,
  capacity_override INTEGER NOT NULL CHECK (capacity_override >= 0),
  -- 0 = fermé pour ce créneau
  -- 1, 2, 3... = nouvelle capacité max pour ce créneau
  assigned_user_id  UUID REFERENCES entrepreneur_users(id),
  -- si lié à un membre spécifique (optionnel)
  reason            TEXT,  -- ex: "Jean malade matin", "Remplaçant après-midi"
  created_by        UUID REFERENCES entrepreneur_users(id),
  created_at        TIMESTAMPTZ DEFAULT NOW(),
  updated_at        TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_capacity_exceptions_entrepreneur ON capacity_exceptions(entrepreneur_id);
CREATE INDEX idx_capacity_exceptions_date ON capacity_exceptions(entrepreneur_id, exception_date);

CREATE TRIGGER trg_capacity_exceptions_updated_at
  BEFORE UPDATE ON capacity_exceptions
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

ALTER TABLE capacity_exceptions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "capacity_exceptions: accès même entreprise"
  ON capacity_exceptions FOR ALL
  USING (entrepreneur_id = auth_entrepreneur_id());

-- ============================================================
-- Champ requires_same_staff sur service_types
-- Pour les industries sensibles (salon, dentiste) où le client
-- doit approuver un changement de prestataire
-- ============================================================

ALTER TABLE service_types
  ADD COLUMN IF NOT EXISTS requires_same_staff BOOLEAN DEFAULT FALSE;

COMMENT ON COLUMN service_types.requires_same_staff IS
  'Si true, le client doit approuver tout changement de prestataire (salon, dentiste, etc.)';
