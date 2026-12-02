# Putting Yalla online (GitHub Pages)

Goal: your friends open a web link once, tap **Add to Home Screen**, and Yalla behaves like an app. When you push an improvement, the tests run, and if they pass everyone gets the update automatically.

---

## What's in this folder

The app is served as is, with no build step. These files are the app:

| File | What it is |
|---|---|
| `index.html` | The page: its layout and the one script it loads (`app.js`, a module). |
| `app.css` | The styles. |
| `app.js` | The app itself (pages, workouts, plans, progress, settings). It is the entry module: it imports the four below in this order, so they load in it. |
| `data.js` | The exercise data. The exercise registry `EX` holds one record per exercise (muscles, difficulty, mistakes, cues, rating, alternatives); the tables the app reads are built from it. |
| `sync.js` | Storage, cloud sync (Supabase), push reminders, live workout sharing, training together, encrypted messages. |
| `av3.js` | The 3D avatar (the Me page, the body view, the exercises in 3D). |
| `fig.js` | The exercise figures (side, front and top views) and their 3D poses. |
| `sw.js` | The service worker: it makes the app work offline and load instantly. Bump `CACHE` in it on every release. |
| `manifest.webmanifest` | The app's name, icon and colours for phones. |
| `icon-1024.png` | The app icon. |
| `evidence.json`, `avatar.bin.gz`, `growth-model-whitepaper.pdf` | The coaching evidence, the 3D avatar's mesh, and the white paper the app links to. |

Around the app:

| Folder or file | What it is |
|---|---|
| `tests/` | The test suites. `npm install` once, then `npm test`. See `tests/README.md`. |
| `.github/workflows/` | The automatic check: every push runs the tests, and a push to `main` deploys only when they pass. |
| `research/` | The growth model and the prediction ledger in reference form, with their tests (also run by `npm test`). |
| `tools/` | Tools that build assets, such as the avatar's mesh. |
| `supabase/` | The cloud database's schema and email templates. |
| `yalla-notes.md` | Developer notes. |

Keep the app's files together in the repo's root. Don't rename `index.html`, `sw.js` or `manifest.webmanifest`: they refer to each other by name.

---

## One-time setup

### 1. Create a repository on GitHub
1. Go to <https://github.com/new>.
2. **Repository name:** `yalla` (lowercase).
3. Set it to **Public** (GitHub Pages and the test runs are free for public repos).
4. Click **Create repository**, then push this folder to it.

### 2. Turn on GitHub Pages
1. In the repo, go to **Settings → Pages**.
2. Under **Build and deployment → Source**, choose **GitHub Actions**. The workflow in `.github/workflows/` then tests every push and deploys `main` when the tests pass.
3. After the first successful run, the page shows the link, like `https://YOUR-USERNAME.github.io/yalla/`.

That link is the app. Open it in Safari on an iPhone to test.

### 3. Add it to a Home Screen (you and each friend)
1. Open the link in **Safari** (it must be Safari on an iPhone).
2. Tap the **Share** button (the square with an arrow).
3. Tap **Add to Home Screen → Add**.
4. Launch it from the new icon: it opens full-screen, with no browser bars, and works offline.

Send your friends the link and ask them to do the same.

---

## Updating the app

1. Change the files (or have Claude change them) and run `npm test`.
2. Bump `CACHE` in `sw.js` (for example `yalla-v279` to `yalla-v280`), so phones notice the new version.
3. Commit and push to `main`. GitHub runs the tests on a Mac (the same WebKit as the iPhone) and deploys only when every check passes. A failed run keeps the previous version online and shows the failing checks under **Actions**.
4. The next time a friend opens the app online, they get the new version. Nobody needs to re-add it to the Home Screen.

> A friend who is offline keeps the last version that loaded, and updates once back online.

---

## Good to know

- **Backups still matter.** Phones can clear an app's storage, which would wipe a friend's log. The app reminds everyone to export a backup every couple of weeks (**Me → Export**). An encrypted backup needs a passphrase; if encryption can't run, the export is cancelled, so an unprotected file is never saved.
- **It's a web app outside the App Store.** That suits a free, friends-only project: there's no $99/year Apple account and no review. To publish in the App Store later, the same files can be wrapped with a tool called Capacitor.
- **The link is public.** GitHub Pages on a free account is always public, so keeping the app friends-only means not sharing the link widely.
