-- Fair play and anti-bullying, per docs/requirements.md (FP-1 to FP-14), plus
-- the data rights GDPR and POPIA require.
--
-- These are not advisory. Every limit is enforced inside issue_fine, which is
-- the only way a fine can be created, so a client cannot talk its way past one.
--
-- The revoke is in 0025, apart from the create (0008, repaired by 0009).

-- FP-2 (pause) and FP-3 (leave) need member state beyond `active`, which the
-- admin controls. left_at records a departure without destroying rows that
-- reference them.
alter table member
  add column left_at timestamptz,
  -- FP-14: a moderator can stop someone issuing without removing them.
  add column can_issue boolean not null default true;

-- FP-9: the offender can close comments on their own fine.
alter table fine add column comments_closed boolean not null default false;

-- FP-11 to FP-13.
create table content_report (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references team (id) on delete cascade,
  kind text not null check (kind in ('fine', 'comment', 'proof')),
  target_id uuid not null,
  reporter_id uuid not null references member (id),
  reason text not null check (length(btrim(reason)) > 0),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references member (id),
  resolution text
);

create index content_report_open_idx on content_report (team_id) where resolved_at is null;

-- FP-11: "Reports are private: only moderators see who reported." RLS with no
-- select policy denies every member; moderators read it through a function.
alter table content_report enable row level security;

-- A record of consent, because GDPR Article 7(1) and POPIA section 11(2) both
-- put the burden of proof on whoever relies on it.
create table consent_log (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references member (id) on delete cascade,
  kind text not null check (kind in ('rulebook', 'privacy')),
  accepted boolean not null,
  at timestamptz not null default now()
);

alter table consent_log enable row level security;
create policy consent_own on consent_log for select
  using (member_id = private.my_member_id());

-- FP-1: nobody is in the game until they accept. Declining is recorded for the
-- member's own sake and never shown to the team.
create function public.record_consent(p_kind text, p_accepted boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_me uuid := private.my_member_id();
begin
  if v_me is null then raise exception 'You are not on a team'; end if;
  if p_kind not in ('rulebook', 'privacy') then raise exception 'Unknown consent'; end if;

  insert into consent_log (member_id, kind, accepted) values (v_me, p_kind, p_accepted);
  if p_kind = 'rulebook' then
    update member set rulebook_accepted_at = case when p_accepted then now() else null end
     where id = v_me;
  end if;
end $$;

-- FP-2: pause without giving a reason. The team sees only that they are out.
create function public.set_my_paused(p_paused boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_me uuid := private.my_member_id();
begin
  if v_me is null then raise exception 'You are not on a team'; end if;
  update member set paused = p_paused where id = v_me;
end $$;

-- FP-3: leave at any time. Unpaid fines are cancelled and personal data goes.
-- The member row stays so history does not break, stripped of everything that
-- identifies a person -- which is what POPIA calls de-identification.
create function public.leave_team() returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_me uuid := private.my_member_id();
begin
  if v_me is null then raise exception 'You are not on a team'; end if;

  update fine_offender set state = 'withdrawn'
   where member_id = v_me and state <> 'paid';
  update fine f set state = 'withdrawn'
   where f.issuer_id = v_me and f.state in ('proposed', 'valid');

  delete from consent_log where member_id = v_me;

  update member set
    display_name = 'Former member',
    phone = 'removed:' || id::text,
    email = null,
    mug_shot_path = null,
    user_id = null,
    active = false,
    left_at = now()
  where id = v_me;
end $$;

-- FP-9: the offender closes comments on their own fine; an admin can too.
create function public.set_comments_closed(p_fine_id uuid, p_closed boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_me uuid; v_team uuid; v_role member_role;
begin
  select id, team_id, role into v_me, v_team, v_role
    from member where user_id = auth.uid() and active limit 1;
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

-- FP-11: anyone can report. FP-12 hides reported content pending review.
create function public.report_content(p_kind text, p_target_id uuid, p_reason text)
returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_me uuid; v_team uuid; v_id uuid;
begin
  select id, team_id into v_me, v_team from member where user_id = auth.uid() and active limit 1;
  if v_me is null then raise exception 'You are not on a team'; end if;
  if p_kind not in ('fine', 'comment', 'proof') then raise exception 'Unknown kind'; end if;
  if length(btrim(coalesce(p_reason, ''))) = 0 then raise exception 'Say what is wrong with it'; end if;

  insert into content_report (team_id, kind, target_id, reporter_id, reason)
  values (v_team, p_kind, p_target_id, v_me, btrim(p_reason))
  returning id into v_id;
  return v_id;
end $$;

-- Moderators read reports through a function, never through a policy, so the
-- reporter's name cannot leak to the team.
create function public.open_reports()
returns table (id uuid, kind text, target_id uuid, reason text, created_at timestamptz)
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_team uuid := private.require_admin();
begin
  return query
    select r.id, r.kind, r.target_id, r.reason, r.created_at
      from content_report r
     where r.team_id = v_team and r.resolved_at is null
     order by r.created_at;
end $$;

create function public.resolve_report(p_report_id uuid, p_resolution text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_team uuid := private.require_admin(); v_me uuid := private.my_member_id();
        v_kind text; v_target uuid;
begin
  select kind, target_id into v_kind, v_target
    from content_report where id = p_report_id and team_id = v_team and resolved_at is null;
  if v_kind is null then raise exception 'No open report'; end if;

  -- FP-13: not your own business to judge.
  if v_kind = 'fine' and exists (
    select 1 from fine f where f.id = v_target
      and (f.issuer_id = v_me
           or exists (select 1 from fine_offender o where o.fine_id = f.id and o.member_id = v_me)
           or exists (select 1 from fine_second s where s.fine_id = f.id and s.member_id = v_me))
  ) then
    raise exception 'You are involved in this one, so another moderator has to review it';
  end if;

  if p_resolution = 'void_fine' and v_kind = 'fine' then
    update fine set state = 'withdrawn' where id = v_target;
    update fine_offender set state = 'withdrawn' where fine_id = v_target;
  elsif p_resolution = 'remove_proof' then
    update fine set proof_kind = null, proof_ref = null where id = v_target;
  elsif p_resolution = 'remove_comment' then
    delete from fine_comment where id = v_target;
  end if;

  update content_report
     set resolved_at = now(), resolved_by = v_me, resolution = p_resolution
   where id = p_report_id;
end $$;

-- FP-14: stop someone issuing without removing them.
create function public.set_can_issue(p_member_id uuid, p_can boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_team uuid := private.require_admin();
begin
  update member set can_issue = p_can where id = p_member_id and team_id = v_team;
  if not found then raise exception 'They are not on your team'; end if;
end $$;

-- The limits that stop pile-ons, folded into the one way a fine can be made.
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
    from member where user_id = auth.uid() and active limit 1;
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

-- FP-9 on the comment side: a closed thread takes no new comments.
create or replace function public.add_comment(
  p_fine_id uuid,
  p_body text default null,
  p_gif_url text default null
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_me uuid; v_team uuid; v_body text; v_gif text; v_id uuid; v_closed boolean;
begin
  select id, team_id into v_me, v_team from member where user_id = auth.uid() and active limit 1;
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

-- GDPR Article 15 and POPIA section 23: a person may see what is held on them.
-- Returned as one document so the app can hand it over as a file.
create function public.export_my_data() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_me uuid := private.my_member_id(); v_out jsonb;
begin
  if v_me is null then raise exception 'You are not on a team'; end if;
  select jsonb_build_object(
    'exported_at', now(),
    'member', (select to_jsonb(m) - 'user_id' from member m where m.id = v_me),
    'fines_received', (select coalesce(jsonb_agg(to_jsonb(f)), '[]'::jsonb)
                         from fine f join fine_offender o on o.fine_id = f.id
                        where o.member_id = v_me),
    'fines_issued', (select coalesce(jsonb_agg(to_jsonb(f)), '[]'::jsonb)
                       from fine f where f.issuer_id = v_me),
    'seconds_given', (select coalesce(jsonb_agg(to_jsonb(s)), '[]'::jsonb)
                        from fine_second s where s.member_id = v_me),
    'comments', (select coalesce(jsonb_agg(to_jsonb(c)), '[]'::jsonb)
                   from fine_comment c where c.member_id = v_me),
    'consent', (select coalesce(jsonb_agg(to_jsonb(cl)), '[]'::jsonb)
                  from consent_log cl where cl.member_id = v_me)
  ) into v_out;
  return v_out;
end $$;
