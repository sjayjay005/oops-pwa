-- Every action now happens in the team you actually selected.
--
-- 0029 made multiple teams possible and taught private.my_team_id() to respect
-- the choice. It did not touch the thirteen functions that look a membership up
-- for themselves, each of which still did:
--
--   select ... from member where user_id = auth.uid() and active limit 1
--
-- With one team that is correct. With two it returns whichever row Postgres
-- hands back first, so an action lands in an arbitrary team rather than the
-- chosen one. Renaming a team renamed the other one, and issue_fine had the
-- same flaw, which is how a fine reached the wrong group.
--
-- The fix is one clause in each: `and team_id = private.my_team_id()`. Nothing
-- else in any body changes; each is taken from the migration that defines it
-- so a rule cannot be altered by accident while a lookup is repaired.
--
-- Functions built on private.my_member_id() -- set_mug_shot, update_my_profile,
-- set_fine_proof, leave_team, record_consent, set_my_paused -- were corrected
-- by 0029 already and are untouched here.
--
-- The revoke is in 0034, apart from this (0008, repaired by 0009).


-- require_admin
create or replace function private.require_admin() returns uuid
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_team uuid; v_role member_role;
begin
  select team_id, role into v_team, v_role
    from member where user_id = auth.uid() and active and team_id = private.my_team_id() limit 1;
  if v_team is null then raise exception 'You are not on a team'; end if;
  if v_role <> 'admin' then raise exception 'Only an admin can do that'; end if;
  return v_team;
end $$;


-- issue_fine
create or replace function public.issue_fine(
  p_fine_type_id uuid,
  p_member_ids uuid[],
  p_reason text,
  p_split split_mode default 'each',
  p_amount_cents int default null,
  p_proof_kind text default null,
  p_proof_ref text default null
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_team uuid; v_issuer uuid; v_type fine_type; v_cap int;
  v_ids uuid[]; v_n int; v_amount int; v_fine uuid;
  v_base int; v_rem int; v_i int := 0; m uuid;
  v_paused boolean; v_can boolean; v_accepted timestamptz;
  v_target_total int; v_team_total int;
begin
  select team_id, id, paused, can_issue, rulebook_accepted_at
    into v_team, v_issuer, v_paused, v_can, v_accepted
    from member where user_id = auth.uid() and active and team_id = private.my_team_id() limit 1;
  if v_issuer is null then raise exception 'You are not an active member of a team'; end if;

  -- FP-1: nobody is in the game until they accept the rulebook.
  if v_accepted is null then raise exception 'Accept the team rulebook first'; end if;
  -- FP-2: while paused you cannot fine.
  if v_paused then raise exception 'You are sitting out, so you cannot issue fines'; end if;
  -- FP-14.
  if not v_can then raise exception 'A moderator has paused your ability to issue fines'; end if;

  if p_reason is null or length(btrim(p_reason)) = 0 then
    raise exception 'A fine needs a reason';
  end if;

  select array_agg(distinct x.id) into v_ids
    from unnest(coalesce(p_member_ids, '{}'::uuid[])) as x(id);
  v_n := coalesce(array_length(v_ids, 1), 0);
  if v_n = 0 then raise exception 'Choose at least one person to fine'; end if;

  select * into v_type from fine_type where id = p_fine_type_id and team_id = v_team and active;
  if v_type.id is null then raise exception 'That fine type is not available'; end if;

  if exists (
    select 1 from unnest(v_ids) as x(id)
     where not exists (select 1 from member mm
                        where mm.id = x.id and mm.team_id = v_team and mm.active)
  ) then
    raise exception 'Everyone fined must be an active member of your team';
  end if;

  -- FP-2: someone sitting out cannot be fined either.
  if exists (select 1 from member mm where mm.id = any(v_ids) and mm.paused) then
    raise exception 'Someone you picked is sitting out';
  end if;

  if v_type.amount_cents is not null then
    v_amount := v_type.amount_cents;
  else
    if p_amount_cents is null then raise exception 'This fine needs an amount'; end if;
    v_amount := p_amount_cents;
    if v_type.min_cents is not null and v_amount < v_type.min_cents then
      raise exception 'The least you can make it is R%', (v_type.min_cents / 100.0);
    end if;
    if v_type.max_cents is not null and v_amount > v_type.max_cents then
      raise exception 'The most you can make it is R%', (v_type.max_cents / 100.0);
    end if;
  end if;
  if v_amount <= 0 then raise exception 'The amount has to be more than nothing'; end if;

  select monthly_cap_cents into v_cap from team where id = v_team;

  foreach m in array v_ids loop
    -- FP-5: the monthly cap, per person. This is what monthly_cap_cents means.
    if v_cap is not null and v_cap > 0 then
      select coalesce(sum(o.share_cents), 0) into v_target_total
        from fine_offender o join fine f on f.id = o.fine_id
       where o.member_id = m and f.team_id = v_team
         and f.state in ('valid', 'upheld', 'payment_pending', 'paid')
         and f.created_at >= date_trunc('month', now());
      if v_target_total + v_amount > v_cap then
        raise exception 'They have reached this month''s cap of R%', (v_cap / 100.0);
      end if;
    end if;

    -- FP-6: one issuer, the same person, at most twice a week.
    if (select count(*) from fine f join fine_offender o on o.fine_id = f.id
         where f.issuer_id = v_issuer and o.member_id = m
           and f.created_at >= now() - interval '7 days'
           and f.state <> 'withdrawn') >= 2 then
      raise exception 'You have already fined them twice this week';
    end if;

    -- FP-8: one person taking more than 40% of the team's fines in the month.
    -- Below ten fines the proportion means nothing, so the rule waits.
    select count(*) into v_team_total from fine
     where team_id = v_team and created_at >= date_trunc('month', now())
       and state <> 'withdrawn';
    if v_team_total >= 10 then
      if (select count(*) from fine f join fine_offender o on o.fine_id = f.id
           where o.member_id = m and f.team_id = v_team
             and f.created_at >= date_trunc('month', now())
             and f.state <> 'withdrawn')::numeric > v_team_total * 0.4 then
        raise exception 'This person is taking too large a share of the team''s fines. New fines against them are paused.';
      end if;
    end if;
  end loop;

  -- FP-7: one Mellon per issuer per month.
  if v_type.is_mellon and exists (
    select 1 from fine f
     where f.issuer_id = v_issuer and f.fine_type_id = p_fine_type_id
       and f.created_at >= date_trunc('month', now()) and f.state <> 'withdrawn'
  ) then
    raise exception 'You have already handed out a Mellon this month';
  end if;

  insert into fine (team_id, issuer_id, fine_type_id, amount_cents, split, reason,
                    proof_kind, proof_ref, expires_at)
  values (v_team, v_issuer, p_fine_type_id, v_amount, p_split, btrim(p_reason),
          p_proof_kind, p_proof_ref, now())
  returning id into v_fine;

  if p_split = 'each' then
    insert into fine_offender (fine_id, member_id, share_cents)
    select v_fine, x.id, v_amount from unnest(v_ids) as x(id);
  else
    v_base := v_amount / v_n;
    v_rem := v_amount - (v_base * v_n);
    if v_base = 0 then raise exception 'That is too little to split between % people', v_n; end if;
    foreach m in array v_ids loop
      v_i := v_i + 1;
      insert into fine_offender (fine_id, member_id, share_cents)
      values (v_fine, m, v_base + case when v_i = 1 then v_rem else 0 end);
    end loop;
  end if;

  return v_fine;
end $$;


-- second_fine
create or replace function public.second_fine(p_fine_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_member uuid; v_team uuid;
begin
  select id, team_id into v_member, v_team
    from member where user_id = auth.uid() and active and team_id = private.my_team_id() limit 1;
  if v_member is null then raise exception 'You are not an active member of a team'; end if;
  if not exists (select 1 from fine where id = p_fine_id and team_id = v_team) then
    raise exception 'That fine is not on your team';
  end if;
  -- check_second rejects the issuer and anyone being fined;
  -- validate_on_second flips the fine to valid on the second second.
  begin
    insert into fine_second (fine_id, member_id) values (p_fine_id, v_member);
  exception when unique_violation then
    raise exception 'You have already seconded this fine';
  end;
end $$;


-- set_share_paid
create or replace function public.set_share_paid(p_fine_id uuid, p_member_id uuid, p_paid boolean)
returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_team uuid; v_role member_role; v_state fine_state;
begin
  select team_id, role into v_team, v_role
    from member where user_id = auth.uid() and active and team_id = private.my_team_id() limit 1;
  if v_team is null then raise exception 'You are not on a team'; end if;
  if v_role not in ('treasurer', 'admin') then
    raise exception 'Only the treasurer can settle fines';
  end if;

  select f.state into v_state from fine f where f.id = p_fine_id and f.team_id = v_team;
  if v_state is null then raise exception 'That fine is not on your team'; end if;

  -- A fine still waiting on its seconds, buried, or withdrawn is not a debt.
  if v_state not in ('valid', 'upheld', 'payment_pending', 'paid') then
    raise exception 'That fine is not payable yet';
  end if;

  update fine_offender
     set state = case when p_paid then 'paid'::fine_state else v_state end
   where fine_id = p_fine_id and member_id = p_member_id;
  if not found then raise exception 'They are not on that fine'; end if;

  -- The fine itself follows its people: paid once nobody still owes, back to
  -- what it was the moment anyone does. Left alone when disputed or upheld, so
  -- settling cannot quietly undo an outcome.
  update fine f
     set state = case
       when not exists (
         select 1 from fine_offender o where o.fine_id = f.id and o.state <> 'paid'
       ) then 'paid'::fine_state
       else 'valid'::fine_state
     end
   where f.id = p_fine_id
     and f.state in ('valid', 'payment_pending', 'paid');
end $$;


-- raise_dispute
create or replace function public.raise_dispute(p_fine_id uuid, p_reason text) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_me uuid; v_team uuid; v_fine fine; v_id uuid;
begin
  select id, team_id into v_me, v_team from member where user_id = auth.uid() and active and team_id = private.my_team_id() limit 1;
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


-- cast_dispute_vote
create or replace function public.cast_dispute_vote(p_fine_id uuid, p_uphold boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_me uuid; v_team uuid; v_dispute uuid; v_up int; v_down int; v_eligible int;
begin
  select id, team_id into v_me, v_team from member where user_id = auth.uid() and active and team_id = private.my_team_id() limit 1;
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


-- add_comment
create or replace function public.add_comment(
  p_fine_id uuid,
  p_body text default null,
  p_gif_url text default null
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_me uuid; v_team uuid; v_body text; v_gif text; v_id uuid; v_closed boolean;
begin
  select id, team_id into v_me, v_team from member where user_id = auth.uid() and active and team_id = private.my_team_id() limit 1;
  if v_me is null then raise exception 'You are not on a team'; end if;

  select comments_closed into v_closed from fine where id = p_fine_id and team_id = v_team;
  if v_closed is null then raise exception 'That fine is not on your team'; end if;
  if v_closed then raise exception 'Comments are closed on this one'; end if;

  v_body := nullif(btrim(coalesce(p_body, '')), '');
  v_gif := nullif(btrim(coalesce(p_gif_url, '')), '');
  if v_body is null and v_gif is null then raise exception 'Say something, or pick a GIF'; end if;
  if v_gif is not null and v_gif !~ '^https://[a-z0-9.-]*giphy\.com/' then
    raise exception 'GIFs have to come from Giphy';
  end if;

  insert into fine_comment (fine_id, member_id, body, gif_url)
  values (p_fine_id, v_me, v_body, v_gif)
  returning id into v_id;
  return v_id;
end $$;


-- delete_comment
create or replace function public.delete_comment(p_comment_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_me uuid; v_team uuid; v_role member_role; v_author uuid;
begin
  select id, team_id, role into v_me, v_team, v_role
    from member where user_id = auth.uid() and active and team_id = private.my_team_id() limit 1;
  if v_me is null then raise exception 'You are not on a team'; end if;

  select c.member_id into v_author
    from fine_comment c join fine f on f.id = c.fine_id
   where c.id = p_comment_id and f.team_id = v_team;
  if v_author is null then raise exception 'No such comment'; end if;

  if v_author <> v_me and v_role <> 'admin' then
    raise exception 'You can only delete your own comments';
  end if;

  delete from fine_comment where id = p_comment_id;
end $$;


-- remove_fine_proof
create or replace function public.remove_fine_proof(p_fine_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_me uuid; v_team uuid; v_role member_role; v_issuer uuid;
begin
  select id, team_id, role into v_me, v_team, v_role
    from member where user_id = auth.uid() and active and team_id = private.my_team_id() limit 1;
  if v_me is null then raise exception 'You are not on a team'; end if;

  select issuer_id into v_issuer from fine where id = p_fine_id and team_id = v_team;
  if v_issuer is null then raise exception 'That fine is not on your team'; end if;
  if v_issuer <> v_me and v_role <> 'admin' then
    raise exception 'Only the issuer or an admin can remove proof';
  end if;

  update fine set proof_kind = null, proof_ref = null where id = p_fine_id;
end $$;


-- add_pot_entry
create or replace function public.add_pot_entry(
  p_direction text,
  p_amount_cents int,
  p_description text,
  p_occurred_on date default null,
  p_receipt_path text default null
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_me uuid; v_team uuid; v_role member_role; v_id uuid;
begin
  select id, team_id, role into v_me, v_team, v_role
    from member where user_id = auth.uid() and active and team_id = private.my_team_id() limit 1;
  if v_me is null then raise exception 'You are not on a team'; end if;
  if v_role not in ('treasurer', 'admin') then
    raise exception 'Only the treasurer keeps the ledger';
  end if;
  if p_direction not in ('in', 'out') then raise exception 'In or out'; end if;
  if coalesce(p_amount_cents, 0) <= 0 then raise exception 'How much?'; end if;
  if length(btrim(coalesce(p_description, ''))) = 0 then raise exception 'What was it for?'; end if;

  insert into pot_entry (team_id, direction, amount_cents, description, recorded_by,
                         occurred_on, receipt_path)
  values (v_team, p_direction, p_amount_cents, btrim(p_description), v_me,
          coalesce(p_occurred_on, current_date), p_receipt_path)
  returning id into v_id;
  return v_id;
end $$;


-- approve_pot_entry
create or replace function public.approve_pot_entry(p_entry_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_me uuid; v_team uuid; v_role member_role; v_recorder uuid; v_direction text;
begin
  select id, team_id, role into v_me, v_team, v_role
    from member where user_id = auth.uid() and active and team_id = private.my_team_id() limit 1;
  if v_me is null then raise exception 'You are not on a team'; end if;
  if v_role not in ('treasurer', 'admin') then raise exception 'Only a treasurer or admin approves'; end if;

  select recorded_by, direction into v_recorder, v_direction
    from pot_entry where id = p_entry_id and team_id = v_team;
  if v_recorder is null then raise exception 'No such entry'; end if;
  if v_direction <> 'out' then raise exception 'Only spending needs approval'; end if;
  if v_recorder = v_me then raise exception 'Someone else has to approve what you recorded'; end if;

  update pot_entry set approved_by = v_me where id = p_entry_id;
end $$;


-- report_content
create or replace function public.report_content(p_kind text, p_target_id uuid, p_reason text)
returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_me uuid; v_team uuid; v_id uuid;
begin
  select id, team_id into v_me, v_team from member where user_id = auth.uid() and active and team_id = private.my_team_id() limit 1;
  if v_me is null then raise exception 'You are not on a team'; end if;
  if p_kind not in ('fine', 'comment', 'proof') then raise exception 'Unknown kind'; end if;
  if length(btrim(coalesce(p_reason, ''))) = 0 then raise exception 'Say what is wrong with it'; end if;

  insert into content_report (team_id, kind, target_id, reporter_id, reason)
  values (v_team, p_kind, p_target_id, v_me, btrim(p_reason))
  returning id into v_id;
  return v_id;
end $$;


-- set_comments_closed
create or replace function public.set_comments_closed(p_fine_id uuid, p_closed boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_me uuid; v_team uuid; v_role member_role;
begin
  select id, team_id, role into v_me, v_team, v_role
    from member where user_id = auth.uid() and active and team_id = private.my_team_id() limit 1;
  if v_me is null then raise exception 'You are not on a team'; end if;

  if not exists (
    select 1 from fine f where f.id = p_fine_id and f.team_id = v_team
      and (v_role = 'admin'
           or exists (select 1 from fine_offender o
                       where o.fine_id = f.id and o.member_id = v_me))
  ) then
    raise exception 'Only someone being fined can close its comments';
  end if;

  update fine set comments_closed = p_closed where id = p_fine_id;
end $$;
