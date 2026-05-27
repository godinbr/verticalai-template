-- ============================================================
-- Migration 010 — Email du compte Google Calendar connecté
-- ============================================================

ALTER TABLE entrepreneurs
  ADD COLUMN IF NOT EXISTS google_account_email TEXT;

COMMENT ON COLUMN entrepreneurs.google_account_email IS
  'Adresse courriel du compte Google Calendar connecté via OAuth';
