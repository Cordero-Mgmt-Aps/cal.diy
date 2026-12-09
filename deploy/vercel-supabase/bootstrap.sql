-- Creates the private application role and schema for cal.diy on a Supabase project.
-- Run once per target project, connected as the `postgres` user. Safe to re-run
-- after `DROP SCHEMA calcom CASCADE`: an existing role is reused (its password is
-- left unchanged), while an existing schema makes the script fail on purpose.
--
--   psql "<admin connection string>" \
--     -v app_role=calcom_app -v schema_name=calcom -v app_password="<from your password manager>" \
--     -f bootstrap.sql
--
-- Never put the password in a file or in shell history you keep.

\set ON_ERROR_STOP on

SELECT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'app_role') AS role_exists \gset

BEGIN;

\if :role_exists
\echo Role :app_role already exists, reusing it
\else
CREATE ROLE :"app_role" LOGIN PASSWORD :'app_password';
\endif

-- On Supabase `postgres` is not a superuser, so it needs membership in the role
-- to create a schema owned by it.
GRANT :"app_role" TO CURRENT_USER;

CREATE SCHEMA :"schema_name" AUTHORIZATION :"app_role";

REVOKE ALL ON SCHEMA :"schema_name" FROM PUBLIC;

-- The Supabase API roles do not exist on a plain local Postgres, so build the
-- statement from the roles that are actually present.
SELECT format(
  'REVOKE ALL ON SCHEMA %I FROM %s',
  :'schema_name',
  string_agg(quote_ident(rolname), ', ')
)
FROM pg_roles
WHERE rolname IN ('anon', 'authenticated', 'service_role')
HAVING count(*) > 0
\gexec

-- Safety net: the application role must never create objects in another
-- application's schema. This does not touch grants held by other roles.
REVOKE CREATE ON SCHEMA public FROM :"app_role";

-- The transaction pooler (port 6543) drops session-level SET and startup
-- options, so the search_path has to be stored on the role itself.
ALTER ROLE :"app_role" SET search_path = :"schema_name", extensions;

COMMIT;
