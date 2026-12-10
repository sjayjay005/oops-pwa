-- Oops core schema, phase 1: teams, members, fines, seconds, comments.
-- Rules that must hold no matter what the client sends live here, not in the app.

create extension if not exists pgcrypto;

create type member_role as enum ('member', 'treasurer', 'admin');
create type fine_state as enum ('proposed', 'valid', 'disputed', 'upheld', 'overturned', 'payment_pending', 'paid', 'buried', 'withdrawn');
create type split_mode as enum ('each', 'split');

create table team (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  theme text not null default 'zebra',
  second_window_hours int not null default 48,
  monthly_cap_cents int not null default 10000,
  created_at timestamptz not null default now()
);

create table member (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references team (id) on delete cascade,
  user_id uuid unique references auth.users (id) on delete set null,
  phone text not null,
  display_name text not null,
  email text,
  mug_shot_path text,
  role member_role not null default 'member',
  paused boolean not null default false,
  rulebook_accepted_at timestamptz,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (team_id, phone)
);

create table fine_type (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references team (id) on delete cascade,
  name text not null,
  amount_cents int,             -- null for The WTF: the issuer sets it
  min_cents int,
  max_cents int,
  is_mellon boolean not null default false,
  sort int not null default 0,
  active boolean not null default true
);

create table common_fine (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references team (id) on delete cascade,
  fine_type_id uuid not null references fine_type (id) on delete cascade,
  reason text not null,
  sort int not null default 0
);

create table fine (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references team (id) on delete cascade,
  issuer_id uuid not null references member (id),
  fine_type_id uuid not null references fine_type (id),
  amount_cents int not null check (amount_cents > 0),
  split split_mode not null default 'each',
  reason text not null check (length(btrim(reason)) > 0),  -- no reason, no fine
  proof_kind text check (proof_kind in ('photo', 'video', 'gif')),
  proof_ref text,
  state fine_state not null default 'proposed',
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  validated_at timestamptz
);

-- One row per person fined, so group fines are paid and disputed per person.
create table fine_offender (
  fine_id uuid not null references fine (id) on delete cascade,
  member_id uuid not null references member (id),
  share_cents int not null check (share_cents > 0),
  state fine_state not null default 'proposed',
  primary key (fine_id, member_id)
);

create table fine_second (
  fine_id uuid not null references fine (id) on delete cascade,
  member_id uuid not null references member (id),
  created_at timestamptz not null default now(),
  primary key (fine_id, member_id)
);

create table fine_comment (
  id uuid primary key default gen_random_uuid(),
  fine_id uuid not null references fine (id) on delete cascade,
  member_id uuid not null references member (id),
  body text,
  gif_url text,
  created_at timestamptz not null default now(),
  check (body is not null or gif_url is not null)
);

create index fine_team_created_idx on fine (team_id, created_at desc);
create index fine_proposed_expiry_idx on fine (expires_at) where state = 'proposed';

-- Seconding rules: not the issuer, not anyone being fined, only while the fine is alive.
create function check_second() returns trigger language plpgsql as $$
declare f fine;
begin
  select * into f from fine where id = new.fine_id for update;
  if f.state not in ('proposed', 'valid') then raise exception 'This fine can no longer be seconded'; end if;
  if f.issuer_id = new.member_id then raise exception 'You cannot second your own fine'; end if;
  if exists (select 1 from fine_offender o where o.fine_id = new.fine_id and o.member_id = new.member_id) then
    raise exception 'You cannot second a fine against yourself';
  end if;
  return new;
end $$;
create trigger fine_second_check before insert on fine_second for each row execute function check_second();

-- The second second makes the fine valid; later ones just pile on.
create function validate_on_second() returns trigger language plpgsql as $$
begin
  if (select count(*) from fine_second where fine_id = new.fine_id) >= 2 then
    update fine set state = 'valid', validated_at = now() where id = new.fine_id and state = 'proposed';
    update fine_offender set state = 'valid' where fine_id = new.fine_id and state = 'proposed';
  end if;
  return new;
end $$;
create trigger fine_second_validate after insert on fine_second for each row execute function validate_on_second();

-- Run on a schedule (pg_cron): unseconded fines go to the Graveyard.
create function bury_expired_fines() returns int language plpgsql as $$
declare n int;
begin
  with buried as (
    update fine set state = 'buried' where state = 'proposed' and expires_at < now() returning id
  ), _ as (
    update fine_offender set state = 'buried' where fine_id in (select id from buried)
  )
  select count(*) into n from buried;
  return n;
end $$;

-- Row-level security: members only ever see their own team. Write policies come with the issue flow.
alter table team enable row level security;
alter table member enable row level security;
alter table fine_type enable row level security;
alter table common_fine enable row level security;
alter table fine enable row level security;
alter table fine_offender enable row level security;
alter table fine_second enable row level security;
alter table fine_comment enable row level security;

create function my_team_id() returns uuid language sql stable security definer set search_path = public as $$
  select team_id from member where user_id = auth.uid() and active limit 1
$$;

create policy team_read on team for select using (id = my_team_id());
create policy member_read on member for select using (team_id = my_team_id());
create policy fine_type_read on fine_type for select using (team_id = my_team_id());
create policy common_fine_read on common_fine for select using (team_id = my_team_id());
create policy fine_read on fine for select using (team_id = my_team_id());
create policy fine_offender_read on fine_offender for select using (exists (select 1 from fine f where f.id = fine_id and f.team_id = my_team_id()));
create policy fine_second_read on fine_second for select using (exists (select 1 from fine f where f.id = fine_id and f.team_id = my_team_id()));
create policy fine_comment_read on fine_comment for select using (exists (select 1 from fine f where f.id = fine_id and f.team_id = my_team_id()));
