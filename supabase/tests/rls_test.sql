-- Row Level Security tests. Each "act as" sets the JWT subject and the role.
-- Users: D=Denise (captain) M=Maria (caregiver) W=Walt (resident) J=Jordan (neighbor)
--        E=Eve (unverified neighbor in the group) O=outsider (no group)
\set ON_ERROR_STOP 1
\set D '00000000-0000-4000-8000-00000000000d'
\set M '00000000-0000-4000-8000-00000000000a'
\set W '00000000-0000-4000-8000-00000000000b'
\set J '00000000-0000-4000-8000-00000000000c'
\set E '00000000-0000-4000-8000-00000000000e'
\set O '00000000-0000-4000-8000-00000000000f'
\set G 'aaaaaaaa-0000-4000-8000-000000000001'
\set mD 'bbbbbbbb-0000-4000-8000-00000000000d'
\set mM 'bbbbbbbb-0000-4000-8000-00000000000a'
\set mW 'bbbbbbbb-0000-4000-8000-00000000000b'
\set mJ 'bbbbbbbb-0000-4000-8000-00000000000c'
\set mE 'bbbbbbbb-0000-4000-8000-00000000000e'
\set H 'cccccccc-0000-4000-8000-000000000001'

-- Denise creates the group.
select set_config('request.jwt.claim.sub', :'D', false); set role authenticated;
select create_group(:'G', 'Test group', 'snow-1234', 45.02751, -84.67488, :'mD', 'Denise');
select assert_eq((select count(*) from groups), 1, 'captain sees her group');
select assert_eq((select count(*) from groups where center_lat = 45.028), 1, 'group center is rounded on the server');
reset role;

-- Everyone else joins with the code.
select set_config('request.jwt.claim.sub', :'M', false); set role authenticated;
select join_group('SNOW-1234', :'mM', 'Maria', 'caregiver'); reset role;
select set_config('request.jwt.claim.sub', :'W', false); set role authenticated;
select join_group('snow-1234', :'mW', 'Walt', 'resident'); reset role;
select set_config('request.jwt.claim.sub', :'J', false); set role authenticated;
select join_group('SNOW-1234', :'mJ', 'Jordan', 'neighbor', 45.0281234, -84.6759876); reset role;
select set_config('request.jwt.claim.sub', :'E', false); set role authenticated;
select join_group('SNOW-1234', :'mE', 'Eve', 'neighbor'); reset role;
select assert_eq((select count(*) from members where id = :'mJ' and coarse_lat = 45.028 and coarse_lng = -84.676), 1, 'member location is rounded on the server');

-- Nobody can join as captain.
select set_config('request.jwt.claim.sub', :'O', false); set role authenticated;
do $$ begin
  begin perform join_group('SNOW-1234', gen_random_uuid(), 'Sneaky', 'captain'); raise exception 'FAIL: joined as captain';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;
end $$;
-- An outsider sees nothing.
select assert_eq((select count(*) from groups), 0, 'outsider sees no groups');
select assert_eq((select count(*) from members), 0, 'outsider sees no members');
reset role;

-- Maria creates Walt's household and its private details.
select set_config('request.jwt.claim.sub', :'M', false); set role authenticated;
insert into households (id, group_id, resident_name, lives_alone, coarse_lat, coarse_lng, check_in_interval_min, caregiver_member_id, created_at, updated_at)
  values (:'H', :'G', 'Walt', true, 45.028, -84.675, 120, :'mM', 1000, 1000);
select upsert_household_private(jsonb_build_object('id', :'H', 'household_id', :'H', 'exact_lat', 45.02812, 'exact_lng', -84.67533,
  'address_label', '1 Test Rd', 'access_notes', 'side door', 'landline', '555-0100', 'created_at', 1000, 'updated_at', 1000));
select assert_eq((select count(*) from get_household_private(:'H')), 1, 'caregiver reads private details');
-- PostgREST-style upsert works for the owner.
insert into households (id, group_id, resident_name, lives_alone, coarse_lat, coarse_lng, check_in_interval_min, caregiver_member_id, created_at, updated_at)
  values (:'H', :'G', 'Walt H.', true, 45.028, -84.675, 120, :'mM', 1000, 2000)
  on conflict (id) do update set resident_name = excluded.resident_name, updated_at = excluded.updated_at;
select assert_eq((select count(*) from households where resident_name = 'Walt H.'), 1, 'upsert updates');
-- Last-write-wins: an older edit that arrives late is ignored.
update households set resident_name = 'OLD', updated_at = 1500 where id = :'H';
select assert_eq((select count(*) from households where resident_name = 'Walt H.'), 1, 'older update ignored (LWW)');
-- Direct access to household_private is impossible.
do $$ begin
  begin perform * from household_private; raise exception 'FAIL: direct read of household_private';
  exception when insufficient_privilege then null; end;
end $$;
-- Maria links Walt's phone to the household.
update households set resident_member_id = 'bbbbbbbb-0000-4000-8000-00000000000b', updated_at = 3000 where id = :'H';
-- A caregiver can also link a resident while CREATING a household (one step, as the app does)...
insert into households (id, group_id, resident_name, lives_alone, coarse_lat, coarse_lng, caregiver_member_id, resident_member_id, created_at, updated_at)
  values ('cccccccc-0000-4000-8000-000000000002', :'G', 'Walt (second home)', true, 45.028, -84.675, :'mM', :'mW', 1000, 1000);
-- ...but only someone who joined as a resident, not any member.
do $$ begin
  begin insert into households (id, group_id, resident_name, lives_alone, coarse_lat, coarse_lng, caregiver_member_id, resident_member_id, created_at, updated_at)
    values (gen_random_uuid(), 'aaaaaaaa-0000-4000-8000-000000000001', 'X', true, 45, -84,
            'bbbbbbbb-0000-4000-8000-00000000000a', 'bbbbbbbb-0000-4000-8000-00000000000c', 1, 1);
    raise exception 'FAIL: linked a neighbor as resident';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;
end $$;
reset role;

-- Walt (resident) can read his own private details.
select set_config('request.jwt.claim.sub', :'W', false); set role authenticated;
select assert_eq((select count(*) from get_household_private(:'H')), 1, 'resident reads own private details');
reset role;

-- Eve (unverified neighbor) tries everything.
select set_config('request.jwt.claim.sub', :'E', false); set role authenticated;
select assert_eq((select count(*) from households), 2, 'group member sees the public household rows');
select assert_eq((select count(*) from get_household_private(:'H')), 0, 'unverified neighbor gets no address');
do $$ begin
  begin update households set caregiver_member_id = 'bbbbbbbb-0000-4000-8000-00000000000e', updated_at = 9000; if found then raise exception 'FAIL: hijacked caregiver'; end if;
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;
  begin update households set resident_member_id = 'bbbbbbbb-0000-4000-8000-00000000000e', updated_at = 9000; if found then raise exception 'FAIL: hijacked resident'; end if;
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;
  begin update members set verified = true, updated_at = 9000 where id = 'bbbbbbbb-0000-4000-8000-00000000000e'; raise exception 'FAIL: self-verified';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;
  begin update members set role = 'captain', updated_at = 9000 where id = 'bbbbbbbb-0000-4000-8000-00000000000e'; raise exception 'FAIL: self-promoted';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;
  begin insert into events (id, group_id, household_id, actor_member_id, type, at, created_at, updated_at)
    values (gen_random_uuid(), 'aaaaaaaa-0000-4000-8000-000000000001', 'cccccccc-0000-4000-8000-000000000001',
            'bbbbbbbb-0000-4000-8000-00000000000c', 'check_in_ok', 1, 1, 1);
    raise exception 'FAIL: impersonated another member in an event';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;
end $$;
reset role;

-- Denise verifies Jordan (only a captain can).
select set_config('request.jwt.claim.sub', :'D', false); set role authenticated;
update members set verified = true, updated_at = now_ms() where id = :'mJ';
select assert_eq((select count(*) from members where verified and id = :'mJ'), 1, 'captain verified Jordan');
reset role;

-- Jordan: no address before an outage + accepted check.
select set_config('request.jwt.claim.sub', :'J', false); set role authenticated;
update members set opted_in_wellness = true, updated_at = now_ms() where id = :'mJ';
select assert_eq((select count(*) from get_household_private(:'H')), 0, 'verified neighbor gets nothing without an accepted check');
reset role;
select set_config('request.jwt.claim.sub', :'M', false); set role authenticated;
insert into events (id, group_id, household_id, actor_member_id, type, at, created_at, updated_at)
  values (gen_random_uuid(), :'G', :'H', :'mM', 'outage_start', now_ms() - 3600000, 1, 1);
insert into events (id, group_id, household_id, actor_member_id, type, at, created_at, updated_at)
  values (gen_random_uuid(), :'G', :'H', :'mM', 'need_help', now_ms() - 60000, 1, 1);
reset role;
select set_config('request.jwt.claim.sub', :'J', false); set role authenticated;
select assert_eq((select count(*) from get_household_private(:'H')), 0, 'outage alone is not enough');
insert into events (id, group_id, household_id, actor_member_id, type, at, created_at, updated_at)
  values ('dddddddd-0000-4000-8000-000000000001', :'G', :'H', :'mJ', 'neighbor_accept', now_ms(), 1, 1);
select assert_eq((select count(*) from get_household_private(:'H')), 1, 'accepted verified neighbor gets the address');
-- Re-sending the same event (outbox retry) is harmless.
insert into events (id, group_id, household_id, actor_member_id, type, at, created_at, updated_at)
  values ('dddddddd-0000-4000-8000-000000000001', :'G', :'H', :'mJ', 'neighbor_accept', now_ms(), 1, 1) on conflict (id) do nothing;
-- Events are append-only.
update events set type = 'result_ok' where id = 'dddddddd-0000-4000-8000-000000000001';
select assert_eq((select count(*) from events where type = 'neighbor_accept'), 1, 'events cannot be edited');
select assert_eq((select count(*) from reveal_log), 0, 'neighbors cannot read the reveal log');
reset role;

-- An unverified neighbor cannot accept or read private records.
select set_config('request.jwt.claim.sub', :'E', false); set role authenticated;
select assert_eq((select count(*) from get_household_private(:'H')), 0, 'unverified neighbor cannot read the address');
select assert_eq((select count(*) from contacts), 0, 'unverified neighbor cannot read household contacts');
reset role;

-- Denise sees the reveal log; anon sees nothing at all.
select set_config('request.jwt.claim.sub', :'D', false); set role authenticated;
select assert_eq((select count(*) from reveal_log), 1, 'captain sees one logged reveal');
reset role;
select set_config('request.jwt.claim.sub', '', false); set role anon;
do $$ begin
  begin perform * from households; raise exception 'FAIL: anon read households';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- The server stamps synced_at (clients pull by it).
select assert_eq((select count(*) from events where synced_at > 0), 3, 'server sets synced_at');
\echo 'All RLS tests passed'

-- Soft delete (migration 20261217): the caregiver can mark a device deleted, and it syncs like any update.
select set_config('request.jwt.claim.sub', :'M', false); set role authenticated;
insert into backup_sources (id, group_id, household_id, device_type, need, life_critical, label, kind, order_in_need, runtime_hours, created_at, updated_at)
  values ('dddddddd-0000-4000-8000-0000000000aa', :'G', :'H', 'poc', 'oxygen', true, 'POC', 'battery', 1, 3, 1, 1);
update backup_sources set deleted = true, updated_at = 2 where id = 'dddddddd-0000-4000-8000-0000000000aa';
select assert_eq((select count(*) from backup_sources where deleted), 1, 'device marked deleted');
reset role;
\echo 'Soft-delete test passed'
