-- Run as migration owner after 005. Only the operator can designate an inbox.
BEGIN;
CREATE TABLE tf.platform_invite (
 singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
 email text NOT NULL CHECK (email = lower(trim(email))),
 valid_until timestamptz NOT NULL DEFAULT now() + interval '24 hours',
 sent_at timestamptz,
 code_hash text,
 claimed_at timestamptz
);
REVOKE ALL ON tf.platform_invite FROM PUBLIC, tf_runtime;
GRANT SELECT, UPDATE(sent_at,code_hash,claimed_at) ON tf.platform_invite TO tf_runtime;
COMMIT;
