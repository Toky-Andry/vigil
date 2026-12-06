BEGIN;

ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL;

CREATE TABLE IF NOT EXISTS google_accounts (
  subject text PRIMARY KEY,
  user_id uuid UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS google_signins (
  state_hash text PRIMARY KEY,
  browser_hash text NOT NULL,
  verifier text NOT NULL,
  nonce text NOT NULL,
  session_hash text REFERENCES user_sessions(token_hash) ON DELETE CASCADE,
  invitation text,
  expires_at timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS google_signins_expiry_idx ON google_signins (expires_at);
CREATE INDEX IF NOT EXISTS google_signins_session_idx ON google_signins (session_hash);

COMMIT;
