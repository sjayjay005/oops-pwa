-- The noise a fine makes is the team's choice.
--
-- A clown horn is the default because that is what a fine is for: the point is
-- that everyone hears it and laughs, not that a phone politely chimes.
--
-- The revoke is in 0046, apart from the create (0008, repaired by 0009).

alter table team add column fine_sound text not null default 'clown';

alter table team add constraint team_fine_sound_known
  check (fine_sound in ('clown', 'airhorn', 'whistle', 'chime'));

create function public.set_fine_sound(p_sound text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_team uuid := private.require_admin();
begin
  if p_sound not in ('clown', 'airhorn', 'whistle', 'chime') then
    raise exception 'That is not one of the sounds';
  end if;
  update team set fine_sound = p_sound where id = v_team;
end $$;
