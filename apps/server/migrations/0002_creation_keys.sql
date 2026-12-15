CREATE TABLE creation_keys (
  household_id TEXT NOT NULL REFERENCES households(id) ON DELETE RESTRICT,
  scope        TEXT NOT NULL CHECK (scope IN ('grinder', 'bag')),
  key          TEXT NOT NULL,
  outcome      TEXT NOT NULL CHECK (outcome IN ('created', 'refused')),
  record_id    TEXT,
  created_at   TEXT NOT NULL,
  PRIMARY KEY (household_id, scope, key),
  CHECK ((outcome = 'created') = (record_id IS NOT NULL))
);
