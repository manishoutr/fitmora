-- Idempotency keys for form actions (double-click / retry / resubmit safety)
CREATE TABLE IF NOT EXISTS action_dedupe (
  tenant_id uuid NOT NULL,
  dedupe_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, dedupe_key)
);
