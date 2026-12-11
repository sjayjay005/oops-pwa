-- The write path for issuing and seconding fines.
--
-- 0001 created only read policies ("Write policies come with the issue flow"),
-- so nothing could be written from the browser at all.
--
-- Writes go through two SECURITY DEFINER functions rather than INSERT policies.
-- Shares have to sum correctly across several fine_offender rows, and a WTF has
-- to land inside its type's bounds -- neither is expressible as a row CHECK, and
-- a policy permissive enough to let a client insert those rows itself is also
-- permissive enough to let it insert wrong ones. These functions are the only
-- way in, so the arithmetic cannot be bypassed.

create function private.my_member_id() returns uuid
language sql stable security definer set search_path = public, pg_temp as $$
  select id from member where user_id = auth.uid() and active limit 1
$$;
grant execute on function private.my_member_id() to authenticated;

create function public.issue_fine(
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
  v_team uuid; v_issuer uuid; v_type fine_type;
  v_ids uuid[]; v_n int; v_amount int; v_fine uuid;
  v_base int; v_rem int; v_i int := 0; m uuid;
begin
  select team_id, id into v_team, v_issuer
    from member where user_id = auth.uid() and active limit 1;
  if v_issuer is null then raise exception 'You are not an active member of a team'; end if;

  -- No reason, no fine. The column carries the same check; this is the message
  -- a person should actually see.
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

  -- The WTF carries no fixed amount: the issuer picks one, within the bounds.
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

  -- expires_at is passed as a placeholder: fine_set_expiry overwrites it from
  -- the team's window, which is the whole point of that trigger.
  insert into fine (team_id, issuer_id, fine_type_id, amount_cents, split, reason,
                    proof_kind, proof_ref, expires_at)
  values (v_team, v_issuer, p_fine_type_id, v_amount, p_split, btrim(p_reason),
          p_proof_kind, p_proof_ref, now())
  returning id into v_fine;

  if p_split = 'each' then
    -- Everyone pays the full amount.
    insert into fine_offender (fine_id, member_id, share_cents)
    select v_fine, x.id, v_amount from unnest(v_ids) as x(id);
  else
    -- Divided, with the leftover cents on the first person, so the shares sum to
    -- the amount exactly rather than drifting by a rounding error.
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

create function public.second_fine(p_fine_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_member uuid; v_team uuid;
begin
  select id, team_id into v_member, v_team
    from member where user_id = auth.uid() and active limit 1;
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

-- Only signed-in members may write; anon keeps its read-only view.
revoke execute on function public.issue_fine(uuid, uuid[], text, split_mode, int, text, text) from anon;
revoke execute on function public.second_fine(uuid) from anon;
grant execute on function public.issue_fine(uuid, uuid[], text, split_mode, int, text, text) to authenticated;
grant execute on function public.second_fine(uuid) to authenticated;

-- Covering indexes for the foreign keys the feed joins on. The linter flagged
-- all of these as unindexed; the feed is the query that makes them matter.
create index member_team_idx on member (team_id);
create index fine_type_team_idx on fine_type (team_id);
create index common_fine_team_idx on common_fine (team_id);
create index common_fine_type_idx on common_fine (fine_type_id);
create index fine_issuer_idx on fine (issuer_id);
create index fine_type_fk_idx on fine (fine_type_id);
create index fine_offender_member_idx on fine_offender (member_id);
create index fine_second_member_idx on fine_second (member_id);
create index fine_comment_fine_idx on fine_comment (fine_id);
create index fine_comment_member_idx on fine_comment (member_id);
