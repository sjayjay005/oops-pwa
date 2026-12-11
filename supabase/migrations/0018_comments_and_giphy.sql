-- Comments and GIFs, per docs/requirements.md "Comments and GIFs".
--
-- fine_comment has existed since 0001 with a read policy and no way to write
-- one. CG-1 and CG-2 are the write path; CG-6 and CG-7 are the Giphy key.
--
-- CG-7 is the line that shapes this: "Giphy calls go through the app's API so
-- the key stays on the server". A per-team key therefore cannot live in a
-- column on team, because every member can read their own team's row. It goes
-- in a table with RLS on and NO policy at all -- which denies every API role,
-- including the admin who set it. Only the Edge Function, holding the service
-- role, can read it back.
--
-- The revoke is in 0019, apart from the create: the auto-grant on this project
-- undoes a revoke made beside one (0008, repaired by 0009).

create table team_secret (
  team_id uuid primary key references team (id) on delete cascade,
  giphy_key text,
  updated_at timestamptz not null default now()
);

-- Deliberately no policy. RLS with no policy denies everyone who goes through
-- the API; the service role bypasses RLS and is the only way in.
alter table team_secret enable row level security;

alter table team
  -- CG-6: G, PG, PG-13 or R.
  add column giphy_rating text not null default 'pg'
    check (giphy_rating in ('g', 'pg', 'pg-13', 'r')),
  -- CG-5: the picker appears only when Giphy is configured. This says whether
  -- a key exists without revealing it.
  add column giphy_enabled boolean not null default false;

create function public.set_giphy_key(p_key text, p_rating text default null) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_team uuid := private.require_admin(); v_key text;
begin
  if p_rating is not null and p_rating not in ('g', 'pg', 'pg-13', 'r') then
    raise exception 'Rating must be g, pg, pg-13 or r';
  end if;

  v_key := nullif(btrim(coalesce(p_key, '')), '');

  insert into team_secret (team_id, giphy_key, updated_at)
  values (v_team, v_key, now())
  on conflict (team_id) do update
    set giphy_key = excluded.giphy_key, updated_at = now();

  update team set
    giphy_enabled = (v_key is not null),
    giphy_rating = coalesce(p_rating, giphy_rating)
  where id = v_team;
end $$;

-- CG-1: any member may comment, including the offender.
create function public.add_comment(
  p_fine_id uuid,
  p_body text default null,
  p_gif_url text default null
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_me uuid; v_team uuid; v_body text; v_gif text; v_id uuid;
begin
  select id, team_id into v_me, v_team from member where user_id = auth.uid() and active limit 1;
  if v_me is null then raise exception 'You are not on a team'; end if;

  if not exists (select 1 from fine where id = p_fine_id and team_id = v_team) then
    raise exception 'That fine is not on your team';
  end if;

  v_body := nullif(btrim(coalesce(p_body, '')), '');
  v_gif := nullif(btrim(coalesce(p_gif_url, '')), '');
  -- CG-2: text, a GIF, or both -- but not neither.
  if v_body is null and v_gif is null then raise exception 'Say something, or pick a GIF'; end if;

  -- The app stores the GIF's URL, not the file (CG-7), and only from Giphy:
  -- an arbitrary URL here would make every comment thread an open image host.
  if v_gif is not null and v_gif !~ '^https://[a-z0-9.-]*giphy\.com/' then
    raise exception 'GIFs have to come from Giphy';
  end if;

  insert into fine_comment (fine_id, member_id, body, gif_url)
  values (p_fine_id, v_me, v_body, v_gif)
  returning id into v_id;
  return v_id;
end $$;

-- CG-2: the author deletes their own, the admin deletes any.
create function public.delete_comment(p_comment_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_me uuid; v_team uuid; v_role member_role; v_author uuid;
begin
  select id, team_id, role into v_me, v_team, v_role
    from member where user_id = auth.uid() and active limit 1;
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

create index fine_comment_created_idx on fine_comment (fine_id, created_at);
