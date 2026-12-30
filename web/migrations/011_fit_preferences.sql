-- Null reviews belong to historical rows. An empty review is explicitly unrated.
ALTER TABLE profile_items ADD COLUMN IF NOT EXISTS wear_review jsonb;
ALTER TABLE shopper_profiles ADD COLUMN IF NOT EXISTS polo_preferences jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE club_passports ADD COLUMN IF NOT EXISTS detail_opt_in boolean NOT NULL DEFAULT false;
