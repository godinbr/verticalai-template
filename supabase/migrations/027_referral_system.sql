-- ============================================================
-- Migration 027 — Système de référencement avec commissions
-- ============================================================

-- Colonnes supplémentaires sur entrepreneurs
ALTER TABLE entrepreneurs
  ADD COLUMN IF NOT EXISTS referral_code              TEXT UNIQUE,
  ADD COLUMN IF NOT EXISTS referred_by                TEXT,          -- code utilisé à l'inscription
  ADD COLUMN IF NOT EXISTS stripe_connect_account_id  TEXT,          -- compte Stripe Connect du référent
  ADD COLUMN IF NOT EXISTS stripe_connect_onboarded   BOOLEAN DEFAULT FALSE;

-- Index sur referral_code pour lookup rapide
CREATE UNIQUE INDEX IF NOT EXISTS idx_entrepreneurs_referral_code ON entrepreneurs(referral_code);

-- ============================================================
-- TABLE referrals — relation référent ↔ filleul
-- ============================================================

CREATE TABLE referrals (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  referrer_id   UUID NOT NULL REFERENCES entrepreneurs(id) ON DELETE CASCADE,
  referred_id   UUID NOT NULL REFERENCES entrepreneurs(id) ON DELETE CASCADE,
  referral_code TEXT NOT NULL,
  status        TEXT NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending', 'active', 'expired')),
  created_at    TIMESTAMPTZ DEFAULT NOW(),
  -- Un filleul ne peut avoir qu'un seul référent
  UNIQUE (referred_id)
);

CREATE INDEX idx_referrals_referrer ON referrals(referrer_id);
CREATE INDEX idx_referrals_referred ON referrals(referred_id);
CREATE INDEX idx_referrals_code     ON referrals(referral_code);

-- ============================================================
-- TABLE commissions — mensuel par referral actif
-- ============================================================

CREATE TABLE commissions (
  id                 UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  referral_id        UUID NOT NULL REFERENCES referrals(id) ON DELETE CASCADE,
  referrer_id        UUID NOT NULL REFERENCES entrepreneurs(id) ON DELETE CASCADE,
  referred_id        UUID NOT NULL REFERENCES entrepreneurs(id) ON DELETE CASCADE,
  amount_cents       INTEGER NOT NULL CHECK (amount_cents > 0),
  commission_month   DATE NOT NULL,  -- toujours le 1er du mois (ex: 2026-06-01)
  status             TEXT NOT NULL DEFAULT 'pending'
                       CHECK (status IN ('pending', 'validated', 'paid')),
  stripe_transfer_id TEXT,
  notes              TEXT,          -- ex: "Remboursement filleul" si invalide manuellement
  validated_at       TIMESTAMPTZ,
  paid_at            TIMESTAMPTZ,
  created_at         TIMESTAMPTZ DEFAULT NOW(),
  -- Une seule commission par mois et par relation de référencement
  UNIQUE (referral_id, commission_month)
);

CREATE INDEX idx_commissions_referrer ON commissions(referrer_id);
CREATE INDEX idx_commissions_referred ON commissions(referred_id);
CREATE INDEX idx_commissions_status   ON commissions(status);
CREATE INDEX idx_commissions_month    ON commissions(commission_month);

-- ============================================================
-- TABLE referral_clicks — suivi des clics (analytics)
-- ============================================================

CREATE TABLE referral_clicks (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  referral_code TEXT NOT NULL,
  ip_hash       TEXT,              -- hash anonymisé de l'IP
  user_agent    TEXT,
  converted     BOOLEAN DEFAULT FALSE,
  created_at    TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_referral_clicks_code ON referral_clicks(referral_code);

-- ============================================================
-- RLS (Row Level Security)
-- ============================================================

ALTER TABLE referrals      ENABLE ROW LEVEL SECURITY;
ALTER TABLE commissions    ENABLE ROW LEVEL SECURITY;
ALTER TABLE referral_clicks ENABLE ROW LEVEL SECURITY;

-- Un entrepreneur voit ses propres referrals (en tant que référent ou filleul)
CREATE POLICY "referrals: accès propre"
  ON referrals FOR SELECT
  USING (
    referrer_id = auth_entrepreneur_id()
    OR referred_id = auth_entrepreneur_id()
  );

-- Un entrepreneur voit seulement ses commissions (en tant que référent)
CREATE POLICY "commissions: accès propre"
  ON commissions FOR SELECT
  USING (referrer_id = auth_entrepreneur_id());

-- Personne ne voit les clics via RLS (lecture via service role uniquement)
CREATE POLICY "referral_clicks: aucun accès direct"
  ON referral_clicks FOR ALL
  USING (false);

-- ============================================================
-- FONCTION — génération de code de référence unique
-- ============================================================

CREATE OR REPLACE FUNCTION generate_referral_code(p_entrepreneur_id UUID)
RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE
  v_business_name TEXT;
  v_base          TEXT;
  v_code          TEXT;
  v_suffix        TEXT;
  v_exists        BOOLEAN;
  v_attempt       INTEGER := 0;
BEGIN
  -- Base : 4 premières lettres du nom d'entreprise + 4 chiffres aléatoires
  SELECT business_name INTO v_business_name
  FROM entrepreneurs
  WHERE id = p_entrepreneur_id;

  v_base := UPPER(REGEXP_REPLACE(SUBSTRING(v_business_name, 1, 4), '[^A-Z0-9]', '', 'g'));
  IF LENGTH(v_base) < 2 THEN v_base := 'REF'; END IF;

  LOOP
    v_suffix := LPAD(FLOOR(RANDOM() * 9000 + 1000)::TEXT, 4, '0');
    v_code := v_base || v_suffix;

    SELECT EXISTS(SELECT 1 FROM entrepreneurs WHERE referral_code = v_code) INTO v_exists;
    EXIT WHEN NOT v_exists;

    v_attempt := v_attempt + 1;
    IF v_attempt > 20 THEN
      -- Fallback : UUID court
      v_code := UPPER(REPLACE(gen_random_uuid()::TEXT, '-', ''));
      v_code := SUBSTRING(v_code, 1, 8);
      EXIT;
    END IF;
  END LOOP;

  RETURN v_code;
END;
$$;

-- ============================================================
-- Attribution automatique du code à la création d'un entrepreneur
-- ============================================================

CREATE OR REPLACE FUNCTION assign_referral_code()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.referral_code IS NULL THEN
    NEW.referral_code := generate_referral_code(NEW.id);
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_assign_referral_code
  BEFORE INSERT ON entrepreneurs
  FOR EACH ROW EXECUTE FUNCTION assign_referral_code();

-- Attribution pour les entrepreneurs existants qui n'ont pas encore de code
UPDATE entrepreneurs
SET referral_code = generate_referral_code(id)
WHERE referral_code IS NULL;
