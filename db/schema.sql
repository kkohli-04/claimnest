-- Safe to run on every deploy: it only adds what is missing.
-- One row: this website belongs to one company.
CREATE TABLE IF NOT EXISTS company (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  name text NOT NULL,
  last_claim_no integer NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS teams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  manager_id uuid,
  monthly_budget_paise bigint CHECK (monthly_budget_paise > 0),
  is_sample boolean NOT NULL DEFAULT false
);
CREATE UNIQUE INDEX IF NOT EXISTS teams_name ON teams (lower(name));

CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id uuid REFERENCES teams ON DELETE SET NULL,
  name text NOT NULL,
  email text NOT NULL,
  password_hash text NOT NULL,
  role text NOT NULL CHECK (role IN ('employee', 'manager', 'admin')),
  active boolean NOT NULL DEFAULT true,
  is_sample boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS users_email ON users (lower(email));

DO $$ BEGIN
  ALTER TABLE teams ADD CONSTRAINT teams_manager FOREIGN KEY (manager_id) REFERENCES users ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Only a fingerprint of each secret link or session is stored, never the secret itself.
CREATE TABLE IF NOT EXISTS sessions (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  viewing_as uuid REFERENCES users ON DELETE SET NULL, -- an admin looking around as a sample person
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions (user_id);

CREATE TABLE IF NOT EXISTS invites (
  token_hash text PRIMARY KEY,
  team_id uuid REFERENCES teams ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('employee', 'manager', 'admin')),
  single_use boolean NOT NULL,
  expires_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS password_resets (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS payout_details (
  user_id uuid PRIMARY KEY REFERENCES users ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('upi', 'bank')),
  upi_id text,
  account_name text,
  bank_name text,
  account_number text,
  ifsc text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS claims (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  number integer NOT NULL UNIQUE,
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  team_id uuid REFERENCES teams ON DELETE SET NULL,
  merchant text NOT NULL,
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  spent_on date NOT NULL,
  category text NOT NULL,
  note text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'needs_info', 'approved', 'rejected', 'paid')),
  version integer NOT NULL DEFAULT 1,
  decided_by uuid REFERENCES users ON DELETE SET NULL,
  decided_at timestamptz,
  paid_by uuid REFERENCES users ON DELETE SET NULL,
  paid_at timestamptz,
  payment_ref text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS claims_status ON claims (status);
CREATE INDEX IF NOT EXISTS claims_user ON claims (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS claims_month ON claims (spent_on);

CREATE TABLE IF NOT EXISTS receipts (
  claim_id uuid PRIMARY KEY REFERENCES claims ON DELETE CASCADE,
  mime text NOT NULL,
  bytes bytea NOT NULL,
  sha256 text NOT NULL
);
CREATE INDEX IF NOT EXISTS receipts_sha ON receipts (sha256);

CREATE TABLE IF NOT EXISTS events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  claim_id uuid NOT NULL REFERENCES claims ON DELETE CASCADE,
  user_id uuid REFERENCES users ON DELETE SET NULL,
  kind text NOT NULL,
  body text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS events_claim ON events (claim_id, id);

CREATE TABLE IF NOT EXISTS rate_limits (
  key text PRIMARY KEY,
  count integer NOT NULL,
  reset_at timestamptz NOT NULL
);
