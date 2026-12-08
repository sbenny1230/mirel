-- RLS for spaces, space_members and space_keys, and the create_space RPC.
-- Members can read their spaces and member lists; each user can read only
-- their own sealed copy of a space key; all writes go through create_space.
begin;
create extension if not exists pgtap with schema extensions;
select plan(26);

select tests.create_user('alice');
select tests.create_user('bob');

-- ---------------------------------------------------------------------------
-- Alice and Bob each create a personal space.
select tests.authenticate_as('alice');
select lives_ok(
  $$ select public.create_space('a0000000-0000-4000-8000-000000000001', 'sealed-for-alice') $$,
  'a user can create a space'
);
select results_eq(
  $$ select id from public.spaces $$,
  $$ values ('a0000000-0000-4000-8000-000000000001'::uuid) $$,
  'the creator can see their space'
);
select results_eq(
  $$ select user_id, role from public.space_members $$,
  $$ values (tests.user_id('alice'), 'owner') $$,
  'the creator is the owner of their space'
);
select results_eq(
  $$ select space_id, key_version, sealed_key from public.space_keys $$,
  $$ values ('a0000000-0000-4000-8000-000000000001'::uuid, 1, 'sealed-for-alice') $$,
  'the creator can read their sealed space key'
);
select ok(
  public.is_space_member('a0000000-0000-4000-8000-000000000001'),
  'is_space_member is true for the creator'
);

select tests.authenticate_as('bob');
select lives_ok(
  $$ select public.create_space('b0000000-0000-4000-8000-000000000001', 'sealed-for-bob') $$,
  'a second user can create their own space'
);

-- ---------------------------------------------------------------------------
-- Bob can't see or join Alice's space.
select results_eq(
  $$ select id from public.spaces $$,
  $$ values ('b0000000-0000-4000-8000-000000000001'::uuid) $$,
  'a user sees only spaces they belong to'
);
select is_empty(
  $$ select 1 from public.space_members where space_id = 'a0000000-0000-4000-8000-000000000001' $$,
  'a non-member cannot see who is in a space'
);
select is_empty(
  $$ select 1 from public.space_keys where space_id = 'a0000000-0000-4000-8000-000000000001' $$,
  'a non-member cannot read sealed keys for a space'
);
select ok(
  not public.is_space_member('a0000000-0000-4000-8000-000000000001'),
  'is_space_member is false for a non-member'
);
select throws_ok(
  $$ insert into public.space_members (space_id, user_id, role)
     values ('a0000000-0000-4000-8000-000000000001', tests.user_id('bob'), 'editor') $$,
  '42501', null,
  'a user cannot add themselves to another user''s space'
);
select throws_ok(
  $$ update public.space_members set user_id = tests.user_id('bob')
     where space_id = 'a0000000-0000-4000-8000-000000000001' $$,
  '42501', null,
  'a user cannot rewrite another space''s membership'
);
select throws_ok(
  $$ delete from public.space_members where space_id = 'a0000000-0000-4000-8000-000000000001' $$,
  '42501', null,
  'a user cannot remove members from another user''s space'
);
select throws_ok(
  $$ insert into public.space_keys (space_id, user_id, key_version, sealed_key)
     values ('a0000000-0000-4000-8000-000000000001', tests.user_id('bob'), 2, 'sealed-by-bob') $$,
  '42501', null,
  'a user cannot insert keys into another user''s space'
);
select throws_ok(
  $$ insert into public.spaces (id, created_by)
     values ('c0000000-0000-4000-8000-000000000001', tests.user_id('bob')) $$,
  '42501', null,
  'spaces can only be created through create_space'
);
select throws_ok(
  $$ delete from public.spaces where id = 'a0000000-0000-4000-8000-000000000001' $$,
  '42501', null,
  'a user cannot delete another user''s space'
);

-- create_space can't take over an existing space id.
select throws_ok(
  $$ select public.create_space('a0000000-0000-4000-8000-000000000001', 'sealed-by-bob') $$,
  '23505', null,
  'create_space cannot hijack an existing space id'
);
select ok(
  not public.is_space_member('a0000000-0000-4000-8000-000000000001'),
  'the failed hijack did not make the attacker a member'
);

-- Alice can't see Bob's space either (the isolation is symmetric).
select tests.authenticate_as('alice');
select is_empty(
  $$ select 1 from public.spaces where id = 'b0000000-0000-4000-8000-000000000001' $$,
  'the first user cannot see the second user''s space'
);

-- ---------------------------------------------------------------------------
-- Shared space: once Bob is a member, he sees the space and its members,
-- but still only his own sealed copy of the key.
select tests.clear_authentication();
insert into public.space_members (space_id, user_id, role)
values ('a0000000-0000-4000-8000-000000000001', tests.user_id('bob'), 'editor');
insert into public.space_keys (space_id, user_id, key_version, sealed_key)
values ('a0000000-0000-4000-8000-000000000001', tests.user_id('bob'), 1, 'sealed-for-bob-in-a');

select tests.authenticate_as('bob');
select results_eq(
  $$ select count(*)::int from public.spaces where id = 'a0000000-0000-4000-8000-000000000001' $$,
  $$ values (1) $$,
  'a member can see a shared space'
);
select results_eq(
  $$ select count(*)::int from public.space_members where space_id = 'a0000000-0000-4000-8000-000000000001' $$,
  $$ values (2) $$,
  'a member can see everyone in a shared space'
);
select results_eq(
  $$ select user_id, sealed_key from public.space_keys where space_id = 'a0000000-0000-4000-8000-000000000001' $$,
  $$ values (tests.user_id('bob'), 'sealed-for-bob-in-a') $$,
  'a member can read only their own sealed key, not other members'' copies'
);
select throws_ok(
  $$ update public.space_members set role = 'owner'
     where space_id = 'a0000000-0000-4000-8000-000000000001' and user_id = tests.user_id('bob') $$,
  '42501', null,
  'a member cannot promote themselves to owner'
);

-- ---------------------------------------------------------------------------
-- Nothing about Alice's space changed.
select tests.clear_authentication();
select results_eq(
  $$ select created_by from public.spaces where id = 'a0000000-0000-4000-8000-000000000001' $$,
  $$ values (tests.user_id('alice')) $$,
  'the space still belongs to its creator'
);
select results_eq(
  $$ select user_id, key_version, sealed_key from public.space_keys
     where space_id = 'a0000000-0000-4000-8000-000000000001' order by sealed_key $$,
  $$ values (tests.user_id('alice'), 1, 'sealed-for-alice'),
            (tests.user_id('bob'), 1, 'sealed-for-bob-in-a') $$,
  'no extra keys were added to the space'
);
select results_eq(
  $$ select role from public.space_members
     where space_id = 'a0000000-0000-4000-8000-000000000001' order by role $$,
  $$ values ('editor'), ('owner') $$,
  'membership roles are unchanged'
);

select * from finish();
rollback;
