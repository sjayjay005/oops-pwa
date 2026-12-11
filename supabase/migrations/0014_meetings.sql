-- The fines meeting, per docs/requirements.md "Fines meeting".
--
-- FM-1 (admin schedules date, time, place, optional repeat), FM-2 (Home shows
-- the next one with a countdown) and FM-6 (admin marks it done, the next
-- becomes current) are covered here. FM-3's period close, FM-4's reminders and
-- FM-5's agenda build on this table rather than replace it.
--
-- done_at carries two facts at once: whether the meeting has happened, and when
-- its period closed. A separate boolean would let those two disagree.
--
-- The revoke is in 0015, apart from the create, because the auto-grant on this
-- project undoes a revoke made alongside one (0008, repaired by 0009).

create table meeting (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references team (id) on delete cascade,
  starts_at timestamptz not null,
  place text,
  -- Free text for now: "last Friday of the month" is a sentence a person
  -- writes, and inventing a recurrence grammar before anyone has asked for one
  -- would be guessing at FM-1's "optional repeat".
  repeat_rule text,
  done_at timestamptz,
  created_at timestamptz not null default now()
);

create index meeting_team_idx on meeting (team_id);
create index meeting_next_idx on meeting (team_id, starts_at) where done_at is null;

alter table meeting enable row level security;

create policy meeting_read on meeting for select using (team_id = private.my_team_id());

create function public.schedule_meeting(
  p_starts_at timestamptz,
  p_place text default null,
  p_repeat_rule text default null
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_team uuid := private.require_admin(); v_id uuid;
begin
  if p_starts_at is null then raise exception 'When is it?'; end if;
  -- A meeting in the past cannot be the next one, and scheduling one would
  -- only ever be a typo.
  if p_starts_at < now() - interval '1 hour' then
    raise exception 'That is in the past';
  end if;

  insert into meeting (team_id, starts_at, place, repeat_rule)
  values (v_team, p_starts_at, nullif(btrim(coalesce(p_place, '')), ''),
          nullif(btrim(coalesce(p_repeat_rule, '')), ''))
  returning id into v_id;
  return v_id;
end $$;

create function public.complete_meeting(p_meeting_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_team uuid := private.require_admin();
begin
  if not exists (select 1 from meeting where id = p_meeting_id and team_id = v_team) then
    raise exception 'That meeting is not your team''s';
  end if;
  update meeting set done_at = now() where id = p_meeting_id and done_at is null;
  if not found then raise exception 'That meeting is already done'; end if;
end $$;

create function public.cancel_meeting(p_meeting_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_team uuid := private.require_admin();
begin
  delete from meeting where id = p_meeting_id and team_id = v_team and done_at is null;
  if not found then raise exception 'No meeting to call off'; end if;
end $$;
