# KINETIC command centre
The existing Supabase starter, auth routes, session proxy, Tailwind and shadcn components remain intact. New protected pages live in app/(kinetic). The route group does not affect URLs.
## Setup
1. Install dependencies using npm ci, then read installed Next.js guides per AGENTS.md.
2. Configure NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.
3. Use the team database with venues, simulation_runs and the existing ownership policies. See docs/database-integration.md. Do not apply the legacy projects/simulations migration to this database.
4. npm run dev; sign in and visit /dashboard.
5. npm run lint; npx tsc --noEmit; npm run build.
The earlier projects/simulations migration is obsolete for the team schema and is retained only for history. All mutations use authenticated server actions and owner filters plus RLS. Duplicate copies venue/name but not simulation history. Delete cascades to venue-related records and requires confirmation.
## Data semantics
Venue is zone topology in metres; existing VenueLayout is detailed geometry. No live data source is wired; the chart is explicitly sample historical observations, not AI forecasts. No simulation engine, camera ingestion, model inference, or intervention execution exists. The five module routes are scaffolds; Studio is now an interactive venue editor. See docs/kinetic-studio.md.
## Checks
Verify two separate users cannot read or change each other's projects; create blank and festival projects, open studio, rename, duplicate, confirm deletion, check counts and timestamps, sign out and verify protected redirects. Check mobile navigation and desktop sidebar. Production build requires installed dependencies and the starter's Google font access.
