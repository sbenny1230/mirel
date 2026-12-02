-- Shared helpers for the pgTAP tests in this folder.
--
-- `supabase test db` runs files in name order, each in its own session, so
-- this file runs first and COMMITs the helpers. It only runs against the
-- throwaway local database (`supabase start`), never a real project.
--
--   tests.create_user('alice')     create an auth user and return its id
--   tests.user_id('alice')         look up a test user's id
--   tests.authenticate_as('alice') act as that signed-in user (role
--                                  authenticated + JWT claims), so RLS and
--                                  auth.uid() behave as in a real request
--   tests.sign_out()               act as the signed-out `anon` role
--   tests.clear_authentication()   back to the superuser, which bypasses RLS

begin;
create extension if not exists pgtap with schema extensions;
select plan(1);

create schema if not exists tests;
grant usage on schema tests to anon, authenticated;

create table if not exists tests.users (
  name text primary key,
  id   uuid not null unique
);
grant select on tests.users to anon, authenticated;

create or replace function tests.create_user(p_name text)
returns uuid
language plpgsql
as $$
declare
  v_id uuid := gen_random_uuid();
begin
  insert into auth.users (id, email) values (v_id, p_name || '@example.test');
  insert into tests.users (name, id) values (p_name, v_id);
  return v_id;
end;
$$;

create or replace function tests.user_id(p_name text)
returns uuid
language sql
stable
as $$
  select id from tests.users where name = p_name;
$$;

create or replace function tests.authenticate_as(p_name text)
returns void
language plpgsql
as $$
declare
  v_id uuid := tests.user_id(p_name);
begin
  if v_id is null then
    raise exception 'unknown test user %', p_name;
  end if;
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', v_id::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_id, 'role', 'authenticated')::text, true);
end;
$$;

create or replace function tests.sign_out()
returns void
language plpgsql
as $$
begin
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
end;
$$;

create or replace function tests.clear_authentication()
returns void
language plpgsql
as $$
begin
  perform set_config('role', 'none', true);
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claims', '', true);
end;
$$;

grant execute on all functions in schema tests to anon, authenticated;

select has_function('tests', 'authenticate_as', array['text'], 'test helpers are installed');

select * from finish();
commit;
