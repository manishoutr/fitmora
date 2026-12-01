-- Manual check-in approval requests (front desk asks, owner/manager decides)
CREATE TABLE IF NOT EXISTS checkin_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  member_id uuid NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  branch_id uuid REFERENCES branches(id),
  note text,
  status text NOT NULL DEFAULT 'pending', -- pending approved denied
  requested_by uuid,
  decided_by uuid,
  decided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_checkin_req_tenant ON checkin_requests(tenant_id, status, created_at);
