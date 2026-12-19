-- Live mode is for a private fictional-data pilot. Verify permissions on writes
-- as well as reads, including requests that do not use the Porchlight UI.
create function public.owns_household(hid uuid, gid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.households h join public.members m
      on m.id in (h.caregiver_member_id, h.resident_member_id) and m.group_id = h.group_id
    where h.id = hid and h.group_id = gid and m.auth_uid = auth.uid()
  )
$$;

create function public.is_household_resident(hid uuid, gid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.households h join public.members m on m.id = h.resident_member_id and m.group_id = h.group_id
    where h.id = hid and h.group_id = gid and m.auth_uid = auth.uid() and m.role = 'resident'
  )
$$;

revoke all on function public.owns_household(uuid, uuid), public.is_household_resident(uuid, uuid) from public, anon;
grant execute on function public.owns_household(uuid, uuid), public.is_household_resident(uuid, uuid) to authenticated;

drop policy households_insert on public.households;
drop policy households_update on public.households;
create policy households_insert on public.households for insert to authenticated with check (
  exists (select 1 from public.members m where m.group_id = households.group_id and m.auth_uid = auth.uid()
    and ((m.role = 'caregiver' and m.id = households.caregiver_member_id)
      or (m.role = 'resident' and m.id = households.resident_member_id and households.caregiver_member_id is null)))
);
create policy households_update on public.households for update to authenticated
  using (public.owns_household(id, group_id))
  with check (group_id in (select public.my_group_ids()));

create function public.check_household_scope() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.coarse_lat not between -90 and 90 or new.coarse_lng not between -180 and 180 then
    raise exception 'Invalid neighborhood coordinates';
  end if;
  new.coarse_lat := round(new.coarse_lat::numeric, 3);
  new.coarse_lng := round(new.coarse_lng::numeric, 3);
  if tg_op = 'UPDATE' and new.group_id <> old.group_id then raise exception 'Household neighborhood cannot change'; end if;
  if new.caregiver_member_id is not null and not exists (
    select 1 from public.members m where m.id = new.caregiver_member_id and m.group_id = new.group_id and m.role = 'caregiver'
  ) then raise exception 'Choose a caregiver in this neighborhood'; end if;
  if new.resident_member_id is not null and not public.is_resident_in_group(new.resident_member_id, new.group_id) then
    raise exception 'Choose a resident in this neighborhood';
  end if;
  return new;
end
$$;

create trigger households_scope before insert or update on public.households for each row execute function public.check_household_scope();

-- Restrict household data independently of the general membership policies.
do $$
declare table_name text;
begin
  foreach table_name in array array['backup_sources', 'contacts'] loop
    execute format('drop policy %I on public.%I', table_name || '_read', table_name);
    execute format('drop policy %I on public.%I', table_name || '_insert', table_name);
    execute format('drop policy %I on public.%I', table_name || '_update', table_name);
    execute format('create policy %I on public.%I for select to authenticated using (public.owns_household(household_id, group_id)%s)',
      table_name || '_read', table_name, case when table_name = 'backup_sources' then ' or public.is_captain_of(group_id)' else '' end);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.owns_household(household_id, group_id))',
      table_name || '_insert', table_name);
    execute format('create policy %I on public.%I for update to authenticated using (public.owns_household(household_id, group_id)) with check (public.owns_household(household_id, group_id))',
      table_name || '_update', table_name);
  end loop;
end
$$;

drop policy places_insert on public.places;
drop policy places_update on public.places;
create policy places_insert on public.places for insert to authenticated with check (public.is_captain_of(group_id));
create policy places_update on public.places for update to authenticated using (public.is_captain_of(group_id)) with check (public.is_captain_of(group_id));

drop policy device_heartbeats_insert on public.device_heartbeats;
drop policy device_heartbeats_update on public.device_heartbeats;
create policy device_heartbeats_insert on public.device_heartbeats for insert to authenticated
  with check (id = household_id and public.is_household_resident(household_id, group_id));
create policy device_heartbeats_update on public.device_heartbeats for update to authenticated
  using (public.is_household_resident(household_id, group_id))
  with check (id = household_id and public.is_household_resident(household_id, group_id));

create or replace function public.upsert_household_private(p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare h public.households;
begin
  select * into h from public.households where id = (p->>'household_id')::uuid;
  if not found or not public.owns_household(h.id, h.group_id) then
    raise exception 'Only the household caregiver or resident can edit these details';
  end if;
  insert into public.household_private (id, group_id, household_id, exact_lat, exact_lng, address_label, access_notes, landline, created_at, updated_at)
  values ((p->>'id')::uuid, h.group_id, h.id, (p->>'exact_lat')::float8, (p->>'exact_lng')::float8,
          coalesce(p->>'address_label', ''), coalesce(p->>'access_notes', ''), coalesce(p->>'landline', ''),
          coalesce((p->>'created_at')::bigint, public.now_ms()), coalesce((p->>'updated_at')::bigint, public.now_ms()))
  on conflict (household_id) do update set
    exact_lat = excluded.exact_lat, exact_lng = excluded.exact_lng, address_label = excluded.address_label,
    access_notes = excluded.access_notes, landline = excluded.landline, updated_at = excluded.updated_at;
end
$$;

create function public.eligible_neighbor(mid uuid, hid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.members m join public.households h on h.group_id = m.group_id
    where m.id = mid and h.id = hid and m.auth_uid = auth.uid()
      and m.role = 'neighbor' and m.verified and m.opted_in_wellness
      and m.household_id is distinct from h.id and m.coarse_lat is not null and m.coarse_lng is not null
      and 6371000 * 2 * asin(least(1, sqrt(
        power(sin(radians(h.coarse_lat - m.coarse_lat) / 2), 2)
        + cos(radians(h.coarse_lat)) * cos(radians(m.coarse_lat))
        * power(sin(radians(h.coarse_lng - m.coarse_lng) / 2), 2)
      ))) <= 800
  )
$$;

-- Resolve the active assignment using the same event order as the client.
create function public.active_wellness_check(hid uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select case when e.type = 'neighbor_accept' and e.synced_at >= public.now_ms() - 43200000 then e.actor_member_id end
  from public.events e
  where e.household_id = hid and e.type in ('neighbor_accept', 'outage_end', 'check_in_ok', 'result_ok',
    'result_needs_supplies', 'result_emergency_911', 'case_closed')
  order by e.at desc, e.created_at desc, e.id desc limit 1
$$;

revoke all on function public.eligible_neighbor(uuid, uuid), public.active_wellness_check(uuid) from public, anon, authenticated;

create or replace function public.get_household_private(p_household_id uuid) returns setof public.household_private
language plpgsql security definer set search_path = '' as $$
declare h public.households;
declare assigned_member uuid;
begin
  select * into h from public.households where id = p_household_id;
  if not found then return; end if;
  if not public.owns_household(h.id, h.group_id) then
    assigned_member := public.active_wellness_check(h.id);
    if not public.eligible_neighbor(assigned_member, h.id) then return; end if;
    insert into public.reveal_log (group_id, household_id, member_id, reason)
      values (h.group_id, h.id, assigned_member, 'active wellness check');
  end if;
  return query select * from public.household_private where household_id = h.id;
end
$$;

create function public.check_event_permission() returns trigger
language plpgsql security definer set search_path = '' as $$
declare h public.households;
declare actor public.members;
declare power_event public.events;
declare latest_action public.events;
declare eligible_since bigint;
begin
  if auth.uid() is null then return new; end if;
  select * into h from public.households where id = new.household_id and group_id = new.group_id for update;
  if not found then raise exception 'Household is outside this neighborhood'; end if;
  select * into actor from public.members where id = new.actor_member_id and group_id = h.group_id and auth_uid = auth.uid();
  if not found then raise exception 'Event must belong to your own neighborhood membership'; end if;
  if exists (select 1 from public.events where id = new.id and actor_member_id = actor.id) then return null; end if;
  if new.type in ('outage_start', 'outage_end') and (actor.role = 'captain' or actor.id in (h.caregiver_member_id, h.resident_member_id)) then return new; end if;
  if new.type in ('caregiver_ack', 'case_closed', 'need_help') and actor.id = h.caregiver_member_id then return new; end if;
  if new.type in ('check_in_ok', 'need_help', 'result_emergency_911') and actor.id = h.resident_member_id then return new; end if;
  if public.eligible_neighbor(actor.id, h.id) then
    if new.type = 'neighbor_accept' then
      select * into power_event from public.events where household_id = h.id and type in ('outage_start', 'outage_end')
        order by at desc, created_at desc, id desc limit 1;
      if power_event.type = 'outage_start' and public.active_wellness_check(h.id) is null then
        select * into latest_action from public.events where household_id = h.id and at >= power_event.at
          and type in ('need_help', 'check_in_ok', 'caregiver_ack', 'result_ok', 'result_needs_supplies', 'case_closed', 'result_emergency_911')
          order by at desc, created_at desc, id desc limit 1;
        if latest_action.type = 'need_help' then return new; end if;
        if latest_action.type = 'caregiver_ack' then
          eligible_since := latest_action.at + 60 * 60000;
        elsif h.check_in_interval_min is not null and latest_action.type is distinct from 'result_emergency_911' then
          eligible_since := coalesce(latest_action.at, power_event.at) + (h.check_in_interval_min + 15) * 60000;
        end if;
        if eligible_since <= public.now_ms() then return new; end if;
      end if;
    elsif new.type in ('result_ok', 'result_needs_supplies', 'result_emergency_911')
      and public.active_wellness_check(h.id) = actor.id then
      return new;
    end if;
  end if;
  raise exception 'This role cannot record that action for this household';
end
$$;

create trigger event_permissions before insert on public.events for each row execute function public.check_event_permission();

drop policy posts_insert on public.posts;
create policy posts_insert on public.posts for insert to authenticated with check (
  status = 'open' and claimed_by is null and exists (select 1 from public.members m
    where m.id = author_id and m.group_id = posts.group_id and m.auth_uid = auth.uid())
);

create function public.check_board_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  if auth.uid() is null then return new; end if;
  if (new.group_id, new.author_id, new.kind, new.category, new.text, new.coarse_lat, new.coarse_lng)
    is distinct from (old.group_id, old.author_id, old.kind, old.category, old.text, old.coarse_lat, old.coarse_lng) then
    raise exception 'Post details cannot be changed';
  end if;
  if new.status = 'claimed' and old.status = 'open' and old.kind = 'need' and old.author_id <> new.claimed_by
    and exists (select 1 from public.members m where m.id = new.claimed_by and m.group_id = old.group_id and m.auth_uid = auth.uid()) then
    return new;
  end if;
  if new.status = 'resolved' and old.status in ('open', 'claimed') and new.claimed_by is not distinct from old.claimed_by
    and exists (select 1 from public.members m where m.id in (old.author_id, old.claimed_by)
      and m.group_id = old.group_id and m.auth_uid = auth.uid()) then
    return new;
  end if;
  if new.status = old.status and new.claimed_by is not distinct from old.claimed_by then return null; end if;
  raise exception 'This post can no longer be changed by you';
end
$$;

create trigger post_state_guard before update on public.posts for each row execute function public.check_board_update();

-- Existing neighborhoods get a fresh window when this migration is applied.
alter table public.groups add column join_code_expires_at bigint not null default (public.now_ms() + 86400000);

create or replace function public.join_group(
  p_join_code text, p_member_id uuid, p_display_name text, p_role text,
  p_coarse_lat double precision default null, p_coarse_lng double precision default null
) returns json
language plpgsql security definer set search_path = '' as $$
declare
  t bigint := public.now_ms();
  g public.groups;
  m public.members;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if p_role not in ('resident', 'caregiver', 'neighbor') then raise exception 'Invalid role'; end if;
  select * into g from public.groups where join_code = upper(trim(p_join_code)) and join_code_expires_at > t;
  if not found then raise exception 'This invitation is invalid or expired'; end if;
  insert into public.members (id, group_id, auth_uid, display_name, role, verified, opted_in_wellness, coarse_lat, coarse_lng, created_at, updated_at)
    values (p_member_id, g.id, auth.uid(), p_display_name, p_role, false, false,
      case when p_coarse_lat between -90 and 90 then round(p_coarse_lat::numeric, 3) end,
      case when p_coarse_lng between -180 and 180 then round(p_coarse_lng::numeric, 3) end, t, t)
    returning * into m;
  return json_build_object('group', to_jsonb(g), 'member', to_jsonb(m) - 'auth_uid');
end
$$;

create function public.renew_group_invitation(gid uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare code text := upper(gen_random_uuid()::text);
begin
  if not public.is_captain_of(gid) then raise exception 'Only the captain can renew this invitation'; end if;
  update public.groups set join_code = code, join_code_expires_at = public.now_ms() + 86400000 where id = gid;
  return code;
end
$$;

revoke all on function public.renew_group_invitation(uuid) from public, anon;
grant execute on function public.renew_group_invitation(uuid) to authenticated;

create function public.round_member_location() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.coarse_lat not between -90 and 90 or new.coarse_lng not between -180 and 180 then
    raise exception 'Invalid neighborhood coordinates';
  end if;
  new.coarse_lat := round(new.coarse_lat::numeric, 3);
  new.coarse_lng := round(new.coarse_lng::numeric, 3);
  return new;
end
$$;

create trigger member_coarse_location before insert or update on public.members for each row execute function public.round_member_location();
