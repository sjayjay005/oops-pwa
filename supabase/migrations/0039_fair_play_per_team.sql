-- Fair play stops being one rule for everybody.
--
-- FP-6 and FP-8 were written for a workplace, where two fines a week against
-- the same person is already a lot and one person absorbing 40% of a month's
-- fines is a pile-on. A group of friends running their own team is a different
-- room: the same numbers read as a nanny holding the clipboard.
--
-- So the two numbers become the team's. Null, or anything below one, turns the
-- rule off. Everything else issue_fine enforces is untouched -- the reason, the
-- rulebook, the monthly cap, who may be fined, the two seconds -- because those
-- are not matters of tone.
--
-- What deliberately does not become configurable: reporting content, raising a
-- dispute, and the data rights. Those are not house style. A team that can
-- switch off the way someone says "this one has gone too far" has removed the
-- thing the rest of the guardrails exist to back up.
--
-- The revoke is in 0040, apart from the create (0008, repaired by 0009).

alter table team add column per_target_weekly_limit int default 2;
alter table team add column max_share_percent int default 40;

alter table team add constraint team_weekly_limit_sane
  check (per_target_weekly_limit is null or per_target_weekly_limit between 1 and 50);
alter table team add constraint team_share_percent_sane
  check (max_share_percent is null or max_share_percent between 10 and 100);

create function public.set_fair_play(p_weekly int, p_share int) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_team uuid := private.require_admin();
begin
  if p_weekly is not null and (p_weekly < 1 or p_weekly > 50) then
    raise exception 'A weekly limit has to be between 1 and 50, or off';
  end if;
  if p_share is not null and (p_share < 10 or p_share > 100) then
    raise exception 'A share limit has to be between 10 and 100 percent, or off';
  end if;

  update team set per_target_weekly_limit = p_weekly, max_share_percent = p_share
   where id = v_team;
end $$;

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
  v_weekly int; v_share int;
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

  select monthly_cap_cents, per_target_weekly_limit, max_share_percent
    into v_cap, v_weekly, v_share
    from team where id = v_team;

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

    -- FP-6: one issuer, the same person, so many times a week. The number is
    -- the team's now: a workplace wants two, a group of friends fining each
    -- other all week wants more, and null turns it off entirely.
    if v_weekly is not null and v_weekly > 0 then
      if (select count(*) from fine f join fine_offender o on o.fine_id = f.id
           where f.issuer_id = v_issuer and o.member_id = m
             and f.created_at >= now() - interval '7 days'
             and f.state <> 'withdrawn') >= v_weekly then
        raise exception 'You have already fined them % times this week', v_weekly;
      end if;
    end if;

    -- FP-8: one person taking too large a share of the month's fines. Below
    -- ten fines the proportion means nothing, so the rule waits. The
    -- percentage is the team's, and null turns it off.
    if v_share is not null and v_share > 0 then
      select count(*) into v_team_total from fine
       where team_id = v_team and created_at >= date_trunc('month', now())
         and state <> 'withdrawn';
      if v_team_total >= 10 then
        if (select count(*) from fine f join fine_offender o on o.fine_id = f.id
             where o.member_id = m and f.team_id = v_team
               and f.created_at >= date_trunc('month', now())
               and f.state <> 'withdrawn')::numeric > v_team_total * (v_share / 100.0) then
          raise exception 'This person is taking too large a share of the team''s fines. New fines against them are paused.';
        end if;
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
