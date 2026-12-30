-- Additive tables only. The legacy profile and login IDs remain authoritative.
CREATE TABLE IF NOT EXISTS club_events (
 id uuid PRIMARY KEY, owner integer NOT NULL REFERENCES auth_users(id),
 title text NOT NULL, club text NOT NULL, product text NOT NULL,
 deadline date NOT NULL, locked boolean NOT NULL DEFAULT false,
 created timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS club_by_owner ON club_events(owner,created DESC);
CREATE TABLE IF NOT EXISTS club_players (
 token uuid PRIMARY KEY, event uuid NOT NULL REFERENCES club_events(id),
 code text NOT NULL, num integer NOT NULL, player text NOT NULL, role text NOT NULL,
 size text CHECK(size IN ('S','M','L','XL','2XL','Try-on')),
 outcome text CHECK(outcome IN ('Just right','Too small','Too large')),
 rev integer NOT NULL DEFAULT 0, UNIQUE(event,num), UNIQUE(event,code)
);
CREATE TABLE IF NOT EXISTS club_passports (
 uid integer PRIMARY KEY REFERENCES auth_users(id) ON DELETE CASCADE,
 consent boolean NOT NULL DEFAULT false, source uuid REFERENCES club_events(id),
 rev integer NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS club_attribution ON club_passports(source);
ALTER TABLE profile_items ADD COLUMN IF NOT EXISTS club_favorite boolean NOT NULL DEFAULT false;
CREATE UNIQUE INDEX IF NOT EXISTS club_favorite_style ON profile_items(profile_id,brand,product_name) WHERE club_favorite;
