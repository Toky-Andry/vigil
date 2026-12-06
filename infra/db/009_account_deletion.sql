CREATE TABLE IF NOT EXISTS account_deletions (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  session_hash text NOT NULL REFERENCES user_sessions(token_hash) ON DELETE CASCADE,
  token_hash text UNIQUE NOT NULL,
  sent_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS account_deletions_session_idx ON account_deletions (session_hash);
