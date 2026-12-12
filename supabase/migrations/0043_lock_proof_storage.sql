-- Proof could be destroyed or swapped by the person it was taken of.
--
-- remove_fine_proof asks whether the caller is the fine's issuer or an admin.
-- The storage policies asked only whether the file sat in the caller's team
-- folder. A client does not have to use the function: the Storage REST API
-- takes the same bearer token, and the path is predictable --
-- <team>/<fine>/proof.<ext> -- so any member could delete the file outright,
-- then upload their own at the same path. fine.proof_ref still points there,
-- so the fine goes on showing "proof" that is now whatever they chose.
--
-- The person with the most reason to do that is the one the photograph fines.
--
-- So storage asks the same question the function does. EV-1 still holds: the
-- issuer attaches proof after the fine exists, which is when the app calls
-- uploadProof, so the fine row is always there to be checked against.
--
-- The revoke is in 0044, apart from the create (0008, repaired by 0009).

create function private.can_manage_fine_proof(p_fine_id text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1
      from fine f
      join member m
        on m.team_id = f.team_id
       and m.user_id = auth.uid()
       and m.active
     where p_fine_id ~ '^[0-9a-fA-F-]{36}$'
       and f.id = p_fine_id::uuid
       and f.team_id = private.my_team_id()
       and (f.issuer_id = m.id or m.role = 'admin')
  )
$$;

drop policy "team writes proof" on storage.objects;
drop policy "team deletes proof" on storage.objects;

create policy "issuer or admin writes proof" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'proof'
    and (storage.foldername(name))[1] = private.my_team_id()::text
    and private.can_manage_fine_proof((storage.foldername(name))[2])
  );

create policy "issuer or admin replaces proof" on storage.objects for update to authenticated
  using (
    bucket_id = 'proof'
    and (storage.foldername(name))[1] = private.my_team_id()::text
    and private.can_manage_fine_proof((storage.foldername(name))[2])
  );

create policy "issuer or admin deletes proof" on storage.objects for delete to authenticated
  using (
    bucket_id = 'proof'
    and (storage.foldername(name))[1] = private.my_team_id()::text
    and private.can_manage_fine_proof((storage.foldername(name))[2])
  );
