-- Ajouter section_label à service_checklist_items
-- Utilisé pour regrouper les items par type de service quand un RDV a plusieurs services
ALTER TABLE service_checklist_items ADD COLUMN IF NOT EXISTS section_label TEXT;
