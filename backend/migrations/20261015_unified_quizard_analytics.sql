ALTER TABLE cms_rules ADD COLUMN IF NOT EXISTS prize_policy jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE cms_rules ADD COLUMN IF NOT EXISTS current_rule_version_id bigint;
CREATE TABLE IF NOT EXISTS cms_rule_versions (
 id bigserial PRIMARY KEY,event_id bigint NOT NULL,portal_id int NOT NULL DEFAULT 15 CHECK(portal_id=15),version int NOT NULL,
 snapshot jsonb NOT NULL,prize_policy jsonb NOT NULL DEFAULT '{}',state text NOT NULL CHECK(state IN ('draft','published','superseded')),
 effective_from timestamp NOT NULL,effective_to timestamp,created_by int,published_by int,
 created_at timestamp NOT NULL DEFAULT (now() at time zone 'Asia/Dhaka'),published_at timestamp,
 UNIQUE(event_id,version),CHECK(effective_to IS NULL OR effective_to>effective_from)
);
CREATE INDEX IF NOT EXISTS cms_rule_versions_effective ON cms_rule_versions(event_id,effective_from DESC) WHERE state IN ('published','superseded');
CREATE TABLE IF NOT EXISTS analytics_payment_facts (
 id bigserial PRIMARY KEY,provider text NOT NULL,provider_key text NOT NULL UNIQUE,provider_payment_id text,provider_transaction_id text,
 user_id bigint,portal_id int NOT NULL DEFAULT 15 CHECK(portal_id=15),event_id bigint,subscription_id bigint,service_type text,
 campaign_id bigint,vendor_id bigint,rule_version_id bigint,kind text NOT NULL DEFAULT 'unknown',status text NOT NULL,
 amount_minor numeric(20,0),currency char(3) NOT NULL DEFAULT 'BDT',paid_at timestamp NOT NULL,
 source text NOT NULL,source_record text NOT NULL,verified boolean NOT NULL DEFAULT false,amount_source text,
 original_payment_key text,quality text NOT NULL DEFAULT 'complete',
 recorded_at timestamp NOT NULL DEFAULT (now() at time zone 'Asia/Dhaka'),UNIQUE(source,source_record),CHECK(amount_minor IS NULL OR amount_minor>=0)
);
CREATE INDEX IF NOT EXISTS analytics_payment_period ON analytics_payment_facts(portal_id,paid_at,event_id);
CREATE INDEX IF NOT EXISTS analytics_payment_users ON analytics_payment_facts(user_id,paid_at) WHERE status='succeeded';
CREATE TABLE IF NOT EXISTS analytics_subscription_state_events (
 id bigserial PRIMARY KEY,source_key text NOT NULL UNIQUE,subscription_id bigint,user_id bigint,event_id bigint,portal_id int NOT NULL DEFAULT 15 CHECK(portal_id=15),
 service_type text,status text NOT NULL,effective_at timestamp NOT NULL,source text NOT NULL,
 recorded_at timestamp NOT NULL DEFAULT (now() at time zone 'Asia/Dhaka')
);
CREATE INDEX IF NOT EXISTS analytics_subscription_state_period ON analytics_subscription_state_events(effective_at,portal_id,user_id);
CREATE TABLE IF NOT EXISTS analytics_source_watermarks (
 source text PRIMARY KEY,status text NOT NULL DEFAULT 'pending',last_success_at timestamp,first_date date,last_date date,
 processed_records bigint NOT NULL DEFAULT 0,message text,updated_at timestamp NOT NULL DEFAULT (now() at time zone 'Asia/Dhaka')
);
CREATE TABLE IF NOT EXISTS analytics_job_runs (
 id bigserial PRIMARY KEY,job text NOT NULL,state text NOT NULL,started_at timestamp NOT NULL DEFAULT (now() at time zone 'Asia/Dhaka'),
 finished_at timestamp,records bigint NOT NULL DEFAULT 0,error text
);
CREATE TABLE IF NOT EXISTS analytics_saved_reports (
 id bigserial PRIMARY KEY,user_id bigint NOT NULL,title text NOT NULL,report text NOT NULL,filters jsonb NOT NULL,
 created_at timestamp NOT NULL DEFAULT (now() at time zone 'Asia/Dhaka')
);
CREATE TABLE IF NOT EXISTS analytics_export_jobs (
 id uuid PRIMARY KEY,user_id bigint NOT NULL,report text NOT NULL,filters jsonb NOT NULL,format text NOT NULL CHECK(format IN ('csv','xlsx','pdf')),
 state text NOT NULL DEFAULT 'queued',filename text,mime text,error text,bytes bigint,rows bigint,
 created_at timestamp NOT NULL DEFAULT (now() at time zone 'Asia/Dhaka'),finished_at timestamp,
 expires_at timestamp NOT NULL DEFAULT ((now() at time zone 'Asia/Dhaka')+interval '1 day'),cancelled boolean NOT NULL DEFAULT false
);
CREATE TABLE IF NOT EXISTS analytics_rule_audit (
 id bigserial PRIMARY KEY,event_id bigint NOT NULL,version_id bigint,actor_id bigint,action text NOT NULL,details jsonb NOT NULL DEFAULT '{}',
 created_at timestamp NOT NULL DEFAULT (now() at time zone 'Asia/Dhaka')
);
CREATE TABLE IF NOT EXISTS quiz_settlement_runs (
 id bigserial PRIMARY KEY,event_id bigint NOT NULL,portal_id int NOT NULL DEFAULT 15,period text NOT NULL,period_start date NOT NULL,period_end date NOT NULL,
 rule_version_id bigint,policy jsonb NOT NULL,algorithm text NOT NULL,created_at timestamp NOT NULL DEFAULT (now() at time zone 'Asia/Dhaka'),
 UNIQUE(event_id,portal_id,period,period_start,period_end)
);
CREATE TABLE IF NOT EXISTS quiz_winner_awards (
 id bigserial PRIMARY KEY,settlement_id bigint NOT NULL REFERENCES quiz_settlement_runs(id),winner_type text NOT NULL,winner_id bigint NOT NULL,
 event_id bigint NOT NULL,portal_id int NOT NULL DEFAULT 15,rank int NOT NULL,amount_minor numeric(20,0),currency char(3) NOT NULL DEFAULT 'BDT',
 reward_kind text NOT NULL DEFAULT 'cash',description text,created_at timestamp NOT NULL DEFAULT (now() at time zone 'Asia/Dhaka'),UNIQUE(winner_type,winner_id)
);
CREATE TABLE IF NOT EXISTS analytics_test_accounts(user_id bigint PRIMARY KEY,reason text NOT NULL,tagged_by bigint,created_at timestamp NOT NULL DEFAULT (now() at time zone 'Asia/Dhaka'));
CREATE INDEX IF NOT EXISTS analytics_play_period ON quizapp_quizplaysummery(portal_id,date,event_id,user_id) WHERE is_valid=true;
CREATE INDEX IF NOT EXISTS analytics_rating_person ON quizard_participant_rating_history(user_id,portal_id,event_id,created_at DESC,id DESC);
CREATE INDEX IF NOT EXISTS analytics_xp_person ON quizapp_xp_ledger(user_id,portal_id,created_at DESC,id DESC);
