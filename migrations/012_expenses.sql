-- Item 8: expenses for P&L and daily cash reports
CREATE TABLE IF NOT EXISTS expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id),
  category text NOT NULL DEFAULT 'general',
  amount numeric(10,2) NOT NULL CHECK (amount > 0),
  note text,
  spent_on date NOT NULL DEFAULT current_date,
  created_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_expenses_tenant_month ON expenses(tenant_id, spent_on);
