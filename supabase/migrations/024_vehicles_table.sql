-- Table des véhicules — un client peut en posséder plusieurs
CREATE TABLE vehicles (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entrepreneur_id UUID NOT NULL REFERENCES entrepreneurs(id) ON DELETE CASCADE,
  client_id       UUID NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  make            TEXT NOT NULL,
  model           TEXT,
  version         TEXT,          -- motorisation / trim (ex: 1.6 HDi, AWD)
  year            SMALLINT,
  license_plate   TEXT,
  vin             TEXT,
  notes           TEXT,
  is_active       BOOLEAN NOT NULL DEFAULT true,
  created_at      TIMESTAMPTZ DEFAULT now(),
  updated_at      TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_vehicles_client       ON vehicles(client_id);
CREATE INDEX idx_vehicles_entrepreneur ON vehicles(entrepreneur_id);

CREATE TRIGGER trg_vehicles_updated_at
  BEFORE UPDATE ON vehicles
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

ALTER TABLE vehicles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "vehicles: accès propre entreprise"
  ON vehicles FOR ALL
  USING (entrepreneur_id = auth_entrepreneur_id());

-- Lien rendez-vous → véhicule (en plus des colonnes dénormalisées existantes)
ALTER TABLE appointments
  ADD COLUMN IF NOT EXISTS vehicle_id UUID REFERENCES vehicles(id);

CREATE INDEX idx_appointments_vehicle ON appointments(vehicle_id);
