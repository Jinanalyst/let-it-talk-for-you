// Calls the lett. reply API for the content script (extension context avoids page CORS).
const API = 'https://lmvqrjmcefxddonahnar.supabase.co/functions/v1/lett-reply';

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type !== 'lett-draft') return;
  (async () => {
    try {
      const r = await fetch(API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(msg.payload),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.reply) return sendResponse({ ok: false, error: j.error || 'failed' });
      sendResponse({ ok: true, reply: j.reply });
    } catch (e) {
      sendResponse({ ok: false, error: 'network' });
    }
  })();
  return true; // keep the channel open for the async reply
});
