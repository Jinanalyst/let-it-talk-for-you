// lett. for Gmail: adds a lett. button to every compose toolbar.
//   Hold the button and talk  -> the gist is transcribed and the reply is drafted.
//   Click it                  -> type the gist instead.
// The draft is only inserted into the compose box. lett. never clicks Send.
(() => {
  if (self.__lettLoaded) return;
  self.__lettLoaded = true;

  const C = self.LETT_CONFIG;
  const G = self.LETT_GMAIL;
  const MARK = 'data-lett';

  const send = (type, payload) =>
    new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage({ type, payload }, (res) => {
          if (chrome.runtime.lastError) resolve({ ok: false, error: 'extension_reloaded' });
          else resolve(res || { ok: false, error: 'failed' });
        });
      } catch (_) {
        resolve({ ok: false, error: 'extension_reloaded' });
      }
    });

  const ERRORS = {
    daily_limit: 'You’ve reached today’s limit. It resets at midnight UTC.',
    rate_limited: 'Busy right now. Try again in a moment.',
    mic_permission: 'lett. needs microphone access. Allow it once in settings, then try again.',
    mic_unavailable: 'No microphone found. Type the gist instead.',
    too_short: 'Too short. Hold the button the whole time you talk.',
    empty_transcript: 'Didn’t catch that. Try again or type the gist.',
    not_configured: 'lett. is being set up. Try again soon.',
    network: 'No connection. Check your internet and try again.',
    extension_reloaded: 'lett. was updated. Reload Gmail to keep going.',
  };
  const errText = (e) => ERRORS[e] || 'Something went wrong. Try again.';

  // ---------- popover (one, shared; shadow DOM keeps Gmail's CSS out) ----------
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;z-index:2147483000;display:none';
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `
<style>
*{box-sizing:border-box;font-family:Inter,system-ui,-apple-system,'Segoe UI',sans-serif}
.p{width:360px;max-height:min(560px,calc(100vh - 24px));overflow:auto;background:#0C0C0E;color:#F2F2F0;border:1px solid #26262C;border-radius:18px;padding:14px;box-shadow:0 18px 60px rgba(0,0,0,.4);display:flex;flex-direction:column;gap:10px}
.hd{display:flex;justify-content:space-between;align-items:center}
.logo{font-weight:800;font-size:18px}.logo b{color:#C6F36B}
.x{border:0;background:none;color:#9A9A95;font-size:16px;cursor:pointer;width:32px;height:32px;border-radius:8px}
.ctx{font-size:12px;color:#9A9A95;line-height:1.4}
.ctx b{color:#F2F2F0;font-weight:600}
.rec{display:none;align-items:center;gap:10px;background:#2A1710;border:1px solid #FF8A5B;color:#FFB79B;border-radius:12px;padding:10px 12px;font-size:13px;font-weight:600}
.rec.on{display:flex}
.rec i{width:10px;height:10px;border-radius:50%;background:#FF8A5B;animation:pulse 1s infinite}
@keyframes pulse{50%{opacity:.35}}
@media (prefers-reduced-motion:reduce){.rec i{animation:none}}
label{font-size:12px;color:#9A9A95;font-weight:600}
textarea{width:100%;min-height:64px;max-height:140px;resize:vertical;background:#18181C;border:1px solid #26262C;border-radius:12px;color:#F2F2F0;font-size:14px;line-height:1.45;padding:10px 12px;outline:none}
select{height:38px;background:#18181C;border:1px solid #26262C;border-radius:10px;color:#F2F2F0;font-size:13px;padding:0 8px}
.row{display:flex;gap:8px;align-items:center;justify-content:space-between}
.go{height:40px;padding:0 16px;border:0;border-radius:12px;background:#C6F36B;color:#0C0C0E;font-weight:800;font-size:14px;cursor:pointer}
.go:disabled{opacity:.5;cursor:default}
.out{display:none;flex-direction:column;gap:8px}
.out.on{display:flex}
.draft{background:#18181C;border:1px solid #26262C;border-radius:12px;padding:10px 12px;font-size:13px;line-height:1.5;white-space:pre-wrap;max-height:160px;overflow:auto;color:#D8D8D4}
.chips{display:flex;gap:6px;flex-wrap:wrap}
.chip{height:32px;padding:0 12px;border-radius:999px;border:1px solid #26262C;background:#18181C;color:#F2F2F0;font-weight:600;font-size:12px;cursor:pointer}
.note{font-size:12px;color:#9A9A95;min-height:16px;line-height:1.4}
.note.err{color:#FF8A5B}
.link{border:0;background:none;color:#C6F36B;font-weight:700;font-size:12px;cursor:pointer;padding:0;text-decoration:underline}
button:focus-visible,textarea:focus-visible,select:focus-visible{outline:2px solid #C6F36B;outline-offset:2px}
</style>
<div class="p" role="dialog" aria-label="lett. reply">
  <div class="hd"><div class="logo">lett<b>.</b></div><button class="x" id="close" aria-label="Close">✕</button></div>
  <div class="ctx" id="ctx"></div>
  <div class="rec" id="rec" role="status"><i></i><span>Listening… let go when you’re done.</span></div>
  <label for="gist">The gist of your reply</label>
  <textarea id="gist" placeholder="e.g. yes to Thursday, I’ll send the deck tonight"></textarea>
  <div class="row">
    <select id="tone" aria-label="Tone"></select>
    <button class="go" id="go">Write reply</button>
  </div>
  <div class="out" id="out" aria-live="polite">
    <div class="draft" id="draft"></div>
    <div class="chips">
      <button class="chip" data-tweak="Make it shorter.">Shorter</button>
      <button class="chip" data-tweak="Make it warmer and friendlier.">Warmer</button>
      <button class="chip" data-tweak="Make it more formal and professional.">More formal</button>
      <button class="chip" id="remove">Remove draft</button>
    </div>
  </div>
  <div class="note" id="note" role="status"></div>
</div>`;
  document.documentElement.appendChild(host);
  const $ = (id) => root.getElementById(id);
  C.TONES.forEach((t) => { const o = document.createElement('option'); o.textContent = t; $('tone').append(o); });
  chrome.storage.local.get(C.DEFAULTS, (v) => { $('tone').value = v.tone; });

  // Keep Gmail keyboard shortcuts from firing while typing in the popover.
  ['keydown', 'keypress', 'keyup'].forEach((ev) => root.addEventListener(ev, (e) => {
    e.stopPropagation();
    if (ev === 'keydown' && e.key === 'Escape') closePop();
  }));

  // state for the compose window the popover is attached to
  let cur = null; // { btn, body, inserted, last }
  let busy = false;

  function note(text, isErr, action) {
    const n = $('note');
    n.textContent = text || '';
    n.classList.toggle('err', !!isErr);
    if (action) {
      const b = document.createElement('button');
      b.className = 'link';
      b.textContent = action.label;
      b.addEventListener('click', action.run);
      n.append(' ', b);
    }
  }
  function showError(e) {
    note(errText(e), true, e === 'mic_permission' ? { label: 'Open settings', run: () => send('lett:open-options') } : null);
  }

  function place() {
    if (!cur || host.style.display === 'none') return;
    const r = cur.btn.getBoundingClientRect();
    const w = 360;
    host.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + 'px';
    // Open above the button (compose toolbars usually sit at the bottom); if there is more
    // room below, open below. Either way the panel scrolls inside the space it gets.
    const above = r.top - 16, below = innerHeight - r.bottom - 16;
    const panel = root.querySelector('.p');
    if (above >= 360 || above >= below) {
      host.style.top = '';
      host.style.bottom = Math.max(8, innerHeight - r.top + 8) + 'px';
      panel.style.maxHeight = Math.min(560, Math.max(160, above)) + 'px';
    } else {
      host.style.bottom = '';
      host.style.top = (r.bottom + 8) + 'px';
      panel.style.maxHeight = Math.min(560, Math.max(160, below)) + 'px';
    }
  }
  addEventListener('resize', place);
  addEventListener('scroll', place, true);

  function refreshContext() {
    const { subject, messages } = G.readThread(C.THREAD_MESSAGES);
    const ctx = $('ctx');
    ctx.textContent = '';
    if (!messages.length) { ctx.textContent = 'New message: no thread to read. lett. will write from your gist only.'; return; }
    const lastFrom = messages[messages.length - 1].from.replace(/\s*<[^>]+>$/, '');
    ctx.append('Replying to ');
    const b = document.createElement('b'); b.textContent = lastFrom; ctx.append(b);
    ctx.append(` · reading ${messages.length} message${messages.length > 1 ? 's' : ''}${subject ? ' in “' + subject.slice(0, 60) + '”' : ''}`);
  }

  function openPop(entry) {
    if (cur && cur.btn !== entry.btn) resetOutput();
    cur = entry;
    host.style.display = 'block';
    place();
    refreshContext();
  }
  function closePop() {
    host.style.display = 'none';
    note('');
  }
  function resetOutput() {
    $('out').classList.remove('on');
    $('draft').textContent = '';
    $('gist').value = '';
  }
  $('close').addEventListener('click', closePop);
  document.addEventListener('pointerdown', (e) => {
    if (host.style.display === 'none') return;
    const path = e.composedPath();
    if (path.includes(host) || (cur && path.includes(cur.btn))) return;
    closePop();
  }, true);

  // ---------- inserting into the compose body (never sending) ----------
  function textToNodes(text) {
    const wrap = document.createElement('div');
    wrap.setAttribute('data-lett-draft', '');
    text.split('\n').forEach((line) => {
      const d = document.createElement('div');
      if (line) d.textContent = line; else d.append(document.createElement('br'));
      wrap.append(d);
    });
    return wrap;
  }
  function insertDraft(entry, text) {
    const body = entry.body && entry.body.isConnected ? entry.body : null;
    if (!body) return false;
    const fresh = textToNodes(text);
    if (entry.inserted && entry.inserted.isConnected) {
      entry.inserted.replaceWith(fresh);
    } else {
      // Put the draft at the top, above any signature or quoted history.
      const spacer = document.createElement('div');
      spacer.append(document.createElement('br'));
      body.insertBefore(spacer, body.firstChild);
      body.insertBefore(fresh, spacer);
    }
    entry.inserted = fresh;
    body.dispatchEvent(new InputEvent('input', { bubbles: true })); // lets Gmail autosave the draft
    body.focus();
    const sel = getSelection(), range = document.createRange();
    range.selectNodeContents(fresh); range.collapse(false);
    sel.removeAllRanges(); sel.addRange(range);
    return true;
  }
  $('remove').addEventListener('click', () => {
    if (!cur) return;
    if (cur.inserted && cur.inserted.isConnected) {
      const next = cur.inserted.nextSibling;
      cur.inserted.remove();
      if (next && next.nodeName === 'DIV' && next.textContent === '' && next.querySelector('br')) next.remove();
      cur.body.dispatchEvent(new InputEvent('input', { bubbles: true }));
    }
    cur.inserted = null; cur.last = '';
    $('out').classList.remove('on');
    note('Draft removed.');
  });

  // ---------- drafting ----------
  async function writeReply(tweak) {
    if (!cur || busy) return;
    const gist = $('gist').value.trim();
    if (!gist) { note('Say or type the gist first.', true); $('gist').focus(); return; }
    busy = true; $('go').disabled = true;
    note(tweak ? 'Rewriting…' : 'Reading the thread and writing in your style…');
    const { subject, messages } = G.readThread(C.THREAD_MESSAGES);
    const res = await send('lett:draft', {
      thread: messages, subject, gist, tone: $('tone').value,
      previous: tweak ? cur.last : '', tweak: tweak || '',
    });
    busy = false; $('go').disabled = false;
    if (!res.ok || !res.reply) { showError(res.error); return; }
    cur.last = res.reply;
    $('draft').textContent = res.reply;
    $('out').classList.add('on');
    place();
    if (insertDraft(cur, res.reply)) note('Inserted into your reply. Read it over, then press Send yourself.');
    else note('The compose window closed. Copy the draft above if you still need it.', true);
  }
  $('go').addEventListener('click', () => writeReply());
  $('gist').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); writeReply(); } });
  root.querySelectorAll('[data-tweak]').forEach((b) => b.addEventListener('click', () => { if (cur && cur.last) writeReply(b.dataset.tweak); }));

  // ---------- push-to-talk ----------
  let rec = null; // { entry, timer, autoStop, started }
  async function startTalk(entry) {
    openPop(entry);
    resetOutput();
    $('rec').classList.add('on');
    entry.btn.classList.add('on');
    note('');
    const mine = { entry, autoStop: setTimeout(() => stopTalk(), C.MAX_RECORD_MS), startP: send('lett:rec-start') };
    rec = mine;
    const res = await mine.startP;
    if (!res.ok) {
      clearTimeout(mine.autoStop);
      if (rec === mine) rec = null;
      $('rec').classList.remove('on'); entry.btn.classList.remove('on');
      showError(res.error);
    }
  }
  async function stopTalk() {
    if (!rec) return;
    const { entry, autoStop, startP } = rec;
    rec = null;
    clearTimeout(autoStop);
    $('rec').classList.remove('on'); entry.btn.classList.remove('on');
    const started = await startP; // released before the mic finished opening
    if (!started.ok) return;      // startTalk already showed the error
    note('Turning your words into text…');
    const res = await send('lett:rec-stop');
    if (!res.ok) { showError(res.error); return; }
    const text = (res.text || '').trim();
    if (!text) { showError('empty_transcript'); return; }
    $('gist').value = text;
    writeReply();
  }

  function wireButton(btn, entry) {
    let holdTimer = null, pressed = false;
    const down = (e) => {
      if (pressed || busy) return;
      pressed = true;
      e.preventDefault(); // keep focus in Gmail's compose box
      holdTimer = setTimeout(() => { holdTimer = null; startTalk(entry); }, C.HOLD_MS);
    };
    const up = () => {
      if (!pressed) return;
      pressed = false;
      if (holdTimer) { // short press: open the text box
        clearTimeout(holdTimer); holdTimer = null;
        openPop(entry);
        $('gist').focus();
      } else {
        stopTalk();
      }
    };
    btn.addEventListener('pointerdown', (e) => { if (e.button === 0) { btn.setPointerCapture(e.pointerId); down(e); } });
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointercancel', up);
    btn.addEventListener('keydown', (e) => {
      if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.stopPropagation(); down(e); }
    });
    btn.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.stopPropagation(); up(); } });
  }

  // ---------- the button in each compose toolbar ----------
  const BTN_CSS = `
:host{display:inline-block;vertical-align:middle;margin-left:8px}
.b{height:36px;padding:0 14px 0 12px;border-radius:18px;border:0;background:#0C0C0E;color:#F2F2F0;font:700 14px Inter,system-ui,sans-serif;display:flex;align-items:center;gap:8px;cursor:pointer;user-select:none;touch-action:none}
.b i{width:8px;height:8px;border-radius:50%;background:#C6F36B}
.b.on{background:#FF8A5B;color:#0C0C0E}.b.on i{background:#0C0C0E}
.b:focus-visible{outline:2px solid #C6F36B;outline-offset:2px}`;

  function attach(toolbar) {
    toolbar.setAttribute(MARK, '1');
    const body = G.composeBodyFor(toolbar);
    if (!body) return;
    const slot = G.buttonSlot(toolbar);
    const cell = document.createElement('td');
    cell.setAttribute(MARK, 'cell');
    const span = document.createElement('span');
    const sr = span.attachShadow({ mode: 'open' });
    sr.innerHTML = `<style>${BTN_CSS}</style><div class="b" role="button" tabindex="0" title="Hold to talk · click to type" aria-label="lett.: hold to say the gist, or click to type it"><i></i>lett.</div>`;
    const btn = sr.querySelector('.b');
    cell.append(span);
    if (slot.after) slot.after.after(cell); else slot.parent.prepend(cell);
    const entry = { btn, body, inserted: null, last: '' };
    // Pointer events are retargeted to the shadow host, so wire the inner element directly.
    wireButton(btn, entry);
  }

  let queued = false;
  function scan() {
    queued = false;
    G.findNewComposeToolbars(MARK).forEach(attach);
    if (cur && !cur.btn.isConnected) { closePop(); cur = null; }
  }
  new MutationObserver(() => {
    if (!queued) { queued = true; setTimeout(scan, 250); }
  }).observe(document.body, { childList: true, subtree: true });
  scan();
})();
