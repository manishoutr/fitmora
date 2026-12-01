ALTER TABLE items
  ADD COLUMN IF NOT EXISTS track_stock boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS stock_qty int NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS low_stock_at int NOT NULL DEFAULT 5;
CREATE TABLE IF NOT EXISTS stock_moves (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  item_id uuid NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  delta int NOT NULL,
  reason text NOT NULL, -- sale, restock, adjust
  ref text,
  actor_id uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS stock_moves_tenant_item ON stock_moves(tenant_id, item_id);
