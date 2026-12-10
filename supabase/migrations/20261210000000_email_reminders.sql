-- Generic email reminders (opt-in).
--
-- Privacy model: the server stores only the *dates* on which a user wants a
-- reminder email, never who or what the reminder is for. The email itself is
-- generic ("You have a reminder in Mirel"). Full details only ever appear in
-- on-device notifications. Dates are calendar days in UTC.
--
-- Clients can read their own rows. All writes go through the functions below.
-- The `send-reminders` Edge Function (service role) claims due users with
-- claim_due_reminders(); the `unsubscribe-reminders` Edge Function turns the
-- flag off with unsubscribe_email_reminders().

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table public.user_settings (
  user_id                 uuid primary key references auth.users (id) on delete cascade,
  email_reminders_enabled boolean not null default false,
  -- The UTC day a reminder email was last claimed for this user. Makes the
  -- daily send idempotent: a second run on the same day skips the user.
  last_reminder_sent_on   date,
  updated_at              timestamptz not null default now()
);

create table public.reminder_dates (
  user_id uuid not null references auth.users (id) on delete cascade,
  send_on date not null,
  primary key (user_id, send_on)
);
create index reminder_dates_send_on on public.reminder_dates (send_on);

alter table public.user_settings  enable row level security;
alter table public.reminder_dates enable row level security;

create policy "own settings: read"       on public.user_settings  for select to authenticated using (user_id = (select auth.uid()));
create policy "own reminder dates: read" on public.reminder_dates for select to authenticated using (user_id = (select auth.uid()));

revoke all on public.user_settings, public.reminder_dates from anon;
revoke insert, update, delete, truncate on public.user_settings, public.reminder_dates from authenticated;

-- ---------------------------------------------------------------------------
-- replace_reminder_dates: atomically replaces the caller's set of send dates.
-- At most 400 dates, each between today and 13 months from today (UTC).
-- Duplicates are stored once. Returns the number of distinct dates stored.
-- ---------------------------------------------------------------------------
create function public.replace_reminder_dates(p_dates date[])
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := auth.uid();
  v_today date := (now() at time zone 'utc')::date;
  v_last  date := ((now() at time zone 'utc')::date + interval '13 months')::date;
  v_count integer;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if p_dates is null then
    raise exception 'dates must be an array' using errcode = '22023';
  end if;
  if cardinality(p_dates) > 400 then
    raise exception 'at most 400 dates' using errcode = '22023';
  end if;
  if array_position(p_dates, null) is not null then
    raise exception 'dates must not contain null' using errcode = '22023';
  end if;
  if exists (select 1 from unnest(p_dates) d where d < v_today or d > v_last) then
    raise exception 'dates must be within 13 months from today' using errcode = '22023';
  end if;

  -- Serialise concurrent replaces for the same user.
  perform pg_advisory_xact_lock(hashtextextended('mirel.reminders.' || v_uid::text, 0));

  delete from public.reminder_dates where user_id = v_uid;
  insert into public.reminder_dates (user_id, send_on)
  select distinct v_uid, d from unnest(p_dates) d;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- set_email_reminders: the caller opts in or out. Opting out also deletes
-- their stored dates, so the server keeps nothing it doesn't need.
-- ---------------------------------------------------------------------------
create function public.set_email_reminders(p_enabled boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if p_enabled is null then
    raise exception 'enabled must be true or false' using errcode = '22023';
  end if;

  insert into public.user_settings as s (user_id, email_reminders_enabled)
  values (v_uid, p_enabled)
  on conflict (user_id) do update set
    email_reminders_enabled = excluded.email_reminders_enabled,
    updated_at = now();

  if not p_enabled then
    delete from public.reminder_dates where user_id = v_uid;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Service role only (Edge Functions).
-- ---------------------------------------------------------------------------

-- claim_due_reminders: marks up to p_limit opted-in users with a reminder
-- today (UTC) as sent today, and returns their ids and email addresses.
-- Claiming before sending makes the job idempotent: a second run on the same
-- day, even a concurrent one, gets no rows for users already claimed. Also
-- deletes past dates, which are no longer needed.
create function public.claim_due_reminders(p_limit integer)
returns table (user_id uuid, email text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'utc')::date;
begin
  if p_limit is null or p_limit < 1 or p_limit > 1000 then
    raise exception 'limit must be between 1 and 1000' using errcode = '22023';
  end if;

  delete from public.reminder_dates r where r.send_on < v_today;

  return query
  with due as (
    select s.user_id
    from public.user_settings s
    join auth.users u on u.id = s.user_id
    where s.email_reminders_enabled
      and s.last_reminder_sent_on is distinct from v_today
      and u.email is not null
      and exists (
        select 1 from public.reminder_dates r
        where r.user_id = s.user_id and r.send_on = v_today
      )
    order by s.user_id
    limit p_limit
    for update of s skip locked
  )
  update public.user_settings s
  set last_reminder_sent_on = v_today, updated_at = now()
  from due, auth.users u
  where s.user_id = due.user_id and u.id = s.user_id
  returning s.user_id, u.email::text;
end;
$$;

-- release_reminder_claim: undoes today's claim after a failed send, so the
-- next run (later the same day) retries that user.
create function public.release_reminder_claim(p_user_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.user_settings
  set last_reminder_sent_on = null, updated_at = now()
  where user_id = p_user_id
    and last_reminder_sent_on = (now() at time zone 'utc')::date;
$$;

-- unsubscribe_email_reminders: called by the unsubscribe link after the Edge
-- Function has verified its signed token. Turns the flag off and deletes the
-- user's dates. Safe to call repeatedly.
create function public.unsubscribe_email_reminders(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.user_settings
  set email_reminders_enabled = false, updated_at = now()
  where user_id = p_user_id;
  delete from public.reminder_dates where user_id = p_user_id;
end;
$$;

revoke execute on function
  public.replace_reminder_dates(date[]),
  public.set_email_reminders(boolean),
  public.claim_due_reminders(integer),
  public.release_reminder_claim(uuid),
  public.unsubscribe_email_reminders(uuid)
from public, anon, authenticated;

grant execute on function
  public.replace_reminder_dates(date[]),
  public.set_email_reminders(boolean)
to authenticated;

grant execute on function
  public.claim_due_reminders(integer),
  public.release_reminder_claim(uuid),
  public.unsubscribe_email_reminders(uuid)
to service_role;
