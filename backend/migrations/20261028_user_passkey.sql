-- Add passkey support to auth_user and quizapp_participantdetail
ALTER TABLE auth_user ADD COLUMN IF NOT EXISTS passkey VARCHAR(255);
ALTER TABLE quizapp_participantdetail ADD COLUMN IF NOT EXISTS passkey VARCHAR(255);
