-- Tables de l'espace client Cyclo'Fix.
-- Ce script peut être relancé sans risque : il ne crée que ce qui manque.

-- Les comptes clients. L'email est toujours rangé en minuscules (un email = un compte).
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  first_name    TEXT NOT NULL,
  last_name     TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE CHECK (email = lower(email)),
  password_hash TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Les codes « mot de passe oublié » : un seul code par compte.
-- Redemander un code remplace l'ancien ; un code utilisé est supprimé.
CREATE TABLE IF NOT EXISTS password_reset_codes (
  user_id         INTEGER PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  code            CHAR(6) NOT NULL,
  expires_at      TIMESTAMPTZ NOT NULL,
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Les connexions en cours (sessions), au format attendu par connect-pg-simple.
CREATE TABLE IF NOT EXISTS "session" (
  sid    VARCHAR PRIMARY KEY,
  sess   JSON NOT NULL,
  expire TIMESTAMP(6) NOT NULL
);
CREATE INDEX IF NOT EXISTS session_expire_idx ON "session" (expire);
