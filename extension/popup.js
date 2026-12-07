const DEF = { length: 'auto', formality: 3, emoji: 'match', language: 'same', greeting: true, name: '', samples: '' };
const FW = ['Very casual', 'Casual', 'Neutral', 'Polished', 'Very formal'];
const $ = (id) => document.getElementById(id);
let p = { ...DEF }, t;

function paint() {
  document.querySelectorAll('.segs').forEach((g) => g.querySelectorAll('button').forEach((b) => b.classList.toggle('on', String(p[g.dataset.k]) === b.dataset.v)));
  $('formality').value = p.formality; $('fv').textContent = '· ' + FW[p.formality - 1];
  $('language').value = p.language; $('greeting').checked = p.greeting;
  $('name').value = p.name; $('samples').value = p.samples;
}
function save(patch) {
  Object.assign(p, patch);
  chrome.storage.sync.set(patch, () => { $('saved').textContent = 'Saved'; clearTimeout(t); t = setTimeout(() => ($('saved').textContent = ''), 1200); });
  paint();
}
chrome.storage.sync.get(DEF, (v) => { p = { ...DEF, ...v }; paint(); });
document.querySelectorAll('.segs').forEach((g) => g.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => save({ [g.dataset.k]: b.dataset.v }))));
$('formality').addEventListener('input', (e) => save({ formality: +e.target.value }));
$('language').addEventListener('change', (e) => save({ language: e.target.value }));
$('greeting').addEventListener('change', (e) => save({ greeting: e.target.checked }));
$('name').addEventListener('input', (e) => save({ name: e.target.value.trim() }));
$('samples').addEventListener('input', (e) => save({ samples: e.target.value.slice(0, 3000) }));
