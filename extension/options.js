// Settings page (also the toolbar popup with ?popup=1). Everything is saved to chrome.storage.local.
const C = self.LETT_CONFIG;
const $ = (id) => document.getElementById(id);
const isPopup = new URLSearchParams(location.search).has('popup');
if (isPopup) document.body.classList.add('popup');

let state = { ...C.DEFAULTS }, savedTimer;
function flash() { $('saved').textContent = 'Saved'; clearTimeout(savedTimer); savedTimer = setTimeout(() => ($('saved').textContent = ''), 1200); }
function save(patch) { Object.assign(state, patch); chrome.storage.local.set(patch, flash); }

// ---- tone ----
C.TONES.forEach((t) => {
  const b = document.createElement('button');
  b.type = 'button'; b.setAttribute('role', 'radio'); b.textContent = t; b.dataset.v = t;
  b.addEventListener('click', () => { save({ tone: t }); paintTone(); });
  $('tones').append(b);
});
function paintTone() { $('tones').querySelectorAll('button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.v === state.tone))); }

// ---- samples + name ----
const samples = [$('s0'), $('s1'), $('s2')];
samples.forEach((ta) => ta.addEventListener('input', () => {
  const next = samples.map((t) => t.value.slice(0, 2000));
  save({ samples: next });
}));
$('name').addEventListener('input', (e) => save({ name: e.target.value.trim().slice(0, 40) }));

chrome.storage.local.get(C.DEFAULTS, (v) => {
  state = { ...C.DEFAULTS, ...v };
  paintTone();
  samples.forEach((t, i) => { t.value = (state.samples || [])[i] || ''; });
  $('name').value = state.name || '';
});

// ---- microphone ----
// Chrome can only show the permission prompt on a visible extension page. Once granted
// here, the offscreen recorder (same extension origin) can use the mic without asking.
function micUi(status) {
  const s = $('micState'), b = $('micBtn');
  s.classList.remove('ok', 'err');
  if (status === 'granted') { s.textContent = 'Microphone allowed. Hold the lett. button in Gmail to talk.'; s.classList.add('ok'); b.hidden = true; }
  else if (status === 'denied') { s.textContent = 'Microphone is blocked for lett. Open chrome://settings/content/microphone, allow lett., then reload this page. You can still type the gist.'; s.classList.add('err'); b.hidden = true; }
  else { s.textContent = 'Allow the microphone once so you can hold the lett. button and talk. Audio is only recorded while you hold it.'; b.hidden = false; }
}
async function checkMic() {
  try {
    const p = await navigator.permissions.query({ name: 'microphone' });
    micUi(p.state);
    p.onchange = () => micUi(p.state);
  } catch (_) { micUi('prompt'); }
}
$('micBtn').addEventListener('click', async () => {
  if (isPopup) { chrome.runtime.openOptionsPage(); window.close(); return; } // prompts don't work well in popups
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((t) => t.stop());
    micUi('granted');
  } catch (e) {
    micUi(e && e.name === 'NotAllowedError' ? 'denied' : 'prompt');
  }
});
checkMic();
