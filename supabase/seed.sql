-- Oops seed data: one team, the six fine types, six common fines, one admin.
--
-- HOW TO RUN
-- Paste this whole file into the Supabase SQL Editor
-- (Dashboard > SQL Editor > New query), replace the three REPLACE_ME values on
-- the lines below, and run it. Replace them in the editor, not in this file:
-- the repo must never contain a real phone number.
--
-- It also runs unchanged under psql if you have it.
--
-- Amounts are in cents: R5 = 500. Safe to run only once, on a fresh database;
-- it will refuse to create a second team with the same name.

begin;

select set_config('oops.team_name',   'REPLACE_ME_TEAM_NAME',   true),
       set_config('oops.admin_name',  'REPLACE_ME_ADMIN_NAME',  true),
       set_config('oops.admin_phone', 'REPLACE_ME_ADMIN_PHONE', true);

do $$
begin
  if current_setting('oops.admin_phone') like 'REPLACE_ME%' then
    raise exception 'Replace the three REPLACE_ME values before running this.';
  end if;
  if exists (select 1 from team where name = current_setting('oops.team_name')) then
    raise exception 'A team named % already exists.', current_setting('oops.team_name');
  end if;
end $$;

insert into team (name, theme, second_window_hours, monthly_cap_cents)
values (current_setting('oops.team_name'), 'zebra', 48, 10000);

-- The six fine types. The WTF has no fixed amount: the issuer picks one, and
-- min_cents/max_cents bound it to R5-R100.
insert into fine_type (team_id, name, amount_cents, min_cents, max_cents, is_mellon, sort)
select t.id, v.name, v.amount_cents, v.min_cents, v.max_cents, v.is_mellon, v.sort
from team t
cross join (values
  ('Eish',   500::int,       null::int, null::int,  false, 1),
  ('Aikona', 1000::int,      null::int, null::int,  false, 2),
  ('Haibo',  1500::int,      null::int, null::int,  false, 3),
  ('Yoh',    2000::int,      null::int, null::int,  false, 4),
  ('Mellon', 5000::int,      null::int, null::int,  true,  5),
  ('WTF',    null::int,      500::int,  10000::int, false, 6)
) as v(name, amount_cents, min_cents, max_cents, is_mellon, sort)
where t.name = current_setting('oops.team_name');

-- Six common fines: the shortcuts offered first when issuing. Reword to suit
-- the team; these are only starting points.
insert into common_fine (team_id, fine_type_id, reason, sort)
select ft.team_id, ft.id, v.reason, v.sort
from fine_type ft
join team t on t.id = ft.team_id
cross join (values
  ('Eish',   'Late for the stand-up',                1),
  ('Eish',   'Phone off silent',                     2),
  ('Aikona', 'Missed a deadline without saying so',  3),
  ('Haibo',  'Reply-all to the entire mailing list', 4),
  ('Yoh',    'No-show, no message',                  5),
  ('Mellon', 'Finished the coffee, made no more',    6)
) as v(type_name, reason, sort)
where t.name = current_setting('oops.team_name')
  and ft.name = v.type_name;

-- The admin. user_id is filled in by the member_link_auth_user trigger if this
-- person has already signed in, otherwise on_auth_user_created links them when
-- they first do.
insert into member (team_id, phone, display_name, role, rulebook_accepted_at)
select t.id,
       current_setting('oops.admin_phone'),
       current_setting('oops.admin_name'),
       'admin',
       now()
from team t
where t.name = current_setting('oops.team_name');

commit;
