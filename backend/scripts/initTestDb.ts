import { migratePasskey } from './migratePasskey'
import { migrateCampaignServiceUrls } from './migrateCampaignServiceUrls'
import { migrateReportEmails } from './migrateReportEmails'
import { migrateContentReads } from './migrateContentReads'
import sql, { isProductionDatabaseUrl } from '../src/db'
import { migrateAnalytics } from './migrateAnalytics'
import { migrateWinnerPrizes } from './migrateWinnerPrizes'

export async function initDatabaseSchema() {
  const configuredUrl = process.env.DATABASE_URL
  if (configuredUrl && isProductionDatabaseUrl(configuredUrl)) {
    throw new Error(
      '🚨 FATAL PRODUCTION SAFETY ERROR: scripts/initTestDb.ts cannot be executed against production database (103.174.50.155)!'
    )
  }

  // Strict safety check: Never run schema init or seeds against production database server
  const [{ current_db, server_addr }] = await sql`
    SELECT current_database() as current_db, inet_server_addr()::text as server_addr
  `
  if (server_addr === '103.174.50.155') {
    throw new Error(
      `🚨 FATAL PRODUCTION SAFETY ERROR: scripts/initTestDb.ts cannot be executed against production server (${server_addr})! ` +
      'This script is strictly intended for local sandbox and CI test environments.'
    )
  }

  await migrateReportEmails(sql)
  console.log('[initTestDb] Ensuring database schema and base tables exist...')

  await sql.unsafe(`
    CREATE TABLE IF NOT EXISTS webhook_webhook (
      id BIGSERIAL PRIMARY KEY, "subscriptionRequestId" text, "subscriptionId" bigint,
      "paymentStatus" text, "dueDate" date, payer text
    );
    ALTER TABLE webhook_webhook ADD COLUMN IF NOT EXISTS "paymentId" bigint;
    ALTER TABLE webhook_webhook ADD COLUMN IF NOT EXISTS "trxId" text;
    ALTER TABLE webhook_webhook ADD COLUMN IF NOT EXISTS amount numeric;
    ALTER TABLE webhook_webhook ADD COLUMN IF NOT EXISTS "firstPayment" boolean;
    ALTER TABLE webhook_webhook ADD COLUMN IF NOT EXISTS "timeStamp" timestamp;
    CREATE TABLE IF NOT EXISTS subscription_webhook_events (
      id BIGSERIAL PRIMARY KEY, "SubscriptionRequestId" text, "SubscriptionId" bigint,
      "PaymentStatus" text, "DueDate" date, "ReceivedAt" timestamp,
      "PayloadJson" jsonb, "SubscriptionStatus" text
    );
    ALTER TABLE subscription_webhook_events ADD COLUMN IF NOT EXISTS "ReceivedAt" timestamp;
    ALTER TABLE subscription_webhook_events ADD COLUMN IF NOT EXISTS "PayloadJson" jsonb;
    ALTER TABLE subscription_webhook_events ADD COLUMN IF NOT EXISTS "SubscriptionStatus" text;
    ALTER TABLE subscription_webhook_events ADD COLUMN IF NOT EXISTS "EventKey" text;
    ALTER TABLE subscription_webhook_events ADD COLUMN IF NOT EXISTS "ProcessedAt" timestamp;
    ALTER TABLE subscription_webhook_events ADD COLUMN IF NOT EXISTS "PaymentId" bigint;
    ALTER TABLE subscription_webhook_events ADD COLUMN IF NOT EXISTS "TransactionId" text;
    ALTER TABLE subscription_webhook_events ADD COLUMN IF NOT EXISTS "NextPaymentDate" timestamp;
    CREATE UNIQUE INDEX IF NOT EXISTS sandbox_webhook_event_key ON subscription_webhook_events ("EventKey");

    CREATE TABLE IF NOT EXISTS report_activitylog (
      id BIGSERIAL PRIMARY KEY,
      msisdn integer,
      date date,
      source_url text,
      page_name text,
      cid text,
      useragent text,
      count integer,
      ip text,
      company integer,
      created_at timestamp
    );
    CREATE INDEX IF NOT EXISTS idx_report_act_date_comp ON report_activitylog (date, page_name);

    CREATE TABLE IF NOT EXISTS campaign_adnetwork (
      id BIGSERIAL PRIMARY KEY,
      name TEXT
    );

    CREATE TABLE IF NOT EXISTS campaign_campaign (
      id BIGSERIAL PRIMARY KEY,
      name TEXT,
      service INT DEFAULT 15,
      company_id BIGINT DEFAULT 15,
      status TEXT DEFAULT 'active',
      vendor_id BIGINT,
      campaign_type TEXT DEFAULT 'cpa'
    );
    ALTER TABLE campaign_campaign ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'active';
    ALTER TABLE campaign_campaign ADD COLUMN IF NOT EXISTS company_id BIGINT DEFAULT 15;
    ALTER TABLE campaign_campaign ADD COLUMN IF NOT EXISTS service INT DEFAULT 15;
    ALTER TABLE campaign_campaign ADD COLUMN IF NOT EXISTS vendor_id BIGINT;
    ALTER TABLE campaign_campaign ADD COLUMN IF NOT EXISTS campaign_type TEXT DEFAULT 'cpa';
    ALTER TABLE campaign_campaign ADD COLUMN IF NOT EXISTS lookback_days INT DEFAULT 30;

    CREATE TABLE IF NOT EXISTS campaign_visits (
      id UUID PRIMARY KEY,
      session_id UUID,
      campaign_id BIGINT,
      user_id BIGINT,
      is_registration BOOLEAN DEFAULT false,
      created_at TIMESTAMP WITHOUT TIME ZONE DEFAULT (now() at time zone 'Asia/Dhaka'),
      login_at TIMESTAMP WITHOUT TIME ZONE,
      event_id INT
    );
    ALTER TABLE campaign_visits ADD COLUMN IF NOT EXISTS user_id BIGINT;

    CREATE TABLE IF NOT EXISTS auth_user (
      id SERIAL PRIMARY KEY,
      password VARCHAR(128) NOT NULL DEFAULT '',
      last_login TIMESTAMP WITHOUT TIME ZONE,
      is_superuser BOOLEAN NOT NULL DEFAULT FALSE,
      username VARCHAR(150) NOT NULL UNIQUE,
      first_name VARCHAR(150) NOT NULL DEFAULT '',
      last_name VARCHAR(150) NOT NULL DEFAULT '',
      email VARCHAR(254) NOT NULL DEFAULT '',
      is_staff BOOLEAN NOT NULL DEFAULT FALSE,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      date_joined TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT (now() at time zone 'Asia/Dhaka'),
      rating INTEGER DEFAULT 20,
      rating_band VARCHAR(50) DEFAULT 'Thinker',
      hightest INTEGER DEFAULT 20,
      passkey VARCHAR(255)
    );
    ALTER TABLE auth_user ADD COLUMN IF NOT EXISTS passkey VARCHAR(255);

    CREATE TABLE IF NOT EXISTS authtoken_token (
      key VARCHAR(40) PRIMARY KEY,
      created TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT (now() at time zone 'Asia/Dhaka'),
      user_id INTEGER NOT NULL REFERENCES auth_user(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS quizapp_participantdetail (
      id BIGSERIAL PRIMARY KEY,
      name VARCHAR(255),
      avatar_id INTEGER DEFAULT 1,
      avatar_img VARCHAR(255),
      user_id INTEGER REFERENCES auth_user(id) ON DELETE CASCADE,
      created_at TIMESTAMP WITHOUT TIME ZONE DEFAULT (now() at time zone 'Asia/Dhaka'),
      updated_at TIMESTAMP WITHOUT TIME ZONE DEFAULT (now() at time zone 'Asia/Dhaka'),
      redeemed_code VARCHAR(255),
      code VARCHAR(255),
      company_id BIGINT DEFAULT 15,
      r_token TEXT,
      point INTEGER DEFAULT 0,
      otp VARCHAR(255),
      is_verified BOOLEAN DEFAULT FALSE,
      promo VARCHAR(255),
      name_is_custom BOOLEAN DEFAULT FALSE,
      rating INTEGER DEFAULT 20,
      rating_band VARCHAR(50) DEFAULT 'Thinker',
      hightest INTEGER DEFAULT 20,
      passkey VARCHAR(255)
    );
    ALTER TABLE quizapp_participantdetail ADD COLUMN IF NOT EXISTS passkey VARCHAR(255);

    CREATE TABLE IF NOT EXISTS cms_rules (
      id BIGSERIAL PRIMARY KEY,
      event_type VARCHAR(100),
      events VARCHAR(255),
      round INTEGER DEFAULT 1,
      question_set VARCHAR(100) DEFAULT '60',
      passing_score INTEGER DEFAULT 0,
      allocated_time INTEGER DEFAULT 180,
      banner_url TEXT,
      status VARCHAR(50) DEFAULT 'active',
      created_at TIMESTAMP WITHOUT TIME ZONE DEFAULT (now() at time zone 'Asia/Dhaka'),
      updated_at TIMESTAMP WITHOUT TIME ZONE DEFAULT (now() at time zone 'Asia/Dhaka'),
      user_id INTEGER,
      company_id BIGINT DEFAULT 15,
      category JSONB,
      weightage JSONB,
      is_event BOOLEAN DEFAULT TRUE,
      colorPalette VARCHAR(100),
      edate DATE,
      language VARCHAR(50) DEFAULT 'bn',
      "leaderboardDuration" VARCHAR(50) DEFAULT 'Daily',
      logo VARCHAR(255),
      prize1 TEXT,
      prize2 TEXT,
      prize3 TEXT,
      sdate DATE,
      "termsConditions" TEXT,
      theme TEXT,
      type VARCHAR(100),
      winningPrize BOOLEAN DEFAULT TRUE,
      subscription_price NUMERIC DEFAULT 0,
      subscription_currency VARCHAR(10) DEFAULT 'BDT',
      subscription_frequency VARCHAR(50) DEFAULT 'Daily',
      subscription_service_type VARCHAR(100),
      round_xp INTEGER DEFAULT 10
    );

    DO $$ BEGIN
      IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'cms_rules' AND column_name = 'leaderboardduration')
         AND NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'cms_rules' AND column_name = 'leaderboardDuration') THEN
        ALTER TABLE cms_rules RENAME COLUMN leaderboardduration TO "leaderboardDuration";
      ELSIF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'cms_rules' AND column_name = 'leaderboardDuration') THEN
        ALTER TABLE cms_rules ADD COLUMN "leaderboardDuration" VARCHAR(50) DEFAULT 'Daily';
      END IF;

      IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'cms_rules' AND column_name = 'termsconditions')
         AND NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'cms_rules' AND column_name = 'termsConditions') THEN
        ALTER TABLE cms_rules RENAME COLUMN termsconditions TO "termsConditions";
      ELSIF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'cms_rules' AND column_name = 'termsConditions') THEN
        ALTER TABLE cms_rules ADD COLUMN "termsConditions" TEXT;
      END IF;
    END $$;

    CREATE TABLE IF NOT EXISTS subscription_subscriptions (
      id BIGSERIAL PRIMARY KEY,
      "SubscriptionID" INTEGER,
      "createdAt" TIMESTAMP WITHOUT TIME ZONE,
      "modifiedAt" TIMESTAMP WITHOUT TIME ZONE,
      "subscriptionRequestId" VARCHAR(255),
      "requesterId" INTEGER,
      "serviceId" INTEGER,
      "paymentType" VARCHAR(100),
      "subscriptionType" VARCHAR(100),
      "amountQueryUrl" VARCHAR(255),
      amount DOUBLE PRECISION DEFAULT 0,
      "firstPaymentAmount" VARCHAR(50),
      "maxCapRequired" BOOLEAN DEFAULT FALSE,
      "maxCapAmount" VARCHAR(50),
      frequency VARCHAR(50),
      "startDate" DATE,
      "expiryDate" DATE,
      "merchantId" INTEGER,
      "payerType" VARCHAR(50),
      payer VARCHAR(100),
      currency VARCHAR(10) DEFAULT 'BDT',
      "nextPaymentDate" DATE,
      status VARCHAR(100),
      "subscriptionReference" VARCHAR(255),
      "extraParams" JSONB,
      "cancelledBy" VARCHAR(100),
      "cancelledTime" TIMESTAMP WITHOUT TIME ZONE,
      enabled BOOLEAN DEFAULT TRUE,
      active BOOLEAN DEFAULT TRUE,
      expired BOOLEAN DEFAULT FALSE,
      rrule VARCHAR(255),
      verified BOOLEAN DEFAULT TRUE,
      created_at TIMESTAMP WITHOUT TIME ZONE DEFAULT (now() at time zone 'Asia/Dhaka'),
      updated_at TIMESTAMP WITHOUT TIME ZONE DEFAULT (now() at time zone 'Asia/Dhaka'),
      user_id INTEGER,
      company_id BIGINT DEFAULT 15,
      campaign_id BIGINT,
      "isPassback" BOOLEAN DEFAULT FALSE,
      last_payment DATE,
      next_payment DATE,
      click_id VARCHAR(255),
      "paymentId" INTEGER,
      "paymentStatus" VARCHAR(100),
      source VARCHAR(100),
      "firstPaymentVerify" BOOLEAN DEFAULT FALSE,
      "serviceType" VARCHAR(100),
      request_data JSONB,
      campaign_attribution JSONB
    );

    CREATE TABLE IF NOT EXISTS quizard_content_categories (
      slug TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      title_en TEXT NOT NULL,
      description TEXT NOT NULL,
      theme_key TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    INSERT INTO quizard_content_categories (slug, title, title_en, description, theme_key, sort_order)
    VALUES
      ('nature_travel', 'প্রকৃতি, ভ্রমণ ও দর্শনীয় স্থান', 'Nature, Travel & Natural Wonders', 'প্রকৃতি, পরিবেশ, ভ্রমণ ও দর্শনীয় স্থান', 'nature', 1),
      ('science_tech', 'বিজ্ঞান ও প্রযুক্তি', 'Science & Technology', 'বিজ্ঞান, প্রযুক্তি, গবেষণা ও উদ্ভাবন', 'science', 2),
      ('mystery_exploration', 'রহস্য ও অনুসন্ধান', 'Mystery & Exploration', 'রহস্য, অনুসন্ধান ও আবিষ্কার', 'mystery', 3),
      ('economy_business', 'অর্থনীতি ও ব্যবসা', 'Economy & Business', 'অর্থনীতি, ব্যবসা, বাজার ও বাণিজ্য', 'economy', 4),
      ('earth_geography', 'পৃথিবী ও ভূগোল', 'Earth & Geography', 'পৃথিবী, ভূগোল, জলবায়ু ও মহাসাগর', 'earth', 5),
      ('health_medicine', 'স্বাস্থ্য ও চিকিৎসাবিজ্ঞান', 'Health & Medical Science', 'স্বাস্থ্য, চিকিৎসা ও চিকিৎসাবিজ্ঞান', 'health', 6),
      ('bangladesh_current', 'বাংলাদেশের সাম্প্রতিক পরিস্থিতি', 'Bangladesh Current Affairs', 'বাংলাদেশের সাম্প্রতিক ঘটনা ও জাতীয় প্রসঙ্গ', 'bangladesh', 7),
      ('international_world', 'আন্তর্জাতিক আলোচিত বিষয়', 'International & World News', 'আন্তর্জাতিক সংবাদ, ভূরাজনীতি ও কূটনীতি', 'world', 8),
      ('history_heritage', 'ইতিহাস ও ঐতিহ্য', 'History & Heritage', 'বাংলাদেশ ও বিশ্বের ইতিহাস, ঐতিহ্য ও সংস্কৃতি', 'history', 9),
      ('canaan_to_gaza', 'কানআন থেকে গাজা', 'Canaan to Gaza', 'ফিলিস্তিনের আদি-অন্ত ও মুক্তিসংগ্রাম: ইতিহাস, ভূখণ্ড ও সংস্কৃতি', 'palestine', 10),
      ('uncategorized', 'বিষয় নির্ধারিত নয়', 'Uncategorized', 'এখনও কোনো বিষয় নির্বাচন করা হয়নি', 'neutral', 99)
    ON CONFLICT (slug) DO NOTHING;

    CREATE TABLE IF NOT EXISTS quizard_content_items (
      id BIGSERIAL PRIMARY KEY,
      slug TEXT UNIQUE NOT NULL,
      title TEXT NOT NULL,
      nothi_markdown TEXT,
      image_title TEXT,
      image_source_url TEXT,
      image_local_path TEXT,
      image_caption TEXT,
      status TEXT DEFAULT 'draft',
      published_at TIMESTAMP WITHOUT TIME ZONE,
      created_at TIMESTAMP WITHOUT TIME ZONE DEFAULT (now() at time zone 'Asia/Dhaka'),
      updated_at TIMESTAMP WITHOUT TIME ZONE DEFAULT (now() at time zone 'Asia/Dhaka'),
      category_slug TEXT,
      scheduled_at TIMESTAMP WITHOUT TIME ZONE,
      click_count BIGINT DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS quizard_content_quizzes (
      id BIGSERIAL PRIMARY KEY,
      content_item_id BIGINT NOT NULL REFERENCES quizard_content_items(id) ON DELETE CASCADE,
      position INTEGER NOT NULL,
      question TEXT NOT NULL,
      options JSONB NOT NULL DEFAULT '{}'::jsonb,
      correct_answer TEXT NOT NULL,
      explanation TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT (now() at time zone 'Asia/Dhaka'),
      updated_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT (now() at time zone 'Asia/Dhaka'),
      UNIQUE (content_item_id, position)
    );

    CREATE TABLE IF NOT EXISTS quizard_content_topics (
      id BIGSERIAL PRIMARY KEY,
      category_slug TEXT NOT NULL REFERENCES quizard_content_categories(slug) ON UPDATE CASCADE ON DELETE RESTRICT,
      series_name TEXT NOT NULL DEFAULT '',
      topic_number INTEGER NOT NULL CHECK (topic_number > 0),
      title TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'unwritten' CHECK (status in ('unwritten', 'written')),
      written_at TIMESTAMP WITHOUT TIME ZONE,
      created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT (now() at time zone 'Asia/Dhaka'),
      updated_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT (now() at time zone 'Asia/Dhaka'),
      UNIQUE (category_slug, topic_number),
      CHECK ((status = 'unwritten' and written_at is null) or (status = 'written' and written_at is not null))
    );

    CREATE TABLE IF NOT EXISTS quizard_content_metrics_daily (
      id BIGSERIAL PRIMARY KEY,
      content_item_id BIGINT NOT NULL REFERENCES quizard_content_items(id) ON DELETE CASCADE,
      report_date DATE NOT NULL,
      click_count INTEGER NOT NULL DEFAULT 0,
      unique_visitors INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMP WITHOUT TIME ZONE DEFAULT (now() at time zone 'Asia/Dhaka'),
      updated_at TIMESTAMP WITHOUT TIME ZONE DEFAULT (now() at time zone 'Asia/Dhaka'),
      CONSTRAINT uq_content_daily_report UNIQUE (content_item_id, report_date)
    );

    CREATE TABLE IF NOT EXISTS quizard_participant_rating_history (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL,
      portal_id INTEGER NOT NULL DEFAULT 15,
      event_id INTEGER NOT NULL,
      round_score INTEGER NOT NULL,
      rating_before INTEGER NOT NULL,
      rating_delta INTEGER NOT NULL,
      rating_after INTEGER NOT NULL,
      rating_band INTEGER NOT NULL,
      created_at TIMESTAMP WITHOUT TIME ZONE DEFAULT (now() at time zone 'Asia/Dhaka'),
      source_summary_id BIGINT
    );

    CREATE TABLE IF NOT EXISTS quizapp_user_streak (
      id BIGSERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL,
      msisdn VARCHAR(100) NOT NULL,
      portal_id BIGINT NOT NULL DEFAULT 15,
      current_streak INTEGER DEFAULT 0,
      longest_streak INTEGER DEFAULT 0,
      last_played_date DATE,
      total_xp INTEGER DEFAULT 0,
      created_at TIMESTAMP WITHOUT TIME ZONE DEFAULT (now() at time zone 'Asia/Dhaka'),
      updated_at TIMESTAMP WITHOUT TIME ZONE DEFAULT (now() at time zone 'Asia/Dhaka'),
      CONSTRAINT uq_user_streak UNIQUE (msisdn, portal_id)
    );

    CREATE TABLE IF NOT EXISTS quizapp_user_streak_repair (
      id BIGSERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL,
      msisdn VARCHAR(100) NOT NULL,
      portal_id BIGINT NOT NULL DEFAULT 15,
      repaired_date DATE NOT NULL,
      xp_cost INTEGER DEFAULT 100,
      created_at TIMESTAMP WITHOUT TIME ZONE DEFAULT (now() at time zone 'Asia/Dhaka')
    );

    CREATE TABLE IF NOT EXISTS quizapp_xp_ledger (
      id BIGSERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL,
      msisdn VARCHAR(100) NOT NULL,
      portal_id BIGINT NOT NULL DEFAULT 15,
      xp_amount INTEGER NOT NULL,
      source_event VARCHAR(100) NOT NULL,
      balance_after INTEGER NOT NULL,
      created_at TIMESTAMP WITHOUT TIME ZONE DEFAULT (now() at time zone 'Asia/Dhaka')
    );

    CREATE TABLE IF NOT EXISTS quizapp_quizplaysummery (
      id BIGSERIAL PRIMARY KEY,
      msisdn VARCHAR(100),
      category VARCHAR(100),
      time_taken INTEGER DEFAULT 0,
      round_number INTEGER DEFAULT 1,
      right_count INTEGER DEFAULT 0,
      event_id BIGINT,
      user_id INTEGER,
      date DATE,
      created_at TIMESTAMP WITHOUT TIME ZONE DEFAULT (now() at time zone 'Asia/Dhaka'),
      sync BOOLEAN DEFAULT TRUE,
      updated_at TIMESTAMP WITHOUT TIME ZONE DEFAULT (now() at time zone 'Asia/Dhaka'),
      question_count INTEGER DEFAULT 60,
      round_questions JSONB,
      paymentStatus VARCHAR(100),
      amount DOUBLE PRECISION,
      payer VARCHAR(100),
      serviceType VARCHAR(100),
      portal_id BIGINT DEFAULT 15,
      ondemand INTEGER DEFAULT 0,
      is_valid BOOLEAN DEFAULT TRUE,
      reason_msg VARCHAR(255),
      status VARCHAR(100),
      sub_topic VARCHAR(100)
    );

    CREATE TABLE IF NOT EXISTS quizapp_dailywinnerhistorytemp (
      id BIGSERIAL PRIMARY KEY,
      msisdn TEXT,
      payer TEXT,
      event_id INTEGER,
      service_type TEXT,
      category TEXT,
      right_count INTEGER,
      time_taken INTEGER,
      serial_no INTEGER,
      user_id INTEGER,
      subscription_id INTEGER,
      webhook_id INTEGER,
      date DATE,
      status INTEGER DEFAULT 0,
      created_at TIMESTAMP WITHOUT TIME ZONE DEFAULT (now() at time zone 'Asia/Dhaka'),
      updated_at TIMESTAMP WITHOUT TIME ZONE DEFAULT (now() at time zone 'Asia/Dhaka'),
      portal_id INTEGER DEFAULT 15,
      legacy_published BOOLEAN DEFAULT FALSE
    );

    CREATE TABLE IF NOT EXISTS quizapp_weeklywinnerhistorytemp (
      id BIGSERIAL PRIMARY KEY,
      msisdn TEXT,
      payer TEXT,
      event_id INTEGER,
      service_type TEXT,
      category TEXT,
      right_count INTEGER,
      time_taken INTEGER,
      serial_no INTEGER,
      user_id INTEGER,
      status INTEGER DEFAULT 0,
      week_start_date DATE,
      week_end_date DATE,
      portal_id INTEGER DEFAULT 15,
      created_at TIMESTAMP WITHOUT TIME ZONE DEFAULT (now() at time zone 'Asia/Dhaka'),
      legacy_published BOOLEAN DEFAULT FALSE
    );

    CREATE TABLE IF NOT EXISTS quizard_winner_publication_runs (
      id BIGSERIAL PRIMARY KEY,
      portal_id INTEGER NOT NULL DEFAULT 15,
      period_type TEXT NOT NULL,
      period_key TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'completed',
      winners_count INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMP WITHOUT TIME ZONE DEFAULT (now() at time zone 'Asia/Dhaka'),
      CONSTRAINT uq_publication_run UNIQUE (portal_id, period_type, period_key)
    );

    CREATE TABLE IF NOT EXISTS quizapp_quizanswerreview (
      id BIGSERIAL PRIMARY KEY,
      summary_id BIGINT NOT NULL,
      user_id BIGINT NOT NULL,
      portal_id INTEGER NOT NULL,
      event_id INTEGER NOT NULL,
      round_number INTEGER NOT NULL,
      question_id BIGINT NOT NULL,
      question_order INTEGER NOT NULL,
      question_text TEXT NOT NULL DEFAULT '',
      options JSONB NOT NULL DEFAULT '{}'::jsonb,
      selected_answer VARCHAR(64) NOT NULL,
      correct_answer VARCHAR(64),
      is_correct BOOLEAN NOT NULL,
      points_earned INTEGER NOT NULL DEFAULT 0,
      answered_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
      created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT (now() at time zone 'Asia/Dhaka'),
      updated_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT (now() at time zone 'Asia/Dhaka'),
      UNIQUE (summary_id, question_id)
    );

    CREATE TABLE IF NOT EXISTS quizapp_tournament_question_history (
      id BIGSERIAL PRIMARY KEY,
      summary_id BIGINT NOT NULL,
      user_id BIGINT NOT NULL,
      portal_id INTEGER NOT NULL,
      event_id INTEGER NOT NULL,
      question_id BIGINT NOT NULL,
      presented_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT (now() at time zone 'Asia/Dhaka'),
      UNIQUE (summary_id, question_id)
    );

    CREATE TABLE IF NOT EXISTS quizapp_winnerpayoutledger (
      id BIGSERIAL PRIMARY KEY,
      winner_type VARCHAR(10) NOT NULL CHECK (winner_type IN ('daily', 'weekly')),
      winner_id BIGINT NOT NULL,
      user_id BIGINT NOT NULL,
      event_id INTEGER NOT NULL,
      portal_id INTEGER NOT NULL,
      amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
      currency CHAR(3) NOT NULL DEFAULT 'BDT' CHECK (currency = 'BDT'),
      disbursed_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
      recorded_by BIGINT NOT NULL,
      CONSTRAINT uq_quizard_winnerpayout_winner UNIQUE (winner_type, winner_id)
    );

    CREATE TABLE IF NOT EXISTS quizapp_user_extra_round (
      id BIGSERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL,
      msisdn VARCHAR(100) NOT NULL,
      portal_id BIGINT NOT NULL DEFAULT 15,
      event_id BIGINT NOT NULL,
      date DATE NOT NULL,
      rounds_count INTEGER DEFAULT 1,
      rounds_used INTEGER DEFAULT 0,
      xp_cost INTEGER DEFAULT 60,
      created_at TIMESTAMP WITHOUT TIME ZONE DEFAULT (now() at time zone 'Asia/Dhaka'),
      CONSTRAINT uq_user_extra_round UNIQUE (msisdn, portal_id, event_id, date)
    );

    CREATE TABLE IF NOT EXISTS quizapp_redeemdetails (
      id BIGSERIAL PRIMARY KEY, referral_user_id BIGINT, referee_id BIGINT, portal_id BIGINT DEFAULT 15,
      redeemed_code TEXT, created_at TIMESTAMP WITHOUT TIME ZONE DEFAULT (now() at time zone 'Asia/Dhaka')
    );

    CREATE TABLE IF NOT EXISTS quizapp_referdetails (
      id BIGSERIAL PRIMARY KEY,
      referral_user_id BIGINT,
      referee_id BIGINT,
      referred_code VARCHAR(255),
      portal_id BIGINT DEFAULT 15,
      amount NUMERIC DEFAULT 0,
      status VARCHAR(100) DEFAULT 'PENDING',
      created_at TIMESTAMP WITHOUT TIME ZONE DEFAULT (now() at time zone 'Asia/Dhaka'),
      updated_at TIMESTAMP WITHOUT TIME ZONE DEFAULT (now() at time zone 'Asia/Dhaka')
    );

    CREATE TABLE IF NOT EXISTS quizapp_referral_event_rewards (
      id BIGSERIAL PRIMARY KEY,
      event_id BIGINT NOT NULL,
      buyer_user_id BIGINT NOT NULL,
      referrer_user_id BIGINT NOT NULL,
      event_base_price NUMERIC DEFAULT 0,
      discounted_price_paid NUMERIC DEFAULT 0,
      referrer_commission_amount NUMERIC DEFAULT 0,
      referrer_is_subscribed BOOLEAN DEFAULT FALSE,
      commission_status VARCHAR(100) NOT NULL,
      portal_id BIGINT DEFAULT 15,
      created_at TIMESTAMP WITHOUT TIME ZONE DEFAULT (now() at time zone 'Asia/Dhaka')
    );

    CREATE TABLE IF NOT EXISTS cms_questions (
      id BIGSERIAL PRIMARY KEY,
      question TEXT NOT NULL,
      options_nub INTEGER DEFAULT 4,
      option1 TEXT,
      option2 TEXT,
      option3 TEXT,
      option4 TEXT,
      ans VARCHAR(64),
      explanation TEXT,
      created_at TIMESTAMP WITHOUT TIME ZONE DEFAULT (now() at time zone 'Asia/Dhaka'),
      updated_at TIMESTAMP WITHOUT TIME ZONE DEFAULT (now() at time zone 'Asia/Dhaka'),
      user_id INTEGER,
      company_id BIGINT DEFAULT 15,
      status VARCHAR(50) DEFAULT 'approved',
      time_allocated INTEGER DEFAULT 30,
      weightage TEXT DEFAULT '2',
      category_id INTEGER,
      scheduled_at TIMESTAMP WITHOUT TIME ZONE
    );

    ALTER TABLE cms_questions ADD COLUMN IF NOT EXISTS scheduled_at TIMESTAMP WITHOUT TIME ZONE;
    ALTER TABLE cms_questions ALTER COLUMN weightage TYPE TEXT USING weightage::text;

    -- Seed standard event catalog rules if missing (DO NOTHING on conflict to never overwrite existing rules)
    INSERT INTO cms_rules (id, events, is_event, company_id, status, sdate, edate, subscription_service_type, subscription_price)
    VALUES
      (34, 'ইসলামিক কুইজ', true, 15, 'active', '2026-01-01', '2027-12-31', 'Daily', 30.00),
      (75, 'স্পোর্টস কুইজ', true, 15, 'active', '2026-01-01', '2027-12-31', 'Sports', 30.00),
      (149, 'মাইন্ড মাস্টার্স কুইজ', true, 15, 'active', '2026-01-01', '2027-12-31', 'BCS', 30.00),
      (150, 'টুর্নামেন্ট কুইজ', true, 15, 'active', '2026-07-01', '2026-12-31', 'Tournament', 40.00),
      (157, 'কানআন থেকে গাজা', true, 15, 'active', '2026-10-22', '2027-04-19', 'Tournament', 40.00)
    ON CONFLICT (id) DO NOTHING;

    SELECT setval('cms_rules_id_seq', (SELECT coalesce(max(id), 1) FROM cms_rules), true);

    CREATE TABLE IF NOT EXISTS report_dailycharging (
      id BIGSERIAL PRIMARY KEY,
      date DATE,
      "serviceType" VARCHAR(100),
      portal INTEGER,
      "totalSuccessPayment" INTEGER DEFAULT 0,
      "successPayment40" INTEGER DEFAULT 0,
      "successPayment35" INTEGER DEFAULT 0,
      "successPayment30" INTEGER DEFAULT 0,
      "successPayment25" INTEGER DEFAULT 0,
      "successPayment20" INTEGER DEFAULT 0,
      "successPayment5" INTEGER DEFAULT 0,
      "paidSubscription" INTEGER DEFAULT 0,
      "totalSubscription" INTEGER DEFAULT 0,
      "failedPayment" INTEGER DEFAULT 0,
      "unpaidSubscription" INTEGER DEFAULT 0,
      churn INTEGER DEFAULT 0,
      "paidChurn" INTEGER DEFAULT 0,
      "unpaidChurn" INTEGER DEFAULT 0,
      "renewPayment" INTEGER DEFAULT 0,
      "renewFailedPayment" INTEGER DEFAULT 0,
      "paidBase" INTEGER DEFAULT 0,
      "openingBase" INTEGER DEFAULT 0,
      "closingBase" INTEGER DEFAULT 0
    );

    CREATE OR REPLACE FUNCTION public.get_renew_rev_email_by_date_portal(p_start_date date, p_portal_id integer)
    RETURNS TABLE(date date, service_type text, portal text, revenue numeric, paid_subscription bigint, current_campaign_new_paid_subscriptions bigint, previous_campaign_new_paid_subscriptions bigint, organic_new_paid_subscriptions bigint, organic_referral_new_paid_subscriptions bigint, current_campaign_referral_new_paid_subscriptions bigint, previous_campaign_referral_new_paid_subscriptions bigint, active_users bigint, churn numeric, referral_growth bigint, churn_growth_percentage numeric)
    LANGUAGE plpgsql
    AS $fn$
    #variable_conflict use_column
    BEGIN
      RETURN QUERY
      SELECT 
          c."date", 
          c."serviceType"::text AS service_type,
          CASE 
              WHEN p_portal_id = 15 THEN 'Quizard'::text
              WHEN p_portal_id = 18 THEN 'Wordly'::text
              ELSE 'Unknown'::text
          END AS portal,
          (COALESCE(SUM(c."successPayment40"), 0) * 40 
           + COALESCE(SUM(c."successPayment35"), 0) * 35 
           + COALESCE(SUM(c."successPayment30"), 0) * 30 
           + COALESCE(SUM(c."successPayment25"), 0) * 25
           + COALESCE(SUM(c."successPayment5"), 0) * 5
           + COALESCE(SUM(c."successPayment20"), 0) * 20)::numeric AS revenue, 
          COALESCE(SUM(c."paidSubscription"), 0)::bigint AS paid_subscription,
          0::bigint AS current_campaign_new_paid_subscriptions,
          0::bigint AS previous_campaign_new_paid_subscriptions,
          COALESCE(SUM(c."paidSubscription"), 0)::bigint AS organic_new_paid_subscriptions,
          0::bigint AS organic_referral_new_paid_subscriptions,
          0::bigint AS current_campaign_referral_new_paid_subscriptions,
          0::bigint AS previous_campaign_referral_new_paid_subscriptions,
          0::bigint AS active_users,
          COALESCE(SUM(c.churn), 0)::numeric AS churn,
          0::bigint AS referral_growth,
          0::numeric AS churn_growth_percentage
      FROM 
          public.report_dailycharging c
      WHERE c."date" = p_start_date AND c.portal = p_portal_id
      GROUP BY 
          c."date", c.portal, c."serviceType";
    END;
    $fn$;

    CREATE OR REPLACE FUNCTION public.get_renew_rev_email_by_date_range_portal(p_start_date date, p_end_date date, p_portal_id integer)
    RETURNS TABLE(date date, service_type text, portal text, revenue numeric, paid_subscription bigint, current_campaign_new_paid_subscriptions bigint, previous_campaign_new_paid_subscriptions bigint, organic_new_paid_subscriptions bigint, organic_referral_new_paid_subscriptions bigint, current_campaign_referral_new_paid_subscriptions bigint, previous_campaign_referral_new_paid_subscriptions bigint, active_users bigint, churn numeric, referral_growth bigint, churn_growth_percentage numeric)
    LANGUAGE plpgsql
    AS $fn$
    #variable_conflict use_column
    BEGIN
      RETURN QUERY
      SELECT 
          c."date", 
          c."serviceType"::text AS service_type,
          CASE 
              WHEN p_portal_id = 15 THEN 'Quizard'::text
              WHEN p_portal_id = 18 THEN 'Wordly'::text
              ELSE 'Unknown'::text
          END AS portal,
          (COALESCE(SUM(c."successPayment40"), 0) * 40 
           + COALESCE(SUM(c."successPayment35"), 0) * 35 
           + COALESCE(SUM(c."successPayment30"), 0) * 30 
           + COALESCE(SUM(c."successPayment25"), 0) * 25
           + COALESCE(SUM(c."successPayment5"), 0) * 5
           + COALESCE(SUM(c."successPayment20"), 0) * 20)::numeric AS revenue, 
          COALESCE(SUM(c."paidSubscription"), 0)::bigint AS paid_subscription,
          0::bigint AS current_campaign_new_paid_subscriptions,
          0::bigint AS previous_campaign_new_paid_subscriptions,
          COALESCE(SUM(c."paidSubscription"), 0)::bigint AS organic_new_paid_subscriptions,
          0::bigint AS organic_referral_new_paid_subscriptions,
          0::bigint AS current_campaign_referral_new_paid_subscriptions,
          0::bigint AS previous_campaign_referral_new_paid_subscriptions,
          0::bigint AS active_users,
          COALESCE(SUM(c.churn), 0)::numeric AS churn,
          0::bigint AS referral_growth,
          0::numeric AS churn_growth_percentage
      FROM 
          public.report_dailycharging c
      WHERE c."date" >= p_start_date AND c."date" <= p_end_date AND c.portal = p_portal_id
      GROUP BY 
          c."date", c.portal, c."serviceType";
    END;
    $fn$;

    CREATE OR REPLACE FUNCTION public.getm_revenue_verify_details_by_date(p_start_date date, p_end_date date, p_portal_id integer)
    RETURNS TABLE(msisdn character varying, campaign_name character varying, company_id bigint, campaign_id bigint, payer character varying, "serviceType" character varying, subscription_date timestamp without time zone, "trxId" character varying, first_payment_date timestamp without time zone, referral character varying, refer_date timestamp without time zone)
    LANGUAGE sql
    AS $fn$
    SELECT 
        COALESCE(w.payer, '01700000000')::character varying AS msisdn,
        'Test Campaign'::character varying AS campaign_name,
        p_portal_id::bigint AS company_id,
        1::bigint AS campaign_id,
        COALESCE(w.payer, '01700000000')::character varying AS payer,
        'Daily'::character varying AS "serviceType",
        COALESCE(w."timeStamp", now())::timestamp without time zone AS subscription_date,
        COALESCE(w."trxId", 'TESTTRX')::character varying AS "trxId",
        COALESCE(w."timeStamp", now())::timestamp without time zone AS first_payment_date,
        NULL::character varying AS referral,
        NULL::timestamp without time zone AS refer_date
    FROM (SELECT 1) dummy
    LEFT JOIN webhook_webhook w ON true
    LIMIT 10;
    $fn$;
  `)

  // Ensure unified analytics tables and schema exist in sandbox
  try {
    await migrateAnalytics(sql)
    await migrateWinnerPrizes(sql)
  } catch (err: any) {
    console.warn('[initTestDb] migrateAnalytics notice/warning:', err?.message || err)
  }

  await migrateContentReads(sql)
  await migratePasskey(sql)
  await migrateCampaignServiceUrls(sql)
  console.log('[initTestDb] Schema and base fixtures initialized successfully.')
}

if (import.meta.main) {
  try {
    await initDatabaseSchema()
    process.exit(0)
  } catch (err) {
    console.error('[initTestDb] Initialization failed:', err)
    process.exit(1)
  }
}
