-- Sharing: invite links with owner approval.
--
-- An invite link alone grants nothing. Opening it only creates a join
-- *request*. The space owner approves the request on their device, which
-- seals each space key version to the requester's public key and sends those
-- sealed copies to approve_join(). A leaked link can't read any data: the
-- server never has a space key, and only the owner can turn a request into a
-- membership.
--
-- Invite tokens are 256-bit random values. The server stores only their
-- SHA-256 hash; the token itself is returned once, to the owner, by
-- create_invite(). Links are single-use and expire after 7 days.
--
-- Only the owner can invite, approve, decline and remove. New members are
-- editors. Key rotation on removal is a separate change; until it ships, a
-- removed member keeps any space keys they already decrypted on their device
-- (see docs/security-model.md, known gap 2).

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table public.space_invites (
  id         uuid primary key default gen_random_uuid(),
  token_hash bytea not null unique check (length(token_hash) = 32),
  space_id   uuid not null references public.spaces (id) on delete cascade,
  created_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  used_at    timestamptz
);
create index space_invites_space on public.space_invites (space_id);
create index space_invites_created_by on public.space_invites (created_by);

create table public.join_requests (
  id         uuid primary key default gen_random_uuid(),
  space_id   uuid not null references public.spaces (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  status     text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  decided_at timestamptz,
  constraint decided_when_not_pending check ((status = 'pending') = (decided_at is null))
);
create index join_requests_space on public.join_requests (space_id);
create index join_requests_user on public.join_requests (user_id);
-- At most one open request per user and space.
create unique index join_requests_one_pending
  on public.join_requests (space_id, user_id) where status = 'pending';

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create function public.is_space_owner(p_space_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.space_members m
    where m.space_id = p_space_id and m.user_id = (select auth.uid()) and m.role = 'owner'
  );
$$;

-- ---------------------------------------------------------------------------
-- Row-level security. All writes go through the functions below. Owners can
-- see their spaces' invites (to show "pending link, expires ..."), and users
-- can see the status of their own join requests.
-- ---------------------------------------------------------------------------
alter table public.space_invites enable row level security;
alter table public.join_requests enable row level security;

create policy "owners read invites" on public.space_invites for select to authenticated
  using (public.is_space_owner(space_id));
create policy "read own join requests" on public.join_requests for select to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.space_invites, public.join_requests from anon;
revoke insert, update, delete, truncate on public.space_invites, public.join_requests from authenticated;

-- ---------------------------------------------------------------------------
-- create_invite: the owner creates a single-use link token for a space.
-- The token is returned once and never stored. At most 20 unused,
-- unexpired invites per space, so a stolen session can't mint unlimited links.
-- ---------------------------------------------------------------------------
create function public.create_invite(p_space_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := auth.uid();
  v_token text;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if not public.is_space_owner(p_space_id) then
    raise exception 'only the space owner can invite' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('mirel.invites.' || p_space_id::text, 0));
  if (
    select count(*) from public.space_invites i
    where i.space_id = p_space_id and i.used_at is null and i.expires_at > now()
  ) >= 20 then
    raise exception 'too many open invites for this space' using errcode = '54000';
  end if;

  -- 32 random bytes, base64url without padding (43 characters).
  v_token := rtrim(translate(encode(extensions.gen_random_bytes(32), 'base64'), '+/', '-_'), '=');
  insert into public.space_invites (token_hash, space_id, created_by)
  values (sha256(convert_to(v_token, 'UTF8')), p_space_id, v_uid);
  return v_token;
end;
$$;

-- ---------------------------------------------------------------------------
-- request_join: someone who opened an invite link asks to join. The caller
-- needs a vault (user_keys row), because the owner seals the space key to its
-- public key. Consumes the invite. Unknown, expired and used tokens all fail
-- with the same error, so the RPC can't be used to probe tokens.
-- ---------------------------------------------------------------------------
create function public.request_join(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := auth.uid();
  v_space   uuid;
  v_request uuid;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if not exists (select 1 from public.user_keys k where k.user_id = v_uid) then
    raise exception 'set up your vault before joining a space' using errcode = '55000';
  end if;

  -- Atomic single use: concurrent callers race on this row lock, and only
  -- the first one sees used_at is null.
  update public.space_invites i
  set used_at = now()
  where i.token_hash = sha256(convert_to(coalesce(p_token, ''), 'UTF8'))
    and i.used_at is null
    and i.expires_at > now()
  returning i.space_id into v_space;

  if v_space is null then
    raise exception 'invite is invalid or has expired' using errcode = '22023';
  end if;
  -- Raising rolls back the update above, so the invite stays usable.
  if exists (
    select 1 from public.space_members m where m.space_id = v_space and m.user_id = v_uid
  ) then
    raise exception 'already a member of this space' using errcode = '23505';
  end if;
  if exists (
    select 1 from public.join_requests r
    where r.space_id = v_space and r.user_id = v_uid and r.status = 'pending'
  ) then
    raise exception 'a request to join this space is already pending' using errcode = '23505';
  end if;

  insert into public.join_requests (space_id, user_id)
  values (v_space, v_uid)
  returning id into v_request;
  return v_request;
end;
$$;

-- ---------------------------------------------------------------------------
-- list_join_requests: the owner sees pending requests, with the requester's
-- email and identity public key, so they can check who it is and seal the
-- space keys to them.
-- ---------------------------------------------------------------------------
create function public.list_join_requests(p_space_id uuid)
returns table (request_id uuid, requester_id uuid, email text, public_key text, requested_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if not public.is_space_owner(p_space_id) then
    raise exception 'only the space owner can see join requests' using errcode = '42501';
  end if;
  return query
    select r.id, r.user_id, u.email::text, k.public_key, r.created_at
    from public.join_requests r
    join auth.users u on u.id = r.user_id
    join public.user_keys k on k.user_id = r.user_id
    where r.space_id = p_space_id and r.status = 'pending'
    order by r.created_at, r.id;
end;
$$;

-- Locks a pending request and checks the caller owns its space.
create function public.lock_pending_request_as_owner(p_request_id uuid)
returns public.join_requests
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_req public.join_requests%rowtype;
begin
  if auth.uid() is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  select * into v_req from public.join_requests r where r.id = p_request_id for update;
  -- Same error for "no such request" and "not your space", so non-owners
  -- can't probe request ids.
  if not found or not public.is_space_owner(v_req.space_id) then
    raise exception 'only the space owner can decide join requests' using errcode = '42501';
  end if;
  if v_req.status <> 'pending' then
    raise exception 'join request was already decided' using errcode = '55000';
  end if;
  return v_req;
end;
$$;

-- ---------------------------------------------------------------------------
-- approve_join: the owner approves a request. p_sealed_keys is a JSON array
-- of {"keyVersion": int, "sealedKey": text}, with exactly one entry for each
-- key version the space has. Adds an editor membership and the requester's
-- sealed key copies.
-- ---------------------------------------------------------------------------
create function public.approve_join(p_request_id uuid, p_sealed_keys jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_req      public.join_requests%rowtype;
  v_versions int[];
  v_given    int[];
begin
  v_req := public.lock_pending_request_as_owner(p_request_id);

  if jsonb_typeof(p_sealed_keys) is distinct from 'array' then
    raise exception 'sealed keys must be an array' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_sealed_keys) e
    where jsonb_typeof(e -> 'keyVersion') is distinct from 'number'
       or jsonb_typeof(e -> 'sealedKey') is distinct from 'string'
  ) then
    raise exception 'each sealed key needs a numeric keyVersion and a string sealedKey' using errcode = '22023';
  end if;

  -- The owner holds a copy of every key version of the space.
  select coalesce(array_agg(k.key_version order by k.key_version), '{}')
  into v_versions
  from public.space_keys k
  where k.space_id = v_req.space_id and k.user_id = (select auth.uid());

  select coalesce(array_agg((e ->> 'keyVersion')::int order by (e ->> 'keyVersion')::int), '{}')
  into v_given
  from jsonb_array_elements(p_sealed_keys) e;

  if v_given is distinct from v_versions then
    raise exception 'need exactly one sealed key per space key version' using errcode = '22023';
  end if;

  insert into public.space_members (space_id, user_id, role)
  values (v_req.space_id, v_req.user_id, 'editor');

  insert into public.space_keys (space_id, user_id, key_version, sealed_key)
  select v_req.space_id, v_req.user_id, (e ->> 'keyVersion')::int, e ->> 'sealedKey'
  from jsonb_array_elements(p_sealed_keys) e;

  update public.join_requests r
  set status = 'approved', decided_at = now()
  where r.id = v_req.id;
end;
$$;

-- decline_join: the owner declines a pending request.
create function public.decline_join(p_request_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_req public.join_requests%rowtype;
begin
  v_req := public.lock_pending_request_as_owner(p_request_id);
  update public.join_requests r
  set status = 'declined', decided_at = now()
  where r.id = v_req.id;
end;
$$;

-- ---------------------------------------------------------------------------
-- leave_space: a member (not the owner) leaves a space. Their membership and
-- sealed key copies are deleted.
-- ---------------------------------------------------------------------------
create function public.leave_space(p_space_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid  uuid := auth.uid();
  v_role text;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  select m.role into v_role
  from public.space_members m
  where m.space_id = p_space_id and m.user_id = v_uid
  for update;
  if v_role is null then
    raise exception 'not a member of this space' using errcode = '42501';
  end if;
  if v_role = 'owner' then
    raise exception 'the owner cannot leave their own space' using errcode = '42501';
  end if;
  delete from public.space_keys k where k.space_id = p_space_id and k.user_id = v_uid;
  delete from public.space_members m where m.space_id = p_space_id and m.user_id = v_uid;
end;
$$;

-- ---------------------------------------------------------------------------
-- remove_member: the owner removes another member. The owner can't remove
-- themselves.
-- ---------------------------------------------------------------------------
create function public.remove_member(p_space_id uuid, p_user_id uuid)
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
  if not public.is_space_owner(p_space_id) then
    raise exception 'only the space owner can remove members' using errcode = '42501';
  end if;
  if p_user_id = v_uid then
    raise exception 'the owner cannot remove themselves' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.space_members m where m.space_id = p_space_id and m.user_id = p_user_id
  ) then
    raise exception 'not a member of this space' using errcode = '22023';
  end if;
  delete from public.space_keys k where k.space_id = p_space_id and k.user_id = p_user_id;
  delete from public.space_members m where m.space_id = p_space_id and m.user_id = p_user_id;
end;
$$;

revoke execute on function
  public.is_space_owner(uuid),
  public.create_invite(uuid),
  public.request_join(text),
  public.list_join_requests(uuid),
  public.lock_pending_request_as_owner(uuid),
  public.approve_join(uuid, jsonb),
  public.decline_join(uuid),
  public.leave_space(uuid),
  public.remove_member(uuid, uuid)
from public, anon, authenticated;
grant execute on function
  public.is_space_owner(uuid),
  public.create_invite(uuid),
  public.request_join(text),
  public.list_join_requests(uuid),
  public.approve_join(uuid, jsonb),
  public.decline_join(uuid),
  public.leave_space(uuid),
  public.remove_member(uuid, uuid)
to authenticated;
