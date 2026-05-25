-- ============================================================
-- Migration 005 — Règles de capacité et horaires d'ouverture
-- Permet de définir combien de RDV simultanés sont acceptés
-- par plage horaire (ex: 3 mécaniciens le lundi, 1 le samedi)
-- ============================================================

CREATE TABLE capacity_rules (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entrepreneur_id   UUID NOT NULL REFERENCES entrepreneurs(id) ON DELETE CASCADE,
  day_of_week       INTEGER CHECK (day_of_week BETWEEN 0 AND 6), -- 0=Dim, 1=Lun, ..., 6=Sam
  specific_date     DATE,   -- pour les exceptions (congés, fermetures spéciales)
  time_from         TIME NOT NULL DEFAULT '08:00',
  time_to           TIME NOT NULL DEFAULT '17:00',
  max_concurrent    INTEGER NOT NULL DEFAULT 1 CHECK (max_concurrent >= 0),
  is_closed         BOOLEAN DEFAULT FALSE,  -- fermeture totale ce jour/créneau
  label             TEXT,   -- ex: "Été", "Temps des Fêtes", "Normal"
  created_at        TIMESTAMPTZ DEFAULT NOW(),
  updated_at        TIMESTAMPTZ DEFAULT NOW(),
  -- Une seule règle par jour de semaine par entrepreneur (sauf exceptions par date)
  CONSTRAINT unique_day_rule UNIQUE (entrepreneur_id, day_of_week),
  CONSTRAINT day_or_date CHECK (
    (day_of_week IS NOT NULL AND specific_date IS NULL) OR
    (day_of_week IS NULL AND specific_date IS NOT NULL)
  )
);

-- Index pour les requêtes de disponibilité
CREATE INDEX idx_capacity_rules_entrepreneur ON capacity_rules(entrepreneur_id);
CREATE INDEX idx_capacity_rules_day ON capacity_rules(entrepreneur_id, day_of_week);
CREATE INDEX idx_capacity_rules_date ON capacity_rules(entrepreneur_id, specific_date);

-- Trigger updated_at
CREATE TRIGGER trg_capacity_rules_updated_at
  BEFORE UPDATE ON capacity_rules
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- RLS
ALTER TABLE capacity_rules ENABLE ROW LEVEL SECURITY;

CREATE POLICY "capacity_rules: accès même entreprise"
  ON capacity_rules FOR SELECT
  USING (entrepreneur_id = auth_entrepreneur_id());

CREATE POLICY "capacity_rules: modification même entreprise"
  ON capacity_rules FOR ALL
  USING (entrepreneur_id = auth_entrepreneur_id());

-- Données par défaut insérées automatiquement à la création de l'entrepreneur
-- (via fonction appelée lors de l'onboarding)
