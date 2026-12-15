CREATE TABLE households (
  id TEXT PRIMARY KEY NOT NULL,
  created_at TEXT NOT NULL,
  name TEXT NOT NULL
);

CREATE TABLE logins (
  id TEXT PRIMARY KEY NOT NULL,
  created_at TEXT NOT NULL,
  household_id TEXT NOT NULL UNIQUE REFERENCES households(id) ON DELETE RESTRICT,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL
);

CREATE TABLE people (
  id TEXT PRIMARY KEY NOT NULL,
  created_at TEXT NOT NULL,
  household_id TEXT NOT NULL REFERENCES households(id) ON DELETE RESTRICT,
  display_name TEXT NOT NULL,
  language TEXT NOT NULL CHECK (language IN ('en','fr')),
  target_ratio REAL NOT NULL,
  target_time_min_s INTEGER NOT NULL,
  target_time_max_s INTEGER NOT NULL,
  creation_key TEXT NOT NULL
);
CREATE UNIQUE INDEX people_creation ON people(household_id, creation_key);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY NOT NULL,
  created_at TEXT NOT NULL,
  login_id TEXT NOT NULL REFERENCES logins(id) ON DELETE RESTRICT,
  active_person_id TEXT REFERENCES people(id) ON DELETE RESTRICT,
  selection_revision INTEGER NOT NULL DEFAULT 0 CHECK (selection_revision >= 0),
  last_used_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE INDEX sessions_expiry ON sessions(expires_at);

CREATE TABLE grinders (
  id TEXT PRIMARY KEY NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  archived_at TEXT,
  household_id TEXT NOT NULL REFERENCES households(id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  step_size REAL NOT NULL,
  finer_is TEXT NOT NULL CHECK (finer_is IN ('lower','higher')),
  min_setting REAL,
  max_setting REAL
);

CREATE TABLE coffees (
  id TEXT PRIMARY KEY NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  archived_at TEXT,
  household_id TEXT NOT NULL REFERENCES households(id) ON DELETE RESTRICT,
  roaster TEXT NOT NULL,
  name TEXT NOT NULL,
  origin TEXT,
  process TEXT,
  roast_level TEXT
);

CREATE TABLE coffee_bags (
  id TEXT PRIMARY KEY NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  archived_at TEXT,
  coffee_id TEXT NOT NULL REFERENCES coffees(id) ON DELETE RESTRICT,
  roast_date TEXT,
  opened_date TEXT
);
CREATE INDEX bags_coffee ON coffee_bags(coffee_id);

CREATE TABLE shots (
  id TEXT PRIMARY KEY NOT NULL,
  created_at TEXT NOT NULL,
  person_id TEXT NOT NULL REFERENCES people(id) ON DELETE RESTRICT,
  bag_id TEXT NOT NULL REFERENCES coffee_bags(id) ON DELETE RESTRICT,
  grinder_id TEXT NOT NULL REFERENCES grinders(id) ON DELETE RESTRICT,
  grind REAL NOT NULL,
  dose_g REAL NOT NULL,
  yield_g REAL NOT NULL,
  time_s REAL NOT NULL,
  note TEXT
);
CREATE INDEX shots_history ON shots(person_id, bag_id, created_at);
CREATE INDEX shots_bag ON shots(bag_id);
CREATE INDEX shots_grinder ON shots(grinder_id);

CREATE TABLE ratings (
  id TEXT PRIMARY KEY NOT NULL,
  created_at TEXT NOT NULL,
  shot_id TEXT NOT NULL UNIQUE REFERENCES shots(id) ON DELETE RESTRICT,
  taste INTEGER NOT NULL,
  strength INTEGER NOT NULL,
  overall INTEGER NOT NULL
);

CREATE TABLE suggestions (
  id TEXT PRIMARY KEY NOT NULL,
  created_at TEXT NOT NULL,
  shot_id TEXT NOT NULL UNIQUE REFERENCES shots(id) ON DELETE RESTRICT,
  kind TEXT NOT NULL,
  reason_key TEXT NOT NULL,
  variable TEXT,
  from_value REAL,
  to_value REAL,
  CHECK (
    (kind = 'keep' AND variable IS NULL AND from_value IS NULL AND to_value IS NULL)
    OR (kind = 'adjust' AND variable IS NOT NULL AND variable IN ('grind','yield')
      AND from_value IS NOT NULL AND to_value IS NOT NULL)
  )
);

CREATE TABLE favourites (
  id TEXT PRIMARY KEY NOT NULL,
  created_at TEXT NOT NULL,
  person_id TEXT NOT NULL REFERENCES people(id) ON DELETE RESTRICT,
  coffee_id TEXT NOT NULL REFERENCES coffees(id) ON DELETE RESTRICT,
  shot_id TEXT NOT NULL REFERENCES shots(id) ON DELETE RESTRICT,
  active_from TEXT NOT NULL,
  replaced_at TEXT
);
CREATE UNIQUE INDEX active_favourite ON favourites(person_id, coffee_id) WHERE replaced_at IS NULL;
