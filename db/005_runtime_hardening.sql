-- Dedicated tf_runtime must already exist and have no owner / BYPASSRLS membership.
REVOKE ALL ON ALL TABLES IN SCHEMA tf FROM tf_runtime;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA tf FROM PUBLIC;
GRANT USAGE ON SCHEMA tf TO tf_runtime;
GRANT SELECT,INSERT,UPDATE ON tf.restaurants,tf.accounts TO tf_runtime;
GRANT SELECT,INSERT,UPDATE,DELETE ON tf.rate_limits,tf.email_challenges,tf.mfa_pending TO tf_runtime;
GRANT SELECT,INSERT,DELETE ON tf.sessions TO tf_runtime;
GRANT SELECT,INSERT,UPDATE ON tf.menu,tf.dining_tables,tf.dining_sessions,tf.orders,tf.order_items,tf.calls,tf.offers,tf.invoices,tf.subscription_orders TO tf_runtime;
GRANT SELECT,INSERT,UPDATE,DELETE ON tf.selections TO tf_runtime;
GRANT SELECT,INSERT ON tf.payments,tf.qr_directory TO tf_runtime;
GRANT INSERT ON tf.audit TO tf_runtime;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA tf TO tf_runtime;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA tf TO tf_runtime;
