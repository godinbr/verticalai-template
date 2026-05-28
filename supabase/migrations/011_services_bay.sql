-- Migration 011 — Numéro de porte / baie de garage sur les services
-- Permet d'identifier sur quelle porte un véhicule est stationné

ALTER TABLE services ADD COLUMN IF NOT EXISTS bay_label TEXT;

-- Recréer la vue service_progress avec bay_label
-- (DROP requis : PostgreSQL refuse CREATE OR REPLACE si les colonnes changent)
DROP VIEW IF EXISTS service_progress;

CREATE VIEW service_progress AS
SELECT
  s.id AS service_id,
  s.entrepreneur_id,
  s.status,
  s.progress_percent,
  s.assigned_user_id,
  eu.first_name || ' ' || eu.last_name AS mechanic_name,
  s.bay_label,
  a.scheduled_at,
  a.problem_description,
  c.first_name || ' ' || c.last_name AS client_name,
  c.phone AS client_phone,
  COUNT(sci.id) AS total_items,
  COUNT(sci.id) FILTER (WHERE sci.is_checked = TRUE) AS completed_items,
  CASE
    WHEN COUNT(sci.id) = 0 THEN 0
    ELSE ROUND(
      (COUNT(sci.id) FILTER (WHERE sci.is_checked = TRUE)::DECIMAL / COUNT(sci.id)) * 100
    )
  END AS checklist_progress_percent,
  s.work_started_at,
  s.work_completed_at,
  s.updated_at
FROM services s
JOIN appointments a ON a.id = s.appointment_id
JOIN clients c ON c.id = s.client_id
LEFT JOIN entrepreneur_users eu ON eu.id = s.assigned_user_id
LEFT JOIN service_checklist_items sci ON sci.service_id = s.id
GROUP BY s.id, eu.first_name, eu.last_name, s.bay_label,
         a.scheduled_at, a.problem_description,
         c.first_name, c.last_name, c.phone;
