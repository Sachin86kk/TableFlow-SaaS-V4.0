-- Execute as migration owner AFTER creating a dedicated tf_runtime LOGIN role (no membership in owner roles).
GRANT USAGE ON SCHEMA tf TO tf_runtime;
GRANT SELECT,INSERT,UPDATE ON tf.restaurants,tf.accounts,tf.rate_limits TO tf_runtime;
GRANT SELECT,INSERT,DELETE ON tf.sessions TO tf_runtime;
GRANT SELECT,INSERT,UPDATE,DELETE ON tf.menu,tf.dining_tables,tf.dining_sessions,tf.orders,tf.order_items,tf.calls,tf.offers,tf.selections,tf.invoices,tf.payments TO tf_runtime;
GRANT SELECT,INSERT ON tf.qr_directory TO tf_runtime;
GRANT INSERT ON tf.audit TO tf_runtime;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA tf TO tf_runtime;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA tf FROM PUBLIC;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA tf TO tf_runtime;
