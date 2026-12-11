-- An admin's right to take a fine off the board.
--
-- Voiding marks a fine withdrawn. It stops counting immediately: withdrawn is
-- a dead state, so the fine leaves the In play list for the Graveyard, drops
-- off the tab (member_tab counts only valid, upheld, payment_pending and paid)
-- and out of the stats. Nobody owes anything on it.
--
-- The row itself stays. The seconds, comments and history other people built
-- around that fine are theirs, and deleting the fine would quietly rewrite
-- them. A void can also be put back, which a delete cannot.
--
-- Every void is recorded with who did it and why. An admin power with no trail
-- is how a fines game turns into a grudge, and the requirements are explicit
-- that it must be hard to single someone out.
--
-- The revoke is in 0028, apart from the create (0008, repaired by 0009).

create table moderation_log (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references team (id) on delete cascade,
  actor_id uuid not null references member (id),
  action text not null check (action in ('void', 'restore')),
  target_kind text not null default 'fine',
  target_id uuid not null,
  reason text not null check (length(btrim(reason)) > 0),
  detail jsonb,
  at timestamptz not null default now()
);

create index moderation_log_team_idx on moderation_log (team_id, at desc);

-- The team can see that something was done and why. It is their game.
alter table moderation_log enable row level security;
create policy moderation_log_read on moderation_log for select
  using (team_id = private.my_team_id());

create function public.void_fine(p_fine_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_team uuid := private.require_admin(); v_me uuid := private.my_member_id();
        v_state fine_state;
begin
  if length(btrim(coalesce(p_reason, ''))) = 0 then
    raise exception 'Say why you are voiding it';
  end if;

  select state into v_state from fine where id = p_fine_id and team_id = v_team;
  if v_state is null then raise exception 'That fine is not on your team'; end if;
  if v_state = 'withdrawn' then raise exception 'That one is already void'; end if;

  -- A settled fine is money that changed hands. Voiding it would leave the
  -- ledger saying one thing and the tab another.
  if v_state = 'paid' then
    raise exception 'That fine has been paid. Record a refund in the ledger instead';
  end if;

  update fine set state = 'withdrawn' where id = p_fine_id;
  update fine_offender set state = 'withdrawn' where fine_id = p_fine_id;

  insert into moderation_log (team_id, actor_id, action, target_id, reason, detail)
  values (v_team, v_me, 'void', p_fine_id, btrim(p_reason),
          jsonb_build_object('previous_state', v_state));
end $$;

create function public.restore_fine(p_fine_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_team uuid := private.require_admin(); v_me uuid := private.my_member_id();
        v_prev text; v_seconds int;
begin
  if not exists (
    select 1 from fine where id = p_fine_id and team_id = v_team and state = 'withdrawn'
  ) then
    raise exception 'That fine is not void';
  end if;

  select detail ->> 'previous_state' into v_prev
    from moderation_log
   where target_id = p_fine_id and action = 'void' and team_id = v_team
   order by at desc limit 1;

  -- Without a record of what it was, work it out from the seconds, which are
  -- what made it valid in the first place.
  if v_prev is null then
    select count(*) into v_seconds from fine_second where fine_id = p_fine_id;
    v_prev := case when v_seconds >= 2 then 'valid' else 'proposed' end;
  end if;

  update fine set state = v_prev::fine_state where id = p_fine_id;
  update fine_offender set state = v_prev::fine_state where fine_id = p_fine_id;

  insert into moderation_log (team_id, actor_id, action, target_id, reason)
  values (v_team, v_me, 'restore', p_fine_id, 'Restored by an admin');
end $$;
