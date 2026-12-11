-- Seasonal sub-themes, per docs/requirements.md "Seasonal sub-themes" and
-- docs/design/Themes.dc.html.
--
-- The requirement is explicit: "Seasons are data (colours, artwork, sound pack,
-- date range), so new ones can be added without a release." So a season is a
-- row, not a branch in the app. Adding one is an insert.
--
-- Date ranges are month and day rather than dates, because a season recurs
-- every year. Easter is the exception -- it moves, and computing it from a
-- migration would be inventing a rule nobody asked for -- so its range is null,
-- which the app reads as "pick it by hand".
--
-- The revoke is in 0017, apart from the create: the auto-grant on this project
-- undoes a revoke made beside one (0008, repaired by 0009).

create table season (
  key text primary key,
  name text not null,
  tag text not null,
  note text not null,
  -- An optional accent override. Null keeps the animal theme's own accent.
  accent text,
  starts_month int check (starts_month between 1 and 12),
  starts_day int check (starts_day between 1 and 31),
  ends_month int check (ends_month between 1 and 12),
  ends_day int check (ends_day between 1 and 31),
  sort int not null default 0,
  -- A range is both ends or neither.
  constraint season_range_whole check (
    (starts_month is null) = (starts_day is null)
    and (ends_month is null) = (ends_day is null)
    and (starts_month is null) = (ends_month is null)
  )
);

insert into season (key, name, tag, note, accent, starts_month, starts_day, ends_month, ends_day, sort) values
  ('xmas', 'Christmas', 'Christmas, 1 to 26 Dec',
   'Santa hats on mug shots and sleigh bells on every stamp.', '#C8102E', 12, 1, 12, 26, 1),
  ('easter', 'Easter', 'Easter weekend',
   'Bunny ears on mug shots and egg confetti on awards.', '#B57EDC', null, null, null, null, 2),
  ('heritage', 'Heritage Day', 'Heritage Day, 24 Sep',
   'Braai smoke on the Mellon and a vuvuzela when a fine goes valid.', '#F0B429', 9, 24, 9, 24, 3),
  ('halloween', 'Halloween', 'Halloween, 31 Oct',
   'The Graveyard glows and buried fines come back as ghosts.', '#F28C38', 10, 31, 10, 31, 4);

-- Reference data, the same for every team.
alter table season enable row level security;
create policy season_read on season for select using (true);

alter table team
  add column season_key text references season (key),
  -- "The admin picks the season by hand, or lets seasons switch on and off by
  -- date." Two settings, because those are two different decisions.
  add column season_auto boolean not null default true,
  -- Sound is set for the team; each member still mutes their own device.
  add column sound_on boolean not null default true;

-- One call for the whole Themes screen, so a half-applied look is not possible.
-- Nulls mean "leave alone", which is why clearing the season needs its own flag
-- rather than a null.
create function public.set_team_look(
  p_theme text default null,
  p_season_key text default null,
  p_clear_season boolean default false,
  p_season_auto boolean default null,
  p_sound_on boolean default null
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_team uuid := private.require_admin();
begin
  if p_theme is not null and p_theme not in
     ('zebra', 'lion', 'leopard', 'elephant', 'rhino', 'buffalo') then
    raise exception 'There is no % theme', p_theme;
  end if;
  if p_season_key is not null and not exists (select 1 from season where key = p_season_key) then
    raise exception 'There is no % season', p_season_key;
  end if;

  update team set
    theme = coalesce(p_theme, theme),
    season_key = case when p_clear_season then null
                      else coalesce(p_season_key, season_key) end,
    season_auto = coalesce(p_season_auto, season_auto),
    sound_on = coalesce(p_sound_on, sound_on)
  where id = v_team;
end $$;
