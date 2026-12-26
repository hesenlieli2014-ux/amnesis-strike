# Amnesis Strike — free Render deployment

## What this deploys
- Vite-built browser game (`index.html` and `game.html`)
- Node.js HTTP server
- WebSocket multiplayer relay at `/mp`
- Gifts/admin API

## Before pushing to GitHub
1. Create a **new private GitHub repository** for this game.
2. Upload the contents of this folder (not the ZIP itself).
3. Confirm `.env.admin`, `.env*` real secret files, `gifts.json`, `node_modules/`, and `dist/` are NOT committed.
4. Keep the repository private if you do not own or have permission to redistribute every included model, texture, sound, and other asset.
5. Do not commit any admin key. The included `.env.example` is only a placeholder.

## Deploy on Render
1. Open https://dashboard.render.com/ and choose **New > Blueprint** if using `render.yaml`, or **New > Web Service** and connect the repository.
2. Choose the `amnesis-strike` repository and branch.
3. Select the **Free** instance plan.
4. Set `ADMIN_KEY` to a new long random secret. Do not reuse the old local `.env.admin` key.
5. Set `GOOGLE_CLIENT_ID` to your Google OAuth 2.0 Client ID (from the Google Cloud Console). You also need to add your Render origin (e.g. `https://amnesis-strike-....onrender.com`) as an authorized JavaScript origin in the Google Cloud Console, or sign-in will fail.
6. Deploy. Render uses:
   - Build: `npm ci && npm run build`
   - Start: `npm start`
   - Health check: `/healthz`
6. Open the assigned `https://amnesis-strike-....onrender.com` URL. The game client chooses `wss://` automatically on HTTPS and connects to `/mp`.

## Free-tier notes
- Free services sleep after 15 minutes without HTTP requests or inbound WebSocket messages. The first player after sleep may wait about a minute for wake-up.
- Free instances can restart. The game currently stores admin-gift data in a local `gifts.json`; free instances do not provide durable local storage, so gift changes can be lost after a restart/redeploy. Add a persistent database before relying on permanent player inventories.
- The relay code currently allows at most **2 connected players per room** (host + one guest). Bots remain part of the host's game; this is not yet a larger public matchmaking server.
- Free hosting is suitable for a test/community launch, not guaranteed always-on production service.

## Local test before publishing
Run:
```bash
npm ci
npm run build
npm start
```
Then visit `http://localhost:8080/` and check `http://localhost:8080/healthz`.
