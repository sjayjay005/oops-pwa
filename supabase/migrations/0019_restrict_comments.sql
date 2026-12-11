-- Locks down what 0018 created. Separate from the create: the auto-grant on
-- this project re-grants EXECUTE after a migration's DDL, so a revoke beside a
-- create is undone (0008, repaired by 0009).

revoke execute on function public.add_comment(uuid, text, text) from public, anon;
revoke execute on function public.delete_comment(uuid) from public, anon;
revoke execute on function public.set_giphy_key(text, text) from public, anon;

grant execute on function public.add_comment(uuid, text, text) to authenticated;
grant execute on function public.delete_comment(uuid) to authenticated;
grant execute on function public.set_giphy_key(text, text) to authenticated;

-- The Giphy key must never reach a browser. RLS with no policy already denies
-- every API role, but the table grants come off as well, so there are two
-- independent reasons a client cannot read it rather than one.
revoke all on public.team_secret from anon, authenticated;
