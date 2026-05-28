-- Table des factures clients
CREATE TABLE IF NOT EXISTS invoices (
  id                UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  entrepreneur_id   UUID        NOT NULL REFERENCES entrepreneurs(id) ON DELETE CASCADE,
  client_id         UUID        NOT NULL REFERENCES clients(id),
  service_id        UUID        REFERENCES services(id),
  appointment_id    UUID        REFERENCES appointments(id),
  invoice_number    TEXT        NOT NULL,                         -- ex: "2026-001"
  status            TEXT        NOT NULL DEFAULT 'draft',         -- draft|sent|paid|overdue|cancelled
  issued_at         DATE        NOT NULL DEFAULT CURRENT_DATE,
  due_at            DATE,
  paid_at           TIMESTAMPTZ,
  line_items        JSONB       NOT NULL DEFAULT '[]',            -- [{label,qty,unit_price,total}]
  subtotal          DECIMAL(10,2) NOT NULL DEFAULT 0,
  tax_rate          DECIMAL(6,4)  NOT NULL DEFAULT 0.14975,       -- TPS+TVQ Québec par défaut
  tax_amount        DECIMAL(10,2) NOT NULL DEFAULT 0,
  total             DECIMAL(10,2) NOT NULL DEFAULT 0,
  notes             TEXT,
  created_at        TIMESTAMPTZ DEFAULT NOW(),
  updated_at        TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(entrepreneur_id, invoice_number)
);

ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;

CREATE POLICY "invoices: acces meme entreprise"
  ON invoices FOR ALL
  USING (entrepreneur_id = auth_entrepreneur_id());

-- Index utiles
CREATE INDEX IF NOT EXISTS idx_invoices_client    ON invoices(client_id);
CREATE INDEX IF NOT EXISTS idx_invoices_status    ON invoices(entrepreneur_id, status);
CREATE INDEX IF NOT EXISTS idx_invoices_issued_at ON invoices(entrepreneur_id, issued_at DESC);

-- Fonction : prochain numéro de facture (AAAA-NNN, réinitialisé chaque année)
CREATE OR REPLACE FUNCTION next_invoice_number(p_entrepreneur_id UUID)
RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE
  v_year  TEXT    := to_char(CURRENT_DATE, 'YYYY');
  v_seq   INTEGER;
BEGIN
  SELECT COALESCE(
    MAX(CAST(SPLIT_PART(invoice_number, '-', 2) AS INTEGER)), 0
  ) + 1
  INTO v_seq
  FROM invoices
  WHERE entrepreneur_id = p_entrepreneur_id
    AND invoice_number LIKE v_year || '-%';

  RETURN v_year || '-' || LPAD(v_seq::TEXT, 3, '0');
END;
$$;

-- Trigger updated_at
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$;

DROP TRIGGER IF EXISTS invoices_updated_at ON invoices;
CREATE TRIGGER invoices_updated_at
  BEFORE UPDATE ON invoices
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
