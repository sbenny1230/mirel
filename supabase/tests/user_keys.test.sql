-- RLS for user_keys (vault bundles): each user can create, read and update
-- only their own row, and nobody can delete one through the API.
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

select tests.create_user('alice');
select tests.create_user('bob');

-- ---------------------------------------------------------------------------
-- Alice manages her own vault bundle.
select tests.authenticate_as('alice');

select lives_ok(
  $$ insert into public.user_keys (user_id, public_key, bundle)
     values (tests.user_id('alice'), 'alice-pk', '{"v": 1}') $$,
  'a user can create their own vault bundle'
);
select results_eq(
  $$ select public_key from public.user_keys $$,
  $$ values ('alice-pk') $$,
  'a user can read their own vault bundle'
);
select results_eq(
  $$ update public.user_keys set bundle = '{"v": 2}' where user_id = tests.user_id('alice') returning bundle $$,
  $$ values ('{"v": 2}'::jsonb) $$,
  'a user can update their own vault bundle'
);
select throws_ok(
  $$ insert into public.user_keys (user_id, public_key, bundle)
     values (tests.user_id('bob'), 'fake-pk', '{}') $$,
  '42501', null,
  'a user cannot create a vault bundle for someone else'
);
select throws_ok(
  $$ delete from public.user_keys where user_id = tests.user_id('alice') $$,
  '42501', null,
  'a user cannot delete even their own vault bundle'
);

-- ---------------------------------------------------------------------------
-- Bob tries to touch Alice's row.
select tests.authenticate_as('bob');

select is_empty(
  $$ select 1 from public.user_keys where user_id = tests.user_id('alice') $$,
  'another user cannot read my vault bundle'
);
select is_empty(
  $$ update public.user_keys set bundle = '{"evil": true}'
     where user_id = tests.user_id('alice') returning 1 $$,
  'another user cannot update my vault bundle'
);
select throws_ok(
  $$ delete from public.user_keys where user_id = tests.user_id('alice') $$,
  '42501', null,
  'another user cannot delete my vault bundle'
);
select throws_ok(
  $$ insert into public.user_keys (user_id, public_key, bundle)
     values (tests.user_id('alice'), 'bob-pk', '{}')
     on conflict (user_id) do update set public_key = excluded.public_key $$,
  '42501', null,
  'another user cannot overwrite my vault bundle with an upsert'
);

-- Bob can't move his own row onto Alice's user id either.
select lives_ok(
  $$ insert into public.user_keys (user_id, public_key, bundle)
     values (tests.user_id('bob'), 'bob-pk', '{}') $$,
  'a second user can create their own vault bundle'
);
select throws_ok(
  $$ update public.user_keys set user_id = tests.user_id('alice') where user_id = tests.user_id('bob') $$,
  '42501', null,
  'a user cannot reassign their vault bundle to someone else'
);

-- ---------------------------------------------------------------------------
-- Alice's row is untouched.
select tests.clear_authentication();

select results_eq(
  $$ select public_key, bundle from public.user_keys where user_id = tests.user_id('alice') $$,
  $$ values ('alice-pk', '{"v": 2}'::jsonb) $$,
  'my vault bundle is unchanged after the attempts'
);
select results_eq(
  $$ select count(*)::int from public.user_keys $$,
  $$ values (2) $$,
  'exactly one bundle per user exists'
);

select * from finish();
rollback;
