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

ALTER TABLE accounts ADD COLUMN IF NOT EXISTS verified_at timestamptz;
CREATE TABLE IF NOT EXISTS verification_requests (
  email text PRIMARY KEY,
  digest text NOT NULL UNIQUE,
  account uuid REFERENCES accounts ON DELETE CASCADE,
  username text, password_hash text,
  attempts integer NOT NULL DEFAULT 0,
  sent_at timestamptz NOT NULL DEFAULT now(),
  expires timestamptz NOT NULL DEFAULT now()+interval '5 minutes'
);
CREATE INDEX IF NOT EXISTS verification_expiry ON verification_requests(expires);

ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS sticker text;
CREATE TABLE IF NOT EXISTS reactions (
  message uuid REFERENCES chat_messages ON DELETE CASCADE,
  account uuid REFERENCES accounts ON DELETE CASCADE,
  emoji text NOT NULL,
  PRIMARY KEY (message,account)
);

ALTER TABLE accounts ADD COLUMN IF NOT EXISTS last_seen timestamptz;
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS share_activity boolean NOT NULL DEFAULT true;
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS share_reads boolean NOT NULL DEFAULT true;
ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS receipt boolean NOT NULL DEFAULT false;
ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS sealed text;
CREATE TABLE IF NOT EXISTS chat_keys (
  account uuid PRIMARY KEY REFERENCES accounts ON DELETE CASCADE,
  public_key text NOT NULL,
  wrapped text NOT NULL
);

-- Group names and membership are metadata. Only encrypted message copies are stored.
CREATE TABLE IF NOT EXISTS chat_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 60),
  owner uuid NOT NULL REFERENCES accounts,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS group_members (
  room uuid NOT NULL REFERENCES chat_groups ON DELETE CASCADE,
  account uuid NOT NULL REFERENCES accounts,
  joined timestamptz NOT NULL DEFAULT clock_timestamp(),
  since_seq bigint NOT NULL DEFAULT 0,
  read_seq bigint NOT NULL DEFAULT 0,
  PRIMARY KEY (room,account)
);
CREATE INDEX IF NOT EXISTS group_members_user ON group_members(account);
CREATE TABLE IF NOT EXISTS group_messages (
  id uuid PRIMARY KEY,
  seq bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
  room uuid NOT NULL REFERENCES chat_groups ON DELETE CASCADE,
  sender uuid NOT NULL REFERENCES accounts,
  sent timestamptz NOT NULL DEFAULT clock_timestamp(),
  copies jsonb NOT NULL
);
CREATE INDEX IF NOT EXISTS group_history ON group_messages(room,seq DESC);
