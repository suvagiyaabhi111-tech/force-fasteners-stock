# Force Fasteners stock book

A phone app for the factory stock. Pick a screw size, enter a weight in KG (or a number of boxes or
cartons), see the boxes and cartons it makes, then add it to the stock or deduct it. It works in
Gujarati and English. It is a web app that sits on the phone's home screen like a normal app.

Every size on the price list is in it, all starting at 0 stock (see Sizes below).

## 1. Host the files

The app needs a web address (https) before a phone can add it to the home screen. Pick one:

- GitHub Pages. This needs a public repository or a paid GitHub plan. In the repository open Settings > Pages, set Source to "Deploy from a branch", choose `main` and `/ (root)`, and save. After a minute the address is `https://<your-github-name>.github.io/force-fasteners-stock/`.
- Netlify Drop. Download this repository as a ZIP, unzip it, and drag the folder onto [app.netlify.com/drop](https://app.netlify.com/drop). Sign in so the site stays up.
- Firebase Hosting. With Node installed, run `npx firebase-tools login`, then `npx firebase-tools use --add`, then `npx firebase-tools deploy`. The address is `https://<project>.web.app`.

## 2. Put it on a Samsung phone

1. Open the address in Samsung Internet or Chrome.
2. In Samsung Internet, tap the menu (three lines), then Add page to, then Home screen. If you see an Install icon in the address bar, you can tap that instead.
   In Chrome, tap the three dots, then Install app (or Add to Home screen), then Install.
3. The Force Fasteners icon appears on the home screen. It opens full screen with no address bar, and it opens even with no signal.

This is the same as Add to Home Screen on an iPhone.

Until step 3 below is done, the stock is saved on that phone only and is not shared with other phones.

## 3. Share the stock between phones (Firebase)

You need a free Firebase project once.

1. Go to [console.firebase.google.com](https://console.firebase.google.com) and add a project. The free Spark plan is enough.
2. Build > Firestore Database > Create database. Pick a region near Rajkot (asia-south1, Mumbai).
3. Build > Authentication > Get started > Sign-in method > Anonymous > Enable.
4. Open Project settings (the gear icon) > Your apps and register a web app with the `</>` icon. Copy the values it shows into `config.js` (apiKey, authDomain, projectId, storageBucket, messagingSenderId, appId), and publish the change.
5. Firestore Database > Rules: paste the contents of `firestore.rules` and publish.
6. Authentication > Settings > Authorized domains: add the address from step 1 (Firebase Hosting addresses are already allowed).
7. Open the app on each phone. The first phone to connect fills the shared database with the sizes below, all at 0 stock.

## Sizes

Every size on the price list is in the app: 84 sizes with the same pieces per box as the list. Dry wall
sizes appear three times, once each for Nickel, Black and Antique, so each finish has its own stock.
That gives 120 entries. Four sizes from the old weight chart are not on the price list (chip board 5*20
and 5*40, dry wall 8*13 and 8*16), so they stay as they were, without a finish. Every entry starts at 0 stock.

The seven chip board 3.5 sizes have no box weight yet and use 24 boxes per carton as a stand-in. The
three finishes of each dry wall size start with the same weight and boxes per carton as the old single
entry. Open the Weight chart tab, tap a size, and fix the box weight (KG), boxes per carton and stock.
While a size has no weight, entering KG for it asks you to set the weight first. Boxes and cartons work
straight away.

A size is flagged low when its stock is under its alert limit (5 cartons to start). Set the limit to 0 in
the Weight chart for a size you do not make, and it is never flagged. While every size is at 0 nothing is
flagged, so the screen stays calm until you enter the first stock.

## Good to know

- Anyone with the web address can read and change the shared stock, because the rules only ask for an anonymous sign-in. Share the address with the factory team only.
- Shared stock needs an internet connection. With no signal the app still opens and says there is no connection. It does not show old numbers.
- Add and deduct change the stock on the server by an amount, so two phones working on the same size at the same time do not overwrite each other.
- Stock saved on one phone before Firebase is set up does not move to the shared database.
- Each phone remembers its language (ગુ or EN).

## Files

- `index.html` is the whole app, one file with no build step.
- `config.js` holds your Firebase values.
- `manifest.webmanifest`, `sw.js` and `icons/` make it installable and let it open offline.
- `firestore.rules` and `firebase.json` hold the database rules and the Firebase Hosting settings.
- `.github/workflows/pages.yml` is an optional GitHub Pages publish (the branch method above needs no workflow).
