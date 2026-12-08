# Nova — your browser start page

A mobile-first dark start page with two independent app collections, web search, and quick notes.

## Features

- **Your shortcuts + My apps:** add, edit, delete (with Undo), and arrange independently. Both live in translucent panels. Known sites use bundled brand icons; other sites try their `/favicon.ico` automatically, falling back to an initial if unavailable. You can still paste an icon URL to override it.
- **Quick notes:** add up to 100 separate notes; each autosaves locally as you type. Existing single-note data is migrated automatically.
- **Search:** Google, DuckDuckGo, Bing, or Brave. Press `/` to focus search.
- **Personalization:** name, five glowing accent choices, 12/24-hour clock, and notes visibility.
- **Backups:** export or import the entire setup as JSON. Old backups with a single note are supported.
- **Firebase:** optional cloud backup with local-first storage and anonymous sign-in. No Analytics is required.
- **Offline:** page assets are cached after the first visit. External favicons and Firebase require a connection.

## Run

Serve this directory over HTTP (not `file://`):

```bash
python3 -m http.server 8080
```

Open `http://localhost:8080` or deploy the files to a static host. To use it as Chrome's start page, add its hosted URL under **Settings → On startup → Open a specific page**. The manifest also allows installation as an app.

## Enable Firebase sync

The public Firebase web configuration provided for `homepage-imrul` is in `firebase-sync.js`. To activate sync in the Firebase console:

1. Create a **Cloud Firestore** database and enable **Authentication → Sign-in method → Anonymous**.
2. Add your deployment domain to Firebase Authentication's **Authorized domains**.
3. Publish Firestore rules restricting each user to their own document:

```text
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{userId} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
  }
}
```

The app keeps a local copy and queues changes to Firestore when connected. If sync fails, local use and JSON backups still work. **Anonymous accounts are tied to this browser's saved credentials**: clearing site data or changing devices will not automatically restore the same account. Export a backup before doing either. Multi-device login requires adding a permanent sign-in method later. Firebase's web API key is not a secret; secure access depends on the rules above. Do not use open/test-mode Firestore rules in production.

## Files

- `index.html` — page structure and dialogs
- `styles.css` — responsive dark theme
- `app.js` — collections, search, notes, settings, and backups
- `firebase-sync.js` — optional anonymous Firebase Auth / Firestore bridge
- `brand-icons.js` — bundled [Simple Icons](https://simpleicons.org) brand marks (CC0)
- `sw.js` — offline shell cache
- `manifest.webmanifest`, `icon.svg`, `icon-192.png`, `icon-512.png` — installable app metadata and icons
