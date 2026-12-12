-- Four things a team needs once it has been running a while: a season that
-- ends, somewhere to say something to everyone, a record of what moderators
-- did, and numbers worth looking at.
--
-- CHAMPIONS
--
-- A fines app's champion is the most fined, not the least. That is the joke,
-- and the joke is the point -- Most Wanted is a title people compete for. The
-- Sheriff (most issued) and the Clean Sheet (fewest taken) go beside it so the
-- quiet ones and the enthusiastic ones both get a line.
--
-- Results are stored rather than computed on demand: a season that ended is a
-- fact about a period, and recomputing it later from live data would quietly
-- rewrite history as fines are voided.
--
-- AUDIT
--
-- moderation_log has existed since 0027 and no member could ever see it. FP-11
-- keeps who reported a thing private; it does not make a void secret. A fine
-- vanishing with no visible reason is exactly what erodes trust in the people
-- running the team, so the log is readable by the team with the actor named.
--
-- The revoke is in 0059, apart from the create (0008, repaired by 0009).

create table season_result (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references team (id) on delete cascade,
  label text not null,
  period_start timestamptz not null,
  period_end timestamptz not null,
  award text not null check (award in ('most_wanted', 'sheriff', 'clean_sheet')),
  member_id uuid references member (id) on delete set null,
  display_name text not null,
  stat int not null,
  decided_at timestamptz not null default now()
);

create index season_result_team_idx on season_result (team_id, decided_at desc);

alter table season_result enable row level security;
create policy season_result_read on season_result for select
  using (team_id = private.my_team_id());

create table announcement (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references team (id) on delete cascade,
  author_id uuid references member (id) on delete set null,
  body text not null check (length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index announcement_team_idx on announcement (team_id, created_at desc);

alter table announcement enable row level security;
create policy announcement_read on announcement for select
  using (team_id = private.my_team_id());

create function public.post_announcement(p_body text) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_team uuid := private.require_admin(); v_me uuid := private.my_member_id();
        v_id uuid; r record;
begin
  if length(btrim(coalesce(p_body, ''))) = 0 then raise exception 'Say something'; end if;

  insert into announcement (team_id, author_id, body)
  values (v_team, v_me, btrim(p_body))
  returning id into v_id;

  -- The one message that is genuinely for everybody. FP-10 keeps fines and
  -- comments off the whole team; an announcement is the exception it leaves
  -- room for, which is why only an admin can send one.
  for r in select id from member where team_id = v_team and active and id <> v_me loop
    perform private.queue_push(r.id, 'Team announcement', left(btrim(p_body), 120), '/home');
  end loop;

  return v_id;
end $$;

-- What moderators have done, with a name against it.
create function public.team_audit(p_limit int default 50)
returns table (
  at timestamptz,
  actor text,
  action text,
  target_kind text,
  reason text
)
language sql stable security definer set search_path = public, pg_temp as $$
  select l.at, coalesce(m.display_name, 'A former member'), l.action, l.target_kind, l.reason
    from moderation_log l
    left join member m on m.id = l.actor_id
   where l.team_id = private.my_team_id()
   order by l.at desc
   limit greatest(1, least(coalesce(p_limit, 50), 200))
$$;

-- Close a season: work out the three winners over a period and keep them.
create function public.close_season(p_label text, p_since timestamptz default null)
returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_team uuid := private.require_admin(); v_from timestamptz; v_to timestamptz := now();
        v_rows int := 0; r record;
begin
  if length(btrim(coalesce(p_label, ''))) = 0 then raise exception 'Give the season a name'; end if;
  v_from := coalesce(p_since, date_trunc('year', now()));
  if v_from >= v_to then raise exception 'That period has not happened yet'; end if;

  -- Most wanted: the most money taken in valid fines.
  for r in
    select o.member_id, m.display_name, sum(o.share_cents)::int as stat
      from fine_offender o
      join fine f on f.id = o.fine_id
      join member m on m.id = o.member_id
     where f.team_id = v_team and f.created_at >= v_from and f.created_at < v_to
       and f.state in ('valid', 'upheld', 'payment_pending', 'paid')
     group by o.member_id, m.display_name
     order by stat desc limit 1
  loop
    insert into season_result (team_id, label, period_start, period_end, award, member_id, display_name, stat)
    values (v_team, btrim(p_label), v_from, v_to, 'most_wanted', r.member_id, r.display_name, r.stat);
    v_rows := v_rows + 1;
  end loop;

  -- The sheriff: most fines issued that stuck.
  for r in
    select f.issuer_id as member_id, m.display_name, count(*)::int as stat
      from fine f join member m on m.id = f.issuer_id
     where f.team_id = v_team and f.created_at >= v_from and f.created_at < v_to
       and f.state in ('valid', 'upheld', 'payment_pending', 'paid')
     group by f.issuer_id, m.display_name
     order by stat desc limit 1
  loop
    insert into season_result (team_id, label, period_start, period_end, award, member_id, display_name, stat)
    values (v_team, btrim(p_label), v_from, v_to, 'sheriff', r.member_id, r.display_name, r.stat);
    v_rows := v_rows + 1;
  end loop;

  -- Clean sheet: least taken, among people who were there the whole time.
  for r in
    select m.id as member_id, m.display_name,
           coalesce(sum(o.share_cents) filter (
             where f.state in ('valid','upheld','payment_pending','paid')
               and f.created_at >= v_from and f.created_at < v_to
           ), 0)::int as stat
      from member m
      left join fine_offender o on o.member_id = m.id
      left join fine f on f.id = o.fine_id and f.team_id = v_team
     where m.team_id = v_team and m.active and m.created_at <= v_from
     group by m.id, m.display_name
     order by stat asc, m.display_name limit 1
  loop
    insert into season_result (team_id, label, period_start, period_end, award, member_id, display_name, stat)
    values (v_team, btrim(p_label), v_from, v_to, 'clean_sheet', r.member_id, r.display_name, r.stat);
    v_rows := v_rows + 1;
  end loop;

  if v_rows = 0 then raise exception 'Nothing happened in that period to award'; end if;
  return v_rows;
end $$;
