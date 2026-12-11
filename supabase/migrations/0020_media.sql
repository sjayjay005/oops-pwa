-- Mug shots and proof, per docs/requirements.md "Profile and mug shots" (PR-1
-- to PR-8) and "Photo and video proof" (EV-1 to EV-9).
--
-- member.mug_shot_path, member.email, fine.proof_kind and fine.proof_ref have
-- all existed since 0001 with nothing able to write them. This is the write
-- path and the storage behind it.
--
-- EV-7 is the rule that shapes storage: "Proof is visible to team members only,
-- is never public". Both buckets are private, so every read goes through a
-- short-lived signed link. The team id is the first folder in every path, which
-- is what the policies match on -- a member of another team cannot name a path
-- that passes.
--
-- The revoke is in 0021, apart from the create (0008, repaired by 0009).

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('mugshots', 'mugshots', false, 5242880,
   array['image/jpeg', 'image/png', 'image/webp']),
  ('proof', 'proof', false, 52428800,
   array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/webm'])
on conflict (id) do nothing;

-- Read: anyone on the team that owns the folder.
create policy "team reads mugshots" on storage.objects for select to authenticated
  using (bucket_id = 'mugshots' and (storage.foldername(name))[1] = private.my_team_id()::text);

create policy "team reads proof" on storage.objects for select to authenticated
  using (bucket_id = 'proof' and (storage.foldername(name))[1] = private.my_team_id()::text);

-- PR-4: only the member sets their own photo. The file sits in a folder named
-- for the member, so the policy can check it is theirs.
create policy "member writes own mugshot" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'mugshots'
    and (storage.foldername(name))[1] = private.my_team_id()::text
    and (storage.foldername(name))[2] = private.my_member_id()::text
  );

create policy "member replaces own mugshot" on storage.objects for update to authenticated
  using (
    bucket_id = 'mugshots'
    and (storage.foldername(name))[1] = private.my_team_id()::text
    and (storage.foldername(name))[2] = private.my_member_id()::text
  );

create policy "member deletes own mugshot" on storage.objects for delete to authenticated
  using (
    bucket_id = 'mugshots'
    and (storage.foldername(name))[1] = private.my_team_id()::text
    and (storage.foldername(name))[2] = private.my_member_id()::text
  );

-- EV-1: the issuer attaches proof while building a fine, so any member of the
-- team may write into their team's folder.
create policy "team writes proof" on storage.objects for insert to authenticated
  with check (bucket_id = 'proof' and (storage.foldername(name))[1] = private.my_team_id()::text);

create policy "team deletes proof" on storage.objects for delete to authenticated
  using (bucket_id = 'proof' and (storage.foldername(name))[1] = private.my_team_id()::text);

-- PR-1/PR-4: the path is recorded only after the file is in place.
create function public.set_mug_shot(p_path text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_me uuid := private.my_member_id(); v_team uuid;
begin
  if v_me is null then raise exception 'You are not on a team'; end if;
  select team_id into v_team from member where id = v_me;
  -- The path must be the caller's own, or one member could point at another's.
  if p_path is not null and p_path !~ ('^' || v_team::text || '/' || v_me::text || '/') then
    raise exception 'That is not your mug shot';
  end if;
  update member set mug_shot_path = nullif(btrim(coalesce(p_path, '')), '') where id = v_me;
end $$;

-- PR-4: the admin can remove an inappropriate one.
create function public.remove_mug_shot(p_member_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_team uuid := private.require_admin();
begin
  update member set mug_shot_path = null where id = p_member_id and team_id = v_team;
  if not found then raise exception 'They are not on your team'; end if;
end $$;

-- PR-5/PR-7: a member edits their own name and email. The phone is the sign-in
-- identity and is the admin's to change, so it is not here.
create function public.update_my_profile(
  p_display_name text default null,
  p_email text default null,
  p_clear_email boolean default false
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_me uuid := private.my_member_id(); v_email text;
begin
  if v_me is null then raise exception 'You are not on a team'; end if;
  v_email := nullif(btrim(coalesce(p_email, '')), '');
  if v_email is not null and v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'That does not look like an email address';
  end if;
  if p_display_name is not null and length(btrim(p_display_name)) = 0 then
    raise exception 'You need a name';
  end if;

  update member set
    display_name = coalesce(nullif(btrim(coalesce(p_display_name, '')), ''), display_name),
    email = case when p_clear_email then null else coalesce(v_email, email) end
  where id = v_me;
end $$;

-- EV-2: one piece of proof per fine, set by the issuer while it is still open.
create function public.set_fine_proof(p_fine_id uuid, p_kind text, p_ref text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_me uuid := private.my_member_id(); v_team uuid; v_issuer uuid; v_state fine_state;
begin
  if v_me is null then raise exception 'You are not on a team'; end if;
  select team_id into v_team from member where id = v_me;

  select issuer_id, state into v_issuer, v_state from fine where id = p_fine_id and team_id = v_team;
  if v_issuer is null then raise exception 'That fine is not on your team'; end if;
  if v_issuer <> v_me then raise exception 'Only the issuer can add proof'; end if;
  if v_state not in ('proposed', 'valid') then raise exception 'That fine is closed'; end if;
  if p_kind not in ('photo', 'video', 'gif') then raise exception 'Proof is a photo, a video or a GIF'; end if;

  update fine set proof_kind = p_kind, proof_ref = p_ref where id = p_fine_id;
end $$;

-- EV-8: the issuer or the admin can remove it. The fine stands without it.
create function public.remove_fine_proof(p_fine_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_me uuid; v_team uuid; v_role member_role; v_issuer uuid;
begin
  select id, team_id, role into v_me, v_team, v_role
    from member where user_id = auth.uid() and active limit 1;
  if v_me is null then raise exception 'You are not on a team'; end if;

  select issuer_id into v_issuer from fine where id = p_fine_id and team_id = v_team;
  if v_issuer is null then raise exception 'That fine is not on your team'; end if;
  if v_issuer <> v_me and v_role <> 'admin' then
    raise exception 'Only the issuer or an admin can remove proof';
  end if;

  update fine set proof_kind = null, proof_ref = null where id = p_fine_id;
end $$;
