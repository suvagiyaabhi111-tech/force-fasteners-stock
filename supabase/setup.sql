-- Force Fasteners stock book: tables, safe stock changes, live updates and access rules.
-- Run this once in the Supabase SQL editor (SQL Editor > New query > paste > Run).
-- Then add the shared login described in README.md (section 3, step 3).

create table if not exists public.ff_sizes (
  id text primary key,
  category text not null,
  name text not null,
  finish text not null default '',
  box_type text not null default '',
  pieces integer not null check (pieces > 0),
  box_weight_kg numeric(8, 3) not null default 0 check (box_weight_kg >= 0),
  boxes_per_carton integer not null default 24 check (boxes_per_carton > 0),
  stock_boxes integer not null default 0 check (stock_boxes >= 0),
  low_stock_threshold_cartons integer not null default 5 check (low_stock_threshold_cartons >= 0),
  updated_at timestamptz not null default now()
);

-- Parties (customers) that stock is sold to. Used by the laptop version for sales reports.
create table if not exists public.ff_vendors (
  id bigint generated always as identity primary key,
  name text not null check (length(trim(name)) > 0),
  phone text not null default '',
  city text not null default '',
  created_at timestamptz not null default now()
);
create unique index if not exists ff_vendors_name_key on public.ff_vendors (lower(trim(name)));

create table if not exists public.ff_history (
  id bigint generated always as identity primary key,
  ts timestamptz not null default now(),
  type text not null check (type in ('add', 'deduct', 'reset')),
  undo boolean not null default false,
  size_id text,
  name text,
  category text,
  finish text not null default '',
  boxes integer,
  weight_kg numeric(10, 3),
  remaining integer,
  remaining_cartons integer
);
create index if not exists ff_history_ts_idx on public.ff_history (ts desc);

-- Which vendor a deduct was sold to. No cascade: a vendor with sales cannot be deleted.
alter table public.ff_history add column if not exists vendor_id bigint references public.ff_vendors (id);
alter table public.ff_history add column if not exists vendor_name text;
create index if not exists ff_history_vendor_idx on public.ff_history (vendor_id, ts desc);

-- Add or remove boxes in one step on the server, so two phones cannot overwrite each other.
-- The check on stock_boxes stops a deduct that would go below 0.
create or replace function public.ff_adjust_stock(p_id text, p_delta integer)
returns integer
language sql
set search_path = ''
as $$
  update public.ff_sizes
  set stock_boxes = stock_boxes + p_delta, updated_at = now()
  where id = p_id
  returning stock_boxes;
$$;

revoke execute on function public.ff_adjust_stock(text, integer) from public, anon;
grant execute on function public.ff_adjust_stock(text, integer) to authenticated;

-- Bills: a sales or purchase bill read from a PDF and applied to the stock in one step.
-- bill_key is unique, so the same bill cannot be applied twice (even from two phones at once).
create table if not exists public.ff_bills (
  id bigint generated always as identity primary key,
  bill_key text not null unique,
  direction text not null check (direction in ('sale', 'purchase')),
  invoice_no text not null default '',
  bill_date date,
  issuer_name text not null default '',
  party_name text not null default '',
  party_gstin text not null default '',
  vendor_id bigint references public.ff_vendors (id),
  file_name text not null default '',
  lines jsonb not null default '[]'::jsonb,
  boxes_total integer not null default 0,
  applied_at timestamptz not null default now(),
  undone_at timestamptz
);
create index if not exists ff_bills_date_idx on public.ff_bills (bill_date);
alter table public.ff_history add column if not exists bill_id bigint references public.ff_bills (id);
create index if not exists ff_history_bill_idx on public.ff_history (bill_id);

-- Apply a whole bill or nothing. A sale takes boxes out and carries its vendor, a purchase puts boxes in.
-- Fails with 23514 when a sale would take a size below 0, 23505 when this bill was already applied, P0002 for an unknown size.
create or replace function public.ff_apply_bill(p_bill jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_dir text := p_bill ->> 'direction';
  v_sign integer;
  v_vendor_id bigint;
  v_vendor_name text;
  v_bill_id bigint;
  v_line jsonb;
  v_size public.ff_sizes;
  v_boxes integer;
  v_total integer := 0;
  v_out jsonb := '[]'::jsonb;
  v_ts timestamptz := now();
begin
  if v_dir is null or v_dir not in ('sale', 'purchase') then
    raise exception 'direction must be sale or purchase' using errcode = '22023';
  end if;
  if jsonb_typeof(p_bill -> 'lines') is distinct from 'array' or jsonb_array_length(p_bill -> 'lines') = 0 then
    raise exception 'a bill needs at least one line' using errcode = '22023';
  end if;
  if coalesce(trim(p_bill ->> 'bill_key'), '') = '' then
    raise exception 'bill_key is required' using errcode = '22023';
  end if;
  v_sign := case when v_dir = 'sale' then -1 else 1 end;

  if v_dir = 'sale' then
    v_vendor_id := nullif(p_bill ->> 'vendor_id', '')::bigint;
    if v_vendor_id is null and coalesce(trim(p_bill ->> 'new_vendor_name'), '') <> '' then
      select id into v_vendor_id from public.ff_vendors where lower(trim(name)) = lower(trim(p_bill ->> 'new_vendor_name'));
      if v_vendor_id is null then
        insert into public.ff_vendors (name, city)
        values (trim(p_bill ->> 'new_vendor_name'), coalesce(trim(p_bill ->> 'new_vendor_city'), ''))
        returning id into v_vendor_id;
      end if;
    end if;
    if v_vendor_id is not null then
      select name into v_vendor_name from public.ff_vendors where id = v_vendor_id;
    end if;
  end if;

  insert into public.ff_bills (bill_key, direction, invoice_no, bill_date, issuer_name, party_name, party_gstin, vendor_id, file_name, lines)
  values (
    trim(p_bill ->> 'bill_key'), v_dir, coalesce(p_bill ->> 'invoice_no', ''), nullif(p_bill ->> 'bill_date', '')::date,
    coalesce(p_bill ->> 'issuer_name', ''), coalesce(p_bill ->> 'party_name', ''), coalesce(p_bill ->> 'party_gstin', ''),
    v_vendor_id, coalesce(p_bill ->> 'file_name', ''), p_bill -> 'lines'
  ) returning id into v_bill_id;

  for v_line in select value from jsonb_array_elements(p_bill -> 'lines') loop
    v_boxes := (v_line ->> 'boxes')::integer;
    if v_boxes is null or v_boxes < 1 then
      raise exception 'boxes must be 1 or more' using errcode = '22023';
    end if;
    update public.ff_sizes
    set stock_boxes = stock_boxes + v_sign * v_boxes, updated_at = v_ts
    where id = v_line ->> 'size_id'
    returning * into v_size;
    if not found then
      raise exception 'size % not found', v_line ->> 'size_id' using errcode = 'P0002';
    end if;
    insert into public.ff_history (ts, type, undo, size_id, name, category, finish, boxes, weight_kg, remaining, remaining_cartons, vendor_id, vendor_name, bill_id)
    values (
      v_ts, case when v_dir = 'sale' then 'deduct' else 'add' end, false, v_size.id, v_size.name, v_size.category, v_size.finish,
      v_boxes, round(v_boxes * v_size.box_weight_kg, 3), v_size.stock_boxes, v_size.stock_boxes / v_size.boxes_per_carton,
      v_vendor_id, v_vendor_name, v_bill_id
    );
    v_total := v_total + v_boxes;
    v_out := v_out || jsonb_build_object('size_id', v_size.id, 'remaining', v_size.stock_boxes);
  end loop;

  update public.ff_bills set boxes_total = v_total where id = v_bill_id;
  return jsonb_build_object('bill_id', v_bill_id, 'vendor_id', v_vendor_id, 'lines', v_out);
end;
$$;

-- Take a whole bill back. Every line is reversed against the stock as it is now, so a purchase whose boxes were already sold fails with 23514.
-- The bill key is freed, so a corrected bill with the same number can be applied again. Fails with 55000 when it was already taken back.
create or replace function public.ff_undo_bill(p_bill_id bigint)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_bill public.ff_bills;
  v_h public.ff_history;
  v_size public.ff_sizes;
  v_ts timestamptz := now();
  v_done integer := 0;
  v_skipped integer := 0;
begin
  select * into v_bill from public.ff_bills where id = p_bill_id for update;
  if not found then
    raise exception 'bill % not found', p_bill_id using errcode = 'P0002';
  end if;
  if v_bill.undone_at is not null then
    raise exception 'bill % was already taken back', p_bill_id using errcode = '55000';
  end if;
  for v_h in select * from public.ff_history where bill_id = p_bill_id and not undo order by id loop
    update public.ff_sizes
    set stock_boxes = stock_boxes + case when v_h.type = 'deduct' then v_h.boxes else -v_h.boxes end, updated_at = v_ts
    where id = v_h.size_id
    returning * into v_size;
    if not found then
      v_skipped := v_skipped + 1; -- the size was deleted since
      continue;
    end if;
    insert into public.ff_history (ts, type, undo, size_id, name, category, finish, boxes, weight_kg, remaining, remaining_cartons, vendor_id, vendor_name, bill_id)
    values (
      v_ts, case when v_h.type = 'deduct' then 'add' else 'deduct' end, true, v_h.size_id, v_h.name, v_h.category, v_h.finish,
      v_h.boxes, v_h.weight_kg, v_size.stock_boxes, v_size.stock_boxes / v_size.boxes_per_carton,
      v_h.vendor_id, v_h.vendor_name, p_bill_id
    );
    v_done := v_done + 1;
  end loop;
  update public.ff_bills set undone_at = v_ts, bill_key = bill_key || '#undone#' || id where id = p_bill_id;
  return jsonb_build_object('bill_id', p_bill_id, 'reversed', v_done, 'skipped', v_skipped);
end;
$$;

revoke execute on function public.ff_apply_bill(jsonb) from public, anon;
revoke execute on function public.ff_undo_bill(bigint) from public, anon;
grant execute on function public.ff_apply_bill(jsonb) to authenticated;
grant execute on function public.ff_undo_bill(bigint) to authenticated;

-- Signed-in users may use the tables; the policies below then limit this to the factory login and the owners.
grant select, insert, update, delete on public.ff_sizes to authenticated;
grant select, insert on public.ff_history to authenticated;
grant select, insert, update, delete on public.ff_vendors to authenticated;
grant select, insert, update on public.ff_bills to authenticated;

-- Who is signed in. factory = the shared login (its email). owner = an account that an admin marked with
-- app_metadata {"ff_role": "owner"}; a signed-in user cannot edit app_metadata. Anyone else gets null and nothing.
-- Owner-only tables (rates, customers) use (select public.ff_role()) = 'owner' in their policy.
create or replace function public.ff_role()
returns text
language sql
stable
set search_path = ''
as $$
  select case
    when (select auth.jwt()) -> 'app_metadata' ->> 'ff_role' = 'owner' then 'owner'
    when (select auth.jwt()) ->> 'email' = 'factory@forcefasteners.app' then 'factory'
  end;
$$;

revoke execute on function public.ff_role() from public, anon;
grant execute on function public.ff_role() to authenticated;

alter table public.ff_sizes enable row level security;
alter table public.ff_history enable row level security;
alter table public.ff_vendors enable row level security;
alter table public.ff_bills enable row level security;

drop policy if exists ff_sizes_factory on public.ff_sizes;
drop policy if exists ff_sizes_staff on public.ff_sizes;
create policy ff_sizes_staff on public.ff_sizes for all to authenticated
  using ((select public.ff_role()) in ('factory', 'owner'))
  with check ((select public.ff_role()) in ('factory', 'owner'));

drop policy if exists ff_vendors_factory on public.ff_vendors;
drop policy if exists ff_vendors_staff on public.ff_vendors;
create policy ff_vendors_staff on public.ff_vendors for all to authenticated
  using ((select public.ff_role()) in ('factory', 'owner'))
  with check ((select public.ff_role()) in ('factory', 'owner'));

drop policy if exists ff_bills_factory on public.ff_bills;
drop policy if exists ff_bills_staff on public.ff_bills;
create policy ff_bills_staff on public.ff_bills for all to authenticated
  using ((select public.ff_role()) in ('factory', 'owner'))
  with check ((select public.ff_role()) in ('factory', 'owner'));

drop policy if exists ff_history_read on public.ff_history;
create policy ff_history_read on public.ff_history for select to authenticated
  using ((select public.ff_role()) in ('factory', 'owner'));

drop policy if exists ff_history_add on public.ff_history;
create policy ff_history_add on public.ff_history for insert to authenticated
  with check ((select public.ff_role()) in ('factory', 'owner'));

-- Rates and customers: owner only (the factory login sees none of this).
-- A customer is a vendor (ff_vendors) with a price list and a discount or margin in ff_customers.
-- Items are the Rate Book's product and finish, with the same keys, like dw-6x13|nickel.
create table if not exists public.ff_rate_lists (
  id text primary key,
  name text not null check (length(trim(name)) > 0),
  gst numeric(5, 2) not null default 0 check (gst >= 0),
  price_date date,
  sort integer not null default 0
);
create table if not exists public.ff_rate_items (
  id text primary key,
  cat text not null,
  variant text not null default '',
  size text not null,
  pieces integer,
  box_weight_kg numeric(8, 3),
  sort integer not null default 0
);
create table if not exists public.ff_rate_prices (
  item_id text not null references public.ff_rate_items (id) on delete cascade,
  list_id text not null references public.ff_rate_lists (id) on delete cascade,
  price numeric(10, 2) not null check (price >= 0),
  primary key (item_id, list_id)
);
-- true = GST is already in this price, so an estimate does not add it again. Empty = before GST, also for every price in a backup from before this column.
alter table public.ff_rate_prices add column if not exists gst_in boolean;
create table if not exists public.ff_customers (
  vendor_id bigint primary key references public.ff_vendors (id) on delete cascade,
  list_id text references public.ff_rate_lists (id) on delete set null,
  disc_type text not null default 'pct' check (disc_type in ('pct', 'amt')),
  disc_value text not null default '',
  disc_up boolean not null default false
);
create table if not exists public.ff_special_rates (
  vendor_id bigint not null references public.ff_vendors (id) on delete cascade,
  list_id text not null references public.ff_rate_lists (id) on delete cascade,
  item_id text not null references public.ff_rate_items (id) on delete cascade,
  price numeric(10, 2) not null check (price >= 0),
  primary key (vendor_id, list_id, item_id)
);

do $$
declare t text;
begin
  foreach t in array array['ff_rate_lists', 'ff_rate_items', 'ff_rate_prices', 'ff_customers', 'ff_special_rates'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('drop policy if exists %I on public.%I', t || '_owner', t);
    execute format('create policy %I on public.%I for all to authenticated using ((select public.ff_role()) = ''owner'') with check ((select public.ff_role()) = ''owner'')', t || '_owner', t);
  end loop;
end $$;

-- Backups (owner only). A copy holds every ff_ table as json, so the whole app can be put back as it was.
-- The nightly job and the "Back up now" button both call ff_take_backup. Logins (Supabase Auth) are not part of a copy.
create table if not exists public.ff_backups (
  id bigint generated always as identity primary key,
  taken_at timestamptz not null default now(),
  checked_at timestamptz not null default now(), -- the last time nothing had changed since this copy
  kind text not null check (kind in ('auto', 'manual', 'before-restore')),
  counts jsonb not null,
  size_bytes integer not null,
  hash text not null,
  data jsonb not null
);
create index if not exists ff_backups_taken_idx on public.ff_backups (taken_at desc);

-- One row: when the nightly copy last worked, its last error, and when the owner last saved a file.
create table if not exists public.ff_backup_info (
  id integer primary key default 1 check (id = 1),
  last_ok_at timestamptz,
  last_error text,
  last_error_at timestamptz,
  last_file_at timestamptz
);
insert into public.ff_backup_info (id) values (1) on conflict do nothing;

alter table public.ff_backups enable row level security;
alter table public.ff_backup_info enable row level security;
revoke all on public.ff_backups, public.ff_backup_info from anon, authenticated;
grant select on public.ff_backups to authenticated;
grant select on public.ff_backup_info to authenticated;
drop policy if exists ff_backups_owner on public.ff_backups;
create policy ff_backups_owner on public.ff_backups for select to authenticated
  using ((select public.ff_role()) = 'owner');
drop policy if exists ff_backup_info_owner on public.ff_backup_info;
create policy ff_backup_info_owner on public.ff_backup_info for select to authenticated
  using ((select public.ff_role()) = 'owner');

create or replace function public.ff_backup_data()
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'ff_sizes', coalesce((select jsonb_agg(to_jsonb(t) order by t.id) from public.ff_sizes t), '[]'),
    'ff_vendors', coalesce((select jsonb_agg(to_jsonb(t) order by t.id) from public.ff_vendors t), '[]'),
    'ff_bills', coalesce((select jsonb_agg(to_jsonb(t) order by t.id) from public.ff_bills t), '[]'),
    'ff_history', coalesce((select jsonb_agg(to_jsonb(t) order by t.id) from public.ff_history t), '[]'),
    'ff_rate_lists', coalesce((select jsonb_agg(to_jsonb(t) order by t.id) from public.ff_rate_lists t), '[]'),
    'ff_rate_items', coalesce((select jsonb_agg(to_jsonb(t) order by t.id) from public.ff_rate_items t), '[]'),
    'ff_rate_prices', coalesce((select jsonb_agg(to_jsonb(t) order by t.item_id, t.list_id) from public.ff_rate_prices t), '[]'),
    'ff_customers', coalesce((select jsonb_agg(to_jsonb(t) order by t.vendor_id) from public.ff_customers t), '[]'),
    'ff_special_rates', coalesce((select jsonb_agg(to_jsonb(t) order by t.vendor_id, t.list_id, t.item_id) from public.ff_special_rates t), '[]')
  );
$$;

-- Drops copies that are too old: automatic and manual ones after 30 days (the first copy of each month stays for 13 months),
-- copies made just before a restore after 90 days, and the oldest of all once the copies hold more than p_cap bytes of json.
-- The newest copy always stays.
create or replace function public.ff_prune_backups(p_cap bigint default 300000000)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare newest bigint;
begin
  select id into newest from public.ff_backups order by taken_at desc, id desc limit 1;
  delete from public.ff_backups b
  where b.id <> newest
    and ((b.kind in ('auto', 'manual') and b.taken_at < now() - interval '30 days'
          and (b.taken_at < now() - interval '13 months'
               or b.id <> (select min(m.id) from public.ff_backups m
                           where m.kind in ('auto', 'manual')
                             and date_trunc('month', m.taken_at at time zone 'Asia/Kolkata') = date_trunc('month', b.taken_at at time zone 'Asia/Kolkata'))))
         or (b.kind = 'before-restore' and b.taken_at < now() - interval '90 days'));
  delete from public.ff_backups b
  using (select id, sum(size_bytes) over (order by taken_at desc, id desc) as running from public.ff_backups) x
  where x.id = b.id and x.running > p_cap and b.id <> newest;
end;
$$;

-- Make a copy and return its id. When nothing changed since the newest copy, that copy is returned (and marked as still current).
-- A copy made before a restore is always kept.
create or replace function public.ff_take_backup(p_kind text)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare d jsonb; h text; last_id bigint; last_hash text; new_id bigint;
begin
  d := public.ff_backup_data();
  h := md5(d::text);
  if p_kind <> 'before-restore' then
    select id, hash into last_id, last_hash from public.ff_backups order by taken_at desc, id desc limit 1;
    if last_hash = h then
      update public.ff_backups set checked_at = now() where id = last_id;
      update public.ff_backup_info set last_ok_at = now(), last_error = null where id = 1;
      return last_id;
    end if;
  end if;
  insert into public.ff_backups (kind, counts, size_bytes, hash, data)
  values (p_kind, (select jsonb_object_agg(e.key, jsonb_array_length(e.value)) from jsonb_each(d) e), length(d::text), h, d)
  returning id into new_id;
  perform public.ff_prune_backups();
  update public.ff_backup_info set last_ok_at = now(), last_error = null where id = 1;
  return new_id;
end;
$$;

-- The nightly job. A failure is written down for the app to show, never raised.
create or replace function public.ff_auto_backup()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.ff_take_backup('auto');
exception when others then
  update public.ff_backup_info set last_error = sqlerrm, last_error_at = now() where id = 1;
end;
$$;

-- What the owner's app calls. Every one of them refuses anybody who is not an owner.
create or replace function public.ff_backup_now()
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select public.ff_role()) is distinct from 'owner' then raise exception 'Owner only' using errcode = '42501'; end if;
  return public.ff_take_backup('manual');
end;
$$;

create or replace function public.ff_backup_file_saved()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select public.ff_role()) is distinct from 'owner' then raise exception 'Owner only' using errcode = '42501'; end if;
  update public.ff_backup_info set last_file_at = now() where id = 1;
end;
$$;

-- How many rows each table holds right now (the restore screen compares this with a copy).
create or replace function public.ff_backup_counts()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select public.ff_role()) is distinct from 'owner' then raise exception 'Owner only' using errcode = '42501'; end if;
  return jsonb_build_object(
    'ff_sizes', (select count(*) from public.ff_sizes),
    'ff_vendors', (select count(*) from public.ff_vendors),
    'ff_bills', (select count(*) from public.ff_bills),
    'ff_history', (select count(*) from public.ff_history),
    'ff_rate_lists', (select count(*) from public.ff_rate_lists),
    'ff_rate_items', (select count(*) from public.ff_rate_items),
    'ff_rate_prices', (select count(*) from public.ff_rate_prices),
    'ff_customers', (select count(*) from public.ff_customers),
    'ff_special_rates', (select count(*) from public.ff_special_rates));
end;
$$;

-- Put every table back as it is in p_tables (the data of a copy). All or nothing: a bad file leaves everything as it was.
-- A copy of the current state is made first, so a restore can itself be undone. Returns the id of that copy.
create or replace function public.ff_restore_tables(p_tables jsonb)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare saved bigint; k text; s text;
begin
  if p_tables is null or jsonb_typeof(p_tables) <> 'object' then raise exception 'This is not a backup' using errcode = '22023'; end if;
  foreach k in array array['ff_sizes', 'ff_vendors', 'ff_bills', 'ff_history', 'ff_rate_lists', 'ff_rate_items', 'ff_rate_prices', 'ff_customers', 'ff_special_rates'] loop
    if jsonb_typeof(p_tables -> k) is distinct from 'array' then raise exception 'The backup has no %', k using errcode = '22023'; end if;
  end loop;
  saved := public.ff_take_backup('before-restore');
  -- "where true": the API refuses a delete without a where
  delete from public.ff_special_rates where true;
  delete from public.ff_customers where true;
  delete from public.ff_rate_prices where true;
  delete from public.ff_rate_items where true;
  delete from public.ff_rate_lists where true;
  delete from public.ff_history where true;
  delete from public.ff_bills where true;
  delete from public.ff_vendors where true;
  delete from public.ff_sizes where true;
  insert into public.ff_sizes select * from jsonb_populate_recordset(null::public.ff_sizes, p_tables -> 'ff_sizes');
  insert into public.ff_vendors overriding system value select * from jsonb_populate_recordset(null::public.ff_vendors, p_tables -> 'ff_vendors');
  insert into public.ff_bills overriding system value select * from jsonb_populate_recordset(null::public.ff_bills, p_tables -> 'ff_bills');
  insert into public.ff_history overriding system value select * from jsonb_populate_recordset(null::public.ff_history, p_tables -> 'ff_history');
  insert into public.ff_rate_lists select * from jsonb_populate_recordset(null::public.ff_rate_lists, p_tables -> 'ff_rate_lists');
  insert into public.ff_rate_items select * from jsonb_populate_recordset(null::public.ff_rate_items, p_tables -> 'ff_rate_items');
  insert into public.ff_rate_prices select * from jsonb_populate_recordset(null::public.ff_rate_prices, p_tables -> 'ff_rate_prices');
  insert into public.ff_customers select * from jsonb_populate_recordset(null::public.ff_customers, p_tables -> 'ff_customers');
  insert into public.ff_special_rates select * from jsonb_populate_recordset(null::public.ff_special_rates, p_tables -> 'ff_special_rates');
  -- the numbering of new vendors, bills and changes carries on after the highest id, and never goes back
  foreach s in array array['ff_vendors', 'ff_bills', 'ff_history'] loop
    execute format(
      'select setval(pg_get_serial_sequence(%L, ''id''), greatest((select coalesce(max(id), 0) + 1 from public.%I), (select case when is_called then last_value + 1 else last_value end from public.%I)), false)',
      'public.' || s, s, s || '_id_seq');
  end loop;
  return saved;
end;
$$;

create or replace function public.ff_restore_backup(p_id bigint)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare d jsonb;
begin
  if (select public.ff_role()) is distinct from 'owner' then raise exception 'Owner only' using errcode = '42501'; end if;
  select data into d from public.ff_backups where id = p_id;
  if d is null then raise exception 'No such backup' using errcode = 'P0002'; end if;
  return public.ff_restore_tables(d);
end;
$$;

create or replace function public.ff_restore_file(p_tables jsonb)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select public.ff_role()) is distinct from 'owner' then raise exception 'Owner only' using errcode = '42501'; end if;
  return public.ff_restore_tables(p_tables);
end;
$$;

revoke execute on function public.ff_backup_data() from public, anon, authenticated;
revoke execute on function public.ff_prune_backups(bigint) from public, anon, authenticated;
revoke execute on function public.ff_take_backup(text) from public, anon, authenticated;
revoke execute on function public.ff_auto_backup() from public, anon, authenticated;
revoke execute on function public.ff_restore_tables(jsonb) from public, anon, authenticated;
revoke execute on function public.ff_backup_now() from public, anon;
revoke execute on function public.ff_backup_file_saved() from public, anon;
revoke execute on function public.ff_backup_counts() from public, anon;
revoke execute on function public.ff_restore_backup(bigint) from public, anon;
revoke execute on function public.ff_restore_file(jsonb) from public, anon;
grant execute on function public.ff_backup_now() to authenticated;
grant execute on function public.ff_backup_file_saved() to authenticated;
grant execute on function public.ff_backup_counts() to authenticated;
grant execute on function public.ff_restore_backup(bigint) to authenticated;
grant execute on function public.ff_restore_file(jsonb) to authenticated;

-- The nightly copy at 02:00 in India (20:30 UTC). pg_cron comes with Supabase; a plain Postgres without it skips this step.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron with schema pg_catalog;
    perform cron.schedule('ff-nightly-backup', '30 20 * * *', 'select public.ff_auto_backup()');
  else
    raise notice 'pg_cron is not available here: the nightly backup is not scheduled';
  end if;
end $$;

-- Live updates to every phone
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'ff_sizes') then
    alter publication supabase_realtime add table public.ff_sizes;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'ff_history') then
    alter publication supabase_realtime add table public.ff_history;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'ff_vendors') then
    alter publication supabase_realtime add table public.ff_vendors;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'ff_bills') then
    alter publication supabase_realtime add table public.ff_bills;
  end if;
end $$;

-- Every size on the price list, all at 0 stock. Dry wall has a row per finish.
insert into public.ff_sizes
  (id, category, name, finish, box_type, pieces, box_weight_kg, boxes_per_carton, stock_boxes, low_stock_threshold_cartons)
values
  ('cb_3p5_12', 'CHIP BOARD', '3.5*12', '', '', 1500, 0.000, 24, 0, 5),
  ('cb_3p5_16', 'CHIP BOARD', '3.5*16', '', '', 1500, 0.000, 24, 0, 5),
  ('cb_3p5_20', 'CHIP BOARD', '3.5*20', '', '', 1000, 0.000, 24, 0, 5),
  ('cb_3p5_25', 'CHIP BOARD', '3.5*25', '', '', 1000, 0.000, 24, 0, 5),
  ('cb_3p5_30', 'CHIP BOARD', '3.5*30', '', '', 1000, 0.000, 24, 0, 5),
  ('cb_3p5_35', 'CHIP BOARD', '3.5*35', '', '', 1000, 0.000, 24, 0, 5),
  ('cb_3p5_50', 'CHIP BOARD', '3.5*50', '', '', 500, 0.000, 24, 0, 5),
  ('cb_4_16', 'CHIP BOARD', '4*16', '', '', 1000, 0.920, 24, 0, 5),
  ('cb_4_20', 'CHIP BOARD', '4*20', '', '', 1000, 1.180, 24, 0, 5),
  ('cb_4_25', 'CHIP BOARD', '4*25', '', '', 500, 0.755, 24, 0, 5),
  ('cb_4_30', 'CHIP BOARD', '4*30', '', '', 500, 0.865, 24, 0, 5),
  ('cb_4_35', 'CHIP BOARD', '4*35', '', '', 500, 1.000, 24, 0, 5),
  ('cb_4_40', 'CHIP BOARD', '4*40', '', '', 500, 1.120, 24, 0, 5),
  ('cb_4_50', 'CHIP BOARD', '4*50', '', '', 400, 1.100, 24, 0, 5),
  ('cb_4_60', 'CHIP BOARD', '4*60', '', '', 250, 0.813, 24, 0, 5),
  ('cb_4_75', 'CHIP BOARD', '4*75', '', '', 250, 1.000, 24, 0, 5),
  ('cb_5_20', 'CHIP BOARD', '5*20', '', '', 500, 0.850, 24, 0, 5),
  ('cb_5_25', 'CHIP BOARD', '5*25', '', '', 500, 0.900, 24, 0, 5),
  ('cb_5_30', 'CHIP BOARD', '5*30', '', '', 500, 1.150, 24, 0, 5),
  ('cb_5_35', 'CHIP BOARD', '5*35', '', '', 400, 1.200, 24, 0, 5),
  ('cb_5_40', 'CHIP BOARD', '5*40', '', '', 400, 1.140, 24, 0, 5),
  ('cb_5_50', 'CHIP BOARD', '5*50', '', '', 250, 1.063, 24, 0, 5),
  ('cb_5_60', 'CHIP BOARD', '5*60', '', '', 200, 1.000, 24, 0, 5),
  ('cb_5_75', 'CHIP BOARD', '5*75', '', '', 200, 1.190, 24, 0, 5),
  ('cb_5_100', 'CHIP BOARD', '5*100', '', '', 100, 0.790, 24, 0, 5),
  ('cb_5_125', 'CHIP BOARD', '5*125', '', '', 100, 0.980, 24, 0, 5),
  ('dw_6_13_nickel', 'DRY WALL', '6*13', 'Nickel', 'S', 1000, 0.735, 44, 0, 5),
  ('dw_6_13_black', 'DRY WALL', '6*13', 'Black', 'S', 1000, 0.735, 44, 0, 5),
  ('dw_6_13_antique', 'DRY WALL', '6*13', 'Antique', 'S', 1000, 0.735, 44, 0, 5),
  ('dw_6_16_nickel', 'DRY WALL', '6*16', 'Nickel', 'S', 1000, 0.880, 44, 0, 5),
  ('dw_6_16_black', 'DRY WALL', '6*16', 'Black', 'S', 1000, 0.880, 44, 0, 5),
  ('dw_6_16_antique', 'DRY WALL', '6*16', 'Antique', 'S', 1000, 0.880, 44, 0, 5),
  ('dw_6_19_nickel', 'DRY WALL', '6*19', 'Nickel', 'S', 1000, 0.930, 44, 0, 5),
  ('dw_6_19_black', 'DRY WALL', '6*19', 'Black', 'S', 1000, 0.930, 44, 0, 5),
  ('dw_6_19_antique', 'DRY WALL', '6*19', 'Antique', 'S', 1000, 0.930, 44, 0, 5),
  ('dw_6_25_nickel', 'DRY WALL', '6*25', 'Nickel', 'B', 1000, 1.200, 34, 0, 5),
  ('dw_6_25_black', 'DRY WALL', '6*25', 'Black', 'B', 1000, 1.200, 34, 0, 5),
  ('dw_6_25_antique', 'DRY WALL', '6*25', 'Antique', 'B', 1000, 1.200, 34, 0, 5),
  ('dw_6_32_nickel', 'DRY WALL', '6*32', 'Nickel', 'S', 500, 0.740, 44, 0, 5),
  ('dw_6_32_black', 'DRY WALL', '6*32', 'Black', 'S', 500, 0.740, 44, 0, 5),
  ('dw_6_32_antique', 'DRY WALL', '6*32', 'Antique', 'S', 500, 0.740, 44, 0, 5),
  ('dw_6_38_nickel', 'DRY WALL', '6*38', 'Nickel', 'B', 500, 0.900, 34, 0, 5),
  ('dw_6_38_black', 'DRY WALL', '6*38', 'Black', 'B', 500, 0.900, 34, 0, 5),
  ('dw_6_38_antique', 'DRY WALL', '6*38', 'Antique', 'B', 500, 0.900, 34, 0, 5),
  ('dw_6_50_nickel', 'DRY WALL', '6*50', 'Nickel', 'B', 400, 0.900, 34, 0, 5),
  ('dw_6_50_black', 'DRY WALL', '6*50', 'Black', 'B', 400, 0.900, 34, 0, 5),
  ('dw_6_50_antique', 'DRY WALL', '6*50', 'Antique', 'B', 400, 0.900, 34, 0, 5),
  ('dw_6_60_nickel', 'DRY WALL', '6*60', 'Nickel', 'B', 250, 0.675, 34, 0, 5),
  ('dw_6_60_black', 'DRY WALL', '6*60', 'Black', 'B', 250, 0.675, 34, 0, 5),
  ('dw_6_60_antique', 'DRY WALL', '6*60', 'Antique', 'B', 250, 0.675, 34, 0, 5),
  ('dw_6_75_nickel', 'DRY WALL', '6*75', 'Nickel', 'B', 250, 0.875, 34, 0, 5),
  ('dw_6_75_black', 'DRY WALL', '6*75', 'Black', 'B', 250, 0.875, 34, 0, 5),
  ('dw_6_75_antique', 'DRY WALL', '6*75', 'Antique', 'B', 250, 0.875, 34, 0, 5),
  ('dw_8_13', 'DRY WALL', '8*13', '', 'S', 1000, 0.900, 44, 0, 5),
  ('dw_8_16', 'DRY WALL', '8*16', '', 'S', 1000, 0.990, 44, 0, 5),
  ('dw_8_19_nickel', 'DRY WALL', '8*19', 'Nickel', 'S', 500, 0.600, 44, 0, 5),
  ('dw_8_19_black', 'DRY WALL', '8*19', 'Black', 'S', 500, 0.600, 44, 0, 5),
  ('dw_8_19_antique', 'DRY WALL', '8*19', 'Antique', 'S', 500, 0.600, 44, 0, 5),
  ('dw_8_25_nickel', 'DRY WALL', '8*25', 'Nickel', 'S', 500, 0.750, 44, 0, 5),
  ('dw_8_25_black', 'DRY WALL', '8*25', 'Black', 'S', 500, 0.750, 44, 0, 5),
  ('dw_8_25_antique', 'DRY WALL', '8*25', 'Antique', 'S', 500, 0.750, 44, 0, 5),
  ('dw_8_32_nickel', 'DRY WALL', '8*32', 'Nickel', 'S', 500, 0.950, 44, 0, 5),
  ('dw_8_32_black', 'DRY WALL', '8*32', 'Black', 'S', 500, 0.950, 44, 0, 5),
  ('dw_8_32_antique', 'DRY WALL', '8*32', 'Antique', 'S', 500, 0.950, 44, 0, 5),
  ('dw_8_38_nickel', 'DRY WALL', '8*38', 'Nickel', 'B', 500, 1.125, 34, 0, 5),
  ('dw_8_38_black', 'DRY WALL', '8*38', 'Black', 'B', 500, 1.125, 34, 0, 5),
  ('dw_8_38_antique', 'DRY WALL', '8*38', 'Antique', 'B', 500, 1.125, 34, 0, 5),
  ('dw_8_50_nickel', 'DRY WALL', '8*50', 'Nickel', 'B', 250, 0.775, 34, 0, 5),
  ('dw_8_50_black', 'DRY WALL', '8*50', 'Black', 'B', 250, 0.775, 34, 0, 5),
  ('dw_8_50_antique', 'DRY WALL', '8*50', 'Antique', 'B', 250, 0.775, 34, 0, 5),
  ('dw_8_60_nickel', 'DRY WALL', '8*60', 'Nickel', 'B', 200, 0.764, 34, 0, 5),
  ('dw_8_60_black', 'DRY WALL', '8*60', 'Black', 'B', 200, 0.764, 34, 0, 5),
  ('dw_8_60_antique', 'DRY WALL', '8*60', 'Antique', 'B', 200, 0.764, 34, 0, 5),
  ('dw_8_75_nickel', 'DRY WALL', '8*75', 'Nickel', 'B', 200, 0.930, 34, 0, 5),
  ('dw_8_75_black', 'DRY WALL', '8*75', 'Black', 'B', 200, 0.930, 34, 0, 5),
  ('dw_8_75_antique', 'DRY WALL', '8*75', 'Antique', 'B', 200, 0.930, 34, 0, 5),
  ('scsk_6x13', 'SDS CSK', '6x13', '', '', 1000, 0.760, 24, 0, 5),
  ('scsk_6x19', 'SDS CSK', '6x19', '', '', 1000, 0.980, 24, 0, 5),
  ('scsk_6x25', 'SDS CSK', '6x25', '', '', 900, 1.152, 24, 0, 5),
  ('scsk_6x32', 'SDS CSK', '6x32', '', '', 500, 0.820, 24, 0, 5),
  ('scsk_6x38', 'SDS CSK', '6x38', '', '', 400, 0.712, 24, 0, 5),
  ('scsk_6x50', 'SDS CSK', '6x50', '', '', 250, 0.595, 24, 0, 5),
  ('scsk_7x13', 'SDS CSK', '7x13', '', '', 1000, 0.720, 24, 0, 5),
  ('scsk_7x16', 'SDS CSK', '7x16', '', '', 1000, 0.870, 24, 0, 5),
  ('scsk_7x19', 'SDS CSK', '7x19', '', '', 1000, 1.050, 24, 0, 5),
  ('scsk_7x25', 'SDS CSK', '7x25', '', '', 500, 0.700, 24, 0, 5),
  ('scsk_7x32', 'SDS CSK', '7x32', '', '', 500, 0.860, 24, 0, 5),
  ('scsk_7x38', 'SDS CSK', '7x38', '', '', 400, 0.840, 24, 0, 5),
  ('scsk_7x50', 'SDS CSK', '7x50', '', '', 250, 0.655, 24, 0, 5),
  ('scsk_8x13', 'SDS CSK', '8x13', '', '', 1000, 0.980, 24, 0, 5),
  ('scsk_8x16', 'SDS CSK', '8x16', '', '', 800, 0.912, 24, 0, 5),
  ('scsk_8x19', 'SDS CSK', '8x19', '', '', 800, 1.072, 24, 0, 5),
  ('scsk_8x25', 'SDS CSK', '8x25', '', '', 500, 0.880, 24, 0, 5),
  ('scsk_8x32', 'SDS CSK', '8x32', '', '', 500, 1.040, 24, 0, 5),
  ('scsk_8x38', 'SDS CSK', '8x38', '', '', 400, 1.024, 24, 0, 5),
  ('scsk_8x50', 'SDS CSK', '8x50', '', '', 250, 0.815, 24, 0, 5),
  ('scsk_8x60', 'SDS CSK', '8x60', '', '', 200, 0.784, 24, 0, 5),
  ('scsk_8x75', 'SDS CSK', '8x75', '', '', 200, 0.976, 24, 0, 5),
  ('scsk_10x50', 'SDS CSK', '10x50', '', '', 200, 0.844, 24, 0, 5),
  ('scsk_10x60', 'SDS CSK', '10x60', '', '', 200, 0.986, 24, 0, 5),
  ('scsk_10x75', 'SDS CSK', '10x75', '', '', 150, 0.930, 24, 0, 5),
  ('scsk_10x100', 'SDS CSK', '10x100', '', '', 100, 0.820, 24, 0, 5),
  ('str_8x13', 'SDS TRUSH', '8x13', '', '', 800, 1.032, 24, 0, 5),
  ('str_8x19', 'SDS TRUSH', '8x19', '', '', 500, 0.860, 24, 0, 5),
  ('str_8x25', 'SDS TRUSH', '8x25', '', '', 500, 1.040, 24, 0, 5),
  ('str_8x32', 'SDS TRUSH', '8x32', '', '', 400, 0.992, 24, 0, 5),
  ('str_8x38', 'SDS TRUSH', '8x38', '', '', 300, 0.861, 24, 0, 5),
  ('str_8x50', 'SDS TRUSH', '8x50', '', '', 200, 0.728, 24, 0, 5),
  ('span_6x13', 'SDS PAN PHILIPS', '6x13', '', '', 1000, 0.900, 24, 0, 5),
  ('span_8x13', 'SDS PAN PHILIPS', '8x13', '', '', 800, 0.912, 24, 0, 5),
  ('span_8x19', 'SDS PAN PHILIPS', '8x19', '', '', 700, 1.204, 24, 0, 5),
  ('shex_10x20', 'SDS HEX', '10x20', '', '', 250, 0.820, 24, 0, 5),
  ('shex_10x25', 'SDS HEX', '10x25', '', '', 200, 0.720, 24, 0, 5),
  ('shex_12x25', 'SDS HEX', '12x25', '', '', 200, 0.900, 24, 0, 5),
  ('shex_12x35', 'SDS HEX', '12x35', '', '', 150, 0.855, 24, 0, 5),
  ('shex_12x45', 'SDS HEX', '12x45', '', '', 130, 0.880, 24, 0, 5),
  ('shex_12x55', 'SDS HEX', '12x55', '', '', 100, 0.720, 24, 0, 5),
  ('shex_12x65', 'SDS HEX', '12x65', '', '', 70, 0.596, 24, 0, 5),
  ('shex_12x75', 'SDS HEX', '12x75', '', '', 70, 0.645, 24, 0, 5),
  ('shex_12x100', 'SDS HEX', '12x100', '', '', 50, 0.770, 24, 0, 5)
on conflict (id) do nothing;
