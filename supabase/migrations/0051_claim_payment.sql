-- One payment, several fines.
--
-- 0049 put the claim against a single fine, which does not match how anyone
-- pays: a person owing four fines sends one EFT and screenshots it once. So
-- the claim covers everything they currently owe, and the proof is filed under
-- the member rather than under a fine.
--
-- That also simplifies the storage path to <team>/<member>/receipt.<ext>,
-- which the policies below check directly instead of reaching through a fine.
--
-- The revoke is in 0052, apart from the create (0008, repaired by 0009).

drop policy "owner writes payment proof" on storage.objects;
drop policy "owner replaces payment proof" on storage.objects;
drop policy "treasurer reads payment proof" on storage.objects;

create function private.is_my_member(p_member_id text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from member m
     where p_member_id ~ '^[0-9a-fA-F-]{36}$'
       and m.id = p_member_id::uuid
       and m.user_id = auth.uid()
       and m.active
       and m.team_id = private.my_team_id()
  )
$$;

create or replace function private.may_read_payment(p_fine_id text, p_member_id text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from member me
     where me.user_id = auth.uid()
       and me.active
       and me.team_id = private.my_team_id()
       and (me.role in ('admin', 'treasurer') or me.id::text = p_fine_id)
  )
$$;

create policy "owner writes payment proof" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'payments'
    and (storage.foldername(name))[1] = private.my_team_id()::text
    and private.is_my_member((storage.foldername(name))[2])
  );

create policy "owner replaces payment proof" on storage.objects for update to authenticated
  using (
    bucket_id = 'payments'
    and (storage.foldername(name))[1] = private.my_team_id()::text
    and private.is_my_member((storage.foldername(name))[2])
  );

-- The treasurer and the admin reconcile, so they read anyone's; everyone else
-- reads only their own.
create policy "treasurer reads payment proof" on storage.objects for select to authenticated
  using (
    bucket_id = 'payments'
    and (storage.foldername(name))[1] = private.my_team_id()::text
    and private.may_read_payment((storage.foldername(name))[2], (storage.foldername(name))[2])
  );

-- Everything this person currently owes, marked as claimed. Still not settled:
-- set_share_paid stays the treasurer's.
create function public.claim_my_payment(p_path text) returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_me uuid; v_count int;
begin
  select id into v_me from member
   where user_id = auth.uid() and active and team_id = private.my_team_id() limit 1;
  if v_me is null then raise exception 'You are not on a team'; end if;

  update fine_offender o
     set paid_claim_path = nullif(btrim(coalesce(p_path, '')), ''),
         paid_claimed_at = now()
    from fine f
   where f.id = o.fine_id
     and o.member_id = v_me
     and o.state <> 'paid'
     and f.team_id = private.my_team_id()
     and f.state in ('valid', 'upheld', 'payment_pending');

  get diagnostics v_count = row_count;
  if v_count = 0 then raise exception 'You have nothing outstanding'; end if;
  return v_count;
end $$;
