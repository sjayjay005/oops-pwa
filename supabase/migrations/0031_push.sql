-- Push notifications.
--
-- FP-10: "Notifications about a fine go to the people involved, not the whole
-- team on every second and comment." So nothing here fans out to a team. A row
-- is written for one member at a time, by triggers that know who is involved.
--
-- Two tables, because a subscription and a message have different lifetimes. A
-- subscription belongs to a device and lasts until the browser drops it; a
-- message is written once and sent once. Keeping them apart also means a
-- failed send can be retried without touching the subscription.
--
-- Sending happens in an Edge Function: Web Push needs VAPID signing, which
-- Postgres has no business doing. The outbox is how the database hands work to
-- it without knowing anything about HTTP.
--
-- The revoke is in 0032, apart from the create (0008, repaired by 0009).

create table push_subscription (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references member (id) on delete cascade,
  -- The endpoint identifies the device to the push service and is unique to
  -- it. A person with a phone and a laptop has two rows.
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

create index push_subscription_member_idx on push_subscription (member_id);

alter table push_subscription enable row level security;
create policy push_own on push_subscription for select
  using (member_id = private.my_member_id());

create table push_outbox (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references member (id) on delete cascade,
  title text not null,
  body text not null,
  url text,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  error text
);

create index push_outbox_unsent_idx on push_outbox (created_at) where sent_at is null;

-- Nobody reads the outbox through the API. The function reads it with the
-- service role; a member seeing other people's pending notifications would
-- leak exactly what FP-10 is trying to prevent.
alter table push_outbox enable row level security;

create function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text)
returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_me uuid := private.my_member_id();
begin
  if v_me is null then raise exception 'You are not on a team'; end if;
  if coalesce(btrim(p_endpoint), '') = '' then raise exception 'No endpoint'; end if;

  -- The same device re-subscribing must move to this member rather than
  -- duplicate: one person switching teams reuses the endpoint.
  insert into push_subscription (member_id, endpoint, p256dh, auth)
  values (v_me, btrim(p_endpoint), p_p256dh, p_auth)
  on conflict (endpoint) do update
    set member_id = excluded.member_id, p256dh = excluded.p256dh, auth = excluded.auth;
end $$;

create function public.delete_push_subscription(p_endpoint text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_me uuid := private.my_member_id();
begin
  if v_me is null then raise exception 'You are not on a team'; end if;
  delete from push_subscription where endpoint = btrim(p_endpoint) and member_id = v_me;
end $$;

-- Queue one notification for one member. Granted to nobody: only the triggers
-- below call it.
create function private.queue_push(p_member_id uuid, p_title text, p_body text, p_url text)
returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  -- No subscription means no device to tell, so no row to write.
  if not exists (select 1 from push_subscription where member_id = p_member_id) then
    return;
  end if;
  insert into push_outbox (member_id, title, body, url)
  values (p_member_id, p_title, p_body, p_url);
end $$;

-- A new fine: tell the people being fined, and nobody else. The team learns
-- about it by opening the app, which is FP-10's whole point.
create function private.push_on_fine() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_issuer text; v_type text; v_amount int;
begin
  select m.display_name, ft.name, f.amount_cents
    into v_issuer, v_type, v_amount
    from fine f
    join member m on m.id = f.issuer_id
    join fine_type ft on ft.id = f.fine_type_id
   where f.id = new.fine_id;

  perform private.queue_push(
    new.member_id,
    'You have been fined',
    format('%s gave you %s - R%s. It needs two seconds.', v_issuer, v_type, (v_amount / 100.0)),
    '/fine/' || new.fine_id::text
  );
  return new;
end $$;

create trigger push_fine_offender after insert on fine_offender
  for each row execute function private.push_on_fine();

-- A fine becoming valid matters to the people paying it.
create function private.push_on_valid() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare r record;
begin
  if new.state = 'valid' and old.state = 'proposed' then
    for r in select member_id, share_cents from fine_offender where fine_id = new.id loop
      perform private.queue_push(
        r.member_id,
        'That one stuck',
        format('Seconded twice. R%s is on your tab.', (r.share_cents / 100.0)),
        '/fine/' || new.id::text
      );
    end loop;
  end if;
  return new;
end $$;

create trigger push_fine_valid after update on fine
  for each row execute function private.push_on_valid();
