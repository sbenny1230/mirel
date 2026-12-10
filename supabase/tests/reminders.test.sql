-- Email reminders: RLS on user_settings and reminder_dates, the limits on
-- replace_reminder_dates(), opt-in/out, and the service-role-only claim,
-- release and unsubscribe functions used by the Edge Functions.
begin;
create extension if not exists pgtap with schema extensions;
select plan(37);

select tests.create_user('alice');
select tests.create_user('bob');
select tests.create_user('carol');

create temporary table today as select (now() at time zone 'utc')::date as d;
grant select on today to authenticated, service_role;

-- The service role section below uses the test helpers too.
grant usage on schema tests to service_role;
grant select on tests.users to service_role;
grant execute on function tests.user_id(text) to service_role;

-- ---------------------------------------------------------------------------
-- Signed out: no access at all.
select tests.sign_out();

select throws_ok(
  $$ select * from public.reminder_dates $$,
  '42501', null,
  'anon cannot read reminder dates'
);
select throws_ok(
  $$ select * from public.user_settings $$,
  '42501', null,
  'anon cannot read user settings'
);
select throws_ok(
  $$ select public.replace_reminder_dates(array[(select d from today)]) $$,
  '42501', null,
  'anon cannot store reminder dates'
);
select throws_ok(
  $$ select public.set_email_reminders(true) $$,
  '42501', null,
  'anon cannot opt in'
);

-- ---------------------------------------------------------------------------
-- Alice opts in and stores dates.
select tests.authenticate_as('alice');

select lives_ok(
  $$ select public.set_email_reminders(true) $$,
  'a user can opt in to email reminders'
);
select results_eq(
  $$ select email_reminders_enabled from public.user_settings $$,
  $$ values (true) $$,
  'a user can read their own settings'
);
select results_eq(
  $$ select public.replace_reminder_dates(array[
       (select d from today), (select d + 7 from today), (select d + 7 from today)]) $$,
  $$ values (2) $$,
  'a user can store dates, and duplicates are stored once'
);
select results_eq(
  $$ select send_on from public.reminder_dates order by send_on $$,
  $$ select d from today union all select d + 7 from today $$,
  'a user can read their own dates'
);
select results_eq(
  $$ select public.replace_reminder_dates(array[(select d + 30 from today)]) $$,
  $$ values (1) $$,
  'replacing the dates succeeds'
);
select results_eq(
  $$ select send_on from public.reminder_dates $$,
  $$ select d + 30 from today $$,
  'replacing removes the old dates'
);
select results_eq(
  $$ select public.replace_reminder_dates('{}') $$,
  $$ values (0) $$,
  'an empty array clears all dates'
);
select lives_ok(
  $$ select public.replace_reminder_dates(array[(select d from today), (select (d + interval '13 months')::date from today)]) $$,
  'today and exactly 13 months from today are allowed'
);

-- Limits.
select throws_ok(
  $$ select public.replace_reminder_dates(array[(select d - 1 from today)]) $$,
  '22023', 'dates must be within 13 months from today',
  'past dates are rejected'
);
select throws_ok(
  $$ select public.replace_reminder_dates(array[(select (d + interval '13 months')::date + 1 from today)]) $$,
  '22023', 'dates must be within 13 months from today',
  'dates more than 13 months ahead are rejected'
);
select throws_ok(
  $$ select public.replace_reminder_dates(array(select d + 1 from today cross join generate_series(1, 401))) $$,
  '22023', 'at most 400 dates',
  'more than 400 dates are rejected'
);
select lives_ok(
  $$ select public.replace_reminder_dates(array(select d + (g % 300) from today cross join generate_series(0, 399) g)) $$,
  'exactly 400 dates (with duplicates) are allowed'
);
select throws_ok(
  $$ select public.replace_reminder_dates(array[null::date]) $$,
  '22023', 'dates must not contain null',
  'null dates are rejected'
);
select throws_ok(
  $$ select public.replace_reminder_dates(null) $$,
  '22023', 'dates must be an array',
  'a null array is rejected'
);
select results_eq(
  $$ select count(*)::int from public.reminder_dates $$,
  $$ values (300) $$,
  'rejected calls leave the stored dates unchanged'
);

-- Direct writes are blocked.
select throws_ok(
  $$ insert into public.reminder_dates (user_id, send_on) values (tests.user_id('alice'), (select d from today)) $$,
  '42501', null,
  'a user cannot insert dates directly'
);
select throws_ok(
  $$ update public.user_settings set email_reminders_enabled = false $$,
  '42501', null,
  'a user cannot update settings directly'
);
select throws_ok(
  $$ select * from public.claim_due_reminders(10) $$,
  '42501', null,
  'a user cannot claim reminders'
);
select throws_ok(
  $$ select public.unsubscribe_email_reminders(tests.user_id('alice')) $$,
  '42501', null,
  'a user cannot call the service unsubscribe function'
);
select throws_ok(
  $$ select public.release_reminder_claim(tests.user_id('alice')) $$,
  '42501', null,
  'a user cannot release a claim'
);

-- Back to a small set for the claim tests.
select public.replace_reminder_dates(array[(select d from today), (select d + 1 from today)]);

-- ---------------------------------------------------------------------------
-- Bob can't see Alice's rows. He stores a date for today but doesn't opt in.
select tests.authenticate_as('bob');

select is_empty($$ select 1 from public.reminder_dates $$, 'another user cannot read my dates');
select is_empty($$ select 1 from public.user_settings $$, 'another user cannot read my settings');
select public.replace_reminder_dates(array[(select d from today)]);

-- Carol opts in, has today's date, then opts out: her dates are deleted.
select tests.authenticate_as('carol');
select public.set_email_reminders(true);
select public.replace_reminder_dates(array[(select d from today)]);
select public.set_email_reminders(false);
select is_empty($$ select 1 from public.reminder_dates $$, 'opting out deletes my dates');

-- ---------------------------------------------------------------------------
-- The service role claims due users once per day.
select tests.clear_authentication();
insert into public.reminder_dates (user_id, send_on)
values (tests.user_id('alice'), (select d - 3 from today));
select set_config('role', 'service_role', true);

select results_eq(
  $$ select user_id, email from public.claim_due_reminders(10) $$,
  $$ values (tests.user_id('alice'), 'alice@example.test') $$,
  'only opted-in users with a date today are claimed'
);
select is_empty(
  $$ select * from public.claim_due_reminders(10) $$,
  'a second run on the same day claims nobody'
);
select results_eq(
  $$ select count(*)::int from public.reminder_dates where send_on < (select d from today) $$,
  $$ values (0) $$,
  'claiming deletes past dates'
);
select lives_ok(
  $$ select public.release_reminder_claim(tests.user_id('alice')) $$,
  'the service role can release a claim after a failed send'
);
select results_eq(
  $$ select user_id from public.claim_due_reminders(10) $$,
  $$ values (tests.user_id('alice')) $$,
  'a released user is claimed again'
);
select throws_ok(
  $$ select * from public.claim_due_reminders(0) $$,
  '22023', 'limit must be between 1 and 1000',
  'the claim limit is validated'
);

select lives_ok(
  $$ select public.unsubscribe_email_reminders(tests.user_id('alice')) $$,
  'the service role can unsubscribe a user'
);
select tests.clear_authentication();
select results_eq(
  $$ select email_reminders_enabled from public.user_settings where user_id = tests.user_id('alice') $$,
  $$ values (false) $$,
  'unsubscribing turns email reminders off'
);
select is_empty(
  $$ select 1 from public.reminder_dates where user_id = tests.user_id('alice') $$,
  'unsubscribing deletes the dates'
);
select results_eq(
  $$ select count(*)::int from public.reminder_dates where user_id = tests.user_id('bob') $$,
  $$ values (1) $$,
  'other users are unaffected'
);

select * from finish();
rollback;
