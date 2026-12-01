ALTER TABLE support_tickets ADD COLUMN IF NOT EXISTS reply text, ADD COLUMN IF NOT EXISTS answered_at timestamptz;
