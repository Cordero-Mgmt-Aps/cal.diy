-- Read-only isolation checks. Run as `postgres` on the target project:
--
--   psql "<admin connection string>" -At -v ON_ERROR_STOP=1 -v schema_name=calcom -f verify.sql > snapshot.txt
--
-- Run it once before bootstrap.sql and once after the smoke test, then
-- `diff before.txt after.txt`. Section (a) must not change; (b) is a sanity
-- check of what was deployed; (c) must print nothing under its header.

\if :{?schema_name}
\else
  \set schema_name calcom
\endif

\echo '== (a) objects outside the target schema =='

SELECT 'schema ' || n.nspname::text
FROM pg_namespace n
WHERE n.nspname <> :'schema_name'
  AND n.nspname NOT LIKE 'pg\_toast%'
  AND n.nspname NOT LIKE 'pg\_temp%'
ORDER BY 1;

SELECT 'relation ' || n.nspname::text || '.' || c.relname::text || ' kind=' || c.relkind::text
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname <> :'schema_name'
  AND n.nspname NOT LIKE 'pg\_toast%'
  AND n.nspname NOT LIKE 'pg\_temp%'
ORDER BY 1;

SELECT 'enum ' || n.nspname::text || '.' || t.typname::text
FROM pg_type t
JOIN pg_namespace n ON n.oid = t.typnamespace
WHERE t.typtype = 'e'
  AND n.nspname <> :'schema_name'
ORDER BY 1;

SELECT 'function ' || n.nspname::text || '.' || p.proname::text || '(' || pg_get_function_identity_arguments(p.oid)::text || ')'
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname <> :'schema_name'
  AND n.nspname NOT LIKE 'pg\_toast%'
  AND n.nspname NOT LIKE 'pg\_temp%'
ORDER BY 1;

SELECT 'trigger ' || n.nspname::text || '.' || c.relname::text || '.' || tg.tgname::text
FROM pg_trigger tg
JOIN pg_class c ON c.oid = tg.tgrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE NOT tg.tgisinternal
  AND n.nspname <> :'schema_name'
ORDER BY 1;

SELECT 'extension ' || e.extname::text || ' schema=' || n.nspname::text
FROM pg_extension e
JOIN pg_namespace n ON n.oid = e.extnamespace
ORDER BY 1;

SELECT 'grant ' || g.grantee::text || ' ' || g.privilege_type::text || ' on ' || g.table_schema::text || '.' || g.table_name::text
FROM information_schema.role_table_grants g
WHERE g.table_schema <> :'schema_name'
  AND g.table_schema NOT IN ('pg_catalog', 'information_schema')
ORDER BY 1;

\echo '== (b) object counts in the target schema =='

SELECT 'tables ' || count(*)::text
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = :'schema_name' AND c.relkind IN ('r', 'p');

SELECT 'views ' || count(*)::text
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = :'schema_name' AND c.relkind IN ('v', 'm');

SELECT 'enums ' || count(*)::text
FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace
WHERE n.nspname = :'schema_name' AND t.typtype = 'e';

SELECT 'sequences ' || count(*)::text
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = :'schema_name' AND c.relkind = 'S';

SELECT 'functions ' || count(*)::text
FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = :'schema_name';

SELECT 'triggers ' || count(*)::text
FROM pg_trigger tg
JOIN pg_class c ON c.oid = tg.tgrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE NOT tg.tgisinternal AND n.nspname = :'schema_name';

\echo '== (c) anon and authenticated privileges on the target schema (expected: none) =='

SELECT 'schema ' || r.rolname::text || ' ' || p.priv::text
FROM pg_roles r
CROSS JOIN (VALUES ('USAGE'), ('CREATE')) AS p(priv)
WHERE r.rolname IN ('anon', 'authenticated')
  AND CASE
    WHEN EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = :'schema_name')
      THEN has_schema_privilege(r.rolname, :'schema_name', p.priv)
    ELSE false
  END
ORDER BY 1;

SELECT 'table ' || g.grantee::text || ' ' || g.privilege_type::text || ' on ' || g.table_name::text
FROM information_schema.role_table_grants g
WHERE g.table_schema = :'schema_name'
  AND g.grantee IN ('anon', 'authenticated')
ORDER BY 1;

\echo '== end =='
