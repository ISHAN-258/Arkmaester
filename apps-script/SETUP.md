# Reviews on Google Sheets — setup

1. Create a new Google Sheet, e.g. **ARKMaester Reviews**.
2. **Extensions → Apps Script** → replace everything in `Code.gs` with [`Code.gs`](Code.gs) → **Save**.
3. **Deploy → New deployment** → type **Web app** → Execute as **Me**, Who has access **Anyone** → **Deploy** → allow access.
4. Copy the **Web app URL** (ends in `/exec`).
5. Vercel → arkmaester project → **Settings → Environment Variables** → add
   `VITE_REVIEWS_URL` = that URL → **Deployments → ⋯ → Redeploy**.

New reviews arrive with **Approved** unticked. Tick the box to show a review on the site, untick to hide it.
