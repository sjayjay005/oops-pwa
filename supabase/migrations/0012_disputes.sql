-- Disputes: a valid fine you think is unfair goes to a vote.
--
-- Follows docs/requirements.md "Disputes". The states have existed since 0001
-- ('disputed', 'upheld', 'overturned') with nothing to write them.
--
-- Two rules from the spec shape the schema. A fine can be disputed once, so
-- fine_id is unique rather than a plain reference. And the people closest to a
-- fine cannot vote on it, so eligibility is computed from the fine rather than
-- stored -- the issuer, the offenders and the seconders are already recorded.
--
-- The revoke lives in 0013: the auto-grant on this project undoes a revoke made
-- in the same migration as the create (see 0008/0009).

create table fine_dispute (
  id uuid primary key default gen_random_uuid(),
  -- Unique, not just a reference: "Each fine can be disputed once."
  fine_id uuid not null unique references fine (id) on delete cascade,
  member_id uuid not null references member (id),
  reason text not null check (length(btrim(reason)) > 0),
  created_at timestamptz not null default now(),
  closes_at timestamptz not null,
  outcome fine_state,
  closed_at timestamptz,
  -- An outcome and a closing time arrive together or not at all.
  constraint dispute_closed_together check ((outcome is null) = (closed_at is null)),
  constraint dispute_outcome_valid check (outcome is null or outcome in ('upheld', 'overturned'))
);

create table dispute_vote (
  dispute_id uuid not null references fine_dispute (id) on delete cascade,
  member_id uuid not null references member (id),
  uphold boolean not null,
  created_at timestamptz not null default now(),
  primary key (dispute_id, member_id)
);

create index fine_dispute_open_idx on fine_dispute (closes_at) where outcome is null;
create index fine_dispute_member_idx on fine_dispute (member_id);
create index dispute_vote_member_idx on dispute_vote (member_id);

alter table fine_dispute enable row level security;
alter table dispute_vote enable row level security;

create policy fine_dispute_read on fine_dispute for select
  using (exists (select 1 from fine f where f.id = fine_id and f.team_id = private.my_team_id()));
create policy dispute_vote_read on dispute_vote for select
  using (exists (
    select 1 from fine_dispute d join fine f on f.id = d.fine_id
     where d.id = dispute_id and f.team_id = private.my_team_id()
  ));

-- Who may vote: everyone on the team except the issuer, anyone being fined, and
-- the seconders. Computed, because all three are already recorded on the fine.
create function private.eligible_voters(p_fine_id uuid) returns int
language sql stable security definer set search_path = public, pg_temp as $$
  select count(*)::int
    from member m
   where m.team_id = (select team_id from fine where id = p_fine_id)
     and m.active
     and m.id <> (select issuer_id from fine where id = p_fine_id)
     and not exists (select 1 from fine_offender o where o.fine_id = p_fine_id and o.member_id = m.id)
     and not exists (select 1 from fine_second s where s.fine_id = p_fine_id and s.member_id = m.id)
$$;

-- Majority wins. A tie, or fewer than three votes, goes to the offender.
create function private.close_dispute(p_dispute_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_fine uuid; v_up int; v_down int; v_outcome fine_state;
begin
  select fine_id into v_fine from fine_dispute
   where id = p_dispute_id and outcome is null for update;
  if v_fine is null then return; end if;

  select count(*) filter (where uphold), count(*) filter (where not uphold)
    into v_up, v_down from dispute_vote where dispute_id = p_dispute_id;

  if (v_up + v_down) < 3 or v_up = v_down then
    v_outcome := 'overturned';
  elsif v_up > v_down then
    v_outcome := 'upheld';
  else
    v_outcome := 'overturned';
  end if;

  update fine_dispute set outcome = v_outcome, closed_at = now() where id = p_dispute_id;
  -- Upheld goes back to being payable; overturned is cancelled but kept.
  update fine set state = v_outcome where id = v_fine;
  update fine_offender set state = v_outcome where fine_id = v_fine;
end $$;

create function public.raise_dispute(p_fine_id uuid, p_reason text) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_me uuid; v_team uuid; v_fine fine; v_id uuid;
begin
  select id, team_id into v_me, v_team from member where user_id = auth.uid() and active limit 1;
  if v_me is null then raise exception 'You are not on a team'; end if;
  if length(btrim(coalesce(p_reason, ''))) = 0 then raise exception 'Say why you are disputing it'; end if;

  select * into v_fine from fine where id = p_fine_id and team_id = v_team;
  if v_fine.id is null then raise exception 'That fine is not on your team'; end if;
  if v_fine.state <> 'valid' then raise exception 'Only a valid fine can be disputed'; end if;

  if not exists (select 1 from fine_offender o where o.fine_id = p_fine_id and o.member_id = v_me) then
    raise exception 'Only someone being fined can dispute it';
  end if;

  -- "within 48 hours of it becoming valid"
  if v_fine.validated_at is null or v_fine.validated_at < now() - interval '48 hours' then
    raise exception 'The 48 hours to dispute this have passed';
  end if;

  insert into fine_dispute (fine_id, member_id, reason, closes_at)
  values (p_fine_id, v_me, btrim(p_reason), now() + interval '48 hours')
  returning id into v_id;

  -- Paused while the vote runs: not payable, and off the tab.
  update fine set state = 'disputed' where id = p_fine_id;
  update fine_offender set state = 'disputed' where fine_id = p_fine_id;
  return v_id;
exception when unique_violation then
  raise exception 'This fine has already been disputed';
end $$;

create function public.cast_dispute_vote(p_fine_id uuid, p_uphold boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_me uuid; v_team uuid; v_dispute uuid; v_up int; v_down int; v_eligible int;
begin
  select id, team_id into v_me, v_team from member where user_id = auth.uid() and active limit 1;
  if v_me is null then raise exception 'You are not on a team'; end if;

  select d.id into v_dispute from fine_dispute d join fine f on f.id = d.fine_id
   where d.fine_id = p_fine_id and f.team_id = v_team and d.outcome is null;
  if v_dispute is null then raise exception 'There is no open dispute on that fine'; end if;

  if exists (select 1 from fine where id = p_fine_id and issuer_id = v_me) then
    raise exception 'You issued this fine, so you cannot vote on it';
  end if;
  if exists (select 1 from fine_offender o where o.fine_id = p_fine_id and o.member_id = v_me) then
    raise exception 'You are being fined, so you cannot vote on it';
  end if;
  if exists (select 1 from fine_second s where s.fine_id = p_fine_id and s.member_id = v_me) then
    raise exception 'You seconded this fine, so you cannot vote on it';
  end if;

  begin
    insert into dispute_vote (dispute_id, member_id, uphold) values (v_dispute, v_me, p_uphold);
  exception when unique_violation then
    raise exception 'You have already voted on this one';
  end;

  -- "closes early once a majority of eligible voters is reached"
  select count(*) filter (where uphold), count(*) filter (where not uphold)
    into v_up, v_down from dispute_vote where dispute_id = v_dispute;
  v_eligible := private.eligible_voters(p_fine_id);
  if v_eligible > 0 and (v_up * 2 > v_eligible or v_down * 2 > v_eligible) then
    perform private.close_dispute(v_dispute);
  end if;
end $$;

-- Run on a schedule beside bury_expired_fines: a vote nobody finishes still has
-- to end.
create function public.close_expired_disputes() returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare n int := 0; d uuid;
begin
  for d in select id from fine_dispute where outcome is null and closes_at < now() loop
    perform private.close_dispute(d);
    n := n + 1;
  end loop;
  return n;
end $$;

select cron.schedule(
  'close-expired-disputes',
  '*/15 * * * *',
  $$select public.close_expired_disputes();$$
);
