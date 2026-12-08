-- Apply alongside the Crowdfunding release that uses server-side RPCs.
BEGIN;
DO $migration$
DECLARE
  target regclass;
  columns_sql text;
  client_role text;
BEGIN
  FOREACH target IN ARRAY ARRAY['public.bank_accounts'::regclass, 'public.kyc'::regclass]
  LOOP
    SELECT string_agg(quote_ident(attname), ', ' ORDER BY attnum)
      INTO columns_sql FROM pg_attribute
      WHERE attrelid = target AND attnum > 0 AND NOT attisdropped;
    EXECUTE format('REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE %s FROM PUBLIC, anon, authenticated', target);
    EXECUTE format('REVOKE INSERT (%s), UPDATE (%s) ON TABLE %s FROM PUBLIC, anon, authenticated', columns_sql, columns_sql, target);
    FOREACH client_role IN ARRAY ARRAY['anon', 'authenticated']
    LOOP
      IF has_any_column_privilege(client_role, target, 'INSERT,UPDATE')
         OR has_table_privilege(client_role, target, 'DELETE,TRUNCATE') THEN
        RAISE EXCEPTION 'Client write privileges remain for % on %', client_role, target;
      END IF;
    END LOOP;
  END LOOP;
END
$migration$;
COMMIT;
