-- Preserve existing verified records and keep unmatched labels out of comparisons.
ALTER TABLE club_passports ADD COLUMN IF NOT EXISTS private_labels jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE profile_items ADD COLUMN IF NOT EXISTS pending_label boolean NOT NULL DEFAULT false;
