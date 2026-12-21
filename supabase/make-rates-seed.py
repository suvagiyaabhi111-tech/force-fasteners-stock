#!/usr/bin/env python3
"""Writes supabase/rates-seed.sql from the Rate Book app's seed file (tool/seed/prices.json in force-fastener-app).

    python3 supabase/make-rates-seed.py /path/to/force-fastener-app/tool/seed/prices.json

Every insert says "on conflict do nothing", so running the result again never changes a price you edited.
"""
import json, re, sys, pathlib

src = pathlib.Path(sys.argv[1])
out = pathlib.Path(__file__).with_name('rates-seed.sql')
j = json.loads(src.read_text(encoding='utf-8'))
cats = {c['id']: c for c in j['cats']}
cat_order = [c['id'] for c in j['cats']]
lists = [('regular', 'Regular'), ('bill', 'Bill')]
q = lambda s: "'" + str(s).replace("'", "''") + "'"
num = lambda v: 'null' if v is None else repr(v) if isinstance(v, float) else str(v)

def parts(size):  # 6x25 -> (6, 25), the way the Rate Book sorts: by gauge, then length
    m = re.findall(r'\d+(?:\.\d+)?', size)
    return (float(m[0]) if m else 0, float(m[1]) if len(m) > 1 else 0, size)

prods = sorted(j['products'], key=lambda p: (cat_order.index(p['cat']), parts(p['size'])))
items, prices = [], []
for n, p in enumerate(prods):
    cat = cats[p['cat']]
    for k, v in enumerate(cat['variants']):
        item = f"{p['id']}|{v['id']}"  # same key the Rate Book backup uses for special rates
        items.append(f"({q(item)}, {q(cat['name'])}, {q(v['name'])}, {q(p['size'])}, {num(p.get('pcs'))}, {num(p.get('kg'))}, {n * 10 + k})")
        for lid, _ in lists:
            price = p['price'].get(lid, {}).get(v['id'])
            if price is not None:
                prices.append(f"({q(item)}, {q(lid)}, {num(price)})")

sql = [
    "-- Rates: the Rate Book app's products and list prices (" + j['date'] + "). Run after setup.sql. Safe to run again:",
    "-- nothing here overwrites a price or a list you changed. Made by make-rates-seed.py.",
    "insert into public.ff_rate_lists (id, name, price_date, sort) values",
    ",\n".join(f"  ({q(l)}, {q(n)}, {q(j['date'])}, {i})" for i, (l, n) in enumerate(lists, 1)),
    "on conflict (id) do nothing;",
    "",
    "insert into public.ff_rate_items (id, cat, variant, size, pieces, box_weight_kg, sort) values",
    ",\n".join('  ' + i for i in items),
    "on conflict (id) do nothing;",
    "",
    "insert into public.ff_rate_prices (item_id, list_id, price) values",
    ",\n".join('  ' + p for p in prices),
    "on conflict (item_id, list_id) do nothing;",
    "",
]
out.write_text("\n".join(sql), encoding='utf-8')
print(f"{len(items)} items, {len(prices)} prices -> {out}")
