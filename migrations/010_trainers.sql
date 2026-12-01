-- Item 6: trainers & staff - assignments, PT packages, session logs, commissions
CREATE TABLE IF NOT EXISTS trainer_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id),
  trainer_id uuid NOT NULL REFERENCES users(id),
  member_id uuid NOT NULL REFERENCES members(id),
  note text,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, trainer_id, member_id)
);
CREATE INDEX IF NOT EXISTS idx_trainer_assignments_member ON trainer_assignments(member_id) WHERE active;

CREATE TABLE IF NOT EXISTS pt_packages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id),
  name text NOT NULL,
  sessions int NOT NULL CHECK (sessions > 0),
  price numeric(10,2) NOT NULL CHECK (price >= 0),
  commission_pct numeric(5,2) NOT NULL DEFAULT 10,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS member_pt_packages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id),
  member_id uuid NOT NULL REFERENCES members(id),
  package_id uuid NOT NULL REFERENCES pt_packages(id),
  trainer_id uuid REFERENCES users(id),
  invoice_id uuid REFERENCES invoices(id),
  sessions_total int NOT NULL,
  sessions_used int NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'active', -- active exhausted cancelled
  purchased_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_mpp_member ON member_pt_packages(member_id);

CREATE TABLE IF NOT EXISTS pt_session_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id),
  member_pt_package_id uuid NOT NULL REFERENCES member_pt_packages(id),
  logged_by uuid REFERENCES users(id),
  note text,
  at timestamptz NOT NULL DEFAULT now()
);
