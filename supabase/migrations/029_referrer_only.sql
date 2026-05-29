-- Migration 029 — Compte parrain sans abonnement
ALTER TABLE entrepreneurs
  ADD COLUMN IF NOT EXISTS referrer_only BOOLEAN DEFAULT FALSE;

-- Index pour filtrer rapidement les comptes parrain
CREATE INDEX IF NOT EXISTS idx_entrepreneurs_referrer_only
  ON entrepreneurs(referrer_only) WHERE referrer_only = TRUE;
