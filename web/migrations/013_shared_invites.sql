ALTER TABLE club_players ADD COLUMN IF NOT EXISTS by_name boolean NOT NULL DEFAULT false;
CREATE TABLE IF NOT EXISTS club_review (
 id uuid PRIMARY KEY, event uuid NOT NULL REFERENCES club_events(id) ON DELETE CASCADE,
 entered text NOT NULL, choice text NOT NULL, created timestamptz NOT NULL DEFAULT now(),
 UNIQUE(event,entered,choice)
);
