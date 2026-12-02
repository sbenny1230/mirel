-- RLS for records, and the push_records RPC: members can read a space's
-- records; nobody writes the table directly; push_records enforces
-- membership and optimistic concurrency (baseSeq).
begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

select tests.create_user('alice');
select tests.create_user('bob');

select tests.authenticate_as('alice');
select public.create_space('a0000000-0000-4000-8000-000000000001', 'sealed-for-alice');
select tests.authenticate_as('bob');
select public.create_space('b0000000-0000-4000-8000-000000000001', 'sealed-for-bob');

-- ---------------------------------------------------------------------------
-- Alice writes through push_records.
select tests.authenticate_as('alice');

select is(
  public.push_records('[{"id": "a1000000-0000-4000-8000-000000000001",
                         "spaceId": "a0000000-0000-4000-8000-000000000001",
                         "keyVersion": 1, "ciphertext": "ct-v1", "baseSeq": null}]') -> 0 ->> 'status',
  'ok',
  'a member can create a record with push_records'
);
select results_eq(
  $$ select ciphertext, deleted, updated_by from public.records $$,
  $$ values ('ct-v1', false, tests.user_id('alice')) $$,
  'a member can read records in their space'
);

-- Optimistic concurrency: an edit based on the current seq is accepted...
select is(
  public.push_records(jsonb_build_array(jsonb_build_object(
    'id', 'a1000000-0000-4000-8000-000000000001',
    'spaceId', 'a0000000-0000-4000-8000-000000000001',
    'keyVersion', 1, 'ciphertext', 'ct-v2',
    'baseSeq', (select seq from public.records where id = 'a1000000-0000-4000-8000-000000000001')))) -> 0 ->> 'status',
  'ok',
  'an edit based on the current seq is accepted'
);
select results_eq(
  $$ select ciphertext from public.records $$,
  $$ values ('ct-v2') $$,
  'the accepted edit is stored'
);

-- ...and a stale one is a conflict, not an overwrite.
select is(
  public.push_records(jsonb_build_array(jsonb_build_object(
    'id', 'a1000000-0000-4000-8000-000000000001',
    'spaceId', 'a0000000-0000-4000-8000-000000000001',
    'keyVersion', 1, 'ciphertext', 'ct-stale',
    'baseSeq', (select seq - 1 from public.records where id = 'a1000000-0000-4000-8000-000000000001')))),
  jsonb_build_array(jsonb_build_object(
    'id', 'a1000000-0000-4000-8000-000000000001',
    'status', 'conflict',
    'current', (select jsonb_build_object('id', id, 'spaceId', space_id, 'keyVersion', key_version,
                                          'ciphertext', ciphertext, 'deleted', deleted, 'seq', seq)
                from public.records where id = 'a1000000-0000-4000-8000-000000000001'))),
  'a stale baseSeq returns a conflict with the current row'
);
select is(
  public.push_records('[{"id": "a1000000-0000-4000-8000-000000000001",
                         "spaceId": "a0000000-0000-4000-8000-000000000001",
                         "keyVersion": 1, "ciphertext": "ct-blind", "baseSeq": null}]') -> 0 ->> 'status',
  'conflict',
  'a "create" for a record that already exists is a conflict'
);
select results_eq(
  $$ select ciphertext from public.records $$,
  $$ values ('ct-v2') $$,
  'conflicting edits do not overwrite the stored record'
);

-- Deletes leave a tombstone with no content.
select is(
  public.push_records(jsonb_build_array(jsonb_build_object(
    'id', 'a1000000-0000-4000-8000-000000000001',
    'spaceId', 'a0000000-0000-4000-8000-000000000001',
    'keyVersion', 1, 'deleted', true, 'ciphertext', 'should-be-dropped',
    'baseSeq', (select seq from public.records where id = 'a1000000-0000-4000-8000-000000000001')))) -> 0 ->> 'status',
  'ok',
  'a member can delete a record with push_records'
);
select results_eq(
  $$ select deleted, ciphertext from public.records $$,
  $$ values (true, null::text) $$,
  'a deleted record keeps no ciphertext'
);

-- A second record for Bob to go after.
select is(
  public.push_records('[{"id": "a1000000-0000-4000-8000-000000000002",
                         "spaceId": "a0000000-0000-4000-8000-000000000001",
                         "keyVersion": 1, "ciphertext": "alice-secret", "baseSeq": null}]') -> 0 ->> 'status',
  'ok',
  'a member can add more records'
);

-- Even members can't write the table directly.
select throws_ok(
  $$ insert into public.records (id, space_id, key_version, ciphertext, seq)
     values ('a1000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000001', 1, 'x', 1) $$,
  '42501', null,
  'members cannot insert records directly'
);
select throws_ok(
  $$ update public.records set ciphertext = 'x' where id = 'a1000000-0000-4000-8000-000000000002' $$,
  '42501', null,
  'members cannot update records directly'
);

-- ---------------------------------------------------------------------------
-- Bob goes after Alice's records.
select tests.authenticate_as('bob');

select is_empty(
  $$ select 1 from public.records where space_id = 'a0000000-0000-4000-8000-000000000001' $$,
  'a non-member cannot read records in a space'
);
select throws_ok(
  $$ insert into public.records (id, space_id, key_version, ciphertext, seq)
     values ('b1000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 1, 'x', 999) $$,
  '42501', null,
  'a non-member cannot insert records directly'
);
select throws_ok(
  $$ update public.records set ciphertext = 'x' where space_id = 'a0000000-0000-4000-8000-000000000001' $$,
  '42501', null,
  'a non-member cannot update records directly'
);
select throws_ok(
  $$ delete from public.records where space_id = 'a0000000-0000-4000-8000-000000000001' $$,
  '42501', null,
  'a non-member cannot delete records directly'
);
select throws_ok(
  $$ select public.push_records('[{"id": "b1000000-0000-4000-8000-000000000001",
                                   "spaceId": "a0000000-0000-4000-8000-000000000001",
                                   "keyVersion": 1, "ciphertext": "x", "baseSeq": null}]') $$,
  '42501', null,
  'push_records rejects new records in a space the caller is not in'
);
select throws_ok(
  $$ select public.push_records('[{"id": "a1000000-0000-4000-8000-000000000002",
                                   "spaceId": "a0000000-0000-4000-8000-000000000001",
                                   "keyVersion": 1, "deleted": true, "baseSeq": null}]') $$,
  '42501', null,
  'push_records rejects deletes in a space the caller is not in'
);
select throws_ok(
  $$ select public.push_records('[{"id": "b1000000-0000-4000-8000-000000000002",
                                   "spaceId": "b0000000-0000-4000-8000-000000000001",
                                   "keyVersion": 1, "ciphertext": "mine", "baseSeq": null},
                                  {"id": "b1000000-0000-4000-8000-000000000003",
                                   "spaceId": "a0000000-0000-4000-8000-000000000001",
                                   "keyVersion": 1, "ciphertext": "x", "baseSeq": null}]') $$,
  '42501', null,
  'a batch with any change outside the caller''s spaces is rejected as a whole'
);
select throws_ok(
  $$ select public.push_records('[{"id": "a1000000-0000-4000-8000-000000000002",
                                   "spaceId": "b0000000-0000-4000-8000-000000000001",
                                   "keyVersion": 1, "ciphertext": "moved", "baseSeq": null}]') $$,
  '42501', null,
  'push_records cannot move another space''s record into the caller''s space'
);
select is(
  public.push_records('[{"id": "b1000000-0000-4000-8000-000000000004",
                         "spaceId": "b0000000-0000-4000-8000-000000000001",
                         "keyVersion": 1, "ciphertext": "bob-ct", "baseSeq": null}]') -> 0 ->> 'status',
  'ok',
  'the other user can still write to their own space'
);
select results_eq(
  $$ select ciphertext from public.records $$,
  $$ values ('bob-ct') $$,
  'the other user sees only their own records'
);

-- ---------------------------------------------------------------------------
-- Alice's records are exactly as she left them.
select tests.clear_authentication();
select results_eq(
  $$ select id, space_id, ciphertext, deleted from public.records
     where space_id = 'a0000000-0000-4000-8000-000000000001' order by id $$,
  $$ values ('a1000000-0000-4000-8000-000000000001'::uuid, 'a0000000-0000-4000-8000-000000000001'::uuid, null::text, true),
            ('a1000000-0000-4000-8000-000000000002'::uuid, 'a0000000-0000-4000-8000-000000000001'::uuid, 'alice-secret', false) $$,
  'records in the space are unchanged by the other user''s attempts'
);
select throws_ok(
  $$ select public.push_records('{"not": "an array"}') $$,
  '28000', null,
  'push_records requires a signed-in user'
);

select * from finish();
rollback;
