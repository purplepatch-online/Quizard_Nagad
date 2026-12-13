ALTER TABLE cms_rules
  ADD COLUMN IF NOT EXISTS round_xp integer NOT NULL DEFAULT 10;

DO $$ BEGIN
  ALTER TABLE cms_rules
    ADD CONSTRAINT cms_rules_round_xp_nonnegative CHECK (round_xp >= 0);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
