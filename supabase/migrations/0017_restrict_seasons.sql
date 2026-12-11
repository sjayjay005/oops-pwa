-- Locks down what 0016 created. Separate from the create on purpose: the
-- auto-grant on this project re-grants EXECUTE after a migration's DDL, so a
-- revoke beside a create is undone (0008, repaired by 0009).

revoke execute on function public.set_team_look(text, text, boolean, boolean, boolean) from public, anon;
grant execute on function public.set_team_look(text, text, boolean, boolean, boolean) to authenticated;

-- Seasons are reference data, not team data: the rows are identical for
-- everyone and say nothing about any team. anon keeps read access so the
-- sign-in screen can dress itself for the season later without a session.
grant select on public.season to anon, authenticated;
