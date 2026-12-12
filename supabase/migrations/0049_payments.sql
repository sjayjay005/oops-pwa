-- Paying a fine, and proving you did.
--
-- Two halves. The team says where money goes; the member says they have sent
-- it and attaches the proof; the treasurer confirms. The confirmation is still
-- the treasurer's -- a screenshot is evidence, not settlement.
--
-- PAY LINK, AND WHY IT IS AN ALLOWLIST
--
-- Every member taps this link. An admin is whoever named the team, which is a
-- very low bar for "person who decides where your colleagues' money goes".
-- Allowing any URL makes "tap here to pay" the highest-value phish in the app:
-- a convincing bank page, sent by the app itself, to people expecting to pay.
-- So the host must be a payment provider we recognise, checked twice -- once
-- in a constraint, once in the setter -- the same way the Pexels background is
-- pinned.
--
-- PayShap is not a link. It is a proxy -- a phone number or a ShapID -- that
-- someone types into their own banking app, so it is stored as text to copy
-- rather than a URL to follow.
--
-- The revoke is in 0050, apart from the create (0008, repaired by 0009).

create function private.is_payment_host(p_url text) returns boolean
language sql immutable set search_path = public, pg_temp as $$
  select p_url ~ (
    '^https://(' ||
      'pos\.snapscan\.io|www\.snapscan\.co\.za|' ||
      'zap\.pe|www\.zapper\.com|' ||
      'pay\.ozow\.com|www\.ozow\.com|' ||
      'pay\.yoco\.com|c\.yoco\.com|' ||
      'www\.payfast\.co\.za|payf\.st' ||
    ')/'
  )
$$;

alter table team add column pay_link text;
alter table team add column payshap_proxy text;

alter table team add constraint team_pay_link_known_host
  check (pay_link is null or private.is_payment_host(pay_link));

alter table team add constraint team_payshap_proxy_shape
  check (payshap_proxy is null or payshap_proxy ~ '^[A-Za-z0-9+@._-]{3,40}$');

create function public.set_pay_link(p_url text, p_proxy text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_team uuid := private.require_admin(); v_url text; v_proxy text;
begin
  v_url := nullif(btrim(coalesce(p_url, '')), '');
  v_proxy := nullif(btrim(coalesce(p_proxy, '')), '');

  if v_url is not null and not private.is_payment_host(v_url) then
    raise exception 'That is not a payment provider Oops recognises. Use SnapScan, Zapper, Ozow, Yoco or PayFast.';
  end if;
  if v_proxy is not null and v_proxy !~ '^[A-Za-z0-9+@._-]{3,40}$' then
    raise exception 'A PayShap proxy is a phone number or a ShapID';
  end if;

  update team set pay_link = v_url, payshap_proxy = v_proxy where id = v_team;
end $$;

-- PAYMENT PROOF

alter table fine_offender add column paid_claim_path text;
alter table fine_offender add column paid_claimed_at timestamptz;

insert into storage.buckets (id, name, public)
values ('payments', 'payments', false)
on conflict (id) do nothing;

-- Whether the caller is the person who owes this share, so may upload proof of
-- paying it. Mirrors how 0043 scoped the proof bucket: storage asks the same
-- question the function would.
create function private.owes_this_share(p_fine_id text, p_member_id text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1
      from fine_offender o
      join fine f on f.id = o.fine_id
      join member m on m.id = o.member_id
     where p_fine_id ~ '^[0-9a-fA-F-]{36}$'
       and p_member_id ~ '^[0-9a-fA-F-]{36}$'
       and o.fine_id = p_fine_id::uuid
       and o.member_id = p_member_id::uuid
       and m.user_id = auth.uid()
       and m.active
       and f.team_id = private.my_team_id()
  )
$$;

-- Whether the caller may look at a team's payment proof: the treasurer and the
-- admin reconcile, so they read; everyone else reads only their own.
create function private.may_read_payment(p_fine_id text, p_member_id text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from member me
     where me.user_id = auth.uid()
       and me.active
       and me.team_id = private.my_team_id()
       and (me.role in ('admin', 'treasurer') or me.id::text = p_member_id)
  )
$$;

create policy "owner writes payment proof" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'payments'
    and (storage.foldername(name))[1] = private.my_team_id()::text
    and private.owes_this_share((storage.foldername(name))[2], (storage.foldername(name))[3])
  );

create policy "owner replaces payment proof" on storage.objects for update to authenticated
  using (
    bucket_id = 'payments'
    and (storage.foldername(name))[1] = private.my_team_id()::text
    and private.owes_this_share((storage.foldername(name))[2], (storage.foldername(name))[3])
  );

create policy "treasurer reads payment proof" on storage.objects for select to authenticated
  using (
    bucket_id = 'payments'
    and (storage.foldername(name))[1] = private.my_team_id()::text
    and private.may_read_payment((storage.foldername(name))[2], (storage.foldername(name))[3])
  );

-- The member saying they have sent it. Not settlement: set_share_paid stays
-- the treasurer's, because a screenshot is a claim and the bank is the fact.
create function public.claim_share_paid(p_fine_id uuid, p_path text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_me uuid;
begin
  select id into v_me from member
   where user_id = auth.uid() and active and team_id = private.my_team_id() limit 1;
  if v_me is null then raise exception 'You are not on a team'; end if;

  if not exists (
    select 1 from fine_offender o join fine f on f.id = o.fine_id
     where o.fine_id = p_fine_id and o.member_id = v_me and f.team_id = private.my_team_id()
  ) then
    raise exception 'That fine is not yours to pay';
  end if;

  update fine_offender
     set paid_claim_path = nullif(btrim(coalesce(p_path, '')), ''),
         paid_claimed_at = now()
   where fine_id = p_fine_id and member_id = v_me and state <> 'paid';
end $$;
