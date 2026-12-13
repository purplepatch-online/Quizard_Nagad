ALTER TABLE campaign_campaign ADD COLUMN IF NOT EXISTS url_mode text NOT NULL DEFAULT 'design';
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='campaign_url_mode_check' AND conrelid='campaign_campaign'::regclass) THEN
  ALTER TABLE campaign_campaign ADD CONSTRAINT campaign_url_mode_check CHECK(url_mode IN ('design','subscription-service'));
 END IF;
END $$;
