# Force Fasteners stock book

A phone app for the factory stock. Pick a screw size, enter a weight in KG (or a number of boxes or
cartons), see the boxes and cartons it makes, then add it to the stock or deduct it. It works in
Gujarati and English. It is a web app that installs on an Android phone like a normal app, and every
phone sees the same stock live through Firebase.

## Put it on the phones

You need a free Firebase project and somewhere to host the files.

1. Go to [console.firebase.google.com](https://console.firebase.google.com) and add a project. The free Spark plan is enough.
2. Build > Firestore Database > Create database. Pick a region near Rajkot (asia-south1, Mumbai).
3. Build > Authentication > Get started > Sign-in method > Anonymous > Enable.
4. Open Project settings (the gear icon) > Your apps and register a web app with the `</>` icon. Copy the values it shows into `config.js` (apiKey, authDomain, projectId, storageBucket, messagingSenderId, appId).
5. Firestore Database > Rules: paste the contents of `firestore.rules` and publish.
6. Host the files. Any one of these works:
   - Firebase Hosting. With Node installed, run `npx firebase-tools login`, then `npx firebase-tools use --add`, then `npx firebase-tools deploy`. The address is `https://<project>.web.app`, and Firebase already allows it for sign-in.
   - Netlify Drop. Drag the folder onto [app.netlify.com/drop](https://app.netlify.com/drop), then add the new address in Firebase > Authentication > Settings > Authorized domains.
   - GitHub Pages. This needs a public repository or a paid GitHub plan. Set Settings > Pages > Source to GitHub Actions, run "Publish to GitHub Pages" from the Actions tab, and add `<your-name>.github.io` under Authorized domains.
7. On the phone, open the address in Chrome, tap the three dots, then Install app (or Add to Home screen). It opens full screen with the Force Fasteners icon.

The first phone to open the app fills the database with the sizes below. Until step 4 is done the app
runs in demo mode with sample stock that is not shared.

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

## Good to know

- Anyone with the web address can read and change the stock, because the rules only ask for an anonymous sign-in. Share the address with the factory team only.
- Stock numbers need an internet connection. With no signal the app still opens and says there is no connection. It does not show old or sample numbers.
- Add and deduct change the stock on the server by an amount, so two phones working on the same size at the same time do not overwrite each other.
- Each phone remembers its language (ગુ or EN).

## Files

- `index.html` is the whole app, one file with no build step.
- `config.js` holds your Firebase values.
- `manifest.webmanifest`, `sw.js` and `icons/` make it installable and let it open offline.
- `firestore.rules` and `firebase.json` hold the database rules and the Firebase Hosting settings.
- `.github/workflows/pages.yml` is an optional GitHub Pages publish.
