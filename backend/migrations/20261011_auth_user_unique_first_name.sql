-- Ensure auth_user.first_name is unique across the entire user base
CREATE UNIQUE INDEX CONCURRENTLY IF NOT EXISTS auth_user_first_name_key ON auth_user (first_name);

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'auth_user_first_name_key'
    ) THEN
        ALTER TABLE auth_user ADD CONSTRAINT auth_user_first_name_key UNIQUE USING INDEX auth_user_first_name_key;
    END IF;
END $$;
