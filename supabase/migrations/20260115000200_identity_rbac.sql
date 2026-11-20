-- =============================================================================
-- Pasteleria Manager - 0002: identity and RBAC
-- =============================================================================
-- `profiles` is the bridge between Supabase Auth (`auth.users`) and the domain.
-- `roles` carries a permissions array instead of a full role_permissions join
-- table: it is one query instead of two and there are only ~6 roles.
-- =============================================================================

create table public.roles (
  id          uuid primary key default gen_random_uuid(),
  code        public.staff_role_key not null unique,
  name        text not null,
  description text,
  permissions text[] not null default '{}',
  sort_order  int not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text not null,
  role_id     uuid references public.roles (id) on delete set null,
  phone       text,
  avatar_url  text,
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index profiles_role_id_idx on public.profiles (role_id);

-- -----------------------------------------------------------------------------
-- Permission names follow <domain>.<action> so they can be grouped by prefix.
-- Kept here as documentation AND seeded into roles; the application layer and
-- RLS policies both read from this single source.
-- -----------------------------------------------------------------------------

insert into public.roles (code, name, permissions, sort_order) values
  ('admin',        'Administrador', array[
                    'inventory.read','inventory.write','inventory.adjust',
                    'catalog.read','catalog.write',
                    'orders.read','orders.write','orders.cancel',
                    'production.read','production.write',
                    'workers.read','workers.write','workers.payroll',
                    'reports.read','settings.write','users.manage'], 1),
  ('manager',      'Gerente', array[
                    'inventory.read','inventory.write','inventory.adjust',
                    'catalog.read','catalog.write',
                    'orders.read','orders.write','orders.cancel',
                    'production.read','production.write',
                    'workers.read','workers.write',
                    'reports.read'], 2),
  ('accountant',   'Contable', array[
                    'inventory.read','catalog.read','orders.read',
                    'production.read','workers.read','workers.payroll',
                    'reports.read'], 3),
  ('pastry_chef',  'Jefe/a de pasteleria', array[
                    'inventory.read','inventory.adjust',
                    'catalog.read',
                    'orders.read','production.read','production.write',
                    'workers.read'], 4),
  ('baker',        'Pastelero/a', array[
                    'inventory.read','inventory.adjust',
                    'catalog.read',
                    'production.read','production.write'], 5),
  ('sales',        'Ventas', array[
                    'inventory.read','catalog.read',
                    'orders.read','orders.write',
                    'production.read'], 6);

-- -----------------------------------------------------------------------------
-- Permission helper. SECURITY DEFINER with a pinned search_path is what
-- prevents infinite recursion: a policy on `profiles` that queried `profiles`
-- directly would re-trigger RLS forever.
-- -----------------------------------------------------------------------------

create or replace function public.has_permission(required_permission text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (
      select r.permissions @> array[required_permission]
      from public.profiles p
      join public.roles r on r.id = p.role_id
      where p.id = auth.uid()
        and p.active
    ),
    false
  );
$$;

create or replace function public.current_profile_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select p.id from public.profiles p where p.id = auth.uid() and p.active;
$$;

-- -----------------------------------------------------------------------------
-- A brand new user has no profile and no role until an admin grants one. To
-- bootstrap the very first administrator, seed.sql creates one; afterwards
-- every profile is created by an admin (or a service_role job).
-- -----------------------------------------------------------------------------

alter table public.roles enable row level security;
alter table public.profiles enable row level security;

create policy roles_read on public.roles
  for select to authenticated using (true);

create policy profiles_read_self on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.has_permission('workers.read'));

create policy profiles_write_admin on public.profiles
  for all to authenticated
  using (public.has_permission('users.manage'))
  with check (public.has_permission('users.manage'));

create policy profiles_update_self on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- updated_at triggers
create trigger roles_set_updated_at
  before update on public.roles
  for each row execute function public.set_updated_at();

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();
