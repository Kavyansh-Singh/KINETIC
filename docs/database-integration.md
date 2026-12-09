# KINETIC database integration

The team's existing 12-table Supabase database is the intended schema.
Do not apply the historical projects/simulations migration to that database.
No new tables are needed for the current dashboard and Studio.

## Mapping
UI Project -> public.venues; owner -> created_by; layout -> layout_json;
simulation count -> simulation_runs via venue_id. The existing Project
TypeScript API and /studio/[projectId] URL are unchanged.
All access uses the authenticated user, owner filters and existing RLS.
No service-role credentials or RLS changes are required for these UI operations.

New blank and festival venues store version-1 editor JSON. Existing valid
editor JSON is read as-is; unsupported JSON (including the database default {})
is flagged without replacing or saving it. Rename/delete are still explicit
owner operations. Duplicate copies only compatible layout JSON and metadata,
not simulation runs or telemetry. Deleting a venue cascades to dependent
records per the supplied foreign keys; audit_logs.venue_id becomes null.
The UI requires explicit confirmation.

Studio autosave writes layout_json and updated_at using the previously loaded
version as a concurrency condition. Confirm triggers do not defeat this check.

## Remaining integration
The editor JSON and normalized zones/connections are not synchronized yet.
Agree on a UUID mapping, geometry/units contract, canonical source, and an
atomic synchronization strategy with the database developer. Do not blindly
delete/reinsert relational zones: foreign keys can cascade into historic
telemetry, predictions and alerts. For now, use new editor-created venues
for UI testing; don't edit teammates' normalized layouts until agreed.
The deterministic pedestrian engine is connected to saved-venue playback; see docs/engine-integration.md. No database simulation, telemetry or prediction rows are written.

## Read-only checks in Supabase SQL Editor
Check table grants, RLS enablement, and timestamp triggers (policies alone
do not prove that RLS is enabled or privileges have been granted):
```sql
select relname, relrowsecurity from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and relname in
('venues','zones','connections','simulation_runs','profiles');

select table_name, privilege_type from information_schema.role_table_grants
where table_schema = 'public' and grantee = 'authenticated'
and table_name in ('venues','zones','connections','simulation_runs','profiles')
order by table_name, privilege_type;

select event_object_table, trigger_name, action_statement
from information_schema.triggers
where event_object_schema = 'public' and event_object_table in ('venues','profiles');
```
Review owns_venue() and profile role write privileges with the database
developer: a user must not be able to self-promote if role is used for
authorization. Do not grant extra permissions just to suppress errors.

## Verification
Install dependencies, read AGENTS.md and the installed Next.js guides, then:
```sh
npx vitest run lib/kinetic/project-mapping.test.ts
npx tsc --noEmit
npm run lint
npm run build
npm run dev
```
Open /, sign in, verify /dashboard loads the existing venues and counts,
create a new test venue, edit/save/reload, rename, duplicate, delete only a
disposable test venue, and confirm another user cannot access the first
user's venue. Check two-tab optimistic-lock conflicts and unsupported JSON.
If loading fails, inspect the terminal for the Supabase error code/message.
Live database and dependency-backed verification have not been performed
in the connector-only environment. No live database records were modified.
