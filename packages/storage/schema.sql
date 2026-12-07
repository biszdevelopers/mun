CREATE TABLE IF NOT EXISTS auth_logins (
  id text PRIMARY KEY, state text NOT NULL, payload text NOT NULL, "expiresAt" double precision NOT NULL
);
CREATE INDEX IF NOT EXISTS auth_logins_expiry ON auth_logins ("expiresAt");
CREATE TABLE IF NOT EXISTS auth_sessions (
  id text PRIMARY KEY, subject text NOT NULL, payload text NOT NULL,
  "accessExpiresAt" double precision NOT NULL, "expiresAt" double precision NOT NULL,
  "refreshOwner" text, "refreshUntil" double precision
);
CREATE INDEX IF NOT EXISTS auth_sessions_expiry ON auth_sessions ("expiresAt");
CREATE TABLE IF NOT EXISTS profile_pictures (
  issuer text NOT NULL, subject text NOT NULL, source text NOT NULL,
  content_type text NOT NULL, image bytea NOT NULL, updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (issuer, subject)
);
CREATE TABLE IF NOT EXISTS remote_documents (
  url text PRIMARY KEY, body bytea NOT NULL, content_type text,
  etag text, last_modified text, checked_at timestamptz NOT NULL DEFAULT now()
);
-- Form definitions now come from the UUID-keyed RAM catalog. Only drop the
-- retired registry when it is empty so a deploy can never destroy rows.
DO $$
BEGIN
  IF to_regclass('applications') IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM applications) THEN
      DROP TABLE applications;
    END IF;
  END IF;
END $$;
CREATE TABLE IF NOT EXISTS guest_sessions (
  id_hash text PRIMARY KEY,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS application_drafts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  guest_id text NOT NULL REFERENCES guest_sessions(id_hash),
  form_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'submitted')),
  started_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (guest_id, form_id)
);
ALTER TABLE application_drafts ADD COLUMN IF NOT EXISTS user_id text;
ALTER TABLE application_drafts ADD COLUMN IF NOT EXISTS submitted_at timestamptz;
ALTER TABLE application_drafts DROP CONSTRAINT IF EXISTS application_drafts_status_check;
ALTER TABLE application_drafts ADD CONSTRAINT application_drafts_status_check CHECK (status IN ('in_progress', 'submitted'));
CREATE UNIQUE INDEX IF NOT EXISTS application_drafts_user_form ON application_drafts (user_id, form_id) WHERE user_id IS NOT NULL;
CREATE TABLE IF NOT EXISTS draft_answers (
  draft_id uuid NOT NULL REFERENCES application_drafts(id) ON DELETE CASCADE,
  field_id text NOT NULL,
  field_type text NOT NULL CHECK (field_type IN ('text', 'number', 'multiple', 'radio', 'multiselect')),
  text_value text,
  number_value double precision,
  text_values text[],
  PRIMARY KEY (draft_id, field_id, field_type),
  CHECK ((field_type IN ('text', 'radio') AND number_value IS NULL AND text_values IS NULL) OR
    (field_type = 'number' AND text_value IS NULL AND text_values IS NULL) OR
    (field_type IN ('multiple', 'multiselect') AND text_value IS NULL AND number_value IS NULL)),
  CHECK (number_value IS NULL OR number_value NOT IN ('NaN'::float8, 'Infinity'::float8, '-Infinity'::float8))
);
ALTER TABLE draft_answers ADD COLUMN IF NOT EXISTS text_values text[];
ALTER TABLE draft_answers DROP CONSTRAINT IF EXISTS draft_answers_field_type_check;
ALTER TABLE draft_answers ADD CONSTRAINT draft_answers_field_type_check CHECK (field_type IN ('text', 'number', 'multiple', 'radio', 'multiselect'));
ALTER TABLE draft_answers DROP CONSTRAINT IF EXISTS draft_answers_check;
ALTER TABLE draft_answers ADD CONSTRAINT draft_answers_check CHECK (
  (field_type IN ('text', 'radio') AND number_value IS NULL AND text_values IS NULL) OR
  (field_type = 'number' AND text_value IS NULL AND text_values IS NULL) OR
  (field_type IN ('multiple', 'multiselect') AND text_value IS NULL AND number_value IS NULL)
);
