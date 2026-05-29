-- Historique des lectures de kilométrage par véhicule
CREATE TABLE vehicle_odometer_readings (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  vehicle_id  UUID NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
  service_id  UUID REFERENCES services(id) ON DELETE SET NULL,
  reading_km  INTEGER NOT NULL,
  read_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_odometer_vehicle ON vehicle_odometer_readings(vehicle_id, read_at DESC);
CREATE INDEX idx_odometer_service ON vehicle_odometer_readings(service_id);

ALTER TABLE vehicle_odometer_readings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "odometer: accès même entreprise"
  ON vehicle_odometer_readings FOR ALL
  USING (
    vehicle_id IN (
      SELECT id FROM vehicles WHERE entrepreneur_id = auth_entrepreneur_id()
    )
  );
