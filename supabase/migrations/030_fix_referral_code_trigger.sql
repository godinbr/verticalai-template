-- Migration 030 — Corriger generate_referral_code pour le contexte BEFORE INSERT
--
-- Problème : generate_referral_code(id) faisait un SELECT FROM entrepreneurs WHERE id = p_id
-- mais en contexte BEFORE INSERT la ligne n'existe pas encore → retournait NULL → crash.
--
-- Solution : passer le business_name directement en paramètre.

CREATE OR REPLACE FUNCTION generate_referral_code(p_business_name TEXT)
RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE
  v_base    TEXT;
  v_code    TEXT;
  v_suffix  TEXT;
  v_exists  BOOLEAN;
  v_attempt INTEGER := 0;
BEGIN
  -- Base : 4 premières lettres du nom d'entreprise (lettres/chiffres seulement)
  v_base := UPPER(REGEXP_REPLACE(COALESCE(SUBSTRING(p_business_name, 1, 4), ''), '[^A-Z0-9]', '', 'g'));
  IF LENGTH(COALESCE(v_base, '')) < 2 THEN v_base := 'REF'; END IF;

  LOOP
    v_suffix := LPAD(FLOOR(RANDOM() * 9000 + 1000)::TEXT, 4, '0');
    v_code   := v_base || v_suffix;

    SELECT EXISTS(
      SELECT 1 FROM public.entrepreneurs WHERE referral_code = v_code
    ) INTO v_exists;

    EXIT WHEN NOT v_exists;

    v_attempt := v_attempt + 1;
    IF v_attempt > 20 THEN
      v_code := UPPER(SUBSTRING(REPLACE(gen_random_uuid()::TEXT, '-', ''), 1, 8));
      EXIT;
    END IF;
  END LOOP;

  RETURN v_code;
END;
$$;

-- Mettre à jour le trigger pour passer NEW.business_name
CREATE OR REPLACE FUNCTION assign_referral_code()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.referral_code IS NULL THEN
    NEW.referral_code := generate_referral_code(NEW.business_name);
  END IF;
  RETURN NEW;
END;
$$;

-- Regénérer les codes manquants (entrepreneurs existants sans code)
UPDATE public.entrepreneurs
SET referral_code = generate_referral_code(business_name)
WHERE referral_code IS NULL;
