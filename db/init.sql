CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('policyholder','agent','underwriter','claims_officer','finance_officer','administrator')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  base_rate NUMERIC(12,6) NOT NULL CHECK (base_rate >= 0),
  deductible NUMERIC(12,2) NOT NULL DEFAULT 5000,
  max_coverage NUMERIC(14,2) NOT NULL,
  active BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS quotes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id),
  product_id UUID NOT NULL REFERENCES products(id),
  insured_value NUMERIC(14,2) NOT NULL CHECK (insured_value > 0),
  annual_premium NUMERIC(14,2) NOT NULL CHECK (annual_premium >= 0),
  status TEXT NOT NULL DEFAULT 'quoted' CHECK (status IN ('quoted','accepted','expired')),
  rule_version TEXT NOT NULL DEFAULT 'premium-v1',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS policies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  policy_number TEXT UNIQUE NOT NULL,
  policyholder_id UUID NOT NULL REFERENCES users(id),
  product_id UUID NOT NULL REFERENCES products(id),
  quote_id UUID REFERENCES quotes(id),
  insured_value NUMERIC(14,2) NOT NULL,
  premium NUMERIC(14,2) NOT NULL,
  deductible NUMERIC(14,2) NOT NULL,
  coverage JSONB NOT NULL DEFAULT '{}'::jsonb,
  exclusions JSONB NOT NULL DEFAULT '[]'::jsonb,
  effective_from DATE NOT NULL,
  effective_to DATE NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('active','expired','cancelled','pending')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (effective_to > effective_from)
);

CREATE TABLE IF NOT EXISTS endorsements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  policy_id UUID NOT NULL REFERENCES policies(id),
  requested_by UUID NOT NULL REFERENCES users(id),
  description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS renewals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  policy_id UUID NOT NULL REFERENCES policies(id),
  proposed_premium NUMERIC(14,2) NOT NULL,
  new_effective_from DATE NOT NULL,
  new_effective_to DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'offered' CHECK (status IN ('offered','accepted','declined')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS claims (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  claim_number TEXT UNIQUE NOT NULL,
  policy_id UUID NOT NULL REFERENCES policies(id),
  claimant_id UUID NOT NULL REFERENCES users(id),
  incident_date DATE NOT NULL,
  description TEXT NOT NULL,
  claimed_amount NUMERIC(14,2) NOT NULL CHECK (claimed_amount > 0),
  status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted','in_review','approved','rejected','appealed','settled')),
  assessment JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(policy_id, claimant_id, incident_date, description)
);
CREATE INDEX IF NOT EXISTS idx_claims_status_created ON claims(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_policies_holder ON policies(policyholder_id);

CREATE TABLE IF NOT EXISTS evidence (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  claim_id UUID NOT NULL REFERENCES claims(id),
  uploaded_by UUID NOT NULL REFERENCES users(id),
  file_name TEXT NOT NULL,
  storage_key TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS claim_decisions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  claim_id UUID NOT NULL REFERENCES claims(id),
  decided_by UUID NOT NULL REFERENCES users(id),
  decision TEXT NOT NULL CHECK (decision IN ('approved','rejected')),
  reason TEXT NOT NULL,
  approved_amount NUMERIC(14,2),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(claim_id)
);

CREATE TABLE IF NOT EXISTS appeals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  claim_id UUID NOT NULL REFERENCES claims(id),
  requested_by UUID NOT NULL REFERENCES users(id),
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted','upheld','overturned')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS settlements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  claim_id UUID NOT NULL UNIQUE REFERENCES claims(id),
  idempotency_key TEXT NOT NULL UNIQUE,
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  currency CHAR(3) NOT NULL DEFAULT 'INR',
  status TEXT NOT NULL DEFAULT 'sandbox_recorded' CHECK (status IN ('sandbox_recorded','failed')),
  created_by UUID NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS audit_events (
  id BIGSERIAL PRIMARY KEY,
  actor_id UUID REFERENCES users(id),
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  request_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_events(entity_type, entity_id, created_at DESC);

-- Demo password hash generated for "InsureCore123!" using bcrypt cost 10.
INSERT INTO users(full_name,email,password_hash,role) VALUES
('Demo Policyholder','policyholder@insurecore.local','DEMO_ONLY_PASSWORD_MARKER','policyholder'),
('Demo Agent','agent@insurecore.local','DEMO_ONLY_PASSWORD_MARKER','agent'),
('Demo Underwriter','underwriter@insurecore.local','DEMO_ONLY_PASSWORD_MARKER','underwriter'),
('Demo Claims Officer','claims@insurecore.local','DEMO_ONLY_PASSWORD_MARKER','claims_officer'),
('Demo Finance Officer','finance@insurecore.local','DEMO_ONLY_PASSWORD_MARKER','finance_officer'),
('Demo Administrator','admin@insurecore.local','DEMO_ONLY_PASSWORD_MARKER','administrator')
ON CONFLICT(email) DO NOTHING;

INSERT INTO products(code,name,description,base_rate,deductible,max_coverage) VALUES
('MOTOR-01','Motor Protect','Synthetic motor insurance product',0.035,5000,2000000),
('HOME-01','Home Secure','Synthetic home insurance product',0.012,10000,10000000),
('TRAVEL-01','Travel Assist','Synthetic travel insurance product',0.018,2500,1000000)
ON CONFLICT(code) DO NOTHING;
