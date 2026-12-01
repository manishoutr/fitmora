ALTER TABLE workout_sessions ADD COLUMN IF NOT EXISTS duration_s integer;
ALTER TABLE workout_sessions ADD COLUMN IF NOT EXISTS volume_kg numeric(12,1);
