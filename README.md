# Force Fasteners stock book

A phone app for the factory stock: pick a screw size, enter a weight in KG (or a count of boxes or
cartons), see the boxes and cartons, then add to or deduct from the shared stock. Gujarati and English.
It is a web app that installs on an Android phone like a normal app, and every phone sees the same
stock live through Firebase.

## Put it on the phones

You need a free Firebase project once, and somewhere to host the files.

1. **Firebase project.** Go to [console.firebase.google.com](https://console.firebase.google.com), Add project (the free Spark plan is enough).
2. **Database.** Build > Firestore Database > Create database. Pick a region close to Rajkot (asia-south1, Mumbai).
3. **Sign-in.** Build > Authentication > Get started > Sign-in method > Anonymous > Enable.
4. **Connect the app.** Project settings (gear icon) > Your apps > the web icon `</>` > register the app, then copy the values it shows into `config.js` (apiKey, authDomain, projectId, storageBucket, messagingSenderId, appId).
5. **Rules.** Firestore Database > Rules > paste the contents of `firestore.rules` > Publish.
6. **Host the files.** Pick one:
   - **Firebase Hosting** (easiest to keep in one place): install Node, then run `npx firebase-tools login`, `npx firebase-tools use --add` and `npx firebase-tools deploy`. The address is `https://<project>.web.app`, and Firebase already trusts it for sign-in.
   - **Netlify Drop**: drag the folder onto [app.netlify.com/drop](https://app.netlify.com/drop). Then add the new address in Firebase > Authentication > Settings > Authorized domains.
   - **GitHub Pages**: needs a public repository (or a paid GitHub plan). Settings > Pages > Source: GitHub Actions, then run "Publish to GitHub Pages" from the Actions tab. Add `<your-name>.github.io` under Authorized domains.
7. **Install on Android.** Open the address in Chrome, tap the three dots, then **Install app** (or **Add to Home screen**). It opens full screen with the Force Fasteners icon.

The first phone that opens the app fills the database with every screw size from the price list.
Until step 4 is done the app runs in demo mode with sample stock that is not shared.

## Setting up the sizes

All 84 sizes on the price list are in the app, plus 4 from the weight chart that are not on the price
list (chip board 5*20 and 5*40, dry wall 8*13 and 8*16). Every size starts at 0 stock.

The 7 chip board 3.5 sizes have no box weight yet and use 24 boxes per carton as a placeholder.
Open the **Weight chart** tab, tap the size and fill in the box weight (KG) and boxes per carton. Until
the weight is set, entering a weight in KG for that size asks you to set it first; entering boxes or
cartons works straight away.

## Good to know

- Anyone who has the web address can read and change the stock (the rules only ask for an anonymous sign-in). Keep the address to the factory team.
- The stock numbers need an internet connection. With no signal the app still opens and says there is no connection, instead of showing old or sample numbers.
- Add and deduct change the stock on the server by an amount, so two phones working on the same size at the same time do not overwrite each other.
- Language (ગુ / EN) is remembered on each phone.

## Files

- `index.html` the whole app (one file, no build step)
- `config.js` your Firebase values
- `manifest.webmanifest`, `sw.js`, `icons/` make it installable and let it open offline
- `firestore.rules`, `firebase.json` database rules and Firebase Hosting settings
- `.github/workflows/pages.yml` optional GitHub Pages publish
