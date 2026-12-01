ALTER TABLE class_sessions ADD COLUMN IF NOT EXISTS cancelled boolean NOT NULL DEFAULT false;
