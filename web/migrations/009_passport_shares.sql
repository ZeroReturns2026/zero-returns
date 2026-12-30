-- A recipient gets one read-only snapshot, independently of event invitations.
CREATE TABLE IF NOT EXISTS club_passport_shares (
  uid integer PRIMARY KEY REFERENCES auth_users(id) ON DELETE CASCADE,
  token uuid UNIQUE NOT NULL,
  card jsonb NOT NULL,
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS club_share_expiration ON club_passport_shares (expires_at);
