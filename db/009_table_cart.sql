ALTER TABLE tf.dining_tables
  ADD COLUMN IF NOT EXISTS cart_guest_hash text,
  ADD COLUMN IF NOT EXISTS cart_until timestamptz;
