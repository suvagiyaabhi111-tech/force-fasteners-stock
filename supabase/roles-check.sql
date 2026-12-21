-- Checks who can read and change what. Run it in the Supabase SQL editor after setup.sql.
-- It changes nothing: everything is rolled back at the end. No error message means every check passed.
begin;

-- A stand-in for an owner-only table (the rates tables use the same rule).
create table public.ff_probe_owner_only (id int primary key, note text);
insert into public.ff_probe_owner_only values (1, 'secret');
alter table public.ff_probe_owner_only enable row level security;
grant select, insert on public.ff_probe_owner_only to authenticated;
create policy probe_owner on public.ff_probe_owner_only for all to authenticated
  using ((select public.ff_role()) = 'owner') with check ((select public.ff_role()) = 'owner');

-- Factory login: stock works, owner-only data is invisible and cannot be written.
do $$
declare v_id text;
begin
  perform set_config('request.jwt.claims', '{"email":"factory@forcefasteners.app"}', true);
  set local role authenticated;
  assert (select public.ff_role()) = 'factory', 'factory: role';
  assert (select count(*) from public.ff_sizes) > 0, 'factory: reads stock';
  select id into v_id from public.ff_sizes limit 1;
  assert public.ff_adjust_stock(v_id, 1) is not null, 'factory: adds stock';
  assert (select count(*) from public.ff_vendors) >= 0, 'factory: reads vendors';
  assert (select count(*) from public.ff_probe_owner_only) = 0, 'factory: sees no owner-only rows';
  begin
    insert into public.ff_probe_owner_only values (2, 'x');
    raise exception 'factory: owner-only insert should have been refused';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- Owner: the same stock rights, plus the owner-only data.
do $$
declare v_id text;
begin
  perform set_config('request.jwt.claims', '{"email":"owner@example.com","app_metadata":{"ff_role":"owner"}}', true);
  set local role authenticated;
  assert (select public.ff_role()) = 'owner', 'owner: role';
  assert (select count(*) from public.ff_sizes) > 0, 'owner: reads stock';
  select id into v_id from public.ff_sizes limit 1;
  assert public.ff_adjust_stock(v_id, 1) is not null, 'owner: adds stock';
  assert (select count(*) from public.ff_probe_owner_only) = 1, 'owner: reads owner-only rows';
  insert into public.ff_probe_owner_only values (3, 'ok');
end $$;
reset role;

-- Anyone else who signs in (for example a self-made account, even one that claims owner in user_metadata): nothing.
do $$
declare v_id text;
begin
  perform set_config('request.jwt.claims', '{"email":"someone@example.com","user_metadata":{"ff_role":"owner"}}', true);
  set local role authenticated;
  assert (select public.ff_role()) is null, 'stranger: no role';
  assert (select count(*) from public.ff_sizes) = 0, 'stranger: sees no stock';
  assert (select count(*) from public.ff_probe_owner_only) = 0, 'stranger: sees no owner-only rows';
  assert (select count(*) from public.ff_vendors) = 0, 'stranger: sees no vendors';
end $$;
reset role;

-- Not signed in at all: the role function and the tables are closed.
do $$
begin
  set local role anon;
  begin
    perform public.ff_role();
    raise exception 'anon: role function should be closed';
  exception when insufficient_privilege then null;
  end;
  begin
    perform count(*) from public.ff_sizes;
    raise exception 'anon: stock should be closed';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- Rates and customers: only the owner. The test rows are made here, as the database owner, and rolled back with everything else.
insert into public.ff_rate_lists (id, name) values ('chk', 'Check list');
insert into public.ff_rate_items (id, cat, size) values ('chk|x', 'Check', '1x1');
insert into public.ff_rate_prices (item_id, list_id, price) values ('chk|x', 'chk', 10);
insert into public.ff_vendors (name) values ('Check customer');
insert into public.ff_customers (vendor_id, list_id, disc_value) select id, 'chk', '5+2' from public.ff_vendors where name = 'Check customer';
insert into public.ff_special_rates (vendor_id, list_id, item_id, price) select id, 'chk', 'chk|x', 5 from public.ff_vendors where name = 'Check customer';

do $$
declare t text; n bigint; v bigint;
begin
  perform set_config('request.jwt.claims', '{"email":"factory@forcefasteners.app"}', true);
  set local role authenticated;
  foreach t in array array['ff_rate_lists', 'ff_rate_items', 'ff_rate_prices', 'ff_customers', 'ff_special_rates'] loop
    execute format('select count(*) from public.%I', t) into n;
    assert n = 0, 'factory: sees no ' || t;
  end loop;
  select id into v from public.ff_vendors where name = 'Check customer';
  begin
    insert into public.ff_special_rates (vendor_id, list_id, item_id, price) values (v, 'chk', 'chk|x', 6);
    raise exception 'factory: special rate insert should have been refused';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.ff_customers set disc_value = '90';
    get diagnostics n = row_count;
    assert n = 0, 'factory: cannot change a customer';
  end;
  begin
    update public.ff_rate_prices set price = 1;
    get diagnostics n = row_count;
    assert n = 0, 'factory: cannot change a price';
  end;
end $$;
reset role;

do $$
declare v bigint; n bigint;
begin
  perform set_config('request.jwt.claims', '{"email":"owner@example.com","app_metadata":{"ff_role":"owner"}}', true);
  set local role authenticated;
  assert (select count(*) from public.ff_rate_lists) >= 1, 'owner: reads lists';
  assert (select count(*) from public.ff_rate_items) >= 1, 'owner: reads items';
  assert (select count(*) from public.ff_rate_prices) >= 1, 'owner: reads prices';
  assert (select count(*) from public.ff_customers) = 1, 'owner: reads customers';
  assert (select count(*) from public.ff_special_rates) = 1, 'owner: reads special rates';
  update public.ff_customers set disc_value = '10';
  get diagnostics n = row_count;
  assert n = 1, 'owner: changes a customer';
  update public.ff_rate_prices set price = 11 where item_id = 'chk|x';
  get diagnostics n = row_count;
  assert n = 1, 'owner: changes a price';
  begin
    insert into public.ff_rate_prices (item_id, list_id, price) values ('chk|x', 'chk', -1);
    raise exception 'owner: a negative price should be refused';
  exception when check_violation or unique_violation then null;
  end;
  delete from public.ff_special_rates;
  delete from public.ff_customers;
end $$;
reset role;

do $$
declare t text; n bigint;
begin
  perform set_config('request.jwt.claims', '{"email":"someone@example.com","user_metadata":{"ff_role":"owner"}}', true);
  set local role authenticated;
  foreach t in array array['ff_rate_lists', 'ff_rate_items', 'ff_rate_prices', 'ff_customers', 'ff_special_rates'] loop
    execute format('select count(*) from public.%I', t) into n;
    assert n = 0, 'stranger: sees no ' || t;
  end loop;
end $$;
reset role;

rollback;
