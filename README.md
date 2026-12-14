# In This Town robot

GitHub writes, voices and films "In this town…" Shorts starring Milo and Kai, and uploads them to your
YouTube channel as **Private**:
- **Boost period** (until the `BOOST_UNTIL` date, default 2027-01-02): 3 Shorts a day, at 7 AM, 12 PM and 6 PM Chicago time.
- **After that:** 1 Short a day at 7 AM. To change the date, add a repository **variable** `BOOST_UNTIL` (for example `2027-01-09`).
- GitHub sometimes starts scheduled runs late or skips them, so the robot checks every hour and makes any video that is due but missing (within 10 hours). It never makes the same slot twice.
- **Every Sunday at 2 PM:** a widescreen compilation of all the week's Shorts, with chapters (workflow "Weekly compilation").
You open YouTube Studio, watch it, and press **Publish** (or schedule it).

Everything here is free: GitHub Actions minutes for private repos (2,000/month; one episode uses about 5–8),
the Kokoro voice model, and Google's free YouTube API quota (one upload a day uses 1,600 of 10,000 units).

## Where episodes come from
1. `episodes/bank/*.json`, filmed in order. Each one is used once (tracked in `episodes/published.json`).
2. When the bank runs out, and a free `GEMINI_API_KEY` secret is set, Gemini writes a brand-new episode
   using the house style (`src/prompt.js`). Without the key, the robot stops when the bank is empty.

## One-time Google setup (about 15 minutes)
1. Go to https://console.cloud.google.com → create a project called `in-this-town`.
2. **APIs & Services → Library** → search **YouTube Data API v3** → **Enable**.
3. **Google Auth Platform** (OAuth consent screen) → Get started → App name `In This Town robot`,
   your email, Audience **External** → Create.
   - **Audience** → **Publish app** → Confirm (status becomes *In production*).
     This matters: in *Testing* mode the login dies every 7 days.
   - You do NOT need to submit for verification. Google shows an "unverified app" warning that only you will see.
4. **Clients** → Create client → type **Web application** → under *Authorized redirect URIs* add
   `https://developers.google.com/oauthplayground` → Create. Keep the Client ID and Client secret open.
5. Open https://developers.google.com/oauthplayground
   - Gear icon (top right) → tick **Use your own OAuth credentials** → paste Client ID and secret.
   - In "Input your own scopes" paste `https://www.googleapis.com/auth/youtube.upload` → **Authorize APIs**.
   - Sign in with the Google account that owns your YouTube channel (pick the channel if asked).
     On "Google hasn't verified this app" click **Advanced → Go to In This Town robot** → Continue.
   - Click **Exchange authorization code for tokens** → copy the **Refresh token**.
6. In this GitHub repo: **Settings → Secrets and variables → Actions → New repository secret**, add:
   - `YT_CLIENT_ID`
   - `YT_CLIENT_SECRET`
   - `YT_REFRESH_TOKEN`
   - optional `GEMINI_API_KEY` (free from https://aistudio.google.com/apikey)

Never paste these into a chat or a file in the repo.

## Run it now
**Actions → Daily episode → Run workflow.** Leave *Upload* ticked to send it to YouTube, or untick it for a
test film (download it from the run page under *Artifacts*). You can also type an idea, or a bank number like `003`.

## Notes
- Videos made through the API by an unaudited Google project are always Private. That is your review step.
- Made for kids: off by default. To change it, add a repository **variable** `MADE_FOR_KIDS` = `true`.
- To change the time, edit the `cron` line in `.github/workflows/daily.yml` (it is in UTC).
- Run locally: `npm ci`, put the two model files in `models/`, have ffmpeg installed, then `npm run make`.
