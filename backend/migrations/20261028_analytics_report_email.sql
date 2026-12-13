CREATE TABLE IF NOT EXISTS analytics_report_email_settings (
 id integer PRIMARY KEY CHECK (id=1), recipients jsonb NOT NULL CHECK(jsonb_typeof(recipients)='array'),
 enabled boolean NOT NULL DEFAULT true,
 start_on date NOT NULL DEFAULT ((now() at time zone 'Asia/Dhaka')::date+1),
 updated_at timestamp without time zone NOT NULL DEFAULT (now() at time zone 'Asia/Dhaka')
);
INSERT INTO analytics_report_email_settings(id,recipients) VALUES (1,
 '["ayon@digitalforgood.net","tangina@digitalforgood.net","zakir@digitalforgood.net","mafijul@digitalforgood.net","azmain@digitalforgood.net"]') ON CONFLICT(id) DO NOTHING;
CREATE TABLE IF NOT EXISTS analytics_report_email_deliveries (
 id bigserial PRIMARY KEY, delivery_key text NOT NULL UNIQUE,
 report_type text NOT NULL CHECK(report_type IN ('campaign','revenue')),
 from_date date NOT NULL, to_date date NOT NULL, recipients jsonb NOT NULL,
 status text NOT NULL CHECK(status IN ('generating','sending','sent','failed','unknown')),
 message_id text, error text,
 created_at timestamp without time zone NOT NULL DEFAULT (now() at time zone 'Asia/Dhaka'),
 updated_at timestamp without time zone NOT NULL DEFAULT (now() at time zone 'Asia/Dhaka')
);
