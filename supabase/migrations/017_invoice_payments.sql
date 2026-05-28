-- Paiements de factures clients

-- Colonne montant payé + URL de paiement Stripe sur les factures
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS amount_paid           DECIMAL(10,2) NOT NULL DEFAULT 0;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS stripe_payment_link_url TEXT;

-- Nouveau statut possible : partial (paiement partiel reçu)
-- Les statuts possibles sont maintenant : draft|sent|partial|paid|overdue|cancelled
-- (stocké en TEXT, pas d'enum à modifier)

-- Table des versements individuels
CREATE TABLE IF NOT EXISTS invoice_payments (
  id                          UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  invoice_id                  UUID        NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  entrepreneur_id             UUID        NOT NULL REFERENCES entrepreneurs(id) ON DELETE CASCADE,
  amount                      DECIMAL(10,2) NOT NULL,
  method                      TEXT        NOT NULL,   -- cash|debit|credit_card|interac_transfer|bank_transfer|check|stripe
  reference                   TEXT,                   -- # chèque, confirmation Interac, etc.
  notes                       TEXT,
  paid_at                     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  stripe_checkout_session_id  TEXT,
  created_at                  TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE invoice_payments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "invoice_payments: acces meme entreprise"
  ON invoice_payments FOR ALL
  USING (entrepreneur_id = auth_entrepreneur_id());

CREATE INDEX IF NOT EXISTS idx_invoice_payments_invoice ON invoice_payments(invoice_id);
CREATE INDEX IF NOT EXISTS idx_invoice_payments_ent     ON invoice_payments(entrepreneur_id, paid_at DESC);
