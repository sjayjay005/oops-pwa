-- Oops seed data: one team, the six fine types, six common fines, one admin.
--
-- Deliberately contains no personal data. The admin's phone number, name and the
-- team name are passed in as psql variables so they never land in git.
--
--   psql "$DB_URL" \
--     -v team_name='Oops' \
--     -v admin_name='Your Name' \
--     -v admin_phone='+27XXXXXXXXX' \
--     -f supabase/seed.sql
--
-- Amounts are in cents: R5 = 500.

\set ON_ERROR_STOP on

begin;

insert into team (name, theme, second_window_hours, monthly_cap_cents)
values (:'team_name', 'zebra', 48, 10000)
returning id as team_id \gset

-- The six fine types. The WTF has no fixed amount: the issuer picks one, and
-- min_cents/max_cents bound it to R5-R100.
insert into fine_type (team_id, name, amount_cents, min_cents, max_cents, is_mellon, sort)
values
  (:'team_id'::uuid, 'Eish',   500,        null,       null,        false, 1),
  (:'team_id'::uuid, 'Aikona', 1000,       null,       null,        false, 2),
  (:'team_id'::uuid, 'Haibo',  1500,       null,       null,        false, 3),
  (:'team_id'::uuid, 'Yoh',    2000,       null,       null,        false, 4),
  (:'team_id'::uuid, 'Mellon', 5000,       null,       null,        true,  5),
  (:'team_id'::uuid, 'WTF',    null::int,  500::int,   10000::int,  false, 6);

-- Six common fines: the shortcuts that show up first when issuing. Reword these
-- to suit the team; they are only starting points.
insert into common_fine (team_id, fine_type_id, reason, sort)
select :'team_id'::uuid, ft.id, v.reason, v.sort
from (values
  ('Eish',   'Late for the stand-up',                 1),
  ('Eish',   'Phone off silent',                      2),
  ('Aikona', 'Missed a deadline without saying so',   3),
  ('Haibo',  'Reply-all to the entire mailing list',  4),
  ('Yoh',    'No-show, no message',                   5),
  ('Mellon', 'Finished the coffee, made no more',     6)
) as v(type_name, reason, sort)
join fine_type ft on ft.team_id = :'team_id'::uuid and ft.name = v.type_name;

-- The admin. user_id stays null until they first sign in; sign-in links the
-- auth user to this row by matching the phone number.
insert into member (team_id, phone, display_name, role, rulebook_accepted_at)
values (:'team_id'::uuid, :'admin_phone', :'admin_name', 'admin', now());

commit;

\echo 'Seeded team' :'team_name' 'with 6 fine types, 6 common fines and 1 admin.'
