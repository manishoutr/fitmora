-- FITORA white-label gym SaaS - initial schema
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE tenants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text UNIQUE NOT NULL,
  name text NOT NULL,
  legal_name text, gstin text, address text, phone text, email text,
  timezone text NOT NULL DEFAULT 'Asia/Kolkata', currency text NOT NULL DEFAULT 'INR',
  status text NOT NULL DEFAULT 'trial', -- trial active past_due suspended cancelled terminated
  operating_hours jsonb DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE tenant_branding (
  tenant_id uuid PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
  display_name text NOT NULL, logo_url text, icon_url text,
  primary_color text NOT NULL DEFAULT '#6C5CE7', accent_color text NOT NULL DEFAULT '#00D1B2',
  splash_text text
);
CREATE TABLE tenant_domains (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  domain text NOT NULL, kind text NOT NULL DEFAULT 'subdomain', verified boolean NOT NULL DEFAULT false,
  UNIQUE(tenant_id, domain)
);
CREATE TABLE saas_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text UNIQUE NOT NULL, name text NOT NULL,
  annual_price numeric(12,2) NOT NULL, member_limit int, features jsonb NOT NULL DEFAULT '{}',
  active boolean NOT NULL DEFAULT true
);
CREATE TABLE tenant_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id),
  saas_plan_id uuid NOT NULL REFERENCES saas_plans(id),
  status text NOT NULL DEFAULT 'active', starts_on date NOT NULL, ends_on date NOT NULL,
  grace_days int NOT NULL DEFAULT 7, created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid REFERENCES tenants(id) ON DELETE CASCADE, -- null = platform super admin
  full_name text NOT NULL, email text, phone text,
  password_hash text NOT NULL,
  role text NOT NULL, -- super_admin gym_owner gym_manager receptionist accountant trainer member
  status text NOT NULL DEFAULT 'active',
  branch_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(tenant_id, email)
);
CREATE TABLE sessions (
  token text PRIMARY KEY, user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL, revoked_at timestamptz
);

CREATE TABLE branches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name text NOT NULL, address text, phone text, active boolean NOT NULL DEFAULT true,
  UNIQUE(tenant_id, name)
);
ALTER TABLE users ADD CONSTRAINT users_branch_fk FOREIGN KEY (branch_id) REFERENCES branches(id);

CREATE TABLE members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id uuid REFERENCES users(id),
  member_number text NOT NULL, full_name text NOT NULL, phone text, email text,
  photo_url text, emergency_contact jsonb, notes text,
  status text NOT NULL DEFAULT 'active', -- active inactive archived
  branch_id uuid REFERENCES branches(id), joined_on date NOT NULL DEFAULT current_date,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(tenant_id, member_number)
);

CREATE TABLE membership_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name text NOT NULL, duration_days int NOT NULL, price numeric(12,2) NOT NULL,
  tax_pct numeric(5,2) NOT NULL DEFAULT 0, joining_fee numeric(12,2) NOT NULL DEFAULT 0,
  access_rules jsonb NOT NULL DEFAULT '{}', active boolean NOT NULL DEFAULT true,
  version int NOT NULL DEFAULT 1, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE member_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  member_id uuid NOT NULL REFERENCES members(id),
  plan_id uuid NOT NULL REFERENCES membership_plans(id),
  plan_snapshot jsonb NOT NULL, -- terms frozen at purchase
  status text NOT NULL DEFAULT 'draft', -- draft pending_payment active frozen expired cancelled suspended
  starts_on date NOT NULL, ends_on date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE subscription_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subscription_id uuid NOT NULL REFERENCES member_subscriptions(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL, kind text NOT NULL, -- created activated renewed frozen unfrozen extended cancelled expired suspended
  detail jsonb, actor_id uuid, at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE freeze_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subscription_id uuid NOT NULL REFERENCES member_subscriptions(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL, from_date date NOT NULL, to_date date, reason text
);
CREATE TABLE coupons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  code text NOT NULL, kind text NOT NULL DEFAULT 'percent', value numeric(12,2) NOT NULL,
  valid_until date, active boolean NOT NULL DEFAULT true, UNIQUE(tenant_id, code)
);

CREATE TABLE invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  invoice_number text NOT NULL, member_id uuid NOT NULL REFERENCES members(id),
  subscription_id uuid REFERENCES member_subscriptions(id),
  status text NOT NULL DEFAULT 'open', -- open paid partial void
  subtotal numeric(12,2) NOT NULL, discount numeric(12,2) NOT NULL DEFAULT 0,
  tax numeric(12,2) NOT NULL DEFAULT 0, total numeric(12,2) NOT NULL,
  amount_paid numeric(12,2) NOT NULL DEFAULT 0,
  issued_on date NOT NULL DEFAULT current_date, due_on date,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(tenant_id, invoice_number)
);
CREATE TABLE invoice_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id uuid NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  description text NOT NULL, qty numeric(10,2) NOT NULL DEFAULT 1,
  unit_price numeric(12,2) NOT NULL, tax_pct numeric(5,2) NOT NULL DEFAULT 0,
  amount numeric(12,2) NOT NULL
);
CREATE TABLE payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  member_id uuid NOT NULL REFERENCES members(id),
  method text NOT NULL, -- cash upi card bank_transfer gateway
  amount numeric(12,2) NOT NULL, currency text NOT NULL DEFAULT 'INR',
  status text NOT NULL DEFAULT 'succeeded', -- created pending succeeded failed refunded partially_refunded disputed
  gateway_ref text, note text, recorded_by uuid,
  idempotency_key text, created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(tenant_id, idempotency_key)
);
CREATE TABLE payment_allocations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id uuid NOT NULL REFERENCES payments(id) ON DELETE CASCADE,
  invoice_id uuid NOT NULL REFERENCES invoices(id), amount numeric(12,2) NOT NULL
);
CREATE TABLE credit_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL, invoice_id uuid NOT NULL REFERENCES invoices(id),
  amount numeric(12,2) NOT NULL, reason text, created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE attendance_credentials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id uuid NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL, token text UNIQUE NOT NULL, active boolean NOT NULL DEFAULT true,
  rotated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE attendance_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL, member_id uuid NOT NULL REFERENCES members(id),
  branch_id uuid REFERENCES branches(id), kind text NOT NULL, -- check_in check_out
  source text NOT NULL DEFAULT 'qr', -- qr manual
  result text NOT NULL DEFAULT 'ok', -- ok denied_duplicate denied_expired denied_suspended
  actor_id uuid, at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE exercises (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid REFERENCES tenants(id) ON DELETE CASCADE, -- null = global library
  name text NOT NULL, muscle_group text, equipment text, movement_type text,
  instructions text, media_url text
);
CREATE TABLE workout_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name text NOT NULL, split jsonb NOT NULL DEFAULT '[]' -- [{day, items:[{exercise_id, sets, reps, rest_s, target_weight}]}]
);
CREATE TABLE workout_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL, member_id uuid NOT NULL REFERENCES members(id),
  template_id uuid NOT NULL REFERENCES workout_templates(id),
  trainer_id uuid REFERENCES users(id), starts_on date NOT NULL DEFAULT current_date, active boolean NOT NULL DEFAULT true
);
CREATE TABLE workout_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL, member_id uuid NOT NULL REFERENCES members(id),
  assignment_id uuid REFERENCES workout_assignments(id), day_label text,
  logged jsonb NOT NULL DEFAULT '[]', completed boolean NOT NULL DEFAULT false,
  at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE diet_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL, member_id uuid NOT NULL REFERENCES members(id),
  trainer_id uuid REFERENCES users(id), targets jsonb NOT NULL DEFAULT '{}', meals jsonb NOT NULL DEFAULT '[]',
  active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE member_metrics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL, member_id uuid NOT NULL REFERENCES members(id),
  kind text NOT NULL, value numeric(10,2) NOT NULL, at date NOT NULL DEFAULT current_date
);

CREATE TABLE class_types (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name text NOT NULL, description text, default_capacity int NOT NULL DEFAULT 20
);
CREATE TABLE class_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL, class_type_id uuid NOT NULL REFERENCES class_types(id),
  branch_id uuid REFERENCES branches(id), instructor_id uuid REFERENCES users(id),
  starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL, capacity int NOT NULL
);
CREATE TABLE bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL, class_session_id uuid NOT NULL REFERENCES class_sessions(id),
  member_id uuid NOT NULL REFERENCES members(id),
  status text NOT NULL DEFAULT 'booked', -- booked cancelled waitlisted attended no_show
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(class_session_id, member_id)
);

CREATE TABLE announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  title text NOT NULL, body text NOT NULL, audience text NOT NULL DEFAULT 'all',
  created_by uuid, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE notification_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid REFERENCES tenants(id) ON DELETE CASCADE,
  key text NOT NULL, channel text NOT NULL DEFAULT 'in_app', subject text, body text NOT NULL
);
CREATE TABLE notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid, user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  channel text NOT NULL DEFAULT 'in_app', title text NOT NULL, body text NOT NULL,
  status text NOT NULL DEFAULT 'delivered', read_at timestamptz, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL, gym_name text NOT NULL, city text, size text, phone text, email text,
  requirement text, source text NOT NULL DEFAULT 'website', consent boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'New', -- New Contacted Demo Scheduled Proposal Sent Negotiation Won Lost
  notes jsonb NOT NULL DEFAULT '[]', created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE support_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid, requester_id uuid, subject text NOT NULL, body text,
  status text NOT NULL DEFAULT 'open', priority text NOT NULL DEFAULT 'normal',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE audit_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tenant_id uuid, actor_id uuid, actor_name text, action text NOT NULL,
  entity text, entity_id text, before jsonb, after jsonb, at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_users_tenant ON users(tenant_id);
CREATE INDEX idx_members_tenant ON members(tenant_id, status);
CREATE INDEX idx_subs_tenant ON member_subscriptions(tenant_id, status);
CREATE INDEX idx_invoices_tenant ON invoices(tenant_id, status);
CREATE INDEX idx_payments_tenant ON payments(tenant_id);
CREATE INDEX idx_attendance_tenant ON attendance_events(tenant_id, at);
CREATE INDEX idx_audit_tenant ON audit_log(tenant_id, at);
CREATE INDEX idx_notifications_user ON notifications(user_id, read_at);
CREATE INDEX idx_bookings_session ON bookings(class_session_id, status);
