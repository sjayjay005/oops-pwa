-- Two rules that 0001 stated but did not actually enforce.

-- 1. "Unseconded fines are buried after the team's window."
--
-- fine.expires_at was NOT NULL with no default and nothing tying it to
-- team.second_window_hours, so the window was whatever the client sent. A client
-- could send now() + 100 years and the fine would never be buried. Derive it
-- server-side on insert and ignore whatever was supplied: the window belongs to
-- the team, not the caller.
create function set_fine_expiry() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare hours int;
begin
  select second_window_hours into hours from team where id = new.team_id;
  if hours is null then raise exception 'Unknown team %', new.team_id; end if;
  new.expires_at := now() + make_interval(hours => hours);
  return new;
end $$;

create trigger fine_set_expiry before insert on fine
  for each row execute function set_fine_expiry();

-- 2. Link an auth user to their member row.
--
-- A member is seeded or invited with a phone number and user_id null. Nothing
-- connected that row to auth.users on first sign-in, so private.my_team_id()
-- returned null and a signed-in user saw no data at all.
--
-- Phone formats differ: member.phone is written E.164 with a leading +, while
-- auth.users.phone holds digits only. Compare on digits.
create function link_member_to_auth_user() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.phone is null then return new; end if;
  update member
     set user_id = new.id
   where user_id is null
     and regexp_replace(phone, '[^0-9]', '', 'g') = regexp_replace(new.phone, '[^0-9]', '', 'g');
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function link_member_to_auth_user();

-- The other direction, for a member added after that person already signed in.
create function link_new_member_to_auth_user() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid;
begin
  if new.user_id is not null or new.phone is null then return new; end if;
  select id into uid from auth.users
   where phone is not null
     and regexp_replace(phone, '[^0-9]', '', 'g') = regexp_replace(new.phone, '[^0-9]', '', 'g')
   limit 1;
  if uid is not null then new.user_id := uid; end if;
  return new;
end $$;

create trigger member_link_auth_user before insert on member
  for each row execute function link_new_member_to_auth_user();
