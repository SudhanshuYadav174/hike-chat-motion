CREATE TABLE IF NOT EXISTS accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username text NOT NULL UNIQUE,
  email text NOT NULL UNIQUE,
  password_hash text,
  google_id text UNIQUE,
  disabled boolean NOT NULL DEFAULT false,
  bio text, status text, phone text,
  avatar bytea, avatar_type text, avatar_version uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS sessions (
  digest text PRIMARY KEY,
  account uuid NOT NULL REFERENCES accounts ON DELETE CASCADE,
  expires timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires);

CREATE TABLE IF NOT EXISTS friends (
  a uuid REFERENCES accounts, b uuid REFERENCES accounts,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (a,b), CHECK (a < b)
);
CREATE INDEX IF NOT EXISTS friends_b ON friends(b);
CREATE TABLE IF NOT EXISTS invitations (
  sender uuid REFERENCES accounts, recipient uuid REFERENCES accounts,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (sender,recipient), CHECK (sender <> recipient)
);
CREATE UNIQUE INDEX IF NOT EXISTS single_invite ON invitations(least(sender,recipient),greatest(sender,recipient));
CREATE TABLE IF NOT EXISTS blocks (
  sender uuid REFERENCES accounts, recipient uuid REFERENCES accounts,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (sender,recipient), CHECK (sender <> recipient)
);
CREATE TABLE IF NOT EXISTS chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seq bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
  sender uuid NOT NULL REFERENCES accounts,
  recipient uuid NOT NULL REFERENCES accounts,
  body text NOT NULL DEFAULT '',
  sent timestamptz NOT NULL DEFAULT clock_timestamp(),
  removed timestamptz,
  seen boolean NOT NULL DEFAULT false,
  reply uuid REFERENCES chat_messages DEFERRABLE INITIALLY DEFERRED,
  data bytea, filename text, mime text,
  legacy_conversation uuid,
  CHECK(sender <> recipient)
);
CREATE INDEX IF NOT EXISTS chat_pair ON chat_messages(least(sender,recipient),greatest(sender,recipient),seq DESC);
CREATE INDEX IF NOT EXISTS chat_unseen ON chat_messages(recipient,sender) WHERE NOT seen;
