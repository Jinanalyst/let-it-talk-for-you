# lett. — Let it talk for you

Presale landing page for lett.: talk for three seconds, and lett. writes the whole reply in your voice.

- `index.html` — single static page, no build step. Deploy by uploading it to any static host (e.g. Hostinger `public_html`).
- Launch target: Q2 2027 (refund deadline June 30, 2027).

## Still to fill before going live
- Waitlist emails are stored in Supabase (Lett.live project in Opinionomics, table `lett_waitlist`, insert-only for visitors).
- `[FIRST APPS]` — apps supported at launch
- Founding pass checkout: Polar (ChainLabs org), link in index.html. Free waitlist stays as a fallback.

## Chrome extension for Gmail (`extension/`)
MV3 extension (v0.2). Adds a **lett.** button next to Send in every Gmail compose window.
- **Hold** the button and say the gist; **click** it to type instead.
- It reads the recent messages of the open thread (sender + text, quoted history removed), sends them with the gist, your style samples and tone to `draft-reply`, and inserts the draft at the top of the reply box. It never clicks Send.
- Mic: granted once on the settings page (opens on install); recording runs in an offscreen document (`USER_MEDIA`), audio is transcribed server-side (Groq Whisper).
- Gmail DOM selectors live only in `extension/selectors.js`.
- Settings (samples, default tone, sign-off name, random install ID) are in `chrome.storage.local`.

Load it: chrome://extensions → Developer mode → Load unpacked → select the `extension` folder.

## Backend (Supabase project lmvqrjmcefxddonahnar)
- `lett-reply`: used by app.html (unchanged).
- `draft-reply` (live URL slug: `hyper-service`, auto-assigned by the dashboard): used by the extension. `POST /hyper-service` (draft) and `POST /hyper-service/transcribe` (speech-to-text). Daily limit per install ID via `public.lett_usage` (migration `002_lett_usage.sql`). Deploy: `supabase db push` (or run the SQL), then update the code in the dashboard editor of the `hyper-service` function (a CLI deploy of `draft-reply` would create a second function under a new URL). Keep Verify JWT off. Uses the existing `GROQ_API_KEY` secret.
