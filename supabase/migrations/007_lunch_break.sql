-- ============================================================
-- Migration 007 — Pause repas dans les règles de capacité
-- ============================================================

ALTER TABLE capacity_rules
  ADD COLUMN IF NOT EXISTS lunch_from TIME DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS lunch_to   TIME DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS lunch_capacity INTEGER DEFAULT 0;
-- lunch_capacity = 0 signifie fermé pendant le lunch
-- lunch_capacity = 1+ signifie capacité réduite (ex: 1 mécanicien reste)
-- lunch_from/lunch_to = NULL signifie pas de pause repas configurée

COMMENT ON COLUMN capacity_rules.lunch_from IS 'Début de la pause repas (NULL = pas de pause)';
COMMENT ON COLUMN capacity_rules.lunch_to IS 'Fin de la pause repas (NULL = pas de pause)';
COMMENT ON COLUMN capacity_rules.lunch_capacity IS '0 = fermé pendant lunch, 1+ = capacité réduite';
