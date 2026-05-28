-- Méthodes de paiement activées par l'entrepreneur
-- Par défaut : toutes activées
ALTER TABLE entrepreneurs
  ADD COLUMN IF NOT EXISTS enabled_payment_methods TEXT[]
    NOT NULL DEFAULT ARRAY['cash','debit','credit_card','interac_transfer','bank_transfer','check','stripe'];
