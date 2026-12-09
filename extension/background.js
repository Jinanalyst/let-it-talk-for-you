// lett. service worker: owns the network calls and the offscreen recorder.
// It never touches Gmail's Send button; it only returns text to the content script.
importScripts('config.js');
const C = self.LETT_CONFIG;
const OFFSCREEN = 'offscreen.html';

// ---------- install ID (random, used only for the daily usage limit) ----------
async function installId() {
  const { installId: id } = await chrome.storage.local.get('installId');
  if (id) return id;
  const fresh = crypto.randomUUID();
  await chrome.storage.local.set({ installId: fresh });
  return fresh;
}

chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  await installId();
  // First install: open settings so the user grants the mic once and pastes samples.
  if (reason === 'install') chrome.runtime.openOptionsPage();
});

// ---------- offscreen recorder ----------
let creating = null;
async function ensureOffscreen() {
  const has = await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] });
  if (has.length) return;
  if (!creating) {
    creating = chrome.offscreen.createDocument({
      url: OFFSCREEN,
      reasons: ['USER_MEDIA'],
      justification: 'Record the spoken gist while the user holds the lett. button.',
    }).finally(() => { creating = null; });
  }
  await creating;
}
const toOffscreen = (type) => chrome.runtime.sendMessage({ target: 'offscreen', type });

// ---------- API ----------
async function api(path, init) {
  const id = await installId();
  let r;
  try {
    r = await fetch(C.API_BASE + path, { ...init, headers: { ...(init.headers || {}), 'x-lett-install': id } });
  } catch (_) {
    return { ok: false, error: 'network' };
  }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) return { ok: false, error: j.error || 'failed' };
  return { ok: true, ...j };
}

async function transcribe(dataUrl, mime) {
  const blob = await (await fetch(dataUrl)).blob();
  const form = new FormData();
  form.append('audio', blob, mime.includes('ogg') ? 'gist.ogg' : 'gist.webm');
  return api('/transcribe', { method: 'POST', body: form });
}

async function draft(payload) {
  const { tone, samples, name } = await chrome.storage.local.get(C.DEFAULTS);
  const body = {
    thread: payload.thread || [],
    subject: payload.subject || '',
    gist: payload.gist,
    tone: payload.tone || tone,
    samples: (samples || []).filter((s) => s && s.trim()),
    name: name || '',
    previous: payload.previous || '',
    tweak: payload.tweak || '',
  };
  return api('', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
}

// ---------- messages from the content script ----------
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || msg.target === 'offscreen') return; // meant for the offscreen document
  const run = async () => {
    switch (msg.type) {
      case 'lett:rec-start':
        await ensureOffscreen();
        return toOffscreen('start');
      case 'lett:rec-stop': {
        const res = await toOffscreen('stop').catch(() => null);
        if (!res || !res.ok) return res || { ok: false, error: 'no_audio' };
        return transcribe(res.dataUrl, res.mime);
      }
      case 'lett:rec-cancel':
        return toOffscreen('cancel').catch(() => ({ ok: true }));
      case 'lett:draft':
        return draft(msg.payload || {});
      case 'lett:open-options':
        chrome.runtime.openOptionsPage();
        return { ok: true };
      default:
        return { ok: false, error: 'unknown' };
    }
  };
  run().then(sendResponse, (e) => sendResponse({ ok: false, error: String(e && e.message || e) }));
  return true; // async response
});
