-- The pot ledger, EFT payment details, the rulebook, and the admin controls
-- for common fines and The WTF.
--
-- Covers docs/requirements.md "Pot ledger" (PL-1, PL-2), "Team rulebook",
-- CG-9 (admin manages common fines) and CG-10 (admin sets the WTF range).
--
-- The revoke is in 0023, apart from the create (0008, repaired by 0009).

alter table team
  -- Payment is by EFT for now, so the team's details live with the team and
  -- every member reads their own team's row through RLS.
  add column bank_name text,
  add column account_name text,
  add column account_number text,
  add column branch_code text,
  -- Each member pays with a reference the treasurer can match to them.
  add column pay_reference_prefix text,
  -- One page in the team's own words, shown as written.
  add column rulebook text;

-- PL-1: money in and money out, with who recorded it and a running balance.
-- The balance is derived rather than stored -- a stored one drifts the first
-- time a row is corrected.
create table pot_entry (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references team (id) on delete cascade,
  direction text not null check (direction in ('in', 'out')),
  amount_cents int not null check (amount_cents > 0),
  description text not null check (length(btrim(description)) > 0),
  recorded_by uuid not null references member (id),
  -- PL-2: spending needs a second approver who is not the recorder.
  approved_by uuid references member (id),
  receipt_path text,
  occurred_on date not null default current_date,
  created_at timestamptz not null default now(),
  constraint pot_out_needs_other_approver check (
    direction = 'in' or approved_by is null or approved_by <> recorded_by
  )
);

create index pot_entry_team_idx on pot_entry (team_id, occurred_on desc);

alter table pot_entry enable row level security;
create policy pot_entry_read on pot_entry for select using (team_id = private.my_team_id());

create function public.add_pot_entry(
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
    from member where user_id = auth.uid() and active limit 1;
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

-- PL-2: the approver is a second person, which is why it is its own call
-- rather than a field on the first one.
create function public.approve_pot_entry(p_entry_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_me uuid; v_team uuid; v_role member_role; v_recorder uuid; v_direction text;
begin
  select id, team_id, role into v_me, v_team, v_role
    from member where user_id = auth.uid() and active limit 1;
  if v_me is null then raise exception 'You are not on a team'; end if;
  if v_role not in ('treasurer', 'admin') then raise exception 'Only a treasurer or admin approves'; end if;

  select recorded_by, direction into v_recorder, v_direction
    from pot_entry where id = p_entry_id and team_id = v_team;
  if v_recorder is null then raise exception 'No such entry'; end if;
  if v_direction <> 'out' then raise exception 'Only spending needs approval'; end if;
  if v_recorder = v_me then raise exception 'Someone else has to approve what you recorded'; end if;

  update pot_entry set approved_by = v_me where id = p_entry_id;
end $$;

create function public.set_bank_details(
  p_bank_name text default null,
  p_account_name text default null,
  p_account_number text default null,
  p_branch_code text default null,
  p_reference_prefix text default null
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_team uuid := private.require_admin();
begin
  update team set
    bank_name = coalesce(nullif(btrim(coalesce(p_bank_name, '')), ''), bank_name),
    account_name = coalesce(nullif(btrim(coalesce(p_account_name, '')), ''), account_name),
    account_number = coalesce(nullif(btrim(coalesce(p_account_number, '')), ''), account_number),
    branch_code = coalesce(nullif(btrim(coalesce(p_branch_code, '')), ''), branch_code),
    pay_reference_prefix = coalesce(nullif(btrim(coalesce(p_reference_prefix, '')), ''), pay_reference_prefix)
  where id = v_team;
end $$;

create function public.set_rulebook(p_text text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_team uuid := private.require_admin();
begin
  update team set rulebook = nullif(btrim(coalesce(p_text, '')), '') where id = v_team;
end $$;

-- CG-9: add, edit, reorder and retire common fines.
create function public.upsert_common_fine(
  p_id uuid,
  p_fine_type_id uuid,
  p_reason text,
  p_sort int default 0
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_team uuid := private.require_admin(); v_id uuid;
begin
  if length(btrim(coalesce(p_reason, ''))) = 0 then raise exception 'It needs a reason'; end if;
  if not exists (select 1 from fine_type where id = p_fine_type_id and team_id = v_team) then
    raise exception 'That fine type is not your team''s';
  end if;

  if p_id is null then
    insert into common_fine (team_id, fine_type_id, reason, sort)
    values (v_team, p_fine_type_id, btrim(p_reason), coalesce(p_sort, 0))
    returning id into v_id;
  else
    update common_fine
       set fine_type_id = p_fine_type_id, reason = btrim(p_reason), sort = coalesce(p_sort, sort)
     where id = p_id and team_id = v_team
    returning id into v_id;
    if v_id is null then raise exception 'No such common fine'; end if;
  end if;
  return v_id;
end $$;

create function public.delete_common_fine(p_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_team uuid := private.require_admin();
begin
  delete from common_fine where id = p_id and team_id = v_team;
  if not found then raise exception 'No such common fine'; end if;
end $$;

-- CG-10: the admin sets the range for The WTF, and the amounts on the rest.
create function public.set_fine_type_amounts(
  p_fine_type_id uuid,
  p_amount_cents int default null,
  p_min_cents int default null,
  p_max_cents int default null
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_team uuid := private.require_admin(); v_fixed boolean;
begin
  select amount_cents is not null into v_fixed
    from fine_type where id = p_fine_type_id and team_id = v_team;
  if v_fixed is null then raise exception 'That fine type is not your team''s'; end if;

  if v_fixed then
    if coalesce(p_amount_cents, 0) <= 0 then raise exception 'What should it cost?'; end if;
    update fine_type set amount_cents = p_amount_cents where id = p_fine_type_id;
  else
    -- The open-ended one: a range, which issue_fine already enforces.
    if coalesce(p_min_cents, 0) <= 0 or coalesce(p_max_cents, 0) <= 0 then
      raise exception 'Both ends of the range are needed';
    end if;
    if p_min_cents > p_max_cents then raise exception 'The least cannot be more than the most'; end if;
    update fine_type set min_cents = p_min_cents, max_cents = p_max_cents where id = p_fine_type_id;
  end if;
end $$;
