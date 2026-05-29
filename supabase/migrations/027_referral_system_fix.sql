-- ============================================================
-- Migration 027 FIX — Idempotente (si 027 a déjà été partiellement exécutée)
-- ============================================================

-- Colonnes supplémentaires sur entrepreneurs (IF NOT EXISTS = safe)
ALTER TABLE entrepreneurs
  ADD COLUMN IF NOT EXISTS referral_code              TEXT UNIQUE,
  ADD COLUMN IF NOT EXISTS referred_by                TEXT,
  ADD COLUMN IF NOT EXISTS stripe_connect_account_id  TEXT,
  ADD COLUMN IF NOT EXISTS stripe_connect_onboarded   BOOLEAN DEFAULT FALSE;

CREATE UNIQUE INDEX IF NOT EXISTS idx_entrepreneurs_referral_code ON entrepreneurs(referral_code);

-- ============================================================
-- TABLE referrals
-- ============================================================

CREATE TABLE IF NOT EXISTS referrals (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  referrer_id   UUID NOT NULL REFERENCES entrepreneurs(id) ON DELETE CASCADE,
  referred_id   UUID NOT NULL REFERENCES entrepreneurs(id) ON DELETE CASCADE,
  referral_code TEXT NOT NULL,
  status        TEXT NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending', 'active', 'expired')),
  created_at    TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (referred_id)
);

CREATE INDEX IF NOT EXISTS idx_referrals_referrer ON referrals(referrer_id);
CREATE INDEX IF NOT EXISTS idx_referrals_referred ON referrals(referred_id);
CREATE INDEX IF NOT EXISTS idx_referrals_code     ON referrals(referral_code);

-- ============================================================
-- TABLE commissions
-- ============================================================

CREATE TABLE IF NOT EXISTS commissions (
  id                 UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  referral_id        UUID NOT NULL REFERENCES referrals(id) ON DELETE CASCADE,
  referrer_id        UUID NOT NULL REFERENCES entrepreneurs(id) ON DELETE CASCADE,
  referred_id        UUID NOT NULL REFERENCES entrepreneurs(id) ON DELETE CASCADE,
  amount_cents       INTEGER NOT NULL CHECK (amount_cents > 0),
  commission_month   DATE NOT NULL,
  status             TEXT NOT NULL DEFAULT 'pending'
                       CHECK (status IN ('pending', 'validated', 'paid')),
  stripe_transfer_id TEXT,
  notes              TEXT,
  validated_at       TIMESTAMPTZ,
  paid_at            TIMESTAMPTZ,
  created_at         TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (referral_id, commission_month)
);

CREATE INDEX IF NOT EXISTS idx_commissions_referrer ON commissions(referrer_id);
CREATE INDEX IF NOT EXISTS idx_commissions_referred ON commissions(referred_id);
CREATE INDEX IF NOT EXISTS idx_commissions_status   ON commissions(status);
CREATE INDEX IF NOT EXISTS idx_commissions_month    ON commissions(commission_month);

-- ============================================================
-- TABLE referral_clicks
-- ============================================================

CREATE TABLE IF NOT EXISTS referral_clicks (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  referral_code TEXT NOT NULL,
  ip_hash       TEXT,
  user_agent    TEXT,
  converted     BOOLEAN DEFAULT FALSE,
  created_at    TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_referral_clicks_code ON referral_clicks(referral_code);

-- ============================================================
-- RLS
-- ============================================================

ALTER TABLE referrals       ENABLE ROW LEVEL SECURITY;
ALTER TABLE commissions     ENABLE ROW LEVEL SECURITY;
ALTER TABLE referral_clicks ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'referrals' AND policyname = 'referrals: accès propre'
  ) THEN
    CREATE POLICY "referrals: accès propre"
      ON referrals FOR SELECT
      USING (referrer_id = auth_entrepreneur_id() OR referred_id = auth_entrepreneur_id());
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'commissions' AND policyname = 'commissions: accès propre'
  ) THEN
    CREATE POLICY "commissions: accès propre"
      ON commissions FOR SELECT
      USING (referrer_id = auth_entrepreneur_id());
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'referral_clicks' AND policyname = 'referral_clicks: aucun accès direct'
  ) THEN
    CREATE POLICY "referral_clicks: aucun accès direct"
      ON referral_clicks FOR ALL
      USING (false);
  END IF;
END $$;

-- ============================================================
-- FONCTION & TRIGGER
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
      v_code := UPPER(SUBSTRING(REPLACE(gen_random_uuid()::TEXT, '-', ''), 1, 8));
      EXIT;
    END IF;
  END LOOP;

  RETURN v_code;
END;
$$;

CREATE OR REPLACE FUNCTION assign_referral_code()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.referral_code IS NULL THEN
    NEW.referral_code := generate_referral_code(NEW.id);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_assign_referral_code ON entrepreneurs;
CREATE TRIGGER trg_assign_referral_code
  BEFORE INSERT ON entrepreneurs
  FOR EACH ROW EXECUTE FUNCTION assign_referral_code();

-- Générer les codes manquants pour les entrepreneurs existants
UPDATE entrepreneurs
SET referral_code = generate_referral_code(id)
WHERE referral_code IS NULL;
