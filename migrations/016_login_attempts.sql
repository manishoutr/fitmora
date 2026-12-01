CREATE TABLE IF NOT EXISTS login_attempts (
  email text NOT NULL,
  at timestamptz NOT NULL DEFAULT now(),
  ok boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS login_attempts_email_at ON login_attempts(email, at);
