-- Checks the backup and restore rules. Run it in the Supabase SQL editor after setup.sql.
-- It changes nothing: everything is rolled back at the end (including the check rows). No error message means every check passed.
begin;

-- What is in the database already (it may be a live one): the checks below only count what they add themselves.
do $$
begin
  perform set_config('ff.base_cust', (select count(*) from public.ff_customers)::text, true);
  perform set_config('ff.base_sp', (select count(*) from public.ff_special_rates)::text, true);
  perform set_config('ff.base_join', (select count(*) from public.ff_history h join public.ff_vendors v on v.id = h.vendor_id join public.ff_bills b on b.id = h.bill_id)::text, true);
  perform set_config('ff.base_backups', (select count(*) from public.ff_backups)::text, true);
end $$;

-- Made-up rows in every table, as the database owner.
insert into public.ff_vendors (name, phone, city) values ('Check Traders', '100', 'Rajkot'), ('Check Hardware', '', '');
insert into public.ff_bills (bill_key, direction, invoice_no, vendor_id)
  select 'sale|check|1|2026-12-01', 'sale', '1', id from public.ff_vendors where name = 'Check Traders';
insert into public.ff_history (type, size_id, name, boxes, vendor_id, vendor_name, bill_id)
  select 'deduct', 'cb_3p5_12', '3.5*12', 2, v.id, v.name, b.id from public.ff_vendors v, public.ff_bills b where v.name = 'Check Traders';
insert into public.ff_rate_lists (id, name) values ('chk', 'Check list');
insert into public.ff_rate_items (id, cat, size) values ('chk|x', 'Check', '1x1'), ('chk|y', 'Check', '2x2');
insert into public.ff_rate_prices (item_id, list_id, price) values ('chk|x', 'chk', 10), ('chk|y', 'chk', 20);
insert into public.ff_customers (vendor_id, list_id, disc_type, disc_value)
  select id, 'chk', 'pct', '5+2' from public.ff_vendors where name = 'Check Traders';
insert into public.ff_special_rates (vendor_id, list_id, item_id, price)
  select id, 'chk', 'chk|x', 9 from public.ff_vendors where name = 'Check Traders';
update public.ff_sizes set stock_boxes = 7 where id = 'cb_3p5_12';

-- Only an owner may make, read or restore copies. The factory login, a stranger and a signed-out visitor get nothing.
do $$
declare who text;
begin
  foreach who in array array['{"email":"factory@forcefasteners.app"}', '{"email":"someone@example.com","user_metadata":{"ff_role":"owner"}}'] loop
    perform set_config('request.jwt.claims', who, true);
    set local role authenticated;
    begin perform public.ff_backup_now(); raise exception 'should be refused: backup now'; exception when insufficient_privilege then null; end;
    begin perform public.ff_backup_counts(); raise exception 'should be refused: counts'; exception when insufficient_privilege then null; end;
    begin perform public.ff_backup_file_saved(); raise exception 'should be refused: file saved'; exception when insufficient_privilege then null; end;
    begin perform public.ff_restore_backup(1); raise exception 'should be refused: restore'; exception when insufficient_privilege then null; end;
    begin perform public.ff_restore_file('{}'::jsonb); raise exception 'should be refused: restore file'; exception when insufficient_privilege then null; end;
    begin perform public.ff_take_backup('manual'); raise exception 'should be closed: take backup'; exception when insufficient_privilege then null; end;
    begin perform public.ff_auto_backup(); raise exception 'should be closed: auto backup'; exception when insufficient_privilege then null; end;
    begin perform public.ff_backup_data(); raise exception 'should be closed: backup data'; exception when insufficient_privilege then null; end;
    assert (select count(*) from public.ff_backups) = 0, 'not an owner: sees no copies';
    assert (select count(*) from public.ff_backup_info) = 0, 'not an owner: sees no backup info';
    begin delete from public.ff_backups where true; raise exception 'should be refused: delete copies'; exception when insufficient_privilege then null; end;
    reset role;
  end loop;
  set local role anon;
  begin perform public.ff_backup_now(); raise exception 'anon: backup now should be closed'; exception when insufficient_privilege then null; end;
  begin perform count(*) from public.ff_backups; raise exception 'anon: copies should be closed'; exception when insufficient_privilege then null; end;
  reset role;
end $$;

-- Owner: a copy holds every table, a second one with no change is the same copy, a change makes a new one.
do $$
declare a bigint; b bigint; c bigint; d jsonb; k text;
begin
  perform set_config('request.jwt.claims', '{"email":"owner@example.com","app_metadata":{"ff_role":"owner"}}', true);
  set local role authenticated;
  a := public.ff_backup_now();
  assert a is not null, 'owner: backup now';
  select data into d from public.ff_backups where id = a;
  foreach k in array array['ff_sizes', 'ff_vendors', 'ff_bills', 'ff_history', 'ff_rate_lists', 'ff_rate_items', 'ff_rate_prices', 'ff_customers', 'ff_special_rates'] loop
    assert jsonb_typeof(d -> k) = 'array', 'copy has ' || k;
  end loop;
  assert jsonb_array_length(d -> 'ff_sizes') = (select count(*) from public.ff_sizes)
     and jsonb_array_length(d -> 'ff_vendors') = (select count(*) from public.ff_vendors)
     and jsonb_array_length(d -> 'ff_rate_prices') = (select count(*) from public.ff_rate_prices), 'copy holds the rows';
  assert (select counts from public.ff_backups where id = a) = public.ff_backup_counts(), 'counts match the live tables';
  b := public.ff_backup_now();
  assert b = a, 'no change: same copy';
  assert (select count(*) from public.ff_backups) = current_setting('ff.base_backups')::int + 1, 'no change: no second copy';
  update public.ff_sizes set stock_boxes = 8 where id = 'cb_3p5_12';
  c := public.ff_backup_now();
  assert c <> a, 'a change makes a new copy';
  assert (select data -> 'ff_sizes' -> 0 ->> 'id' from public.ff_backups where id = c) is not null, 'new copy has data';
  perform public.ff_backup_file_saved();
  assert (select last_file_at from public.ff_backup_info) is not null, 'file saved is noted';
  assert (select last_ok_at from public.ff_backup_info) is not null, 'last ok is noted';
  perform set_config('ff.a', a::text, true);
  perform set_config('ff.c', c::text, true);
end $$;
reset role;

-- Restore from a copy: everything goes back, numbering carries on, and a copy of the state before is kept.
do $$
declare a bigint := current_setting('ff.a')::bigint; c bigint := current_setting('ff.c')::bigint; saved bigint; before_hash text; nv bigint; nh bigint;
begin
  assert (select stock_boxes from public.ff_sizes where id = 'cb_3p5_12') = 8, 'start: stock is 8';
  -- mess everything up as the app could
  update public.ff_sizes set stock_boxes = 99 where id = 'cb_3p5_12';
  delete from public.ff_special_rates where true;
  delete from public.ff_customers where true;
  delete from public.ff_rate_prices where true;
  insert into public.ff_vendors (name) values ('Added later');
  insert into public.ff_history (type, size_id, name, boxes) values ('add', 'cb_3p5_12', '3.5*12', 1);
  before_hash := md5(public.ff_backup_data()::text);

  perform set_config('request.jwt.claims', '{"email":"owner@example.com","app_metadata":{"ff_role":"owner"}}', true);
  set local role authenticated;
  saved := public.ff_restore_backup(a);
  reset role;
  assert md5(public.ff_backup_data()::text) = (select hash from public.ff_backups where id = a), 'restore: tables equal the copy';
  assert (select stock_boxes from public.ff_sizes where id = 'cb_3p5_12') = 7, 'restore: stock is back to 7';
  assert (select count(*) from public.ff_vendors where name = 'Added later') = 0, 'restore: later vendor gone';
  assert (select count(*) from public.ff_special_rates) = current_setting('ff.base_sp')::int + 1 and (select count(*) from public.ff_customers) = current_setting('ff.base_cust')::int + 1, 'restore: customers and special rates back';
  assert (select kind from public.ff_backups where id = saved) = 'before-restore', 'restore: a before-restore copy exists';
  assert (select hash from public.ff_backups where id = saved) = before_hash, 'restore: that copy is the state before';
  -- new rows are numbered after the highest id, and the restored links still work
  insert into public.ff_vendors (name) values ('After restore') returning id into nv;
  assert nv > (select max(id) from public.ff_vendors where name <> 'After restore'), 'restore: vendor numbering carries on';
  insert into public.ff_history (type, size_id, name, boxes) values ('add', 'cb_3p5_12', '3.5*12', 1) returning id into nh;
  assert nh > (select max(id) from public.ff_history where id <> nh), 'restore: history numbering carries on';
  assert (select count(*) from public.ff_history h join public.ff_vendors v on v.id = h.vendor_id join public.ff_bills b on b.id = h.bill_id) = current_setting('ff.base_join')::int + 1, 'restore: history keeps its vendor and bill';
  delete from public.ff_vendors where name = 'After restore';
  delete from public.ff_history where id = nh;

  -- go back again, to the state before the restore, from the before-restore copy
  perform set_config('request.jwt.claims', '{"email":"owner@example.com","app_metadata":{"ff_role":"owner"}}', true);
  set local role authenticated;
  perform public.ff_restore_backup(saved);
  reset role;
  assert md5(public.ff_backup_data()::text) = before_hash, 'undo restore: state before is back';
  assert (select stock_boxes from public.ff_sizes where id = 'cb_3p5_12') = 99, 'undo restore: stock 99 again';
  assert c is not null;
end $$;

-- Restore from a saved file (the json the app downloads), and refuse files that are not backups or that break a rule.
do $$
declare tabs jsonb; before_hash text; n int; bad jsonb;
begin
  tabs := public.ff_backup_data();
  update public.ff_sizes set stock_boxes = 3 where id = 'cb_3p5_12';
  perform set_config('request.jwt.claims', '{"email":"owner@example.com","app_metadata":{"ff_role":"owner"}}', true);
  set local role authenticated;
  perform public.ff_restore_file(tabs);
  reset role;
  assert (select stock_boxes from public.ff_sizes where id = 'cb_3p5_12') = 99, 'file: stock back to 99';
  assert md5(public.ff_backup_data()::text) = md5(tabs::text), 'file: tables equal the file';

  before_hash := md5(public.ff_backup_data()::text);
  select count(*) into n from public.ff_backups;
  set local role authenticated;
  begin perform public.ff_restore_file('[]'::jsonb); raise exception 'a list is not a backup'; exception when sqlstate '22023' then null; end;
  begin perform public.ff_restore_file(tabs - 'ff_sizes'); raise exception 'a missing table is refused'; exception when sqlstate '22023' then null; end;
  begin perform public.ff_restore_file(null); raise exception 'nothing is not a backup'; exception when sqlstate '22023' then null; end;
  -- a row that breaks a rule (stock below 0) stops the whole restore: nothing changes, no extra copy is left behind
  bad := jsonb_set(tabs, '{ff_sizes,0,stock_boxes}', '-5');
  begin perform public.ff_restore_file(bad); raise exception 'a rule-breaking file is refused'; exception when check_violation then null; end;
  -- a history row that points at a vendor that is not in the file
  bad := jsonb_set(tabs, '{ff_vendors}', '[]');
  begin perform public.ff_restore_file(bad); raise exception 'a broken link is refused'; exception when foreign_key_violation then null; end;
  reset role;
  assert md5(public.ff_backup_data()::text) = before_hash, 'bad files: nothing changed';
  assert (select count(*) from public.ff_backups) = n, 'bad files: no extra copy';
end $$;

-- Old copies are thinned out: 30 days for automatic and manual copies (the first copy of a month stays), 90 days for before-restore, newest always.
do $$
declare old_first bigint; old_second bigint; old_restore bigint; very_old bigint; newest bigint; n int;
begin
  delete from public.ff_backups where true;
  insert into public.ff_backups (taken_at, kind, counts, size_bytes, hash, data) values (now() - interval '100 days', 'auto', '{}', 10, 'h1', '{}') returning id into old_first;
  insert into public.ff_backups (taken_at, kind, counts, size_bytes, hash, data) values (now() - interval '99 days', 'auto', '{}', 10, 'h2', '{}') returning id into old_second;
  insert into public.ff_backups (taken_at, kind, counts, size_bytes, hash, data) values (now() - interval '100 days', 'before-restore', '{}', 10, 'h3', '{}') returning id into old_restore;
  insert into public.ff_backups (taken_at, kind, counts, size_bytes, hash, data) values (now() - interval '500 days', 'auto', '{}', 10, 'h4', '{}') returning id into very_old;
  insert into public.ff_backups (taken_at, kind, counts, size_bytes, hash, data) values (now() - interval '2 days', 'auto', '{}', 10, 'h5', '{}') returning id into newest;
  -- make the two old ones the same month: the earlier one stays, the later one goes
  update public.ff_backups set taken_at = date_trunc('month', now() - interval '100 days') + interval '3 days' where id = old_first;
  update public.ff_backups set taken_at = date_trunc('month', now() - interval '100 days') + interval '4 days' where id = old_second;
  perform public.ff_prune_backups();
  assert exists (select 1 from public.ff_backups where id = old_first), 'prune: first of the month stays';
  assert not exists (select 1 from public.ff_backups where id = old_second), 'prune: later one of that month goes';
  assert not exists (select 1 from public.ff_backups where id = old_restore), 'prune: before-restore after 90 days goes';
  assert not exists (select 1 from public.ff_backups where id = very_old), 'prune: older than 13 months goes';
  assert exists (select 1 from public.ff_backups where id = newest), 'prune: recent stays';
  -- size cap: only what fits stays, newest first, and the newest always stays
  update public.ff_backups set taken_at = now() - interval '2 days' where id = newest;
  perform public.ff_prune_backups(5);
  assert (select count(*) from public.ff_backups) = 1 and exists (select 1 from public.ff_backups where id = newest), 'prune: size cap keeps only the newest';
end $$;

-- The nightly job: it works, notes a failure instead of raising it, and clears the note when it works again.
do $$
begin
  delete from public.ff_backups where true;
  update public.ff_backup_info set last_ok_at = null, last_error = null, last_error_at = null;
  perform public.ff_auto_backup();
  assert (select kind from public.ff_backups) = 'auto', 'nightly: made an auto copy';
  assert (select last_ok_at from public.ff_backup_info) is not null and (select last_error from public.ff_backup_info) is null, 'nightly: ok noted';
  perform public.ff_auto_backup();
  assert (select count(*) from public.ff_backups) = 1, 'nightly: nothing changed, no second copy';
  update public.ff_sizes set stock_boxes = 11 where id = 'cb_3p5_12';
  alter table public.ff_backups add constraint ff_probe_closed check (false) not valid;
  perform public.ff_auto_backup(); -- must not raise
  assert (select last_error from public.ff_backup_info) is not null, 'nightly: failure is written down';
  assert (select count(*) from public.ff_backups) = 1, 'nightly: failed copy left nothing behind';
  alter table public.ff_backups drop constraint ff_probe_closed;
  perform public.ff_auto_backup();
  assert (select last_error from public.ff_backup_info) is null and (select count(*) from public.ff_backups) = 2, 'nightly: works again';
end $$;

rollback;
