-- ============================================================
-- Migration 004 — Politiques supplémentaires : INSERT trigger,
--                  données publiques, vues statistiques
-- ============================================================

-- ============================================================
-- Politiques INSERT pour le trigger handle_new_user
-- (le trigger s'exécute avant que l'utilisateur soit authentifié)
-- ============================================================

DROP POLICY IF EXISTS "entrepreneurs: accès propre compte" ON public.entrepreneurs;

CREATE POLICY "entrepreneurs: select"
  ON public.entrepreneurs FOR SELECT
  USING (id = auth_entrepreneur_id());

CREATE POLICY "entrepreneurs: update"
  ON public.entrepreneurs FOR UPDATE
  USING (id = auth_entrepreneur_id());

CREATE POLICY "entrepreneurs: delete"
  ON public.entrepreneurs FOR DELETE
  USING (id = auth_entrepreneur_id());

CREATE POLICY "entrepreneurs: insert"
  ON public.entrepreneurs FOR INSERT
  WITH CHECK (true);

DROP POLICY IF EXISTS "entrepreneur_users: accès même entreprise" ON public.entrepreneur_users;

CREATE POLICY "entrepreneur_users: select"
  ON public.entrepreneur_users FOR SELECT
  USING (entrepreneur_id = auth_entrepreneur_id());

CREATE POLICY "entrepreneur_users: update"
  ON public.entrepreneur_users FOR UPDATE
  USING (entrepreneur_id = auth_entrepreneur_id());

CREATE POLICY "entrepreneur_users: delete"
  ON public.entrepreneur_users FOR DELETE
  USING (entrepreneur_id = auth_entrepreneur_id());

CREATE POLICY "entrepreneur_users: insert"
  ON public.entrepreneur_users FOR INSERT
  WITH CHECK (true);

-- ============================================================
-- Politiques de lecture publique pour les données de référence
-- (industry_profiles et modules sont lisibles par tous les rôles)
-- ============================================================

CREATE POLICY "industry_profiles: lecture publique"
  ON public.industry_profiles FOR SELECT
  USING (true);

CREATE POLICY "modules: lecture publique"
  ON public.modules FOR SELECT
  USING (true);

-- ============================================================
-- Vues supplémentaires pour les statistiques
-- ============================================================

CREATE OR REPLACE VIEW entrepreneur_stats AS
SELECT
  e.id AS entrepreneur_id,
  e.business_name,
  COUNT(DISTINCT c.id) AS total_clients,
  COUNT(DISTINCT a.id) FILTER (WHERE a.status != 'cancelled') AS total_appointments,
  COUNT(DISTINCT a.id) FILTER (
    WHERE a.created_via = 'ai_call'
    AND a.status != 'cancelled'
  ) AS ai_appointments,
  COUNT(DISTINCT s.id) FILTER (WHERE s.status = 'completed') AS completed_services,
  ROUND(AVG(CASE WHEN sv.rating IS NOT NULL THEN sv.rating::INTEGER END), 2) AS avg_satisfaction,
  COUNT(DISTINCT sv.id) FILTER (WHERE sv.google_review_sent = TRUE) AS google_reviews_sent
FROM entrepreneurs e
LEFT JOIN clients c ON c.entrepreneur_id = e.id AND c.is_active = TRUE
LEFT JOIN appointments a ON a.entrepreneur_id = e.id
  AND a.created_at >= NOW() - INTERVAL '30 days'
LEFT JOIN services s ON s.entrepreneur_id = e.id
  AND s.created_at >= NOW() - INTERVAL '30 days'
LEFT JOIN surveys sv ON sv.entrepreneur_id = e.id
  AND sv.responded_at >= NOW() - INTERVAL '30 days'
GROUP BY e.id, e.business_name;

-- Accès à la vue stats uniquement pour son propre entrepreneur
CREATE OR REPLACE VIEW my_stats AS
SELECT * FROM entrepreneur_stats
WHERE entrepreneur_id = auth_entrepreneur_id();
