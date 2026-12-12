-- A person on two teams still has one phone.
--
-- push_subscription bound a device to a member row, and save_push_subscription
-- moved it on conflict (endpoint). Member rows are per-team, so subscribing
-- while looking at one team quietly took the device away from the other: only
-- the team used most recently could reach it. queue_push made it quieter
-- still -- finding no subscription against that member it returned early, so
-- nothing was even queued, and the notification was never missing so much as
-- never written.
--
-- Routing moves from the member to the person. A device belongs to whoever
-- signed in on it, and a notification for any of their member rows reaches
-- every device they have. Nothing is dropped: member_id stays, recording which
-- membership registered the device, and user_id carries the routing.
--
-- Two teams arriving on one lock screen also have to be told apart, so the
-- team's name goes in every notification. And a team whose fines have no
-- business on a work lock screen can turn the detail off entirely:
-- discreet_push sends the team name and nothing else -- no issuer, no fine
-- type, no amount.
--
-- The revoke is in 0036, apart from the create (0008, repaired by 0009).

alter table team add column discreet_push boolean not null default false;

alter table push_subscription add column user_id uuid references auth.users (id) on delete cascade;
alter table push_outbox add column user_id uuid references auth.users (id) on delete cascade;

-- Existing devices keep working: whoever the member row belongs to is the
-- person the device belongs to.
update push_subscription s set user_id = m.user_id from member m where m.id = s.member_id;
update push_outbox o set user_id = m.user_id from member m where m.id = o.member_id;

create index push_subscription_user_idx on push_subscription (user_id);

-- A device is yours whichever team you were looking at when you registered it.
-- The old policy read my_member_id(), so switching teams hid your own phone
-- from the screen that turns it off.
drop policy push_own on push_subscription;
create policy push_own on push_subscription for select using (user_id = auth.uid());

create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text)
returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_me uuid := private.my_member_id(); v_uid uuid := auth.uid();
begin
  if v_me is null then raise exception 'You are not on a team'; end if;
  if coalesce(btrim(p_endpoint), '') = '' then raise exception 'No endpoint'; end if;

  -- Still moves the member on conflict, but that is now only a record of where
  -- it was last registered. Routing reads user_id, which does not change.
  insert into push_subscription (member_id, user_id, endpoint, p256dh, auth)
  values (v_me, v_uid, btrim(p_endpoint), p_p256dh, p_auth)
  on conflict (endpoint) do update
    set member_id = excluded.member_id,
        user_id = excluded.user_id,
        p256dh = excluded.p256dh,
        auth = excluded.auth;
end $$;

-- Turning a device off from whichever team you happen to be looking at.
create or replace function public.delete_push_subscription(p_endpoint text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  delete from push_subscription where endpoint = btrim(p_endpoint) and user_id = auth.uid();
end $$;

create or replace function private.queue_push(p_member_id uuid, p_title text, p_body text, p_url text)
returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_user uuid; v_team text; v_discreet boolean;
begin
  select m.user_id, t.name, t.discreet_push
    into v_user, v_team, v_discreet
    from member m join team t on t.id = m.team_id
   where m.id = p_member_id;

  -- Someone added but not yet signed in has no account, so no device.
  if v_user is null then return; end if;

  -- No device anywhere means nothing to tell. Checked against the person now,
  -- not the membership, which is the bug this migration exists for.
  if not exists (select 1 from push_subscription where user_id = v_user) then
    return;
  end if;

  insert into push_outbox (member_id, user_id, title, body, url)
  values (
    p_member_id,
    v_user,
    case when v_discreet then v_team else p_title || ' · ' || v_team end,
    case when v_discreet then 'Something landed. Open Oops.' else p_body end,
    p_url
  );
end $$;

-- An admin decides how much of their team's business shows on a lock screen.
create function public.set_discreet_push(p_on boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_team uuid := private.require_admin();
begin
  update team set discreet_push = coalesce(p_on, false) where id = v_team;
end $$;
