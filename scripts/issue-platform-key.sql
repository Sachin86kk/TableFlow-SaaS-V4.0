-- Run privately as the database owner. Only an existing, unused invitation qualifies.
WITH secret AS MATERIALIZED (
  SELECT replace(gen_random_uuid()::text,'-','') AS token
)
UPDATE tf.platform_invite AS invitation
SET code_hash=encode(sha256(convert_to('platform-setup:' || secret.token,'UTF8')),'hex'),
    valid_until=now()+interval '15 minutes', sent_at=NULL
FROM secret
WHERE invitation.claimed_at IS NULL
  AND NOT EXISTS (SELECT 1 FROM tf.accounts WHERE role='SUPER_ADMIN' OR email=invitation.email)
RETURNING invitation.email, secret.token AS setup_key, invitation.valid_until;
