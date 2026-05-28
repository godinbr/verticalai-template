-- Migration 013 — Plusieurs types de service par rendez-vous
-- Permet à un client de faire plusieurs services lors d'une seule visite.

-- Table de liaison : plusieurs service_types par appointment
CREATE TABLE IF NOT EXISTS appointment_service_types (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  appointment_id  UUID NOT NULL REFERENCES appointments(id) ON DELETE CASCADE,
  service_type_id UUID NOT NULL REFERENCES service_types(id) ON DELETE CASCADE,
  sort_order      INTEGER DEFAULT 0,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(appointment_id, service_type_id)
);

ALTER TABLE appointment_service_types ENABLE ROW LEVEL SECURITY;

CREATE POLICY "appointment_service_types: acces meme entreprise"
  ON appointment_service_types FOR ALL
  USING (
    appointment_id IN (
      SELECT id FROM appointments WHERE entrepreneur_id = auth_entrepreneur_id()
    )
  );

-- Colonne section_label sur service_checklist_items
-- Permet de regrouper les items par type de service sur la tablette
ALTER TABLE service_checklist_items
  ADD COLUMN IF NOT EXISTS section_label TEXT;

-- Migrer les données existantes : copier service_type_id → junction table
INSERT INTO appointment_service_types (appointment_id, service_type_id, sort_order)
SELECT id, service_type_id, 0
FROM appointments
WHERE service_type_id IS NOT NULL
ON CONFLICT DO NOTHING;
