create table public.projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  venue jsonb not null check (jsonb_typeof(venue) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index projects_owner_updated_idx on public.projects (owner_id, updated_at desc);
create table public.simulations (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index simulations_project_idx on public.simulations(project_id);
alter table public.projects enable row level security;
alter table public.simulations enable row level security;
revoke all on public.projects, public.simulations from anon;
grant select, insert, update, delete on public.projects to authenticated;
grant select, insert, update, delete on public.simulations to authenticated;
create policy projects_select on public.projects for select to authenticated using ((select auth.uid()) = owner_id);
create policy projects_insert on public.projects for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy projects_update on public.projects for update to authenticated using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
create policy projects_delete on public.projects for delete to authenticated using ((select auth.uid()) = owner_id);
create policy simulations_owner on public.simulations for all to authenticated
  using (exists (select 1 from public.projects p where p.id = project_id and p.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.projects p where p.id = project_id and p.owner_id = (select auth.uid())));
create function public.kinetic_touch_project() returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
create trigger projects_touch before update on public.projects for each row execute function public.kinetic_touch_project();
