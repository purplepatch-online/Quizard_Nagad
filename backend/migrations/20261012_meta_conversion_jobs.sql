BEGIN;
ALTER TABLE ad_conversion_jobs DROP CONSTRAINT IF EXISTS ad_conversion_jobs_provider_check;
ALTER TABLE ad_conversion_jobs ADD CONSTRAINT ad_conversion_jobs_provider_check
  CHECK (provider IN ('tiktok', 'snap', 'reddit', 'meta'));
COMMIT;
