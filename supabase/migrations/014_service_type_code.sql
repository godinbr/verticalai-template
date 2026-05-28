-- Migration 014 — Code de service sur les types de services
-- Permet d'identifier rapidement un service par un code court (ex: HO, INS140, ROT)

ALTER TABLE service_types ADD COLUMN IF NOT EXISTS code TEXT;

-- Index pour recherche rapide par code
CREATE INDEX IF NOT EXISTS idx_service_types_code ON service_types (entrepreneur_id, lower(code));
