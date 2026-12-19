-- Live-mode fixes found by the live tests on Dec 18 (see README "Verification log").

-- 1. Verification goes through the server, never through a whole-profile upload.
--    Before this, the captain's phone uploaded its entire copy of a neighbor's
--    profile to set "verified", and the neighbor's phone uploaded its entire copy
--    to change their opt-in. With last-write-wins on the whole row, whichever
--    copy was newer silently undid the other person's change. The client now
--    sends only the member's own profile fields, and the captain calls this.
create function public.set_member_verified(p_member_id uuid, p_verified boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare gid uuid;
begin
  select group_id into gid from public.members where id = p_member_id;
  if gid is null or not public.is_captain_of(gid) then
    raise exception 'Only the block captain can verify neighbors';
  end if;
  -- updated_at is left alone on purpose: it orders the member's own edits.
  update public.members set verified = p_verified where id = p_member_id;
end
$$;

revoke all on function public.set_member_verified(uuid, boolean) from public, anon;
grant execute on function public.set_member_verified(uuid, boolean) to authenticated;

-- 2. Join codes people can read out or type: 12 characters from an alphabet
--    without look-alikes (no 0/O, 1/I/L), shown as XXXX-XXXX-XXXX. About 59 bits,
--    still valid for 24 hours. Matching ignores case, spaces and dashes, so
--    existing (longer) codes keep working.
create function public.new_join_code() returns text
language plpgsql volatile set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  -- Skip bytes 6 and 8 of each UUID: they hold fixed version/variant bits.
  raw bytea := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
  picks constant int[] := array[0, 1, 2, 3, 4, 5, 7, 9, 10, 11, 12, 13];
  code text := '';
begin
  for i in 1..12 loop
    code := code || substr(alphabet, (get_byte(raw, picks[i]) % 31) + 1, 1);
    if i in (4, 8) then code := code || '-'; end if;
  end loop;
  return code;
end
$$;

create function public.normalize_join_code(p text) returns text
language sql immutable set search_path = '' as $$
  select regexp_replace(upper(coalesce(p, '')), '[^A-Z0-9]', '', 'g')
$$;

revoke all on function public.new_join_code() from public, anon, authenticated;

-- The server always picks the code; whatever the client sends is ignored.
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
  insert into groups (id, name, join_code, center_lat, center_lng, created_at, updated_at, join_code_expires_at)
    values (p_group_id, p_name, public.new_join_code(), round(p_center_lat::numeric, 3), round(p_center_lng::numeric, 3), t, t, t + 86400000)
    returning * into g;
  insert into members (id, group_id, auth_uid, display_name, role, verified, opted_in_wellness, coarse_lat, coarse_lng, created_at, updated_at)
    values (p_member_id, g.id, auth.uid(), p_display_name, 'captain', true, true, g.center_lat, g.center_lng, t, 0)
    returning * into m;
  return json_build_object('group', to_jsonb(g), 'member', to_jsonb(m) - 'auth_uid');
end $$;

create or replace function public.renew_group_invitation(gid uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare code text := public.new_join_code();
begin
  if not public.is_captain_of(gid) then raise exception 'Only the captain can renew this invitation'; end if;
  update public.groups set join_code = code, join_code_expires_at = public.now_ms() + 86400000 where id = gid;
  return code;
end
$$;

-- 3. Neighbors can opt in to wellness checks while joining (explicit, default off),
--    so a verified neighbor with a location is ready without a second step.
--    New members start at updated_at 0, so their own first edit always wins even
--    if their phone's clock runs a little behind the server's.
drop function public.join_group(text, uuid, text, text, double precision, double precision);
create function public.join_group(
  p_join_code text, p_member_id uuid, p_display_name text, p_role text,
  p_coarse_lat double precision default null, p_coarse_lng double precision default null,
  p_opted_in boolean default false
) returns json
language plpgsql security definer set search_path = '' as $$
declare
  t bigint := public.now_ms();
  g public.groups;
  m public.members;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if p_role not in ('resident', 'caregiver', 'neighbor') then raise exception 'Invalid role'; end if;
  if length(public.normalize_join_code(p_join_code)) < 12 then raise exception 'This invitation is invalid or expired'; end if;
  select * into g from public.groups
    where public.normalize_join_code(join_code) = public.normalize_join_code(p_join_code) and join_code_expires_at > t;
  if not found then raise exception 'This invitation is invalid or expired'; end if;
  insert into public.members (id, group_id, auth_uid, display_name, role, verified, opted_in_wellness, coarse_lat, coarse_lng, created_at, updated_at)
    values (p_member_id, g.id, auth.uid(), p_display_name, p_role, false, p_role = 'neighbor' and coalesce(p_opted_in, false),
      case when p_coarse_lat between -90 and 90 then round(p_coarse_lat::numeric, 3) end,
      case when p_coarse_lng between -180 and 180 then round(p_coarse_lng::numeric, 3) end, t, 0)
    returning * into m;
  return json_build_object('group', to_jsonb(g), 'member', to_jsonb(m) - 'auth_uid');
end
$$;

revoke all on function public.join_group(text, uuid, text, text, double precision, double precision, boolean) from public, anon;
grant execute on function public.join_group(text, uuid, text, text, double precision, double precision, boolean) to authenticated;

-- 4. The captain can add real places with power for live mode (leave-by uses
--    the nearest one) and remove them again; removal syncs like other deletes.
alter table public.places add column if not exists deleted boolean not null default false;
