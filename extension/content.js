// lett. for Gmail — floating panel that drafts a reply to the open email.
(() => {
  if (window.__lettLoaded) return;
  window.__lettLoaded = true;

  const DEF = { length: 'auto', formality: 3, emoji: 'match', language: 'same', greeting: true, name: '', samples: '' };
  let prefs = { ...DEF };
  chrome.storage.sync.get(DEF, (v) => { prefs = { ...DEF, ...v }; });
  chrome.storage.onChanged.addListener((ch) => { for (const k in ch) prefs[k] = ch[k].newValue; });

  // ---------- Gmail reading helpers (best effort; Gmail markup changes over time) ----------
  const visible = (el) => !!el && el.offsetParent !== null && el.getClientRects().length > 0;
  function openEmail() {
    const bodies = [...document.querySelectorAll('div.a3s')].filter(visible);
    if (!bodies.length) return null;
    const body = bodies[bodies.length - 1];
    const text = (body.innerText || '').replace(/\n{3,}/g, '\n\n').trim().slice(0, 4000);
    const senders = [...document.querySelectorAll('span.gD')].filter(visible);
    const s = senders[senders.length - 1];
    const sender = s ? (s.getAttribute('name') || s.textContent || '').trim() : '';
    const subjEl = [...document.querySelectorAll('h2.hP')].find(visible);
    return { text, sender, subject: subjEl ? subjEl.textContent.trim() : '' };
  }
  function replyBox() {
    const boxes = [...document.querySelectorAll('div[contenteditable="true"][role="textbox"]')].filter(visible);
    return boxes[boxes.length - 1] || null;
  }
  function clickReply() {
    const btn = [...document.querySelectorAll('span.ams.bkH, [role="button"][data-tooltip="Reply"], [role="button"][data-tooltip="답장"]')].find(visible);
    if (btn) { btn.click(); return true; }
    return false;
  }
  const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  async function insertIntoReply(text) {
    let box = replyBox();
    if (!box && clickReply()) {
      for (let i = 0; i < 20 && !box; i++) { await new Promise((r) => setTimeout(r, 150)); box = replyBox(); }
    }
    if (!box) return false;
    box.focus();
    const html = esc(text).split('\n').map((l) => l || '<br>').map((l) => (l === '<br>' ? '<div><br></div>' : `<div>${l}</div>`)).join('');
    if (!document.execCommand('insertHTML', false, html)) document.execCommand('insertText', false, text);
    return true;
  }

  // ---------- UI (shadow DOM so Gmail styles don't leak in) ----------
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;right:24px;bottom:24px;z-index:2147483000';
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `
<style>
*{box-sizing:border-box;font-family:Inter,system-ui,-apple-system,Segoe UI,sans-serif}
.fab{height:48px;padding:0 18px 0 14px;border-radius:999px;border:0;background:#0C0C0E;color:#F2F2F0;font-weight:700;font-size:15px;display:flex;align-items:center;gap:8px;cursor:pointer;box-shadow:0 8px 28px rgba(0,0,0,.28)}
.fab i{width:8px;height:8px;border-radius:50%;background:#C6F36B;display:inline-block}
.fab:focus-visible,button:focus-visible,textarea:focus-visible{outline:2px solid #C6F36B;outline-offset:2px}
.panel{position:absolute;right:0;bottom:60px;width:360px;max-height:min(640px,calc(100vh - 110px));overflow:auto;background:#0C0C0E;color:#F2F2F0;border:1px solid #26262C;border-radius:20px;padding:16px;box-shadow:0 18px 60px rgba(0,0,0,.4);display:flex;flex-direction:column;gap:12px}
.panel[hidden]{display:none}
.hd{display:flex;justify-content:space-between;align-items:center}
.logo{font-weight:800;font-size:20px}.logo b{color:#C6F36B}
.x{border:0;background:none;color:#9A9A95;font-size:18px;cursor:pointer;width:32px;height:32px}
.ctx{background:#18181C;border:1px solid #26262C;border-radius:14px;padding:10px 12px;font-size:13px;color:#B5B5B0;line-height:1.45}
.ctx b{color:#F2F2F0;display:block;font-size:13px;margin-bottom:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ctx .snip{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.row{display:flex;gap:8px;align-items:flex-end}
textarea{flex:1;min-height:52px;max-height:140px;resize:vertical;background:#18181C;border:1px solid #26262C;border-radius:14px;color:#F2F2F0;font-size:14px;line-height:1.45;padding:10px 12px;outline:none}
.mic{width:48px;height:48px;flex:none;border-radius:14px;border:1px solid #26262C;background:#18181C;color:#F2F2F0;display:grid;place-items:center;cursor:pointer}
.mic.on{background:#FF8A5B;border-color:#FF8A5B;color:#0C0C0E}
.go{height:46px;border:0;border-radius:14px;background:#C6F36B;color:#0C0C0E;font-weight:800;font-size:15px;cursor:pointer}
.go:disabled{opacity:.5;cursor:default}
.out{display:flex;flex-direction:column;gap:8px}
.out[hidden]{display:none}
.reply{background:#C6F36B;color:#0C0C0E;border-radius:16px 16px 6px 16px;padding:12px 14px;font-size:14px;line-height:1.5;white-space:pre-wrap;outline:none}
.reply.wait{background:#1E2414;color:#C6F36B}
.chips{display:flex;gap:6px;flex-wrap:wrap}
.chip{height:34px;padding:0 12px;border-radius:999px;border:1px solid #26262C;background:#18181C;color:#F2F2F0;font-weight:600;font-size:12px;cursor:pointer}
.chip.pri{background:#F2F2F0;color:#0C0C0E;border-color:#F2F2F0}
.note{font-size:12px;color:#6B6B68;min-height:16px}
.note.err{color:#FF8A5B}
</style>
<div class="panel" id="panel" hidden role="dialog" aria-label="lett. reply">
  <div class="hd"><div class="logo">lett<b>.</b></div><button class="x" id="close" aria-label="Close">✕</button></div>
  <div class="ctx" id="ctx"></div>
  <div class="row">
    <textarea id="gist" placeholder="Say or type the gist of your reply…" aria-label="What you want to say"></textarea>
    <button class="mic" id="mic" aria-label="Start dictation" hidden>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>
    </button>
  </div>
  <button class="go" id="go">Write reply</button>
  <div class="out" id="out" hidden aria-live="polite">
    <div class="reply" id="reply" contenteditable="true" aria-label="Draft reply (editable)"></div>
    <div class="chips">
      <button class="chip pri" id="insert">Insert into reply</button>
      <button class="chip" id="copy">Copy</button>
      <button class="chip" data-tweak="Make it shorter.">Shorter</button>
      <button class="chip" data-tweak="Make it warmer and friendlier.">Warmer</button>
      <button class="chip" data-tweak="Make it more formal and professional.">Formal</button>
    </div>
  </div>
  <div class="note" id="note" role="status">Nothing is sent without you. Settings: click the lett. icon in your toolbar.</div>
</div>
<button class="fab" id="fab" aria-label="Open lett."><i></i>lett.</button>`;
  document.documentElement.appendChild(host);
  const $ = (id) => root.getElementById(id);

  let email = null, last = '', busy = false;

  function refreshCtx() {
    email = openEmail();
    const c = $('ctx');
    c.textContent = '';
    if (!email || !email.text) {
      c.textContent = 'Open an email, then tell lett. what you want to say.';
      return;
    }
    const b = document.createElement('b');
    b.textContent = 'Replying to ' + (email.sender || 'this email') + (email.subject ? ' · ' + email.subject : '');
    const s = document.createElement('div');
    s.className = 'snip';
    s.textContent = email.text;
    c.append(b, s);
  }
  function note(t, err) { $('note').textContent = t; $('note').classList.toggle('err', !!err); }

  $('fab').addEventListener('click', () => {
    const p = $('panel');
    p.hidden = !p.hidden;
    if (!p.hidden) { refreshCtx(); $('gist').focus(); }
  });
  $('close').addEventListener('click', () => { $('panel').hidden = true; });
  // Keep Gmail's keyboard shortcuts from firing while typing in the panel
  ['keydown', 'keypress', 'keyup'].forEach((ev) => root.addEventListener(ev, (e) => e.stopPropagation()));

  // ---------- dictation ----------
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  let rec = null, listening = false;
  if (SR) {
    $('mic').hidden = false;
    rec = new SR(); rec.continuous = true; rec.interimResults = true; rec.lang = navigator.language || 'en-US';
    let base = '';
    rec.onstart = () => { listening = true; base = $('gist').value.trim(); $('mic').classList.add('on'); note('Listening… tap the mic when done.'); };
    rec.onresult = (e) => { let fin = '', part = ''; for (const r of e.results) r.isFinal ? (fin += r[0].transcript + ' ') : (part += r[0].transcript); $('gist').value = (base + ' ' + fin + part).trim(); };
    rec.onend = () => { listening = false; $('mic').classList.remove('on'); note('Nothing is sent without you.'); };
    rec.onerror = (e) => note(e.error === 'not-allowed' ? 'Microphone blocked for Gmail — type instead.' : 'Mic stopped — tap to try again.', true);
  }
  $('mic').addEventListener('click', () => { if (!rec) return; if (listening) rec.stop(); else { try { rec.start(); } catch (_) {} } });

  // ---------- drafting ----------
  function draft(tweak) {
    const gist = $('gist').value.trim();
    if (!gist) { note('Say or type what you want to reply first.', true); $('gist').focus(); return; }
    if (busy) return;
    if (listening && rec) rec.stop();
    if (!email || !email.text) refreshCtx();
    busy = true; $('go').disabled = true;
    $('out').hidden = false;
    const R = $('reply'); R.classList.add('wait'); R.textContent = tweak ? 'Rewriting…' : 'Writing in your style…';
    note('');
    const payload = {
      channel: 'Email', tone: 'Match my samples', samples: prefs.samples || '',
      incoming: email && email.text ? email.text : '', gist,
      previous: tweak ? last : '', tweak: tweak || '',
      prefs: { length: prefs.length, formality: prefs.formality, emoji: prefs.emoji, language: prefs.language, greeting: prefs.greeting, name: prefs.name || '' },
    };
    chrome.runtime.sendMessage({ type: 'lett-draft', payload }, (res) => {
      busy = false; $('go').disabled = false; R.classList.remove('wait');
      if (chrome.runtime.lastError || !res || !res.ok) {
        const e = res && res.error;
        R.textContent = last;
        if (!last) $('out').hidden = true;
        note(e === 'rate_limited' ? 'Busy right now — try again in a moment.' : 'Couldn’t write the reply. Try again.', true);
        return;
      }
      last = res.reply.replace(/^\s*\[[^\]]{2,40}\]\s*$/gm, '').replace(/\n{3,}/g, '\n\n').trim();
      R.textContent = last;
      note('Edit the draft if you like, then insert it.');
    });
  }
  $('go').addEventListener('click', () => { last = ''; draft(); });
  $('gist').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); last = ''; draft(); } });
  root.querySelectorAll('[data-tweak]').forEach((b) => b.addEventListener('click', () => { last = $('reply').innerText.trim() || last; if (last) draft(b.dataset.tweak); }));
  $('insert').addEventListener('click', async () => {
    const text = $('reply').innerText.trim();
    if (!text) return;
    const ok = await insertIntoReply(text);
    note(ok ? 'Inserted. Review it and hit Send when you’re ready.' : 'Couldn’t find a reply box — click Reply in Gmail, then try again.', !ok);
  });
  $('copy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('reply').innerText.trim()); note('Copied.'); } catch (_) { note('Select the text and copy it.', true); }
  });
})();
