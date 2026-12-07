# lett. — Let it talk for you

Presale landing page for lett.: talk for three seconds, and lett. writes the whole reply in your voice.

- `index.html` — single static page, no build step. Deploy by uploading it to any static host (e.g. Hostinger `public_html`).
- Launch target: Q2 2027 (refund deadline June 30, 2027).

## Still to fill before going live
- Waitlist emails are stored in Supabase (Lett.live project in Opinionomics, table `lett_waitlist`, insert-only for visitors).
- `[FIRST APPS]` — apps supported at launch
- Founding pass checkout: Polar (ChainLabs org), link in index.html. Free waitlist stays as a fallback.

## Chrome extension for Gmail (`extension/`)
Prototype MV3 extension: adds a lett. button in Gmail that reads the open email, takes your spoken gist, drafts the reply via the `lett-reply` function and inserts it into Gmail's reply box. No Gmail API, nothing is sent automatically.
Load it: chrome://extensions → Developer mode → Load unpacked → select the `extension` folder.
