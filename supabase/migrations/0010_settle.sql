-- Settling up.
--
-- 0001 defined 'payment_pending' and 'paid' and nothing ever wrote them, so a
-- validated fine simply stopped: no record of who owed what, and no way to
-- collect it. This closes that end of the loop.
--
-- Settling is per person, not per fine. A group fine is one row in fine with a
-- fine_offender row each, and people pay at different times, which is exactly
-- why 0001 split them that way.
--
-- NOTE: the revoke lives in 0011, not here. This project has "Grant API access
-- to new tables automatically" on, which re-grants EXECUTE after the DDL in a
-- migration runs; a revoke in the same migration is silently undone. 0008
-- learned that the hard way.

create function public.set_share_paid(p_fine_id uuid, p_member_id uuid, p_paid boolean)
returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_team uuid; v_role member_role; v_state fine_state;
begin
  select team_id, role into v_team, v_role
    from member where user_id = auth.uid() and active limit 1;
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

-- What each person still owes: every share on a payable fine that is not yet
-- paid. A view rather than a function so PostgREST can filter and order it, and
-- security_invoker so the caller's own RLS policies decide what they see rather
-- than the view owner's -- without it the view would leak every team's tab.
create view public.member_tab
with (security_invoker = true) as
  select
    o.member_id,
    m.display_name,
    m.team_id,
    count(*) filter (where o.state <> 'paid')                             as unpaid_count,
    coalesce(sum(o.share_cents) filter (where o.state <> 'paid'), 0)::int as owed_cents,
    coalesce(sum(o.share_cents) filter (where o.state = 'paid'), 0)::int  as paid_cents
  from fine_offender o
  join fine f on f.id = o.fine_id
  join member m on m.id = o.member_id
  where f.state in ('valid', 'upheld', 'payment_pending', 'paid')
  group by o.member_id, m.display_name, m.team_id;
