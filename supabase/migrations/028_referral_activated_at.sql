-- Migration 028 — Ajouter activated_at sur referrals pour la règle des 60 jours
ALTER TABLE referrals
  ADD COLUMN IF NOT EXISTS activated_at TIMESTAMPTZ;

-- Pour les referrals déjà actifs, on estime activated_at = created_at
-- (ils seront soumis à la règle des 60 jours à compter de maintenant)
UPDATE referrals
SET activated_at = created_at
WHERE status = 'active' AND activated_at IS NULL;
