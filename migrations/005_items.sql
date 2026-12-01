CREATE TABLE IF NOT EXISTS items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name text NOT NULL, description text, unit text NOT NULL DEFAULT 'nos',
  rate numeric(12,2) NOT NULL DEFAULT 0, tax_pct numeric(5,2) NOT NULL DEFAULT 18,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(tenant_id, name)
);
