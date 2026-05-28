-- Numéros d'enregistrement de taxes sur le profil entrepreneur
ALTER TABLE entrepreneurs
  ADD COLUMN IF NOT EXISTS tps_number TEXT,   -- TPS / TPS fédérale (ex: 123456789 RT0001)
  ADD COLUMN IF NOT EXISTS tvq_number TEXT;   -- TVQ provinciale Québec (ex: 1234567890 TQ0001)

-- Snapshot sur les factures pour intégrité comptable
-- (les numéros enregistrés au moment de l'émission de la facture)
ALTER TABLE invoices
  ADD COLUMN IF NOT EXISTS tps_number TEXT,
  ADD COLUMN IF NOT EXISTS tvq_number TEXT;
