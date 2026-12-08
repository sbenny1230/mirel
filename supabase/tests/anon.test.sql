-- The signed-out `anon` role can't read or write anything.
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

select tests.create_user('alice');
select tests.authenticate_as('alice');
select public.create_space('a0000000-0000-4000-8000-000000000001', 'sealed-for-alice');
insert into public.user_keys (user_id, public_key, bundle) values (tests.user_id('alice'), 'alice-pk', '{}');
select public.push_records('[{"id": "a1000000-0000-4000-8000-000000000001",
                              "spaceId": "a0000000-0000-4000-8000-000000000001",
                              "keyVersion": 1, "ciphertext": "ct", "baseSeq": null}]');

select tests.sign_out();

-- Reads
select throws_ok($$ select * from public.user_keys $$, '42501', null, 'anon cannot read user_keys');
select throws_ok($$ select * from public.spaces $$, '42501', null, 'anon cannot read spaces');
select throws_ok($$ select * from public.space_members $$, '42501', null, 'anon cannot read space_members');
select throws_ok($$ select * from public.space_keys $$, '42501', null, 'anon cannot read space_keys');
select throws_ok($$ select * from public.records $$, '42501', null, 'anon cannot read records');

-- Writes
select throws_ok(
  $$ insert into public.user_keys (user_id, public_key, bundle) values (gen_random_uuid(), 'pk', '{}') $$,
  '42501', null, 'anon cannot insert into user_keys'
);
select throws_ok(
  $$ update public.user_keys set bundle = '{}' $$,
  '42501', null, 'anon cannot update user_keys'
);
select throws_ok(
  $$ insert into public.spaces (id, created_by) values (gen_random_uuid(), gen_random_uuid()) $$,
  '42501', null, 'anon cannot insert into spaces'
);
select throws_ok(
  $$ insert into public.space_members (space_id, user_id, role)
     values ('a0000000-0000-4000-8000-000000000001', gen_random_uuid(), 'editor') $$,
  '42501', null, 'anon cannot insert into space_members'
);
select throws_ok(
  $$ insert into public.space_keys (space_id, user_id, key_version, sealed_key)
     values ('a0000000-0000-4000-8000-000000000001', gen_random_uuid(), 2, 'x') $$,
  '42501', null, 'anon cannot insert into space_keys'
);
select throws_ok(
  $$ insert into public.records (id, space_id, key_version, ciphertext, seq)
     values (gen_random_uuid(), 'a0000000-0000-4000-8000-000000000001', 1, 'x', 1) $$,
  '42501', null, 'anon cannot insert into records'
);
select throws_ok(
  $$ delete from public.records $$,
  '42501', null, 'anon cannot delete records'
);

-- RPCs
select throws_ok(
  $$ select public.create_space(gen_random_uuid(), 'x') $$,
  '42501', null, 'anon cannot call create_space'
);
select throws_ok(
  $$ select public.push_records('[]') $$,
  '42501', null, 'anon cannot call push_records'
);
select throws_ok(
  $$ select public.is_space_member('a0000000-0000-4000-8000-000000000001') $$,
  '42501', null, 'anon cannot call is_space_member'
);

-- Nothing changed.
select tests.clear_authentication();
select results_eq(
  $$ select (select count(*) from public.user_keys)::int, (select count(*) from public.spaces)::int,
            (select count(*) from public.space_members)::int, (select count(*) from public.space_keys)::int,
            (select count(*) from public.records)::int $$,
  $$ values (1, 1, 1, 1, 1) $$,
  'the anon attempts changed nothing'
);

select * from finish();
rollback;
