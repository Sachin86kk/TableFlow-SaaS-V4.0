// Transaction-local tenant context for explicit predicates and RLS policies.
// Never rely on RLS alone: owner connections can bypass policies.
export function tenantBatch(sql,id,...queries){
  if(!id)throw new Error("Missing restaurant context");
  return sql.transaction([sql`SELECT set_config('tf.tenant',${id},true)`,...queries]);
}
