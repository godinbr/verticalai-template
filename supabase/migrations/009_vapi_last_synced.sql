-- ============================================================
-- Migration 009 — Horodatage dernière synchronisation Vapi
-- ============================================================

ALTER TABLE entrepreneurs
  ADD COLUMN IF NOT EXISTS vapi_last_synced_at TIMESTAMPTZ;

COMMENT ON COLUMN entrepreneurs.vapi_last_synced_at IS
  'Date et heure de la dernière synchronisation de l''assistant Vapi (Resynchroniser)';
