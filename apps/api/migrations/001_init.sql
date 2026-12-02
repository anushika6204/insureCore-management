CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text UNIQUE NOT NULL,
  password_hash text NOT NULL,
  role text NOT NULL CHECK (role IN ('POLICYHOLDER','AGENT','UNDERWRITER','CLAIMS_OFFICER','FINANCE_OFFICER','ADMINISTRATOR')),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text UNIQUE NOT NULL,
  name text NOT NULL,
  base_premium numeric(12,2) NOT NULL,
  deductible numeric(12,2) NOT NULL,
  coverage_limit numeric(12,2) NOT NULL,
  rules_version text NOT NULL DEFAULT 'v1',
  active boolean NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS policies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  policy_number text UNIQUE NOT NULL,
  product_id uuid NOT NULL REFERENCES products(id),
  holder_id uuid NOT NULL REFERENCES users(id),
  status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('DRAFT','ACTIVE','EXPIRED','CANCELLED')),
  effective_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  premium numeric(12,2) NOT NULL,
  deductible numeric(12,2) NOT NULL,
  coverage_limit numeric(12,2) NOT NULL,
  version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS quotes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES products(id),
  applicant_id uuid NOT NULL REFERENCES users(id),
  status text NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','SUBMITTED','APPROVED','DECLINED','EXPIRED')),
  premium numeric(12,2),
  payload jsonb NOT NULL DEFAULT '{}',
  rules_version text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS claims (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  claim_number text UNIQUE NOT NULL,
  policy_id uuid NOT NULL REFERENCES policies(id),
  claimant_id uuid NOT NULL REFERENCES users(id),
  status text NOT NULL CHECK (status IN ('SUBMITTED','IN_REVIEW','APPROVED','REJECTED','APPEAL','SETTLED','CLOSED')),
  incident_at timestamptz NOT NULL,
  description text NOT NULL,
  requested_amount numeric(12,2) NOT NULL,
  approved_amount numeric(12,2),
  rejection_reason text,
  idempotency_key text,
  assigned_to uuid REFERENCES users(id),
  version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (policy_id, idempotency_key)
);

CREATE TABLE IF NOT EXISTS documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  claim_id uuid REFERENCES claims(id) ON DELETE CASCADE,
  policy_id uuid REFERENCES policies(id) ON DELETE CASCADE,
  owner_id uuid NOT NULL REFERENCES users(id),
  filename text NOT NULL,
  content_type text NOT NULL,
  object_key text NOT NULL,
  status text NOT NULL DEFAULT 'UPLOADED',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS settlements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  claim_id uuid UNIQUE NOT NULL REFERENCES claims(id),
  amount numeric(12,2) NOT NULL,
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','PAID','FAILED')),
  idempotency_key text UNIQUE NOT NULL,
  payment_reference text,
  created_at timestamptz NOT NULL DEFAULT now(),
  paid_at timestamptz
);

CREATE TABLE IF NOT EXISTS audit_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES users(id),
  entity_type text NOT NULL,
  entity_id uuid NOT NULL,
  action text NOT NULL,
  before_state jsonb,
  after_state jsonb,
  request_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS refresh_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash text UNIQUE NOT NULL,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_policies_holder ON policies(holder_id);
CREATE INDEX IF NOT EXISTS idx_claims_policy_status ON claims(policy_id, status);
CREATE INDEX IF NOT EXISTS idx_claims_assigned ON claims(assigned_to);
CREATE INDEX IF NOT EXISTS idx_documents_claim ON documents(claim_id);
CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_events(entity_type, entity_id);
