-- Informations véhicule sur les rendez-vous (collectées par l'IA ou saisies manuellement)
ALTER TABLE appointments
  ADD COLUMN IF NOT EXISTS vehicle_make         TEXT,          -- Marque  (ex: Toyota)
  ADD COLUMN IF NOT EXISTS vehicle_model        TEXT,          -- Modèle  (ex: Corolla)
  ADD COLUMN IF NOT EXISTS vehicle_version      TEXT,          -- Version (ex: 1.8 CVT, 2.0 TDI)
  ADD COLUMN IF NOT EXISTS vehicle_year         SMALLINT,      -- Année de mise en circulation
  ADD COLUMN IF NOT EXISTS vehicle_license_plate TEXT,         -- Plaque d'immatriculation
  ADD COLUMN IF NOT EXISTS vehicle_vin          TEXT;          -- Numéro de châssis (VIN)

-- Prix de base par type de service
-- Quand renseigné, sera proposé automatiquement lors de l'approbation et de la facturation
ALTER TABLE service_types
  ADD COLUMN IF NOT EXISTS default_price DECIMAL(10,2);
