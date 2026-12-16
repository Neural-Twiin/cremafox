ALTER TABLE shots ADD COLUMN creation_key TEXT;
CREATE UNIQUE INDEX shots_person_creation_key ON shots (person_id, creation_key);

ALTER TABLE shots ADD COLUMN seq INTEGER;
UPDATE shots SET seq = (
  SELECT COUNT(*) FROM shots AS s2
  WHERE s2.created_at < shots.created_at
     OR (s2.created_at = shots.created_at AND s2.id <= shots.id)
);
CREATE UNIQUE INDEX shots_seq ON shots (seq);

ALTER TABLE ratings ADD COLUMN op_id TEXT;
UPDATE ratings SET op_id = 'legacy' || shot_id WHERE op_id IS NULL;
