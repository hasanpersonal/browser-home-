# Nova — your browser start page

A fresh, mobile-friendly dark homepage with customizable website shortcuts, web search, quick notes, and a focus timer.

## Included

- **Shortcuts:** add, edit, delete, and restore deleted shortcuts with Undo.
- **Arrange:** drag shortcuts by their handles on desktop or mobile. When arranging, focused shortcuts can also be moved with the arrow keys.
- **Search:** Google, DuckDuckGo, Bing, or Brave. Press `/` to jump to the search bar.
- **Personalization:** your name, five accent colors, 12/24-hour clock, and widget visibility.
- **Quick notes:** autosaved locally as you type.
- **Focus timer:** 25, 15, or 5-minute presets, pause/resume, reset, and a completion tone.
- **Backups:** export or import your setup as JSON.
- **Offline-ready:** the page and app icons are cached after the first visit.

All preferences and content stay in your browser's local storage. Nothing is sent to a server.

## Run it

From this folder:

```bash
python3 -m http.server 8080
```

Then open:

```text
http://localhost:8080
```

## Set it as your Chrome homepage

Chrome cannot directly use a local `file://` HTML file as its homepage, so the page needs to be served from a URL.

1. Start the local server above, or upload these files to any static web host.
2. In Chrome, open **Settings → On startup**.
3. Choose **Open a specific page or set of pages**.
4. Select **Add a new page** and enter `http://localhost:8080` (or your hosted URL).
5. Optionally use Chrome's **Install page** option from the address bar to keep Nova as an app.

If you use the local server, keep it running when you want to load the homepage. For a permanent setup, host the files on GitHub Pages, Netlify, Vercel, or another static host and use that URL.

## Files

- `index.html` — page structure and dialogs
- `styles.css` — responsive dark theme
- `app.js` — shortcuts, search, notes, timer, settings, and backups
- `brand-icons.js` — embedded brand marks from [Simple Icons](https://simpleicons.org) (CC0)
- `sw.js` — offline cache
- `manifest.webmanifest`, `icon.svg`, `icons/` — installable app metadata and icons
