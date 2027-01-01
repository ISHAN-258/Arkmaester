# Arkmaester

AI-powered study productivity platform (Pomodoro, planner, posture tracking, analytics).

## Stack

- **Frontend:** React 19 + Vite (PWA)
- **API:** Express on port `3001`
- **Database:** MongoDB Atlas via `mongodb` driver **7.2**

## Setup

### 1. MongoDB Atlas

1. Create a cluster and database user.
2. **Network Access:** allow your IP (or `0.0.0.0/0` for local dev only).
3. Copy the connection string and URL-encode special characters in the password.

### 2. Environment

```bash
cp .env.example .env
```

Edit `.env` and set `MONGODB_URI`:

```env
MONGODB_URI=mongodb+srv://USER:YOUR_PASSWORD@YOUR_CLUSTER.mongodb.net/arkmaester?retryWrites=true&w=majority&appName=ARKMAESTER
```

Never put `MONGODB_URI` in a `VITE_*` variable — it would be exposed in the browser.

### 3. Install and run

```bash
npm install
npm run dev
```

This starts:

- API at `http://localhost:3001` (`npm run dev:api`)
- Vite at `http://localhost:5173` with `/api` proxied to the API (`npm run dev:web`)

### 4. Verify

```bash
curl http://localhost:3001/api/health
```

Expected: `{"ok":true,"mongodb":true}`

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | API + Vite together |
| `npm run dev:api` | API only |
| `npm run dev:web` | Vite only |
| `npm run start:api` | Production API |
| `npm run build` | Build frontend |

## Deploying on Vercel

`api/index.js` runs the same Express API as a Vercel function, and `vercel.json` sends every `/api/*` request to it. In Vercel → Project → Settings → Environment Variables add `MONGODB_USER`, `MONGODB_PASSWORD` (or `MONGODB_URI`) and `GEMINI_API_KEY`. Optional: `GEMINI_MODEL` (default `gemini-3.5-flash-lite`). In Atlas → Network Access allow `0.0.0.0/0`, because Vercel has no fixed IP.

## Data model

All app data is stored in Atlas collection **`appdata`**, one document per user and key (`tasks`, `subjects`, `sessions`, etc.). The React app reads/writes through `src/utils/storage.js` → `PUT/GET /api/data/:key`.

To use **localStorage only** (offline, no Atlas): set `VITE_USE_API=false` in `.env`.

### Voice planner

Planner → **Tap to speak**: the browser turns speech into text and `POST /api/plan` sends it to Gemini (`GEMINI_API_KEY`), which separates the tasks, sets priority for a student or office worker, due date, time and subject. They go straight to the Task Board, with Undo. If the AI cannot be reached, simple word rules are used and the card says so.

### Focus tracker

MediaPipe BlazePose (posture, head) and Face Mesh (eyes) run in the browser, once a second. `src/utils/pieces.js` turns that into pieces of 10 seconds with a first judgement. After 2 minutes, then every 5, pieces with something unclear go to `POST /api/track/check` as rows of numbers, never pictures. The AI gives one word per piece (work, desk, off, sleepy, away) and its word replaces the first judgement in the score, the report and the distractions. `server/ask.js` tries Groq, Cloudflare and OpenRouter (when their keys are set), then Gemini. `GET /api/track/status` shows who answered and how many made-up rows were judged right.

### Who it is for

The first screen shows a short tour, then asks who the account is for. The answer is fixed for that account:

- **Individual:** student or office worker. They can log in, sign up or skip. Without an account everything stays in the browser and a strip at the top says so.
- **Organisation:** education or office team. The person who makes it is its admin and gets a join code and an invite link (`/?join=CODE`).

Members see what will be shared and agree before they join. The admin then sees weekly totals only (focus time, sessions, subjects, number of tasks and distractions), from the day the person joined. Task text, notes, chats, files and camera are never sent. Only the admin can send a report on WhatsApp, export the list, set batches and post notices.

### Password reset by email

Add `RESEND_API_KEY` and `MAIL_FROM` (for example `ARKMaester <no-reply@yourdomain.in>`, on a domain verified in Resend) and optionally `SITE_URL`. Until then “Forgot password?” says that reset by email is off.

### Accounts and reviews

- **Login:** email + password accounts are stored in the `users` collection, with optional two-step login (authenticator app and backup codes). New passwords are checked against known leaks. Signed-in users' data is saved under their account, so it follows them across devices.
- **Reviews:** stored in the `reviews` collection. New reviews are `pending` until an admin approves them from the account menu → **Review requests**. Admins are set with `ADMIN_EMAILS` (comma-separated; default `ishan2004tripathi@gmail.com`). The old Google Sheet / Apps Script setup (`apps-script/`, `VITE_REVIEWS_URL`) is no longer used.

## Security

- **Passwords:** scrypt (N = 65536) with a salt per user; weak and common ones are refused; older hashes are upgraded at the next login.
- **Sessions:** signed, 30 days, in an `HttpOnly` `Secure` `SameSite=Lax` cookie that scripts cannot read. Changing the password or "Log out everywhere" ends all of them.
- **Limits:** login, sign-up, reviews and every AI route are limited per visitor, counted in MongoDB (`ratelimits`, addresses stored as a hash).
- **Other websites** cannot call the API (origin check, JSON only). Add trusted ones with `ALLOWED_ORIGINS`.
- **Pages:** strict Content-Security-Policy, HSTS, no framing, camera and microphone for this site only (`vercel.json`). The pose library is pinned with an integrity hash.
- **Input:** keys and sizes are checked, operator-like keys are refused, errors never show internals, CSV exports cannot carry formulas.
- **Your data:** account menu → Security and data: change password, log out everywhere, download or delete everything.
- **Admin:** nobody can sign up with an address from `ADMIN_EMAILS`. To create that account the first time, set `ALLOW_ADMIN_SIGNUP=true`, sign up, then remove it.

Optional env: `AUTH_SECRET` (32+ random characters). Without it a random key is made once and kept in the database.

Found a problem? Please report it privately through GitHub (Security → Report a vulnerability), not in a public issue.
