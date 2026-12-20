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

-- Signed-in users may use the tables; the policies below then limit this to the shared factory login.
grant select, insert, update, delete on public.ff_sizes to authenticated;
grant select, insert on public.ff_history to authenticated;
grant select, insert, update, delete on public.ff_vendors to authenticated;

-- Only the shared factory login can read or change anything.
alter table public.ff_sizes enable row level security;
alter table public.ff_history enable row level security;
alter table public.ff_vendors enable row level security;

drop policy if exists ff_sizes_factory on public.ff_sizes;
create policy ff_sizes_factory on public.ff_sizes for all to authenticated
  using (((select auth.jwt()) ->> 'email') = 'factory@forcefasteners.app')
  with check (((select auth.jwt()) ->> 'email') = 'factory@forcefasteners.app');

drop policy if exists ff_vendors_factory on public.ff_vendors;
create policy ff_vendors_factory on public.ff_vendors for all to authenticated
  using (((select auth.jwt()) ->> 'email') = 'factory@forcefasteners.app')
  with check (((select auth.jwt()) ->> 'email') = 'factory@forcefasteners.app');

drop policy if exists ff_history_read on public.ff_history;
create policy ff_history_read on public.ff_history for select to authenticated
  using (((select auth.jwt()) ->> 'email') = 'factory@forcefasteners.app');

drop policy if exists ff_history_add on public.ff_history;
create policy ff_history_add on public.ff_history for insert to authenticated
  with check (((select auth.jwt()) ->> 'email') = 'factory@forcefasteners.app');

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
