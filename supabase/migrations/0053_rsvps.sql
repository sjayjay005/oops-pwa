-- Who is coming to the fines meeting, and who actually came.
--
-- Two different facts kept apart on purpose. An answer is what someone said
-- beforehand and they may change it; attendance is what the admin recorded on
-- the day. Collapsing them would make "said yes, did not come" -- the most
-- fineable thing in the room -- impossible to see.
--
-- Attendance is deliberately not wired to issue_fine. A no-show is a reason to
-- fine someone, not a fine in itself: somebody still has to decide, and two
-- people still have to second it. An app that fines people automatically for
-- missing a meeting is the kind of thing FP-4 exists to stop.
--
-- The revoke is in 0054, apart from the create (0008, repaired by 0009).

create table meeting_rsvp (
  meeting_id uuid not null references meeting (id) on delete cascade,
  member_id uuid not null references member (id) on delete cascade,
  answer text not null check (answer in ('going', 'maybe', 'out')),
  answered_at timestamptz not null default now(),
  attended boolean,
  marked_by uuid references member (id),
  marked_at timestamptz,
  primary key (meeting_id, member_id)
);

create index meeting_rsvp_meeting_idx on meeting_rsvp (meeting_id);

alter table meeting_rsvp enable row level security;

-- The team sees who is coming. That is the point of asking.
create policy rsvp_read on meeting_rsvp for select using (
  exists (
    select 1 from meeting m
     where m.id = meeting_rsvp.meeting_id and m.team_id = private.my_team_id()
  )
);

create function public.set_rsvp(p_meeting_id uuid, p_answer text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_me uuid;
begin
  if p_answer not in ('going', 'maybe', 'out') then raise exception 'Unknown answer'; end if;

  select id into v_me from member
   where user_id = auth.uid() and active and team_id = private.my_team_id() limit 1;
  if v_me is null then raise exception 'You are not on a team'; end if;

  if not exists (
    select 1 from meeting where id = p_meeting_id and team_id = private.my_team_id()
  ) then
    raise exception 'That meeting is not your team''s';
  end if;

  insert into meeting_rsvp (meeting_id, member_id, answer, answered_at)
  values (p_meeting_id, v_me, p_answer, now())
  on conflict (meeting_id, member_id)
    do update set answer = excluded.answer, answered_at = now();
end $$;

-- The admin, on the day. Separate from the answer so a change of mind does not
-- rewrite what happened.
create function public.mark_attendance(p_meeting_id uuid, p_member_id uuid, p_attended boolean)
returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_team uuid := private.require_admin(); v_me uuid := private.my_member_id();
begin
  if not exists (select 1 from meeting where id = p_meeting_id and team_id = v_team) then
    raise exception 'That meeting is not your team''s';
  end if;
  if not exists (select 1 from member where id = p_member_id and team_id = v_team and active) then
    raise exception 'They are not on your team';
  end if;

  insert into meeting_rsvp (meeting_id, member_id, answer, attended, marked_by, marked_at)
  values (p_meeting_id, p_member_id, 'maybe', p_attended, v_me, now())
  on conflict (meeting_id, member_id)
    do update set attended = excluded.attended, marked_by = excluded.marked_by,
                  marked_at = excluded.marked_at;
end $$;

-- Everyone on the team, with what they said and whether they turned up. Left
-- join so people who have not answered are visible as exactly that: the
-- silence is the useful part.
create function public.meeting_roll(p_meeting_id uuid)
returns table (
  member_id uuid,
  display_name text,
  answer text,
  attended boolean
)
language sql stable security definer set search_path = public, pg_temp as $$
  select m.id, m.display_name, r.answer, r.attended
    from member m
    left join meeting_rsvp r on r.member_id = m.id and r.meeting_id = p_meeting_id
   where m.team_id = private.my_team_id()
     and m.active
     and exists (
       select 1 from meeting g where g.id = p_meeting_id and g.team_id = private.my_team_id()
     )
   order by m.display_name
$$;
