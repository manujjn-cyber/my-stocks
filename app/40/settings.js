// Settings of the app, kept on this device for each user.
const DEFAULTS = {
  size: '1', font: 'standard', bold: 'no', theme: 'peach',
  chart: 'candles', candle: 'auto', lines: 'yes',
  hours: '12', seconds: 'yes',
  site: 'auto', refresh: '1', totals: 'yes', suggest: 'yes',
  lock: '0', awake: 'no', popup: 'yes', near: '2', top: 'hover', wave: 'yes', layout: 'auto', mascot: 'bear', bunny: 'all', watch: 'yes', sayUp: '', sayDown: '', own: '#d9219b', side: 'lock', news: 'yes',
};
const REFRESH = [['1', 'Every second, live'], ['5', 'Every 5 seconds'], ['60', 'Every 1 minute'], ['600', 'Every 10 minutes'], ['3600', 'Every 1 hour'], ['0', 'Only when I open the app']]; // in seconds
const setKey = 'settings.' + FILE;
const SET = (() => { try { return { ...DEFAULTS, ...JSON.parse(localStorage[setKey] || '{}') }; } catch { return { ...DEFAULTS }; } })();
if (!REFRESH.some(r => r[0] === SET.refresh)) SET.refresh = DEFAULTS.refresh;
if (SET.refresh === '5' && !SET.second) SET.refresh = '1'; // every second is new, and takes the place of every 5 seconds once
SET.second = 'yes';

const CHOICES = [['auto', 'Automatic'], ['1', '1 minute'], ['5', '5 minutes'], ['15', '15 minutes'], ['30', '30 minutes'], ['60', '1 hour'], ['day', '1 day'], ['week', '1 week'], ['month', '1 month']]; // sizes of a candle
const WEBSITES = [['auto', 'Automatic, the best one'], ...SITES.map(s => [s.id, s.name])];
if (!WEBSITES.some(w => w[0] === SET.site)) SET.site = 'auto';
let best = 'yahoo'; // on automatic: the website whose price was right at the last check
const siteNow = () => SET.site === 'auto' ? best : SET.site;
const paler = (hex, part) => '#' + hex.slice(1).match(/../g).map(x => Math.round(255 - (255 - parseInt(x, 16)) * part).toString(16).padStart(2, '0')).join(''); // mixed with white, so it is always light
const LOOKS = { // all light: the band at the top, its edge, the main button, the chosen stock
  peach: { name: 'Golden peach', head: '#fdebd3', edge: '#f3d7ad', gold: '#f7c974', pick: '#fdebd3' },
  gold: { name: 'Light gold', head: '#fff3cf', edge: '#f2dfa0', gold: '#f8d568', pick: '#fff3cf' },
  rose: { name: 'Rose', head: '#fde6e4', edge: '#f5cbc6', gold: '#f8b9b0', pick: '#fdeceb' },
  sky: { name: 'Sky blue', head: '#e2f1fd', edge: '#bfdef6', gold: '#a9d6f9', pick: '#e8f4fd' },
  mint: { name: 'Mint green', head: '#e1f6ea', edge: '#bce5cf', gold: '#a5e0c2', pick: '#e6f7ee' },
  white: { name: 'White', head: '#ffffff', edge: '#efe4d3', gold: '#f7c974', pick: '#fdf3e4' },
  own: { name: 'My own colour', get head() { return paler(SET.own, .2); }, get edge() { return paler(SET.own, .38); }, get gold() { return paler(SET.own, .5); }, get pick() { return paler(SET.own, .18); } },
};
const OPTIONS = [
  ['Text and look', [
    ['size', 'Text size', [['0.9', 'Small'], ['1', 'Normal'], ['1.15', 'Large'], ['1.3', 'Very large']]],
    ['font', 'Font', [['standard', 'Standard'], ['classic', 'Classic'], ['type', 'Typewriter']]],
    ['bold', 'Bold text', [['no', 'Off'], ['yes', 'On']]],
    ['theme', 'Colour', Object.entries(LOOKS).map(([k, l]) => [k, l.name])],
    ['mascot', 'Cartoon that says hello', [['bear', 'Bear'], ['rabbit', 'Rabbit'], ['cat', 'Cat'], ['man', 'Airport man'], ['no', 'None']]],
    ['bunny', 'Bunny for up, down, target and stop loss', [['all', 'Everywhere'], ['stock', 'Only on the stock page'], ['no', 'Off']]],
    ['wave', 'Cartoons wave', [['yes', 'Always'], ['hover', 'Only under the mouse'], ['no', 'Off']]],
    ['top', 'Top of the page', [['hover', 'Small, opens with the mouse'], ['press', 'Small, opens when pressed'], ['full', 'Always open']]],
  ]],
  ['Chart', [
    ['chart', 'Chart type', [['candles', 'Candles'], ['line', 'Line']]],
    ['candle', 'Each candle is', CHOICES],
    ['lines', 'Buying, target and stop loss lines', [['yes', 'Show'], ['no', 'Hide']]],
  ]],
  ['Clock', [
    ['hours', 'Time format', [['12', '12 hours'], ['24', '24 hours']]],
    ['seconds', 'Seconds', [['yes', 'Show'], ['no', 'Hide']]],
  ]],
  ['Prices', [
    ['site', 'Website', WEBSITES],
    ['refresh', 'Refresh price', REFRESH],
    ['totals', 'Holdings box and totals', [['yes', 'Show'], ['no', 'Hide']]],
    ['news', 'One news headline on the home page', [['yes', 'Show'], ['no', 'Hide']]],
    ['suggest', 'Suggestions of other websites', [['yes', 'Show'], ['no', 'Hide']]],
  ]],
  ['Reminders and target', [
    ['near', 'Near target or stop loss means within', [['1', '1%'], ['2', '2%'], ['3', '3%'], ['5', '5%'], ['10', '10%'], ['0', 'Off']]],
    ['popup', 'Pop-up for reminders, time limits, target and stop loss', [['yes', 'On'], ['no', 'Off']]],
    ['watch', window.Phone ? 'Notification for target and stop loss when the app is closed' : 'Keep watching target and stop loss after closing the window', [['yes', window.Phone ? 'On, about every 15 minutes' : 'On, until the market closes'], ['no', 'Off']]],
  ]],
];
const FONTS = {
  standard: '"Segoe UI",Roboto,system-ui,sans-serif',
  classic: 'Georgia,"Noto Serif",serif',
  type: 'Consolas,"Droid Sans Mono",monospace',
};

// Phone, medium, laptop or big screen: by the width of the window and the text size, or as the user chose
function fitWindow() {
  const r = document.documentElement, w = innerWidth / SET.size, was = r.className, own = window.Phone ? 'auto' : SET.layout;
  const narrow = own === 'phone' || (own !== 'desktop' && w < 860);
  r.classList.toggle('narrow', narrow); r.classList.toggle('fix', own === 'phone' && w > 600);
  r.classList.toggle('mid', !narrow && w < 1180); r.classList.toggle('tight', !narrow && w < 1300); r.classList.toggle('big', !narrow && w >= 1760);
  r.classList.toggle('fit', !narrow && w >= 1000 && innerHeight / SET.size >= 560); // everything of a stock on one screen
  sideList();
  if (was !== r.className && typeof showBack === 'function' && document.readyState !== 'loading') { showBack(); tick.show(); if (data) draw(); }
}
addEventListener('resize', fitWindow);
// The stock list on the left: locked open, or hidden to look at one stock only. Hidden, it slides in while the mouse is at the left edge.
function sideList() {
  const r = document.documentElement;
  r.classList.toggle('tuck', SET.side === 'hide' && !r.classList.contains('narrow'));
  if (!r.classList.contains('tuck')) r.classList.remove('peek');
}
let peekEnds = 0;
function peek(on) {
  const r = document.documentElement, nav = $('list');
  clearTimeout(peekEnds);
  if (!r.classList.contains('tuck')) return;
  if (on) { nav.style.top = Math.max(0, $('top').getBoundingClientRect().bottom / SET.size) + 'px'; r.classList.add('peek'); return; }
  peekEnds = setTimeout(() => { // not while something of the list is in use
    if (nav.matches(':hover') || nav.querySelector('.menu:not([hidden])') || document.querySelector('dialog[open]')) return peek(false);
    r.classList.remove('peek');
  }, 350);
}
const LOCKS = { shut: '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.400" stroke-linecap="round"><rect x="3" y="7" width="10" height="7" rx="2"/><path d="M5.200 7V5a2.800 2.800 0 0 1 5.600 0v2"/></svg>', open: '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.400" stroke-linecap="round"><rect x="3" y="7" width="10" height="7" rx="2"/><path d="M5.200 7V5a2.800 2.800 0 0 1 5.300-1.200"/></svg>' };
function lockRow() {
  const row = document.createElement('div'), b = document.createElement('button'), hidden = SET.side === 'hide';
  row.id = 'lockRow'; b.id = 'lockB'; b.type = 'button'; b.innerHTML = hidden ? LOCKS.open : LOCKS.shut; b.append(hidden ? 'Lock this list open' : 'Locked. Press to hide');
  b.title = hidden ? 'The list then stays on the screen' : 'Hides this list. Move the mouse to the left edge to see it again.';
  b.onclick = () => change('side', hidden ? 'lock' : 'hide');
  row.append(b); return row;
}
function applySettings() {
  const r = document.documentElement;
  r.style.setProperty('--z', SET.size); r.style.zoom = SET.size;
  r.style.setProperty('--font', FONTS[SET.font] || FONTS.standard);
  fitWindow();
  r.classList.toggle('bold', SET.bold === 'yes');
  const look = LOOKS[SET.theme] || LOOKS.peach;
  for (const k of ['head', 'edge', 'gold', 'pick']) r.style.setProperty('--' + k, look[k]);
  window.Phone?.bar?.(look.head);
  r.classList.toggle('nototals', SET.totals === 'no'); r.classList.toggle('nosug', SET.suggest === 'no');
  sideList();
  r.classList.toggle('wave', SET.wave === 'yes'); r.classList.toggle('wavehover', SET.wave === 'hover');
  document.getElementById('top').classList.toggle('full', SET.top === 'full');
  window.Phone?.awake?.(SET.awake === 'yes');
}
applySettings();

function change(k, v) {
  SET[k] = v;
  try { localStorage[setKey] = JSON.stringify(SET); remember(); } catch {}
  applySettings();
  tick.show(); source('');
  if (data) draw();
  if (k === 'mascot') showGreeter();
  if (k === 'bunny') { menu(); totals(); showMood(); }
  if (k === 'top') openTop(false);
  if (k === 'totals') totals();
  if (k === 'suggest') watchMarks();
  if (k === 'news') { headline(); newsAll(); }
  if (k === 'popup' || k === 'watch') tellPhone();
  if (k === 'near' || k === 'side') menu();
  if (k === 'site') { away.clear(); keepHere('away', {}); tiers = {}; checked = null; prices(); quotesAll(); } // the finer prices are read from the new website too
  if (k === 'refresh') { prices(); quotesAll(); }
}

function openSettings() {
  const box = $('setBody'), el = (n, p, ...kids) => { const e = Object.assign(document.createElement(n), p); e.append(...kids); return e; };
  const row = (label, ...kids) => el('div', { className: 'set' }, el('span', { textContent: label }), ...kids);
  const pick = ([k, label, opts]) => {
    const g = el('select', {});
    g.setAttribute('aria-label', label);
    g.append(...opts.map(([v, t]) => new Option(t, v)));
    g.value = SET[k]; if (g.selectedIndex < 0) g.selectedIndex = 0;
    g.onchange = () => change(k, g.value);
    return row(label, g);
  };
  const act = (label, text, fn) => { const b = el('button', { type: 'button', className: 'btn', textContent: text }); b.onclick = () => fn(b); return row(label, b); };
  const note = t => { $('setNote').textContent = t; };
  // A step that replaces or removes something asks once more on the same button
  const sure = (label, text, fn) => act(label, text, async b => {
    if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Press again to confirm'; setTimeout(() => { delete b.dataset.sure; b.textContent = text; }, 5000); return; }
    delete b.dataset.sure; b.textContent = text; b.disabled = true;
    try { note(await fn()); } catch (e) { note(e.message); }
    b.disabled = false;
  });
  const section = (title, ...rows) => el('section', {}, el('h3', { textContent: title }), ...rows);
  note('');
  const phone = r => !document.documentElement.classList.contains('narrow') || !['top', 'side'].includes(r[0]); // these two mean nothing on a phone
  box.replaceChildren(...OPTIONS.map(([t, rows]) => section(t, ...rows.filter(phone).map(pick))));

  if (!document.body.classList.contains('locked') && disk) box.append(section('Groups and flags', act('My groups', 'Name, colour and flag', editGroups), act('My flags', 'Name and any colour', editFlags), act('App colour', 'Choose', pickLook))); if (!document.body.classList.contains('locked') && disk && MAIL_READY) box.append(section('Email alerts', act('News and suggestions by mail', 'Open', openMail)));
  const words = (k, label, hint) => { const i = el('input', { type: 'text', value: SET[k], maxLength: 120, placeholder: hint }); i.setAttribute('aria-label', label); i.onchange = () => { change(k, i.value.trim()); showMood(); note('Saved.'); }; return el('label', { className: 'set own' }, el('span', { textContent: label }), i); };
  box.append(section('What the bunny says', words('sayUp', 'When a stock is up', 'Empty: ready messages'), words('sayDown', 'When a stock is down', 'Empty: ready calm messages')));
  if (ME && !ME.pin) box.append(section('User', row('Logged in with Google', el('small', { textContent: store.get('email') || ME.name }))));
  if (ME?.pin) {
    const input = (label, pin) => {
      const i = el('input', { type: pin ? 'password' : 'text', maxLength: pin ? 8 : 40 });
      i.autocomplete = 'off'; if (pin) i.inputMode = 'numeric';
      return [i, el('label', {}, label, i)];
    };
    const [n, nl] = input('Name'), [o, ol] = input('Present PIN', 1), [p, pl] = input('New PIN (empty: keep it)', 1), [q, ql] = input('New PIN again', 1);
    n.value = ME.name;
    const f = el('form', { className: 'userForm' }, nl, ol, pl, ql, el('button', { className: 'btn', textContent: 'Save name and PIN' }));
    f.onsubmit = async e => {
      e.preventDefault();
      try { await editUser(n.value, o.value, p.value, q.value); greet(); note('Name and PIN saved.'); }
      catch (x) { note(x.message); }
      o.value = p.value = q.value = '';
    };
    box.append(section('User', f, pick(['lock', 'Ask for the PIN again after', [['0', 'Only on opening'], ['1', '1 minute away'], ['5', '5 minutes away'], ['15', '15 minutes away']]])));
  }
  box.append(section('Your list and backup',
    row('Saved in', el('small', { textContent: place || 'this device' })),
    sure('List from before your last change', 'Bring it back', restoreBackup),
    sure('All stocks in your list', 'Clear all stocks', clearAll)));
  if (!document.body.classList.contains('locked')) box.append(section('Notifications', act(window.Phone ? 'Allow notifications on this phone' : 'Notifications from Windows', 'Allow', () => {
    if (!window.Phone && !window.Notification) return note('This window cannot show notifications.');
    if (!window.Phone && Notification.permission === 'denied') return note('Notifications are blocked for this app in the browser settings of Windows.');
    if (!window.Phone && Notification.permission === 'granted') { new Notification('StockSarthi', { body: 'Notifications are on.' }); return note('Notifications are already allowed.'); }
    askNotify(); note('Press Allow in the question that appears.');
  })));
  const more = [];
  if (!window.Phone) more.push(pick(['side', 'Stock list on the left', [['lock', 'Locked, always seen'], ['hide', 'Hidden until the mouse is at the left edge']]]), pick(['layout', 'Page layout', [['auto', 'Automatic, by window size'], ['desktop', 'Desktop'], ['phone', 'Phone']]]));
  if (window.Phone) more.push(pick(['awake', 'Keep the screen on while the app is open', [['no', 'Off'], ['yes', 'On']]]), act('This app in the phone settings', 'Open', () => Phone.appSettings()));
  more.push(act('Version ' + VERSION + ', updates by itself', 'Check now', async b => { b.disabled = true; note('Looking for a new version…'); note(await lookForUpdate()); b.disabled = false; }));
  more.push(sure('Settings on this page', 'Reset all settings', async () => {
    Object.assign(SET, DEFAULTS); change('site', SET.site); openSettings();
    return 'All settings are back to normal.';
  }));
  box.append(section(window.Phone ? 'Phone and app' : 'App', ...more));
  if (!$('setDlg').open) $('setDlg').showModal();
}

async function restoreBackup() {
  const r = await fetch(excelUrl() + (FILE ? '&' : '?') + 'old=1', { cache: 'no-store' });
  if (!r.ok) throw Error('There is no earlier list yet.');
  await putExcel(await r.arrayBuffer());
  await reloadList();
  return 'The earlier list is back. Do it once more to return to the newer one.';
}
async function clearAll() {
  if (!stocks.length) return 'Your list is already empty.';
  await saveStocks([], stocks);
  await reloadList();
  return 'All stocks are cleared. “Bring it back” returns them.';
}
async function reloadList() { stocks = []; cur = null; await loadExcel(); autoSync(); }
