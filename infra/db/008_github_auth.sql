BEGIN;

ALTER TABLE IF EXISTS google_accounts RENAME TO oauth_accounts;
ALTER TABLE IF EXISTS google_signins RENAME TO oauth_signins;

ALTER TABLE oauth_accounts ADD COLUMN IF NOT EXISTS provider text;
UPDATE oauth_accounts SET provider='google' WHERE provider IS NULL;
ALTER TABLE oauth_accounts
  ALTER COLUMN provider SET NOT NULL,
  DROP CONSTRAINT IF EXISTS google_accounts_pkey,
  DROP CONSTRAINT IF EXISTS google_accounts_user_id_key;
CREATE UNIQUE INDEX IF NOT EXISTS oauth_accounts_provider_subject_key ON oauth_accounts (provider, subject);
CREATE UNIQUE INDEX IF NOT EXISTS oauth_accounts_provider_user_key ON oauth_accounts (provider, user_id);

ALTER TABLE oauth_signins ADD COLUMN IF NOT EXISTS provider text;
UPDATE oauth_signins SET provider='google' WHERE provider IS NULL;
ALTER TABLE oauth_signins ALTER COLUMN provider SET NOT NULL;

COMMIT;
