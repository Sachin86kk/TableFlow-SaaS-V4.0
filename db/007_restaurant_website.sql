-- Public website settings only. No billing, staff or guest details belong here.
ALTER TABLE tf.restaurants ADD COLUMN IF NOT EXISTS website jsonb NOT NULL DEFAULT '{}'::jsonb;
