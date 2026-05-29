-- Migration 031 — Rendre handle_new_user non-bloquant
-- Si le trigger échoue pour n'importe quelle raison (contrainte, trigger imbriqué, etc.)
-- le signUp Auth ne doit JAMAIS être bloqué. L'entrepreneur est créé/corrigé par l'API.

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
  v_entrepreneur_id UUID;
BEGIN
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
EXCEPTION
  WHEN OTHERS THEN
    -- Ne jamais bloquer la création du compte Auth
    -- L'entrepreneur sera créé/corrigé par l'API après le signUp
    RAISE WARNING 'handle_new_user error (non-fatal): %', SQLERRM;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = '';
