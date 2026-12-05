# Google Drive sync — one-time setup

Drive sync needs two things: the app must be **hosted at an https:// address**, and it needs a **Google OAuth client ID** that allows sign-in from that address. Opened as a local file, the app works as before without sync.

Time needed: about 15 minutes.

## 1. Host the app

Pick one.

**A. GitHub Pages (simplest).** Free GitHub Pages needs a **public** repository (private repos need a paid plan). The repo only holds code; your chess data never goes into it.
1. Repo → Settings → General → Danger zone → Change visibility → Public (skip if you have a paid plan).
2. Settings → Pages → Build and deployment → Source: *Deploy from a branch*, Branch: `main`, folder `/ (root)` → Save.
3. After a minute the app is at `https://edreijers-ship-it.github.io/Chess_tracker/`.
   The address to allow in step 2 below (the *origin*) is `https://edreijers-ship-it.github.io`.

**B. Keep the repo private:** use a free static host that deploys from a private GitHub repo, such as Cloudflare Pages or Netlify. No build command, output directory `/`. Use the `https://…` address they give you as the origin.

## 2. Create the Google OAuth client ID

1. Go to <https://console.cloud.google.com/> and sign in with the Google account whose Drive should hold the data.
2. Create a project, e.g. "Chess Tracker".
3. **APIs & Services → Library →** search "Google Drive API" → **Enable**.
4. **Google Auth Platform** (or "OAuth consent screen"):
   - Branding: app name "Chess Tracker", your email as support and developer contact.
   - Audience: *External*. Leave it in **Testing** and add every Google account that will sign in (yours, your son's if he uses his own) under **Test users**.
   - Data access: add the scope `https://www.googleapis.com/auth/drive.file` (listed as non-sensitive).
5. **Clients → Create client →** Application type *Web application*, name "Chess Tracker web".
   - **Authorized JavaScript origins:** your origin from step 1, e.g. `https://edreijers-ship-it.github.io` (no path, no trailing slash).
   - No redirect URIs needed.
6. Copy the **Client ID** (looks like `1234…apps.googleusercontent.com`). It is not a secret.

## 3. Put the client ID in the app

In `chess-progress-tracker.html`, set:

```js
const GOOGLE_CLIENT_ID = "1234…apps.googleusercontent.com";
```

Commit to `main`. (Or send the client ID to Claude and it will open the PR.)

## 4. Connect each device

1. Open the hosted address. Your existing data from the local file is **not** there yet, because each address has its own browser storage. On the device that has your data, open the old file, click **Export JSON**, then on the hosted app click **Import JSON**.
2. Click **Connect Google Drive** in the header and sign in. Google will say the app is unverified (expected in Testing mode) → Continue.
3. The app creates `chess-progress-data.json` in your Drive and keeps it in sync.
4. On every other device: open the same address, click **Connect Google Drive**, sign in with the **same Google account**. Data appears after the first sync.

## How it behaves

- Syncs when the page opens, about 2 seconds after each change, when you return to the tab, and on **Sync now**.
- Works offline; changes sync next time you're online and signed in.
- Google sign-in lasts about an hour. After that the header shows **Sign in to sync**; one click renews it.
- If two devices change the same entry, the most recent change wins. Deletes are synced too.
- **Disconnect** stops syncing on that device only. Data stays on the device and in Drive.
- The app can only see files it created in your Drive (`drive.file` scope), nothing else.
