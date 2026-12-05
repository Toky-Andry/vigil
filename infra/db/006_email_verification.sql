BEGIN;

ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified_at timestamptz;

CREATE TABLE IF NOT EXISTS email_verifications (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  session_hash text NOT NULL REFERENCES user_sessions(token_hash) ON DELETE CASCADE,
  token_hash text UNIQUE NOT NULL,
  sent_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS email_verifications_session_idx ON email_verifications (session_hash);

COMMIT;
