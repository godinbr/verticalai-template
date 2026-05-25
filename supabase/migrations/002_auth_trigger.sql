-- ============================================================
-- Migration 002 — Trigger : création automatique entrepreneur
--                            et entrepreneur_user au sign-up
-- ============================================================

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
  v_entrepreneur_id UUID;
BEGIN
  -- Utiliser gen_random_uuid() (built-in) plutôt que uuid_generate_v4()
  -- car SET search_path = '' empêche de trouver les fonctions du schema public
  v_entrepreneur_id := gen_random_uuid();

  INSERT INTO public.entrepreneurs (id, business_name, email)
  VALUES (
    v_entrepreneur_id,
    COALESCE(NEW.raw_user_meta_data->>'business_name', 'Mon entreprise'),
    NEW.email
  );

  INSERT INTO public.entrepreneur_users (
    id, entrepreneur_id, auth_user_id, role, first_name, last_name, email
  ) VALUES (
    gen_random_uuid(),
    v_entrepreneur_id,
    NEW.id,
    'owner',
    COALESCE(NEW.raw_user_meta_data->>'first_name', ''),
    COALESCE(NEW.raw_user_meta_data->>'last_name', ''),
    NEW.email
  );

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = '';

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
