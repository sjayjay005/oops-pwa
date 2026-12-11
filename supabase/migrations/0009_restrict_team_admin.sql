-- Makes the revokes in 0008 actually take effect.
--
-- 0008 created five functions and revoked EXECUTE from PUBLIC in the same
-- migration, and it did not hold: this project has "Grant API access to new
-- tables automatically" switched on, and that re-grants EXECUTE on newly
-- created objects after the DDL has run. The revoke was undone moments later.
--
-- Tested: anon could still reach every one of the five function bodies, turned
-- away only by the membership checks inside them. second_fine, revoked by 0007
-- in a migration that created nothing, correctly returned 42501 throughout.
--
-- So the revoke has to live in a migration that creates no functions, and it
-- has to name anon as well as PUBLIC, because the auto-grant is a direct grant
-- to anon rather than one inherited through PUBLIC.

revoke execute on function public.create_team(text, text) from public, anon;
revoke execute on function public.add_member(text, text) from public, anon;
revoke execute on function public.set_member_role(uuid, member_role) from public, anon;
revoke execute on function public.set_member_active(uuid, boolean) from public, anon;
revoke execute on function public.update_team(text, text, int) from public, anon;

-- Same treatment for the issue flow, which 0007 covered for PUBLIC only.
revoke execute on function public.issue_fine(uuid, uuid[], text, split_mode, int, text, text) from public, anon;
revoke execute on function public.second_fine(uuid) from public, anon;

-- The helpers live in private, which is not an exposed schema, so PostgREST
-- will not route to them. Revoked anyway: nothing should be callable by a role
-- that has no business calling it, exposed or not.
revoke execute on function private.require_admin() from public, anon;
revoke execute on function private.normalise_phone(text) from public, anon;
revoke execute on function private.my_member_id() from public, anon;

grant execute on function public.create_team(text, text) to authenticated;
grant execute on function public.add_member(text, text) to authenticated;
grant execute on function public.set_member_role(uuid, member_role) to authenticated;
grant execute on function public.set_member_active(uuid, boolean) to authenticated;
grant execute on function public.update_team(text, text, int) to authenticated;
grant execute on function public.issue_fine(uuid, uuid[], text, split_mode, int, text, text) to authenticated;
grant execute on function public.second_fine(uuid) to authenticated;
grant execute on function private.require_admin() to authenticated;
grant execute on function private.normalise_phone(text) to authenticated;
grant execute on function private.my_member_id() to authenticated;
