-- Empêcher les factures en double pour un même service
-- (partiel : seulement quand service_id est renseigné)
CREATE UNIQUE INDEX IF NOT EXISTS idx_invoices_service_unique
  ON invoices(entrepreneur_id, service_id)
  WHERE service_id IS NOT NULL;
