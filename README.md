# Nova — your browser start page

A mobile-first dark homepage with two app collections, search, quick notes and a **single shared Firebase page** that updates across devices without sign-in.

## Features

- **Your shortcuts + My apps:** add, edit, delete (with Undo), and arrange independently using touch-friendly controls. Icons follow the chosen accent color automatically, including existing links; known SVG marks and letter icons take the exact accent, while site images are tinted to match. Unknown sites try `/favicon.ico`. A custom icon URL remains available.
- **Quick notes:** up to 100 separate notes, autosaved as you type. Old single-note data migrates automatically.
- **Search and personalization:** four search engines, `/` keyboard shortcut, name, eight accent colors with visible, dark tinted shadows on the search bar, app panels and notes, clock format and notes visibility.
- **Recovery:** a previous local copy is kept when cloud changes replace the current page.
- **Offline:** local changes are retained and sent to Firestore after reconnecting. Website assets are cached after the first visit.

## Run

Serve the directory over HTTP, or deploy it to any static host:

```bash
python3 -m http.server 8080
```

Open `http://localhost:8080`. To use it as Chrome's start page, add the hosted URL under **Settings → On startup → Open a specific page**.

The prebuilt `firebase-bundle.js` is included so static hosting needs no build step. To rebuild it after changing Firebase code: `npm ci && npm run build:firebase`.

## Enable shared Firebase storage (required once)

The Firebase web configuration provided for `homepage-imrul` is already in `firebase-sync.js`. You must create a **Cloud Firestore** database in that Firebase project and publish the rules from [`firestore.rules`](firestore.rules) in **Firestore Database → Rules**. The rule grants read and write access only to `pages/homepage`. Reload the page after publishing the rules. Then deploy this same site on each device, or visit the same hosted URL on all devices. All instances use that one document; **no Authentication provider or sign-in is needed**. Firebase Analytics is not needed.

**Important privacy trade-off:** Without sign-in, Firestore cannot identify a device as yours. Anyone who knows this Firebase project's public configuration can read, edit, or erase the shared homepage, even if the site URL is private. Do not store passwords or other sensitive information here. For private storage, authentication or a protected server would be necessary. Firestore stores data persistently until it is deleted, but this setup cannot guarantee protection from someone else editing it or from a project being disabled/deleted.

The settings screen shows whether the page is synced, offline, or denied by the rules. When a cloud copy is loaded over different local content, that local version is kept under **Restore previous local version**. Changes made while offline are queued locally and sent once online; concurrent edits on multiple devices resolve by the last completed write, not by merging individual notes.

## Files

- `index.html`, `styles.css` — mobile-first dark interface
- `app.js` — collections, notes, search, local persistence and recovery
- `firebase-sync.js` — source for shared Firestore live sync
- `firebase-bundle.js` — prebuilt Firebase SDK + sync (used by the page)
- `firestore.rules` — shared document access rule (publish manually in Firebase console)
- `brand-icons.js` — bundled [Simple Icons](https://simpleicons.org) brand marks (CC0)
- `sw.js`, `manifest.webmanifest`, icons — offline shell and installable app
