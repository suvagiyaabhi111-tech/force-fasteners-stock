# Force Fasteners stock book

A stock book for the factory. Pick a screw size, enter a weight in KG (or a number of boxes or
cartons), see the boxes and cartons it makes, then add it to the stock or deduct it. It works in
Gujarati and English, on any phone or laptop, and every device shows the same stock within a second or two.

It is a website you install from the browser, so there is no app store and no APK. On a phone it sits on
the home screen like a normal app, and on a laptop it opens in its own window.

Every size on the price list is in it, all starting at 0 stock (see Sizes below).

## Phone version and laptop version

One address, two versions. The app picks one from the screen width, and you can switch at any time.

Both versions have the same tabs: Stock, Bills, Customers, Prices, Estimate and More. On the laptop they are in a menu on
the left, on the phone at the bottom. Prices and Estimate show only for an owner. Customers shows for everyone on the laptop, and only
for an owner on the phone.

- Stock shows the totals (cartons, boxes, KG), a photo tile for each category and every size. Tap a tile to see one category, tap it again to see all. Search by size, or press Low stock for the sizes that are running low. On the laptop the sizes are a table (click a column heading to sort), with low stock and the latest changes beside it.
- Tap a size to open it. Enter KG, boxes or cartons, then press Deduct or Add. Each button says what the stock will be afterwards. Edit in the corner changes the box weight, boxes per carton, alert limit and starting stock. On the laptop a deduct can carry the customer it was sold to (Sold to).
- Customers lists the people you sell to (name, phone, city), each with a Report button. An owner also sees their price list, discount and rates there.
- The sales report shows what one customer bought in a period: this month, last month, last 3 months, this financial year (from 1 April), all time, or any two dates. It has totals, a bar for each category, a size by size table and a day by day table, on an A4 page with the logo and contact details. Use Print or save as PDF, or download a CSV for Excel. Sales that were undone are taken off. The report shows quantities only, no amounts.
- More holds the things you need less often: History, a new size, the printed stock report, the stock as a CSV for Excel, the switch between phone and laptop version, and for an owner the Rate Book import and Sign out. On the laptop it also has Reset all stock.
- History lists every add and deduct, with filters for dates, type, customer and text, and a CSV download. It shows the latest 500 entries for the chosen dates.

To switch version, open More and press "Open the laptop version" or "Open the
phone version". Adding `?v=basic` or `?v=full` to the address does the same, and the device remembers the choice.

## Bills: upload a PDF to update the stock

The Bills tab reads a bill and changes the stock for you. The app only reads bills, it does not make them. Make the bill in your billing software, save the PDF, and upload it here. (For a rough price before there is an order, see Estimates below.)

1. Open Bills and press Upload bill (PDF), or drop the PDF anywhere on the page. You can pick several files at once.
2. The app reads the bill in your browser. It decides whether it is a sale or a purchase: a bill issued by Force Fasteners (or Force Estimate) is a sale and takes stock out, a bill made out to Force Fasteners is a purchase and puts stock in. You can switch it with the Sale and Purchase buttons.
3. Each bill line is matched to a stock size from its text, for example `6X19 CSK PHILIPS DRYWALL NICKLE (1000)` is the 6*19 Nickel dry wall size, and `5 X 75 CHIPBOARD` is the 5*75 chip board size. Sure matches are ticked. A line that is not in the stock list (for example carriage bolts), or that fits several sizes (dry wall marked RAW with no finish), is left unticked, and you pick a size or skip it.
4. Quantities become boxes. BOX counts as it is, CARTON uses the boxes per carton, KG uses the box weight of the size and keeps only whole boxes (the same rule as in Stock), and PCS uses pieces per box. A bill with no unit is counted as boxes. You can change the quantity, the unit or the boxes on any line.
5. Check the summary, then press Update stock. One database call applies the whole bill or nothing. A sale is refused if any size would go below 0, and the card shows which line is short.
6. A product that is not in the stock list (for example carriage bolts) shows an Add to stock list button, and the size list on every line has "Add a new size to the stock list". The dialog is filled in from the bill text: category, finish, size and pieces per box. You can type a category of your own (Carriage bolt), and it appears next to the others in Stock and the reports. Give the stock you have now (before this bill), the box weight if you know it, and boxes per carton. The size is added for everyone, the line uses it, and the next bill with the same product finds it by itself, even with a spelling slip such as "CARRIGE BOLT". If the same size is already there, it is used and no twin is made.
7. A sale is saved with its customer, so it shows in the sales report. If the party on the bill is not in the Customers list, the app offers to add it (name and city from the bill). A purchase carries no customer.

Safety:

- The same bill cannot be added twice. The key is the issuer, the bill number and the date, and the database enforces it, even from two phones at once.
- A bill with another number but the same party, date and boxes (for example an estimate and its tax invoice) is flagged as probably the same sale. You must agree before it is counted.
- Take this bill back (two taps) reverses every line against the stock as it is now and keeps the party on the reversed sale, so the report takes it off. It is refused if a purchase's boxes were already sold. After a bill is taken back, the same bill number can be added again.
- The stock changes at the time you press Update stock, not at the bill date. Reports use that time.
- Not read yet: photos and scanned bills (they have no text). Enter those by hand in Stock.
- History shows a Bill tag on every change that came from a bill, and its search finds a bill number.

The PDF reader is pdf.js (Apache 2.0, in `vendor/pdfjs/`, loaded only when a bill is opened). The bill rules are in `bill-reader.js`. Both are plain files, no build step.

## 1. Put the files on the web (GitHub Pages)

A phone needs an https address before it can install the app. GitHub Pages gives one for free and
updates it every time the files change. It needs a public repository (or a paid GitHub plan).

1. Make the repository public: Settings > General > scroll to the bottom > Danger Zone > Change visibility > Make public. The repository holds no password. The factory code lives only in Supabase, and `config.js` holds a public project address and a publishable key.
2. Open Settings > Pages. Set Source to "Deploy from a branch", choose `main` and `/ (root)`, and save.
3. After a minute the address is `https://<your-github-name>.github.io/force-fasteners-stock/`. Open it once to check that the code box appears.

Other hosts work too. Netlify Drop ([app.netlify.com/drop](https://app.netlify.com/drop)) takes the unzipped folder and keeps the repository private, but you drag the folder again after each update. Cloudflare Pages can connect to a private repository and updates on every push.

## 2. Install it

On a Samsung phone:

1. Open the address in Samsung Internet or Chrome.
2. In Samsung Internet, tap the menu (three lines), then Add page to, then Home screen. If you see an Install icon in the address bar, tap that instead. In Chrome, tap the three dots, then Install app (or Add to Home screen), then Install.
3. The Force Fasteners icon appears on the home screen. It opens full screen with no address bar.

On a laptop, open the address in Chrome or Edge and click the Install icon at the right end of the address bar. In Chrome you can also use the three dots menu, then Cast, save and share, then Install page as app. In Edge use the three dots menu, then Apps, then Install this site as an app.

On an iPhone, open the address in Safari, tap Share, then Add to Home Screen.

A plain bookmark works as well. Installing only removes the address bar.

The first time a device opens the app it asks for the factory code. Enter it once and the device remembers it.

## 3. Shared stock (Supabase)

The stock lives in a Supabase project. `config.js` holds its address and its publishable key, which is
meant to be public. The factory code is never in the files. It is the password of one shared Supabase
user, `factory@forcefasteners.app`, and only that user can read or change the stock tables.

To set up a new project, for example if the first one is ever deleted:

1. Create a project at [supabase.com/dashboard](https://supabase.com/dashboard). Pick a region near Rajkot (Mumbai).
2. SQL Editor > New query. Paste all of `supabase/setup.sql` and run it. This creates the tables (sizes, history, vendors, bills, rates, customers, backups), the safe add and deduct function, the apply and take-back functions for bills, the access rules, live updates, and all 120 sizes at 0 stock. It is safe to run again on an existing project: it adds any missing tables (vendors, bills) and leaves your stock alone.
3. Authentication > Users > Add user > Create new user. Use the email `factory@forcefasteners.app`, choose a code as the password, and tick Auto Confirm User.
4. Authentication > Sign In / Providers: turn off "Allow new users to sign up", so nobody can add other users.
5. Project Settings > API Keys: copy the Project URL and the publishable key into `config.js`, then publish the change.

To change the factory code, run this in the SQL Editor, with the new code in place of `NEW CODE`:

```sql
update auth.users
set encrypted_password = extensions.crypt('NEW CODE', extensions.gen_salt('bf'))
where email = 'factory@forcefasteners.app';
```

Devices that are already signed in stay signed in. To sign every device out as well, run
`delete from auth.sessions;` and each device asks for the new code the next time it opens.

If `config.js` has no url and key, the app keeps its stock on that one device and does not share it.

### Owner logins

Two kinds of login exist. The factory login (the shared code above) works the stock. An owner login is a
personal email and password, for the screens that only the owner may see (Prices, customer rates and Estimates, below). Owners see and do everything the factory does, plus a small "Owner" mark and a Sign out button in
More. On the sign-in screen the owner taps "Owner sign-in".

The role is kept where a user cannot change it. To add an owner:

1. Authentication > Users > Add user > Create new user. Type the email, choose a password yourself, and tick Auto Confirm User. Never send the password to anyone.
2. Give that user the owner role in the SQL Editor, with the owner's email in place of `OWNER EMAIL`:

```sql
update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"ff_role": "owner"}'
where email = 'OWNER EMAIL';
```

3. The owner signs in once on each device: open the app address with `?owner` at the end (for example `https://suvagiyaabhi111-tech.github.io/force-fasteners-stock/?owner`). That link shows the owner form even on a browser that already holds the factory code, and signs out that browser only. If the owner was already signed in, sign out and in again.

To change an owner's password, the owner runs this in the SQL Editor with the new password in place of `NEW PASSWORD`, and then deletes the query from the editor:

```sql
update auth.users
set encrypted_password = extensions.crypt('NEW PASSWORD', extensions.gen_salt('bf'))
where email = 'OWNER EMAIL';
```

To take the role away, set `"ff_role"` to `"none"` the same way, or delete the user. "Allow new users to sign
up" must stay off (step 4 above), otherwise a stranger could add an account of their own.

`supabase/roles-check.sql` checks the rules. Paste it in the SQL Editor after `setup.sql`: it changes
nothing (everything is rolled back) and an error message means a rule is broken.

## Prices and customer rates (owner only)

The Prices tab and the rate fields of a customer show only after an owner signs in. The factory login does not see them, and
the database does not give factory logins a single row of these tables, so a hidden tab is not the only lock.

- Prices, Look up: pick a list (Bill, Without bill or GST included) and a customer, and search by size. Each size shows the rate for that customer: the list price, then their discount (like 5 or 5+2, or rupees per box) or their margin, and their special rate where they have one. The rate is rounded to the whole rupee. Tap a size to see the working, change the list prices, or set a special rate for that customer.
- Three lists. Bill and Without bill have the rates of the two chosen price list PDFs; Bill rates are before GST. GST included has rates with the GST already in them. For a size without a rate of its own it shows the Bill rate plus 18%, so those follow the Bill list. A size that only one list has a rate for shows in that list alone, and a list can have its own number of pieces in a box (4x50: 300 in GST included, 400 in the other two). S.S. and self tapping screws have one price, the same in Bill and Without bill. The older Regular and Bill lists of the Rate Book app stay in the database but are not shown.
- Prices, Send price list: a price list for a client, like the Price list tab of the Rate Book app. Pick the list and the customer (their own discount and special rates are used). Full list is the five page design with its 84 sizes. Choose lets you tick only the products that client needs, then take out finishes or sizes you do not want; S.S. and self tapping can be ticked there too. Only the pages with something on them are made, with the client's name on the cover if you like.
- Send it as a PDF, as pictures (one for each page) or as a WhatsApp message, in English or Gujarati. Share opens the phone's share sheet, Save keeps the file, and Print gives the sharpest paper copy (choose A4 in the print window). WhatsApp opens a chat with the customer's own number. A size with no price shows as a dash, and the screen says how many there are.
- Customers: add or edit one, with the owner's fields (price list, discount or margin) at the bottom of the dialog. Rates opens the Prices tab for them.
- Import: More > Bring customers from the Rate Book app takes the backup file from the Rate Book app (Settings > Save backup). It adds the customers, their discounts and their special rates, and puts customers of the old Regular list on Without bill and those of the old Bill list on Bill. It never changes a list price.

To set this up on an existing project, run `supabase/setup.sql` again (safe to repeat), then load the prices once
with `rates-seed.sql` (231 sizes and 296 prices from the Rate Book app; it skips anything already there), then check
with `supabase/roles-check.sql`. The price file is not in this repository, because the repository is public: keep it
in a private place and paste it straight into the SQL Editor. To make it again,
`python3 supabase/make-rates-seed.py <prices.json>` rebuilds `supabase/rates-seed.sql` from the Rate Book app's
`tool/seed/prices.json`; `.gitignore` keeps that file from being committed.

## Estimates (owner only)

The Estimate tab makes a rough bill for a customer who asks what an order will cost. It is laid out like the firm's bill, with ESTIMATE and NOT A TAX INVOICE at the top. It never changes the stock.

1. Pick the customer (or + New customer) and the list. The rates are the same as in Prices: the customer's own list, discount and special rates.
2. Pick what the order is in, Box, Carton or KG, and write the number next to each size. One estimate can mix all three. A search shows a size in every kind of screw. The estimate beside it (below it on the phone) adds up while you type.
3. Change the number, its unit or the rate on any line. A rate typed by hand stays when the customer or the list changes; empty it to get the list rate back. "+ Add another item" takes anything that is not on the price list. Its rate is for one box, carton or KG, whichever the line says; without a number the rate is the whole sum, for example transport.
4. GST 18% is added on the Bill list and left out on Without bill, as on the firm's own papers. The tick changes that. On GST included nothing is added, and the page says that all rates include GST. The total is rounded to the rupee.
5. Send it as a PDF, a picture or a WhatsApp message, in English or Gujarati, or print it.

- Rates are always for one box. Cartons are turned into boxes with the boxes per carton of that size in Stock, and half a carton counts. KG is turned into whole boxes with the box weight in Stock, the same way Stock and Bills count it: 100 KG at 0.900 KG a box is 111 boxes. The page and the message then show both, for example 100 KG and 111 boxes. With boxes only, the page has no extra column.
- When Stock has no carton size or box weight for a size (S.S. and self tapping screws are not in Stock, and some sizes have no weight yet), the line asks for it. Set the weight in Stock (tap the size, then Edit) and it is not asked again.
- Once the stock is entered, each line says how many boxes there are, in red when there are too few. The customer does not see that.
- Past holds the newest 50 estimates. An estimate that went out stays as it was sent: change it and the app keeps both. If prices changed since, an estimate keeps its own rates and offers the new ones.
- Estimates stay on that phone or laptop. They are not in Supabase or in the backup, and other devices do not see them. Signing out removes them, and so does the factory code on the same device.
- An estimate has no number, so nobody can take it for an invoice.

## Backup (owner only)

The database keeps its own copies of everything, and the owner keeps one more outside Supabase. The free Supabase plan makes no backups of its own, so this is the only protection against a bad import, a wrong restore of stock, or a lost project.

- Every night at 02:00 (India) the database saves a copy of all its tables: sizes, customers, bills, the whole stock history, price lists, prices, customer rate settings and special rates. When nothing changed since the last copy, no new copy is made. Copies are kept for 30 days, the first copy of each month for a year, and the copies are thinned out earlier if they ever pass 300 MB of text (the newest always stays). The job is `ff-nightly-backup` in pg_cron; it calls `public.ff_auto_backup()`, and a failure is written to `ff_backup_info` and shown on the Backup screen.
- More > Backup (owners only) shows the last copy and the list of copies. Back up now makes a copy at once. Restore puts a copy back: the screen first shows how many rows each table has now and in the copy, and asks for a tick. A copy of the current data is made first (kept 90 days, marked "Before a restore"), so a restore can be undone by restoring that copy. The restore is all or nothing, and it also refuses a file that breaks a rule.
- Save backup file is the copy outside Supabase: one json file with everything. On a phone it opens the share sheet (WhatsApp, Drive, email); on a laptop it downloads. Keep it somewhere that is not Supabase. The Stock screen shows a reminder to the owner when no file was saved in the last 7 days, or when the nightly copy has not worked for 36 hours. Restore from a file takes the same file back.
- The copies do not include the logins (Supabase Authentication: the factory code and the owner accounts) or the app files.
- If the Supabase project is ever lost: make a new project, run `supabase/setup.sql`, add the factory user and an owner user with the role (steps in sections 3 and Owner logins), put the new address and key in `config.js`, sign in as the owner and use Backup > Restore from a file.
- To see the nightly runs: `select * from cron.job_run_details order by start_time desc limit 5;` in the SQL Editor. To restore a copy from the SQL Editor (for example when the history has grown so large that the app's 8 second limit stops it): `select public.ff_restore_tables(data) from public.ff_backups where id = <the copy's id>;`
- `supabase/backup-check.sql` tests all of this (only an owner can use it, restore, thinning of old copies, the nightly job). It changes nothing: everything is rolled back, and it works on a database that already has data.

## Sizes

Every size on the price list is in the app: 84 sizes with the same pieces per box as the list. Dry wall
sizes appear three times, once each for Nickel, Black and Antique, so each finish has its own stock.
That gives 120 entries. Four sizes from the old weight chart are not on the price list (chip board 5*20
and 5*40, dry wall 8*13 and 8*16), so they stay as they were, without a finish. Every entry starts at 0 stock.

The seven chip board 3.5 sizes have no box weight yet and use 24 boxes per carton as a stand-in. The
three finishes of each dry wall size start with the same weight and boxes per carton as the old single
entry. In Stock tap a size, press Edit, and fix the box weight (KG), boxes per carton and stock.
While a size has no weight, entering KG for it asks you to set the weight first. Boxes and cartons work
straight away.

A size is flagged low when its stock is under its alert limit (5 cartons to start). Set the limit to 0
(tap the size, then Edit) for a size you do not make, and it is never flagged. While every size is at 0 nothing is
flagged, so the screen stays calm until you enter the first stock.

## Good to know

- Anyone who has the web address and the factory code can read and change the stock. Give the code to the factory team only.
- Shared stock needs an internet connection. With no signal the app still opens and says there is no connection. It does not show old numbers.
- Add and deduct change the stock in the database by an amount, so two phones working on the same size at the same time do not overwrite each other, and the stock can never go below 0.
- Other devices see a change within a second or two. The app also checks every 30 seconds and whenever you come back to it.
- Saving a size with Edit writes the stock number shown in the form. Use it to set a starting stock, and use Add and Deduct for day to day changes.
- Each device remembers its language (ગુ or EN).
- A customer that has sales in the history cannot be deleted, so old reports stay correct. Rename it instead. A customer with no sales can be deleted.
- Customer names are checked without regard to capital letters, so "Shree Hardware" and "shree hardware" count as the same customer.
- Only a sale (a deduct) carries a customer. Adds never do.

## Files

- `index.html` is the whole app, one file with no build step.
- `rate-logic.js` holds the rate rules (list price, discount or margin, special rate, rounding), the sums of an estimate and the backup reader; `rate-logic.test.mjs` checks them (`node rate-logic.test.mjs`).
- `pl-export.js` turns the price list and estimate pages into pictures or a PDF file.
- `pricelist.js` draws the price list pages and the estimate. It holds the layout only, never a price; the prices come from the database. `pricelist.test.mjs` checks it (`node pricelist.test.mjs`). `img/` holds the screw photos and the logo for it and for the category tiles.
- `bill-reader.js` reads a bill PDF and matches its lines to sizes. `vendor/pdfjs/` is the PDF library (pdf.js 6.5.438, Apache 2.0, legacy build).
- `config.js` holds the Supabase address and publishable key.
- `supabase/setup.sql` creates the tables, rules and sizes in a new Supabase project, and adds the vendor tables to an older one.
- `supabase/make-rates-seed.py` builds `rates-seed.sql` (the price lists) from the Rate Book app's price file. That output is never committed.
- `supabase/roles-check.sql` tests the factory, owner and stranger rules. It changes nothing.
- `supabase/backup-check.sql` tests the backup and restore rules. It changes nothing.
- `manifest.webmanifest`, `sw.js` and `icons/` make it installable and let it open without a signal.
- `.github/workflows/pages.yml` is an optional GitHub Pages publish, for when Source is set to GitHub Actions. The branch method above needs no workflow.
