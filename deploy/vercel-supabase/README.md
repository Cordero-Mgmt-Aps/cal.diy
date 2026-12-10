# Deploying cal.diy to Vercel with a private Supabase schema

This runbook deploys the web app to Vercel and keeps its database in a private schema (`calcom`) of a Supabase project that hosts other applications. The app connects with its own role (`calcom_app`), which can only see its own schema.

Everything below is run by a person. Do not paste connection strings or passwords into files, tickets or chat.

## 1. Two Supabase targets

| Target | Used by | Notes |
| --- | --- | --- |
| Production project | Vercel Production | A shared project that may already host other applications. |
| Development and preview project | Vercel Preview | A separate Supabase project for development and previews. It may be shared with other applications' development environments. |

Both targets are shared. Only the `calcom` schema and the `calcom_app` role belong to this app. Every step in this runbook touches only those two objects, on both targets, and nothing else in the project may be changed, reset, paused or dropped.

Both targets use the schema `calcom` and the role `calcom_app`, each with a different password.

The admin (`postgres`) connection is used only for bootstrap, `verify.sql`, the read-only checks in sections 9 and 10, and rollback. Migrations, the app and tests always connect as `calcom_app`.

Before you change anything on either project, take the isolation snapshot described in section 10.

## 2. Bootstrap each target

Run this once per target as the `postgres` user, using the project's direct or session-pooler admin connection string:

```bash
psql "<admin connection string>" \
  -v app_role=calcom_app \
  -v schema_name=calcom \
  -v app_password="<password from your password manager>" \
  -f deploy/vercel-supabase/bootstrap.sql
```

The password comes from a password manager and is never stored in a file. The script:

- creates the login role `calcom_app`, or reuses it if it already exists (the password of an existing role is left unchanged, and `app_password` is then ignored);
- creates the schema `calcom` owned by that role, and fails if the schema already exists;
- revokes every privilege on `calcom` from `PUBLIC`, `anon`, `authenticated` and `service_role`;
- revokes `CREATE` on `public` from `calcom_app` as a safety net;
- stores `search_path = calcom, extensions` on the role. The transaction pooler drops session-level `SET` and startup options, so the setting has to live on the role.

It stops at the first error. The role check runs before the transaction and everything else runs in one transaction, so a failed run leaves nothing behind.

## 3. Keep the schema out of the Data API

On both projects open Project Settings, Data API, Exposed schemas, and confirm that `calcom` is **not** listed. Do not add it. Otherwise PostgREST would publish the app's tables.

## 4. Connection strings

Format only; fill in the values from the Supabase dashboard (Connect):

```text
DATABASE_URL=postgresql://calcom_app.<project-ref>:<password>@<pooler-host>:6543/postgres?pgbouncer=true&schema=calcom
DATABASE_DIRECT_URL=postgresql://calcom_app.<project-ref>:<password>@<pooler-host>:5432/postgres?schema=calcom
```

- `DATABASE_URL` uses the transaction pooler (port 6543) with `pgbouncer=true`.
- `DATABASE_DIRECT_URL` uses the session pooler on port 5432 of the same host. It is used for migrations. Vercel builds are IPv4-only, and the direct database host needs the IPv4 add-on, so use the session pooler instead.
- URL-encode special characters in the password.
- Right after the `calcom_app` password changes, the pooler can reject the role for a short while (it caches credentials). Retry the login after a minute before assuming the password is wrong, and test a login on both ports before you build the URLs.

## 5. Vercel project settings

| Setting | Value |
| --- | --- |
| Root Directory | `apps/web` (keep "Include source files outside of the Root Directory" enabled) |
| Build Command | `cd ../.. && yarn build` |
| Node.js Version | 22.x |

The root `yarn build` runs `turbo run build --filter=@calcom/web...`. Turbo builds `@calcom/prisma` first (`@calcom/prisma#build` runs `auto-migrations.ts`), so migrations are applied before the web app is built.

The Node.js version must be 22.x. Any other version (for example 26.x) fails the install in the `@calcom/prisma` post-install step with `The property 'options.recursive' is no longer supported`. The setting lives only in the Vercel dashboard (Project Settings, Build and Deployment), not in the repository, so check it before the first deployment.

## 6. Environment variables

Names only. Set values in Vercel, Project Settings, Environment Variables.

Set **per environment**:

- `DATABASE_URL` and `DATABASE_DIRECT_URL`: Production points at the production project, Preview at the development and preview project. Development gets none.

Set in **every** environment (Production, Preview and Development):

- `PRODUCTION_DB_REF`: the production project reference (the `<project-ref>` part of its connection string). The migration guard uses it to refuse a preview build that points at production. Without it, preview builds fail on purpose.

Also required:

- `NEXTAUTH_SECRET`
- `NEXTAUTH_URL`
- `NEXT_PUBLIC_WEBAPP_URL`
- `CALENDSO_ENCRYPTION_KEY`
- `CRON_API_KEY`: authenticates the `/api/cron/*` routes.
- `CRON_SECRET`: Vercel sends it as `Authorization: Bearer <value>` to cron paths. `/api/tasks/cron` and `/api/tasks/cleanup` accept only this variable. The calendar cron routes accept either.
- `ENABLE_ASYNC_TASKER=false`
- `NEXT_PUBLIC_DISABLE_SIGNUP=true` (Production): see "Closing signup" below.

The list above is for Production. Preview needs only:

- `DATABASE_URL` and `DATABASE_DIRECT_URL` (the development and preview project)
- `PRODUCTION_DB_REF`
- `NEXTAUTH_SECRET` and `CALENDSO_ENCRYPTION_KEY`, each with its own value, never Production's
- `ENABLE_ASYNC_TASKER=false`

Leave `NEXT_PUBLIC_WEBAPP_URL` and `NEXTAUTH_URL` unset in Preview: `apps/web/next.config.ts` derives `NEXT_PUBLIC_WEBAPP_URL` from Vercel's `VERCEL_URL` and `NEXTAUTH_URL` from that, so every preview gets its own URL. The build fails without `NEXTAUTH_SECRET` or `CALENDSO_ENCRYPTION_KEY`. Preview needs no cron variables (crons run only in Production) and no email settings (a missing `EMAIL_FROM` only logs a warning).

Keep each `CALENDSO_ENCRYPTION_KEY` in the password manager. It encrypts stored credentials; if it is lost, they cannot be read again.

### Closing signup

Set `NEXT_PUBLIC_DISABLE_SIGNUP=true` in Production **before the first production build**. The value is inlined at build time, so changing it later needs a redeploy.

- It closes `/signup` (redirect to `/auth/error`) and `POST /api/auth/signup` (403 "Signup is disabled"). A request that carries a team-invite token bypasses the API check, but no invite can exist before the first user does.
- It does **not** affect `/auth/setup`. That page creates the first user as ADMIN, with the email already verified, whenever no user exists, and it is open to anyone until then. Section 9 covers claiming it.

To find the cron variables in the code: `rg -n "CRON_SECRET|CRON_API_KEY" apps/web/app/api apps/web/pages/api packages/features/tasker`.

Check the scoping:

```bash
vercel env ls
```

`DATABASE_URL` and `DATABASE_DIRECT_URL` must each be scoped to a single environment per value (one entry for Production, one for Preview), never "All Environments". `PRODUCTION_DB_REF` must be present for all three.

Setting a Preview variable from the CLI: `vercel env add <NAME> preview` asks for a Git branch, and to apply the value to all Preview branches without a prompt it needs the value as a command-line argument, where it is visible in the process list and the shell history. To keep a secret off the command line, send it to the project environment API as JSON on stdin instead:

```bash
<command that prints the JSON body> | vercel api /v10/projects/<project-id>/env --input -
```

with a body such as `{"key": "<NAME>", "value": "<value>", "type": "sensitive", "target": ["preview"]}`. Production values can be piped straight into `vercel env add <NAME> production --sensitive`.

## 7. Migrations

`yarn prisma migrate deploy` runs during the build, as `calcom_app`, guarded by `should-run-migrations.ts`:

- **Production build** (`VERCEL_ENV=production`) migrates the production database.
- **Preview build** (`VERCEL_ENV=preview`) migrates the development and preview database. The build fails if either connection string contains `PRODUCTION_DB_REF`.
- Other environments, and builds without `DATABASE_URL` or `DATABASE_DIRECT_URL`, skip migrations.

The first build against an empty `calcom` schema applies every migration (several hundred) through the session pooler, so expect it to take noticeably longer than later builds. Let it finish; do not cancel it unless the log stops moving.

What to look for in the build log:

| Case | Log lines |
| --- | --- |
| Migrations ran | `Applying migration ...` followed by `All migrations have been successfully applied.`, or `No pending migrations to apply.` |
| Skipped | `... skipping migrations` (for example `No DATABASE_URL found, skipping migrations`) |
| Preview points at production | `Preview build points at the production database (connection string contains PRODUCTION_DB_REF); refusing to run migrations`, and the build fails |
| `PRODUCTION_DB_REF` missing in Preview | `PRODUCTION_DB_REF is not set; refusing to migrate from a preview build ...`, and the build fails |

All preview branches share the one `calcom` schema of the development and preview project. A branch that carries a migration not yet on `main` can leave that schema ahead of other branches. If that happens, reset only this app, as `postgres`:

```sql
DROP SCHEMA calcom CASCADE;
```

Then re-run section 2. `bootstrap.sql` reuses the existing `calcom_app` role, so the role does not need to be dropped or recreated. The next preview build re-applies all migrations.

**Never reset, pause or restore the Supabase project itself, and never use any project-wide reset in the dashboard.** The project is shared with other applications, and those actions would destroy their data.

## 8. Crons

`apps/web/vercel.json` defines the crons. `/api/tasks/cron` runs every minute, which needs the Vercel **Pro** plan (Hobby only allows daily crons). Crons run on the Production deployment only.

## 9. Smoke test

Deploy a preview first and confirm its build log shows the development and preview database was migrated. A branch pushed at a commit that is identical to one already deployed may not start a deployment at all (Vercel can skip it as unchanged). If nothing appears, create the deployment from the Git ref and commit SHA instead (the deployments API with a Git source), with no production target. Then deploy production, with `NEXT_PUBLIC_DISABLE_SIGNUP=true` already set (section 6), and, on the production URL:

1. Claim the first admin as soon as the deployment is READY: open `/auth/setup` (or `/auth/login`, which redirects there while no user exists) and create the account. No email is needed. Then confirm that exactly one user exists, as `postgres`: `SELECT count(*) FROM calcom."users";` must return `1`. Open `/auth/setup` again: it must answer "No setup needed.".
2. Create an event type.
3. Book it while signed out.
4. Open `/bookings` and see the booking.
5. In the Vercel runtime logs, confirm there are no 5xx responses and no database errors such as `relation does not exist`.
6. Confirm signup is closed: `/signup` redirects to `/auth/error`, and `POST /api/auth/signup` answers 403.

If the user count is not `1`, or the account in it is not yours, someone else claimed `/auth/setup` first. Stop, roll back the target with section 11 and bootstrap it again (section 2) before any real data exists.

Without an email provider there are no confirmation or password-reset emails, so keep the admin password in the password manager. An ADMIN without two-factor authentication is shown as an inactive admin in production until 2FA is enabled in its security settings.

## 10. Isolation checks

Both projects are shared, so run the snapshot on **both**, **before** section 2 and **after** section 9, then compare. Use that project's admin connection string each time and keep the files apart (for example `before-prod.txt`, `before-preview.txt`):

```bash
psql "<admin connection string>" -At -v ON_ERROR_STOP=1 -v schema_name=calcom -f deploy/vercel-supabase/verify.sql > before.txt
# ... bootstrap, deploy, smoke test ...
psql "<admin connection string>" -At -v ON_ERROR_STOP=1 -v schema_name=calcom -f deploy/vercel-supabase/verify.sql > after.txt
diff before.txt after.txt
```

- Section (a) lists every object, function, trigger, extension and grant outside `calcom`; none may change, so the `diff` of that section must be empty.
- Section (b) counts the tables, views, enums, sequences, functions and triggers in `calcom`; it is expected to differ between the two snapshots and confirms the migrations landed.
- Section (c) must print nothing: `anon` and `authenticated` hold no privilege on `calcom`.

On the development and preview project, other applications keep changing their own objects while you work. A difference in section (a) there is not automatically a problem: check that it belongs to another application and not to `calcom_app`.

Then confirm the Data API cannot reach the app tables, on each project:

```bash
curl -i "<project API URL>/rest/v1/Booking" -H "apikey: <anon key>"
```

The project API URL and the anon key are in the Supabase dashboard (Connect, or Project Settings, API).

Expect an error response (the table is not exposed), not rows.

Finally, connect as `calcom_app` and confirm another application's data is out of reach:

```sql
SELECT * FROM <other_schema>.<other_table> LIMIT 1;
-- expected: ERROR: permission denied for schema <other_schema>
CREATE TABLE public.isolation_check (i int);
-- expected: ERROR: permission denied for schema public
```

You do not need the `calcom_app` password for these checks. `bootstrap.sql` grants `calcom_app` to `postgres`, so from the admin connection run each statement on its own, inside a transaction that is rolled back:

```sql
BEGIN; SET LOCAL ROLE calcom_app; SELECT * FROM <other_schema>.<other_table> LIMIT 1; ROLLBACK;
BEGIN; SET LOCAL ROLE calcom_app; CREATE TABLE public.isolation_check (i int); ROLLBACK;
```

Run them without `ON_ERROR_STOP`, since both are expected to fail. This tests the role's privileges only, not its login, the pooler or its stored `search_path`. If the other application's tables live only in `public`, the expected read error is `permission denied for table <other_table>`.

## 11. Rollback

To remove the deployment from a target, run as `postgres`. This deletes all app data in that target and nothing else:

```sql
DROP SCHEMA calcom CASCADE;
DROP ROLE calcom_app;
```

If `DROP ROLE` reports dependent objects, run `REASSIGN OWNED BY calcom_app TO postgres; DROP OWNED BY calcom_app;` first. Both statements only affect objects owned by `calcom_app`. Also remove the Vercel environment variables for that target.

Do not reset, pause or restore the Supabase project itself. Both projects are shared with other applications.
