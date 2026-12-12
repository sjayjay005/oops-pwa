-- A team's background can be a photograph instead of the woven pattern.
--
-- The URL is stored, not the image: Pexels serves it from their CDN and asks
-- that it is hotlinked rather than copied, which also keeps Storage free of
-- files nobody owns.
--
-- The host is pinned. Without that check an admin could point the background
-- at any URL on the internet, and every member of the team would then fetch it
-- on every screen -- a tracking pixel that reports who opened the app and when,
-- installed by someone with no more rights than naming the team.
--
-- Attribution is not optional. The Pexels licence requires the photographer be
-- credited wherever the photo appears, so the credit and the link are stored
-- beside the URL and the screen has no way to show one without the others.
--
-- The revoke is in 0038, apart from the create (0008, repaired by 0009).

alter table team add column background_url text;
alter table team add column background_credit text;
alter table team add column background_link text;

alter table team add constraint team_background_is_pexels check (
  background_url is null or background_url like 'https://images.pexels.com/%'
);

alter table team add constraint team_background_has_credit check (
  background_url is null or (
    coalesce(btrim(background_credit), '') <> ''
    and coalesce(btrim(background_link), '') <> ''
  )
);

create function public.set_team_background(p_url text, p_credit text, p_link text)
returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_team uuid := private.require_admin();
begin
  if coalesce(btrim(p_url), '') = '' then
    update team set background_url = null, background_credit = null, background_link = null
     where id = v_team;
    return;
  end if;

  if p_url not like 'https://images.pexels.com/%' then
    raise exception 'That image does not come from Pexels';
  end if;
  if coalesce(btrim(p_credit), '') = '' or coalesce(btrim(p_link), '') = '' then
    raise exception 'A photograph needs its photographer credited';
  end if;

  update team
     set background_url = btrim(p_url),
         background_credit = btrim(p_credit),
         background_link = btrim(p_link)
   where id = v_team;
end $$;
