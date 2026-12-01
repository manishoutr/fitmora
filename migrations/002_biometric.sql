-- Biometric (fingerprint) attendance: device registry, enrolment mapping, idempotent event log.
-- Privacy: FITORA stores only the device's numeric user ID for a member. No fingerprint images or templates ever leave the device.

CREATE TABLE biometric_devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  branch_id uuid REFERENCES branches(id),
  name text NOT NULL,
  model text,
  api_key_hash text NOT NULL UNIQUE,
  api_key_prefix text NOT NULL,
  status text NOT NULL DEFAULT 'active', -- active disabled
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_biodev_tenant ON biometric_devices(tenant_id);

CREATE TABLE member_biometric_enrolments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  member_id uuid NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  device_id uuid NOT NULL REFERENCES biometric_devices(id) ON DELETE CASCADE,
  device_user_id text NOT NULL,
  consented_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(device_id, device_user_id)
);
CREATE INDEX idx_bioenrol_member ON member_biometric_enrolments(member_id);

CREATE TABLE biometric_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  device_id uuid NOT NULL REFERENCES biometric_devices(id),
  device_event_id text NOT NULL,
  device_user_id text NOT NULL,
  member_id uuid REFERENCES members(id),
  occurred_at timestamptz NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now(),
  result text NOT NULL, -- ok denied_unknown_user denied_expired denied_duplicate denied_suspended
  UNIQUE(device_id, device_event_id)
);
CREATE INDEX idx_bioevents_tenant ON biometric_events(tenant_id, occurred_at);
