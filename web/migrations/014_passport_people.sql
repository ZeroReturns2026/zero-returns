-- Access is one-way. Only a signed-in owner can approve an identified viewer.
CREATE TABLE IF NOT EXISTS passport_people (
 id uuid PRIMARY KEY,
 invite uuid UNIQUE,
 kind text NOT NULL CHECK(kind IN ('request','offer')),
 owner_id integer REFERENCES auth_users(id) ON DELETE CASCADE,
 viewer_id integer REFERENCES auth_users(id) ON DELETE CASCADE,
 owner_name text,
 viewer_name text,
 reference text,
 expires timestamptz NOT NULL DEFAULT now()+interval '7 days',
 approved timestamptz,
 created timestamptz NOT NULL DEFAULT now(),
 CHECK(owner_id IS DISTINCT FROM viewer_id),
 CHECK((owner_id IS NULL)=(owner_name IS NULL)),
 CHECK((viewer_id IS NULL)=(viewer_name IS NULL)),
 CHECK(approved IS NULL OR (owner_id IS NOT NULL AND viewer_id IS NOT NULL AND invite IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS passport_active_pair ON passport_people(owner_id,viewer_id) WHERE approved IS NOT NULL;
CREATE INDEX IF NOT EXISTS passport_viewer ON passport_people(viewer_id);
CREATE INDEX IF NOT EXISTS passport_owner ON passport_people(owner_id);
