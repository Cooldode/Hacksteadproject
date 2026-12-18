-- Porchlight live-mode schema for Supabase.
--
-- Run this in the Supabase SQL editor (or `supabase db push`). Then, in
-- Authentication > Providers (or Sign In / Up settings), turn ON "Allow anonymous sign-ins".
--
-- Design notes
-- * Times are bigint milliseconds since epoch, same as the client.
-- * Every row has a client-generated UUID, so offline writes never collide.
-- * `synced_at` is set by the SERVER on every insert/update. Clients pull by
--   synced_at, so a phone with a wrong clock can't hide its changes.
-- * Editable tables use last-write-wins on the client's updated_at (a trigger
--   ignores an update that is older than what's stored).
-- * Security is DEMO-GRADE: anyone with a group's join code can join it. See README.

create or replace function public.now_ms() returns bigint
language sql stable as $$ select (extract(epoch from clock_timestamp()) * 1000)::bigint $$;

-- ---------------------------------------------------------------- tables

create table public.groups (
  id uuid primary key,
  name text not null,
  join_code text not null unique,
  center_lat double precision not null,
  center_lng double precision not null,
  created_at bigint not null,
  updated_at bigint not null,
  synced_at bigint not null default public.now_ms()
);

create table public.members (
  id uuid primary key,
  group_id uuid not null references public.groups(id) on delete cascade,
  auth_uid uuid not null,
  display_name text not null check (char_length(display_name) between 1 and 80),
  role text not null check (role in ('resident', 'caregiver', 'neighbor', 'captain')),
  verified boolean not null default false,
  opted_in_wellness boolean not null default false,
  skills text[] not null default '{}',
  coarse_lat double precision,
  coarse_lng double precision,
  household_id uuid,
  created_at bigint not null,
  updated_at bigint not null,
  synced_at bigint not null default public.now_ms()
);
create index members_group_idx on public.members(group_id);
create index members_auth_idx on public.members(auth_uid);

create table public.households (
  id uuid primary key,
  group_id uuid not null references public.groups(id) on delete cascade,
  resident_name text not null,
  lives_alone boolean not null default false,
  coarse_lat double precision not null,
  coarse_lng double precision not null,
  check_in_interval_min integer check (check_in_interval_min is null or check_in_interval_min between 15 and 1440),
  safety_buffer_min integer not null default 90,
  resident_member_id uuid references public.members(id) on delete set null,
  caregiver_member_id uuid references public.members(id) on delete set null,
  checklist_done text[] not null default '{}',
  created_at bigint not null,
  updated_at bigint not null,
  synced_at bigint not null default public.now_ms()
);
create index households_group_idx on public.households(group_id);

alter table public.members
  add constraint members_household_fk foreign key (household_id) references public.households(id) on delete set null;

-- Exact location, address, access notes, landline. NO direct access at all:
-- read and written only through the functions further down.
create table public.household_private (
  id uuid primary key,
  group_id uuid not null references public.groups(id) on delete cascade,
  household_id uuid not null unique references public.households(id) on delete cascade,
  exact_lat double precision not null,
  exact_lng double precision not null,
  address_label text not null default '',
  access_notes text not null default '',
  landline text not null default '',
  created_at bigint not null,
  updated_at bigint not null,
  synced_at bigint not null default public.now_ms()
);

create table public.backup_sources (
  id uuid primary key,
  group_id uuid not null references public.groups(id) on delete cascade,
  household_id uuid not null references public.households(id) on delete cascade,
  device_type text not null,
  need text not null check (need in ('oxygen', 'breathing_assist', 'refrigeration', 'mobility', 'other')),
  life_critical boolean not null,
  label text not null,
  kind text not null check (kind in ('battery', 'cylinder', 'cooler', 'other')),
  order_in_need integer not null,
  runtime_hours double precision not null check (runtime_hours >= 0),
  cylinder_size text check (cylinder_size in ('D', 'E', 'G', 'M', 'H/K')),
  cylinder_psi double precision,
  flow_lpm double precision,
  created_at bigint not null,
  updated_at bigint not null,
  synced_at bigint not null default public.now_ms()
);
create index backup_sources_group_idx on public.backup_sources(group_id);

create table public.contacts (
  id uuid primary key,
  group_id uuid not null references public.groups(id) on delete cascade,
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null,
  relation text not null default '',
  role text not null check (role in ('caregiver', 'other')),
  priority_order integer not null,
  phone text not null default '',
  created_at bigint not null,
  updated_at bigint not null,
  synced_at bigint not null default public.now_ms()
);
create index contacts_group_idx on public.contacts(group_id);

-- Append-only. The only thing escalation reads.
create table public.events (
  id uuid primary key,
  group_id uuid not null references public.groups(id) on delete cascade,
  household_id uuid not null references public.households(id) on delete cascade,
  actor_member_id uuid references public.members(id) on delete set null,
  type text not null check (type in ('outage_start', 'outage_end', 'check_in_ok', 'need_help', 'caregiver_ack', 'neighbor_accept',
                                     'result_ok', 'result_needs_supplies', 'result_emergency_911', 'case_closed')),
  at bigint not null,
  note text not null default '' check (char_length(note) <= 500),
  created_at bigint not null,
  updated_at bigint not null,
  synced_at bigint not null default public.now_ms()
);
create index events_group_idx on public.events(group_id, synced_at);
create index events_household_idx on public.events(household_id, at);

create table public.posts (
  id uuid primary key,
  group_id uuid not null references public.groups(id) on delete cascade,
  author_id uuid not null references public.members(id) on delete cascade,
  kind text not null check (kind in ('need', 'offer')),
  category text not null,
  text text not null check (char_length(text) between 1 and 280),
  coarse_lat double precision not null,
  coarse_lng double precision not null,
  status text not null check (status in ('open', 'claimed', 'resolved')),
  claimed_by uuid references public.members(id) on delete set null,
  created_at bigint not null,
  updated_at bigint not null,
  synced_at bigint not null default public.now_ms()
);
create index posts_group_idx on public.posts(group_id);

create table public.places (
  id uuid primary key,
  group_id uuid not null references public.groups(id) on delete cascade,
  name text not null,
  type text not null check (type in ('warming_center', 'has_power', 'fire_station')),
  lat double precision not null,
  lng double precision not null,
  hours text not null default '',
  notes text not null default '',
  is_sample boolean not null default false,
  created_at bigint not null,
  updated_at bigint not null,
  synced_at bigint not null default public.now_ms()
);

create table public.device_heartbeats (
  id uuid primary key,
  group_id uuid not null references public.groups(id) on delete cascade,
  household_id uuid not null unique references public.households(id) on delete cascade,
  last_seen_at bigint not null,
  silent_since bigint,
  created_at bigint not null,
  updated_at bigint not null,
  synced_at bigint not null default public.now_ms()
);

-- Every time an exact address is revealed, who saw it and when.
create table public.reveal_log (
  id bigint generated always as identity primary key,
  group_id uuid not null references public.groups(id) on delete cascade,
  household_id uuid not null references public.households(id) on delete cascade,
  member_id uuid references public.members(id) on delete set null,
  reason text not null,
  at bigint not null default public.now_ms()
);

-- ---------------------------------------------------------------- triggers

-- Server-side sync cursor + last-write-wins.
create or replace function public.touch_synced_at() returns trigger
language plpgsql as $$
begin
  if tg_op = 'UPDATE' and new.updated_at < old.updated_at then
    return null; -- an older edit arrived late: keep the newer one
  end if;
  new.synced_at := public.now_ms();
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['groups', 'members', 'households', 'household_private', 'backup_sources', 'contacts',
                           'events', 'posts', 'places', 'device_heartbeats'] loop
    execute format('create trigger %I before insert or update on public.%I for each row execute function public.touch_synced_at()',
                   t || '_touch', t);
  end loop;
end $$;

-- ---------------------------------------------------------------- helpers

create or replace function public.my_group_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select group_id from members where auth_uid = auth.uid()
$$;

create or replace function public.my_member_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select id from members where auth_uid = auth.uid()
$$;

create or replace function public.is_captain_of(g uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from members where auth_uid = auth.uid() and group_id = g and role = 'captain')
$$;

create or replace function public.is_resident_in_group(m uuid, g uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from members where id = m and group_id = g and role = 'resident')
$$;

-- Members can edit their own profile. Only a captain can change `verified`.
-- Nobody can change role, group, or owner through a normal update.
create or replace function public.members_guard() returns trigger
language plpgsql as $$
begin
  if new.auth_uid is distinct from old.auth_uid or new.group_id is distinct from old.group_id or new.role is distinct from old.role then
    raise exception 'role, group, and owner cannot be changed';
  end if;
  if new.verified is distinct from old.verified and not public.is_captain_of(old.group_id) then
    raise exception 'only a block captain can verify neighbors';
  end if;
  if old.auth_uid <> auth.uid() and not public.is_captain_of(old.group_id) then
    raise exception 'not your profile';
  end if;
  return new;
end $$;
create trigger members_guard before update on public.members for each row execute function public.members_guard();

-- Who is a household's caregiver / resident decides who can read its private
-- details, so those two links are guarded:
--  * on insert you can only name yourself;
--  * only the current caregiver can change the caregiver or link a resident's phone;
--  * an unclaimed household (no caregiver) can be claimed by a caregiver, and a
--    resident can link themselves only to a household with no caregiver.
create or replace function public.households_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare mine uuid[] := array(select my_member_ids());
begin
  if auth.uid() is null then return new; end if; -- SQL editor / service role
  if tg_op = 'INSERT' then
    if new.caregiver_member_id is not null and not new.caregiver_member_id = any(mine) then
      raise exception 'you can only add yourself as caregiver of a new household';
    end if;
    -- A resident may add themselves; a caregiver creating the household may link a resident's phone.
    if new.resident_member_id is not null and not new.resident_member_id = any(mine)
       and not (new.caregiver_member_id = any(mine) and public.is_resident_in_group(new.resident_member_id, new.group_id)) then
      raise exception 'you can only link a resident who has joined this neighborhood';
    end if;
    return new;
  end if;
  if new.caregiver_member_id is distinct from old.caregiver_member_id then
    if not (old.caregiver_member_id = any(mine) or (old.caregiver_member_id is null and new.caregiver_member_id = any(mine))) then
      raise exception 'only the current caregiver can change the caregiver';
    end if;
  end if;
  if new.resident_member_id is distinct from old.resident_member_id then
    if not ((old.caregiver_member_id = any(mine)
             and (new.resident_member_id is null or public.is_resident_in_group(new.resident_member_id, new.group_id)))
            or (old.caregiver_member_id is null and old.resident_member_id is null and new.resident_member_id = any(mine))) then
      raise exception 'only the caregiver can link a resident''s phone';
    end if;
  end if;
  return new;
end $$;
create trigger households_guard before insert or update on public.households for each row execute function public.households_guard();

-- ---------------------------------------------------------------- row level security

alter table public.groups enable row level security;
alter table public.members enable row level security;
alter table public.households enable row level security;
alter table public.household_private enable row level security; -- and NO policies: no direct reads or writes
alter table public.backup_sources enable row level security;
alter table public.contacts enable row level security;
alter table public.events enable row level security;
alter table public.posts enable row level security;
alter table public.places enable row level security;
alter table public.device_heartbeats enable row level security;
alter table public.reveal_log enable row level security;

create policy groups_read on public.groups for select to authenticated using (id in (select public.my_group_ids()));

create policy members_read on public.members for select to authenticated using (group_id in (select public.my_group_ids()));
create policy members_update on public.members for update to authenticated
  using (auth_uid = auth.uid() or public.is_captain_of(group_id))
  with check (group_id in (select public.my_group_ids()));

do $$
declare t text;
begin
  foreach t in array array['households', 'backup_sources', 'contacts', 'posts', 'places', 'device_heartbeats'] loop
    execute format('create policy %I on public.%I for select to authenticated using (group_id in (select public.my_group_ids()))', t || '_read', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (group_id in (select public.my_group_ids()))', t || '_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using (group_id in (select public.my_group_ids())) with check (group_id in (select public.my_group_ids()))', t || '_update', t);
  end loop;
end $$;

-- Events: read your group's; insert only as yourself; never update or delete.
create policy events_read on public.events for select to authenticated using (group_id in (select public.my_group_ids()));
create policy events_insert on public.events for insert to authenticated
  with check (group_id in (select public.my_group_ids()) and actor_member_id in (select public.my_member_ids()));

create policy reveal_log_captain on public.reveal_log for select to authenticated using (public.is_captain_of(group_id));

revoke all on public.household_private from anon, authenticated;
revoke all on public.reveal_log from anon;
revoke insert, update, delete on public.reveal_log from authenticated;
revoke all on all tables in schema public from anon;

-- ---------------------------------------------------------------- functions (RPC)

create or replace function public.create_group(
  p_group_id uuid, p_name text, p_join_code text, p_center_lat double precision, p_center_lng double precision,
  p_member_id uuid, p_display_name text
) returns json
language plpgsql security definer set search_path = public as $$
declare
  t bigint := now_ms();
  g groups;
  m members;
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  insert into groups (id, name, join_code, center_lat, center_lng, created_at, updated_at)
    values (p_group_id, p_name, upper(trim(p_join_code)), round(p_center_lat::numeric, 3), round(p_center_lng::numeric, 3), t, t)
    returning * into g;
  insert into members (id, group_id, auth_uid, display_name, role, verified, opted_in_wellness, coarse_lat, coarse_lng, created_at, updated_at)
    values (p_member_id, g.id, auth.uid(), p_display_name, 'captain', true, true, g.center_lat, g.center_lng, t, t)
    returning * into m;
  return json_build_object('group', to_jsonb(g), 'member', to_jsonb(m) - 'auth_uid');
end $$;

create or replace function public.join_group(
  p_join_code text, p_member_id uuid, p_display_name text, p_role text,
  p_coarse_lat double precision default null, p_coarse_lng double precision default null
) returns json
language plpgsql security definer set search_path = public as $$
declare
  t bigint := now_ms();
  g groups;
  m members;
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  if p_role not in ('resident', 'caregiver', 'neighbor') then raise exception 'invalid role'; end if;
  select * into g from groups where join_code = upper(trim(p_join_code));
  if not found then raise exception 'no neighborhood with that code'; end if;
  insert into members (id, group_id, auth_uid, display_name, role, verified, opted_in_wellness, coarse_lat, coarse_lng, created_at, updated_at)
    values (p_member_id, g.id, auth.uid(), p_display_name, p_role, false, p_role = 'neighbor',
            round(p_coarse_lat::numeric, 3), round(p_coarse_lng::numeric, 3), t, t)
    returning * into m;
  return json_build_object('group', to_jsonb(g), 'member', to_jsonb(m) - 'auth_uid');
end $$;

-- Caregiver or resident saves the private details for their own household.
create or replace function public.upsert_household_private(p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare h households;
begin
  select * into h from households where id = (p->>'household_id')::uuid;
  if not found then raise exception 'household not found'; end if;
  if not (h.caregiver_member_id in (select my_member_ids()) or h.resident_member_id in (select my_member_ids())) then
    raise exception 'only the household''s caregiver or resident can change this';
  end if;
  insert into household_private (id, group_id, household_id, exact_lat, exact_lng, address_label, access_notes, landline, created_at, updated_at)
  values ((p->>'id')::uuid, h.group_id, h.id, (p->>'exact_lat')::float8, (p->>'exact_lng')::float8,
          coalesce(p->>'address_label', ''), coalesce(p->>'access_notes', ''), coalesce(p->>'landline', ''),
          coalesce((p->>'created_at')::bigint, now_ms()), coalesce((p->>'updated_at')::bigint, now_ms()))
  on conflict (household_id) do update set
    exact_lat = excluded.exact_lat, exact_lng = excluded.exact_lng, address_label = excluded.address_label,
    access_notes = excluded.access_notes, landline = excluded.landline, updated_at = excluded.updated_at;
end $$;

-- The ONE way to read an exact address. Allowed for:
--   * the household's caregiver or resident, or
--   * a VERIFIED neighbor in the same group who accepted a wellness check for this
--     household in the last 12 hours, during an active outage, and hasn't reported
--     a result more than an hour ago.
-- Every successful reveal to a neighbor is logged in reveal_log.
create or replace function public.get_household_private(p_household_id uuid) returns setof public.household_private
language plpgsql security definer set search_path = public as $$
declare
  h households;
  neighbor_id uuid;
  in_outage boolean;
begin
  select * into h from households where id = p_household_id;
  if not found then return; end if;

  if h.caregiver_member_id in (select my_member_ids()) or h.resident_member_id in (select my_member_ids()) then
    return query select * from household_private where household_id = h.id;
    return;
  end if;

  select coalesce(
    (select e.type = 'outage_start' from events e
      where e.household_id = h.id and e.type in ('outage_start', 'outage_end') order by e.at desc limit 1), false)
    into in_outage;
  if not in_outage then return; end if;

  select m.id into neighbor_id
  from events e join members m on m.id = e.actor_member_id
  where e.household_id = h.id
    and e.type = 'neighbor_accept'
    and m.auth_uid = auth.uid() and m.verified and m.group_id = h.group_id
    and e.at > now_ms() - 12 * 3600 * 1000
    and not exists (
      select 1 from events r
      where r.household_id = h.id and r.actor_member_id = m.id
        and r.type in ('result_ok', 'result_needs_supplies', 'result_emergency_911')
        and r.at > e.at and r.at < now_ms() - 3600 * 1000)
  limit 1;
  if neighbor_id is null then return; end if;

  insert into reveal_log (group_id, household_id, member_id, reason) values (h.group_id, h.id, neighbor_id, 'accepted wellness check');
  return query select * from household_private where household_id = h.id;
end $$;

revoke all on function public.create_group(uuid, text, text, double precision, double precision, uuid, text) from public, anon;
revoke all on function public.join_group(text, uuid, text, text, double precision, double precision) from public, anon;
revoke all on function public.upsert_household_private(jsonb) from public, anon;
revoke all on function public.get_household_private(uuid) from public, anon;
grant execute on function public.create_group(uuid, text, text, double precision, double precision, uuid, text) to authenticated;
grant execute on function public.join_group(text, uuid, text, text, double precision, double precision) to authenticated;
grant execute on function public.upsert_household_private(jsonb) to authenticated;
grant execute on function public.get_household_private(uuid) to authenticated;

-- ---------------------------------------------------------------- realtime

alter publication supabase_realtime add table
  public.groups, public.members, public.households, public.backup_sources, public.contacts,
  public.events, public.posts, public.places, public.device_heartbeats;
