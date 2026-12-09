// Offscreen document (reason USER_MEDIA): records the spoken gist.
// The mic permission belongs to the extension origin and is granted once on the
// settings page; an offscreen document cannot show a permission prompt itself.
let stream = null, recorder = null, chunks = [], starting = null;

function release() {
  if (stream) stream.getTracks().forEach((t) => t.stop()); // turns the mic indicator off
  stream = null; recorder = null; chunks = [];
}

async function start() {
  if (recorder) return { ok: true };
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  } catch (e) {
    release();
    return { ok: false, error: e && e.name === 'NotAllowedError' ? 'mic_permission' : 'mic_unavailable' };
  }
  const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'].find((m) => MediaRecorder.isTypeSupported(m)) || '';
  recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
  chunks = [];
  recorder.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
  recorder.start(250);
  return { ok: true };
}

async function stop() {
  if (starting) await starting; // the user let go before the mic finished opening
  if (!recorder) return { ok: false, error: 'not_recording' };
  const r = recorder;
  const done = new Promise((res) => { r.onstop = res; });
  r.stop();
  await done;
  const mime = r.mimeType || 'audio/webm';
  const blob = new Blob(chunks, { type: mime });
  release();
  if (blob.size < 2000) return { ok: false, error: 'too_short' };
  const dataUrl = await new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(fr.result);
    fr.onerror = () => rej(fr.error);
    fr.readAsDataURL(blob);
  });
  return { ok: true, dataUrl, mime };
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || msg.target !== 'offscreen') return;
  let p;
  if (msg.type === 'start') { starting = start(); p = starting.finally(() => { starting = null; }); }
  else if (msg.type === 'stop') p = stop();
  else if (msg.type === 'cancel') {
    p = Promise.resolve(starting).then(() => {
      if (recorder) { try { recorder.stop(); } catch (_) {} }
      release();
      return { ok: true };
    });
  }
  else return;
  p.then(sendResponse, (e) => sendResponse({ ok: false, error: String(e && e.message || e) }));
  return true;
});
