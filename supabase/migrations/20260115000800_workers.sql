-- =============================================================================
-- Pasteleria Manager - 0008: workers (employment, hours, absences, payroll)
-- =============================================================================
-- `staff` is an employment record, NOT an auth user. Most workers never sign
-- in; those who do are linked through profile_id -> profiles -> auth.users.
-- That is what allows 12 employees and 2 logins without inventing accounts.
-- =============================================================================

create table public.staff (
  id               uuid primary key default gen_random_uuid(),
  code             text not null unique,
  full_name        text not null,
  role_id          uuid references public.roles (id) on delete set null,
  profile_id       uuid references public.profiles (id) on delete set null,
  phone            text,
  email            citext,
  hire_date        date not null,
  termination_date date,
  contract_type    public.contract_type not null default 'permanent',
  hourly_rate      bigint check (hourly_rate is null or hourly_rate >= 0),
  weekly_hours     numeric(4,1) check (weekly_hours is null or (weekly_hours >= 0 and weekly_hours <= 80)),
  active           boolean not null default true,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create index staff_role_idx on public.staff (role_id);
create index staff_name_trgm_idx on public.staff using gin (full_name gin_trgm_ops);
create index staff_active_idx on public.staff (active) where active;

create table public.work_logs (
  id            uuid primary key default gen_random_uuid(),
  staff_id      uuid not null references public.staff (id) on delete cascade,
  work_date     date not null,
  started_at    time without time zone,
  ended_at      time without time zone,
  break_minutes int not null default 0 check (break_minutes >= 0),
  hours         numeric(5,2) check (hours is null or hours >= 0),
  overtime_hours numeric(5,2) check (overtime_hours is null or overtime_hours >= 0),
  status        public.work_log_status not null default 'draft',
  approved_by   uuid references public.profiles (id) on delete set null,
  approved_at   timestamptz,
  notes         text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),

  -- A worker has at most one shift per day.
  unique (staff_id, work_date)
);

create index work_logs_date_idx on public.work_logs (work_date desc);
create index work_logs_status_idx on public.work_logs (status);

create table public.absences (
  id          uuid primary key default gen_random_uuid(),
  staff_id    uuid not null references public.staff (id) on delete cascade,
  date        date not null,
  end_date    date,
  type        public.absence_type not null,
  reason      text,
  approved_by uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index absences_staff_idx on public.absences (staff_id, date desc);

create table public.payroll_periods (
  id         uuid primary key default gen_random_uuid(),
  code       text not null unique,
  start_date date not null,
  end_date   date not null,
  status     text not null default 'open' check (status in ('open', 'closed', 'paid')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  check (end_date >= start_date)
);

create table public.payroll_lines (
  id               uuid primary key default gen_random_uuid(),
  payroll_period_id uuid not null references public.payroll_periods (id) on delete cascade,
  staff_id         uuid not null references public.staff (id) on delete restrict,
  hours            numeric(7,2) not null default 0,
  overtime_hours   numeric(7,2) not null default 0,
  gross_amount     bigint not null default 0 check (gross_amount >= 0),
  notes            text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),

  unique (payroll_period_id, staff_id)
);

-- -----------------------------------------------------------------------------
-- worked_hours is derived, so it is maintained by a trigger rather than by the
-- client. Mirrors `workedHours()` in src/lib/domain/workers/staff.ts.
-- -----------------------------------------------------------------------------

create or replace function public.recalc_work_log_hours()
returns trigger
language plpgsql
as $$
declare
  gross interval;
begin
  if new.started_at is null or new.ended_at is null then
    new.hours = null;
    new.overtime_hours = null;
    return new;
  end if;

  gross = new.ended_at - new.started_at;
  if gross < interval '0' then
    raise exception 'la jornada no puede terminar antes de empezar'
      using errcode = 'check_violation';
  end if;

  new.hours := round(
    (extract(epoch from gross) / 3600) - (new.break_minutes / 60.0),
    2
  );
  new.overtime_hours := greatest(0, round(new.hours - 8, 2));
  return new;
end;
$$;

create trigger work_logs_recalc_hours
  before insert or update on public.work_logs
  for each row execute function public.recalc_work_log_hours();

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------

alter table public.staff enable row level security;
alter table public.work_logs enable row level security;
alter table public.absences enable row level security;
alter table public.payroll_periods enable row level security;
alter table public.payroll_lines enable row level security;

create policy staff_read on public.staff
  for select to authenticated using (public.has_permission('workers.read'));
create policy staff_write on public.staff
  for all to authenticated
  using (public.has_permission('workers.write'))
  with check (public.has_permission('workers.write'));

create policy work_logs_read on public.work_logs
  for select to authenticated
  using (public.has_permission('workers.read') or staff_id in (
    select id from public.staff where profile_id = auth.uid()
  ));
create policy work_logs_write on public.work_logs
  for all to authenticated
  using (public.has_permission('workers.write') or staff_id in (
    select id from public.staff where profile_id = auth.uid()
  ))
  with check (public.has_permission('workers.write') or staff_id in (
    select id from public.staff where profile_id = auth.uid()
  ));

create policy absences_read on public.absences
  for select to authenticated using (public.has_permission('workers.read'));
create policy absences_write on public.absences
  for all to authenticated
  using (public.has_permission('workers.write'))
  with check (public.has_permission('workers.write'));

create policy payroll_periods_read on public.payroll_periods
  for select to authenticated using (public.has_permission('workers.payroll'));
create policy payroll_periods_write on public.payroll_periods
  for all to authenticated
  using (public.has_permission('workers.payroll'))
  with check (public.has_permission('workers.payroll'));

create policy payroll_lines_read on public.payroll_lines
  for select to authenticated using (public.has_permission('workers.payroll'));
create policy payroll_lines_write on public.payroll_lines
  for all to authenticated
  using (public.has_permission('workers.payroll'))
  with check (public.has_permission('workers.payroll'));

create trigger staff_set_updated_at
  before update on public.staff
  for each row execute function public.set_updated_at();

create trigger work_logs_set_updated_at
  before update on public.work_logs
  for each row execute function public.set_updated_at();

create trigger absences_set_updated_at
  before update on public.absences
  for each row execute function public.set_updated_at();

create trigger payroll_periods_set_updated_at
  before update on public.payroll_periods
  for each row execute function public.set_updated_at();

create trigger payroll_lines_set_updated_at
  before update on public.payroll_lines
  for each row execute function public.set_updated_at();
