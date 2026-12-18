-- Minimal stand-in for the bits of Supabase the migration relies on, so the
-- migration and its Row Level Security can be tested on plain Postgres 16.
create role anon nologin;
create role authenticated nologin;
create schema auth;
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
grant usage on schema public to anon, authenticated;
-- Supabase grants table privileges to these roles by default; RLS does the real work.
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on sequences to anon, authenticated;
create publication supabase_realtime;

create function public.assert_eq(actual bigint, expected bigint, msg text) returns void language plpgsql as $$
begin
  if actual is distinct from expected then raise exception 'FAIL: % (expected %, got %)', msg, expected, actual; end if;
end $$;
grant execute on function public.assert_eq(bigint, bigint, text) to authenticated, anon;
