-- Sharing: invite links, join requests and owner approval.
-- An invite link only lets someone *ask* to join. The owner approves on their
-- device by sealing every space key version to the requester. Only the owner
-- can invite, approve, decline and remove.
begin;
create extension if not exists pgtap with schema extensions;
select plan(68);

select tests.create_user('alice'); -- owner
select tests.create_user('bob');   -- joins, then is removed
select tests.create_user('carol'); -- has no vault yet
select tests.create_user('dave');  -- outsider, later declined
select tests.create_user('erin');  -- joins, then leaves

-- Vaults (only the public key matters here).
insert into public.user_keys (user_id, public_key, bundle)
select tests.user_id(n), 'pk-' || n, '{}'::jsonb from unnest(array['alice', 'bob', 'dave', 'erin']) n;

-- Invite tokens handed from one step to the next.
create temp table tokens (name text primary key, token text);
grant all on tokens to anon, authenticated;

select tests.authenticate_as('alice');
select public.create_space('a0000000-0000-4000-8000-000000000001', 'sealed-for-alice-v1');

-- ---------------------------------------------------------------------------
-- create_invite
select lives_ok(
  $$ insert into tokens select 'bob', public.create_invite('a0000000-0000-4000-8000-000000000001') $$,
  'the owner can create an invite'
);
select is(
  (select length(token) from tokens where name = 'bob'), 43,
  'the token is 32 random bytes in base64url'
);
select results_eq(
  $$ select count(*)::int from public.space_invites
     where token_hash = sha256(convert_to((select token from tokens where name = 'bob'), 'UTF8')) $$,
  $$ values (1) $$,
  'the owner can see the invite, stored as a hash of the token'
);
select ok(
  (select expires_at between now() + interval '7 days' - interval '1 minute'
                         and now() + interval '7 days'
   from public.space_invites limit 1),
  'the invite expires after 7 days'
);
select ok(
  (select used_at is null from public.space_invites limit 1),
  'a new invite is unused'
);
select isnt(
  (select token from tokens where name = 'bob'),
  public.create_invite('a0000000-0000-4000-8000-000000000001'),
  'each invite gets a fresh token'
);

select tests.authenticate_as('dave');
select throws_ok(
  $$ select public.create_invite('a0000000-0000-4000-8000-000000000001') $$,
  '42501', null,
  'a non-member cannot create an invite'
);
select is_empty(
  $$ select 1 from public.space_invites $$,
  'a non-member cannot see a space''s invites'
);
select throws_ok(
  $$ insert into public.space_invites (token_hash, space_id, created_by)
     values (sha256('x'::bytea), 'a0000000-0000-4000-8000-000000000001', tests.user_id('dave')) $$,
  '42501', null,
  'invites can only be created through create_invite'
);

select tests.sign_out();
select throws_ok(
  $$ select public.create_invite('a0000000-0000-4000-8000-000000000001') $$,
  '42501', null,
  'a signed-out user cannot create an invite'
);
select throws_ok(
  $$ select public.request_join('anything') $$,
  '42501', null,
  'a signed-out user cannot request to join'
);
select throws_ok($$ select * from public.space_invites $$, '42501', null, 'anon cannot read space_invites');
select throws_ok($$ select * from public.join_requests $$, '42501', null, 'anon cannot read join_requests');

-- ---------------------------------------------------------------------------
-- request_join
select tests.authenticate_as('carol');
select throws_ok(
  $$ select public.request_join((select token from tokens where name = 'bob')) $$,
  '55000', null,
  'a user without a vault cannot request to join'
);

select tests.authenticate_as('bob');
select throws_ok(
  $$ select public.request_join('not-a-real-token') $$,
  '22023', 'invite is invalid or has expired',
  'an unknown token is rejected'
);
select throws_ok(
  $$ select public.request_join(null) $$,
  '22023', 'invite is invalid or has expired',
  'a missing token is rejected'
);
select lives_ok(
  $$ select public.request_join((select token from tokens where name = 'bob')) $$,
  'a user with a vault can request to join with a valid invite'
);
select results_eq(
  $$ select space_id, status from public.join_requests $$,
  $$ values ('a0000000-0000-4000-8000-000000000001'::uuid, 'pending') $$,
  'the requester can see their own pending request'
);
select ok(
  not public.is_space_member('a0000000-0000-4000-8000-000000000001'),
  'requesting to join does not grant membership'
);
select is_empty(
  $$ select 1 from public.space_keys where space_id = 'a0000000-0000-4000-8000-000000000001' $$,
  'requesting to join does not grant any key'
);
select throws_ok(
  $$ insert into public.join_requests (space_id, user_id)
     values ('a0000000-0000-4000-8000-000000000001', tests.user_id('bob')) $$,
  '42501', null,
  'join requests can only be created through request_join'
);
select throws_ok(
  $$ update public.join_requests set status = 'approved' $$,
  '42501', null,
  'a requester cannot approve their own request'
);

select tests.authenticate_as('dave');
select throws_ok(
  $$ select public.request_join((select token from tokens where name = 'bob')) $$,
  '22023', 'invite is invalid or has expired',
  'a used invite cannot be reused'
);
select is_empty(
  $$ select 1 from public.join_requests $$,
  'users cannot see other people''s join requests'
);

-- An expired invite.
select tests.clear_authentication();
insert into public.space_invites (token_hash, space_id, created_by, expires_at)
values (sha256(convert_to('expired-token', 'UTF8')), 'a0000000-0000-4000-8000-000000000001',
        tests.user_id('alice'), now() - interval '1 second');
select tests.authenticate_as('dave');
select throws_ok(
  $$ select public.request_join('expired-token') $$,
  '22023', 'invite is invalid or has expired',
  'an expired invite is rejected'
);

-- The owner opening their own link: rejected, and the link stays usable.
select tests.authenticate_as('alice');
insert into tokens select 'self', public.create_invite('a0000000-0000-4000-8000-000000000001');
select throws_ok(
  $$ select public.request_join((select token from tokens where name = 'self')) $$,
  '23505', null,
  'an existing member cannot request to join'
);
select ok(
  (select used_at is null from public.space_invites
   where token_hash = sha256(convert_to((select token from tokens where name = 'self'), 'UTF8'))),
  'a rejected request does not use up the invite'
);

-- A second request while one is pending.
insert into tokens select 'bob2', public.create_invite('a0000000-0000-4000-8000-000000000001');
select tests.authenticate_as('bob');
select throws_ok(
  $$ select public.request_join((select token from tokens where name = 'bob2')) $$,
  '23505', null,
  'a user cannot have two pending requests for the same space'
);

-- ---------------------------------------------------------------------------
-- list_join_requests
select tests.authenticate_as('alice');
select results_eq(
  $$ select requester_id, email, public_key from public.list_join_requests('a0000000-0000-4000-8000-000000000001') $$,
  $$ values (tests.user_id('bob'), 'bob@example.test', 'pk-bob') $$,
  'the owner sees pending requests with email and public key'
);
select tests.authenticate_as('bob');
select throws_ok(
  $$ select * from public.list_join_requests('a0000000-0000-4000-8000-000000000001') $$,
  '42501', null,
  'the requester cannot list join requests'
);
select tests.authenticate_as('dave');
select throws_ok(
  $$ select * from public.list_join_requests('a0000000-0000-4000-8000-000000000001') $$,
  '42501', null,
  'a non-member cannot list join requests'
);

-- ---------------------------------------------------------------------------
-- approve_join
select tests.clear_authentication();
create temp table bob_request as
select id from public.join_requests where user_id = tests.user_id('bob');
grant select on bob_request to authenticated;

select tests.authenticate_as('dave');
select throws_ok(
  $$ select public.approve_join((select id from bob_request), '[{"keyVersion": 1, "sealedKey": "x"}]') $$,
  '42501', null,
  'a non-member cannot approve a request'
);
select tests.authenticate_as('bob');
select throws_ok(
  $$ select public.approve_join((select id from bob_request), '[{"keyVersion": 1, "sealedKey": "x"}]') $$,
  '42501', null,
  'the requester cannot approve their own request'
);

select tests.authenticate_as('alice');
select throws_ok(
  $$ select public.approve_join('00000000-0000-4000-8000-000000000000', '[{"keyVersion": 1, "sealedKey": "x"}]') $$,
  '42501', null,
  'approving an unknown request fails like a non-owner'
);
select throws_ok(
  $$ select public.approve_join((select id from bob_request), '[]') $$,
  '22023', null,
  'approval needs a sealed key for every key version'
);
select throws_ok(
  $$ select public.approve_join((select id from bob_request), '[{"keyVersion": 2, "sealedKey": "x"}]') $$,
  '22023', null,
  'approval cannot add a key version the space does not have'
);
select throws_ok(
  $$ select public.approve_join((select id from bob_request),
       '[{"keyVersion": 1, "sealedKey": "x"}, {"keyVersion": 1, "sealedKey": "y"}]') $$,
  '22023', null,
  'approval cannot send two keys for the same version'
);
select throws_ok(
  $$ select public.approve_join((select id from bob_request), '{"keyVersion": 1, "sealedKey": "x"}') $$,
  '22023', null,
  'sealed keys must be an array'
);
select throws_ok(
  $$ select public.approve_join((select id from bob_request), '[{"keyVersion": "1", "sealedKey": 5}]') $$,
  '22023', null,
  'each sealed key must be well-formed'
);
select lives_ok(
  $$ select public.approve_join((select id from bob_request), '[{"keyVersion": 1, "sealedKey": "sealed-for-bob-v1"}]') $$,
  'the owner can approve a request'
);
select results_eq(
  $$ select role from public.space_members
     where space_id = 'a0000000-0000-4000-8000-000000000001' and user_id = tests.user_id('bob') $$,
  $$ values ('editor') $$,
  'an approved requester becomes an editor'
);
select throws_ok(
  $$ select public.approve_join((select id from bob_request), '[{"keyVersion": 1, "sealedKey": "again"}]') $$,
  '55000', null,
  'a request cannot be approved twice'
);
select is_empty(
  $$ select 1 from public.list_join_requests('a0000000-0000-4000-8000-000000000001') $$,
  'an approved request is no longer listed'
);

select tests.authenticate_as('bob');
select ok(
  public.is_space_member('a0000000-0000-4000-8000-000000000001'),
  'the new member is a member of the space'
);
select results_eq(
  $$ select key_version, sealed_key from public.space_keys
     where space_id = 'a0000000-0000-4000-8000-000000000001' $$,
  $$ values (1, 'sealed-for-bob-v1') $$,
  'the new member can read only their own sealed key'
);
select results_eq(
  $$ select status from public.join_requests $$,
  $$ values ('approved') $$,
  'the requester sees their request was approved'
);
select throws_ok(
  $$ select public.create_invite('a0000000-0000-4000-8000-000000000001') $$,
  '42501', null,
  'an editor cannot create invites'
);
select is_empty(
  $$ select 1 from public.space_invites $$,
  'an editor cannot see the space''s invites'
);

-- ---------------------------------------------------------------------------
-- decline_join
select tests.authenticate_as('alice');
insert into tokens select 'dave', public.create_invite('a0000000-0000-4000-8000-000000000001');
select tests.authenticate_as('dave');
select public.request_join((select token from tokens where name = 'dave'));
select tests.clear_authentication();
create temp table dave_request as
select id from public.join_requests where user_id = tests.user_id('dave');
grant select on dave_request to authenticated;

select tests.authenticate_as('bob');
select throws_ok(
  $$ select public.decline_join((select id from dave_request)) $$,
  '42501', null,
  'an editor cannot decline a request'
);
select tests.authenticate_as('alice');
select lives_ok(
  $$ select public.decline_join((select id from dave_request)) $$,
  'the owner can decline a request'
);
select throws_ok(
  $$ select public.approve_join((select id from dave_request), '[{"keyVersion": 1, "sealedKey": "x"}]') $$,
  '55000', null,
  'a declined request cannot be approved'
);
select tests.authenticate_as('dave');
select results_eq(
  $$ select status from public.join_requests $$,
  $$ values ('declined') $$,
  'the requester sees their request was declined'
);
select ok(
  not public.is_space_member('a0000000-0000-4000-8000-000000000001'),
  'a declined requester is not a member'
);

-- ---------------------------------------------------------------------------
-- Spaces with more than one key version need a sealed key for each.
select tests.clear_authentication();
insert into public.space_keys (space_id, user_id, key_version, sealed_key)
values ('a0000000-0000-4000-8000-000000000001', tests.user_id('alice'), 2, 'sealed-for-alice-v2');
select tests.authenticate_as('alice');
insert into tokens select 'erin', public.create_invite('a0000000-0000-4000-8000-000000000001');
select tests.authenticate_as('erin');
select public.request_join((select token from tokens where name = 'erin'));
select tests.clear_authentication();
create temp table erin_request as
select id from public.join_requests where user_id = tests.user_id('erin');
grant select on erin_request to authenticated;

select tests.authenticate_as('alice');
select throws_ok(
  $$ select public.approve_join((select id from erin_request), '[{"keyVersion": 1, "sealedKey": "x"}]') $$,
  '22023', null,
  'approval must cover every key version, not just the first'
);
select lives_ok(
  $$ select public.approve_join((select id from erin_request),
       '[{"keyVersion": 2, "sealedKey": "sealed-for-erin-v2"}, {"keyVersion": 1, "sealedKey": "sealed-for-erin-v1"}]') $$,
  'the owner can approve with one sealed key per key version'
);
select tests.authenticate_as('erin');
select results_eq(
  $$ select key_version, sealed_key from public.space_keys order by key_version $$,
  $$ values (1, 'sealed-for-erin-v1'), (2, 'sealed-for-erin-v2') $$,
  'the new member gets every key version'
);

-- ---------------------------------------------------------------------------
-- leave_space
select lives_ok(
  $$ select public.leave_space('a0000000-0000-4000-8000-000000000001') $$,
  'a member can leave a space'
);
select ok(
  not public.is_space_member('a0000000-0000-4000-8000-000000000001'),
  'a member who left is no longer a member'
);
select is_empty(
  $$ select 1 from public.space_keys $$,
  'a member who left has no keys for the space'
);
select throws_ok(
  $$ select public.leave_space('a0000000-0000-4000-8000-000000000001') $$,
  '42501', null,
  'a non-member cannot leave a space'
);
select tests.authenticate_as('alice');
select throws_ok(
  $$ select public.leave_space('a0000000-0000-4000-8000-000000000001') $$,
  '42501', null,
  'the owner cannot leave their own space'
);

-- ---------------------------------------------------------------------------
-- remove_member
select tests.authenticate_as('bob');
select throws_ok(
  $$ select public.remove_member('a0000000-0000-4000-8000-000000000001', tests.user_id('alice')) $$,
  '42501', null,
  'an editor cannot remove the owner'
);
select tests.authenticate_as('dave');
select throws_ok(
  $$ select public.remove_member('a0000000-0000-4000-8000-000000000001', tests.user_id('bob')) $$,
  '42501', null,
  'a non-member cannot remove members'
);
select tests.authenticate_as('alice');
select throws_ok(
  $$ select public.remove_member('a0000000-0000-4000-8000-000000000001', tests.user_id('alice')) $$,
  '42501', null,
  'the owner cannot remove themselves'
);
select throws_ok(
  $$ select public.remove_member('a0000000-0000-4000-8000-000000000001', tests.user_id('dave')) $$,
  '22023', null,
  'removing a non-member fails'
);
select lives_ok(
  $$ select public.remove_member('a0000000-0000-4000-8000-000000000001', tests.user_id('bob')) $$,
  'the owner can remove a member'
);

select tests.clear_authentication();
select results_eq(
  $$ select user_id, role from public.space_members where space_id = 'a0000000-0000-4000-8000-000000000001' $$,
  $$ values (tests.user_id('alice'), 'owner') $$,
  'only the owner is left in the space'
);
select results_eq(
  $$ select user_id, key_version from public.space_keys
     where space_id = 'a0000000-0000-4000-8000-000000000001' order by key_version $$,
  $$ values (tests.user_id('alice'), 1), (tests.user_id('alice'), 2) $$,
  'removed and departed members have no keys left'
);

select * from finish();
rollback;
