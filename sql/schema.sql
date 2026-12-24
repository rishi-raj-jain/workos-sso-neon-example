-- Run with: neon psql -- -f sql/schema.sql
BEGIN;

-- One row per WorkOS organization that has signed in.
CREATE TABLE IF NOT EXISTS organizations (
  id text PRIMARY KEY, -- WorkOS organization ID (org_...)
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- One row per person per organization, written from the SSO profile.
CREATE TABLE IF NOT EXISTS users (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  organization_id text NOT NULL REFERENCES organizations (id) ON DELETE CASCADE,
  email text NOT NULL,
  workos_profile_id text NOT NULL,
  idp_id text NOT NULL,
  first_name text,
  last_name text,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_sign_in_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, email)
);

-- The session cookie holds a random token. Only its SHA-256 hash is stored.
CREATE TABLE IF NOT EXISTS sessions (
  token_hash text PRIMARY KEY,
  user_id bigint NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS sessions_user_id_idx ON sessions (user_id);

COMMIT;
