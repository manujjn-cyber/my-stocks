// The stock list on the left: groups, coloured flags, reminders and notes.
// Group, Flag, Reminder and Notes are columns of the user's Excel file, so they are backed up and synced with it.
// The groups (order, colour, flag) and the user's own flags (name, colour) are on its second sheet, "Groups".

const TINTS = { Peach: '#fdeedb', Sky: '#e5f2fd', Mint: '#e4f6ed', Rose: '#fdeaea', Lemon: '#fff7d9', Lilac: '#f1ecfb' };
const COLOURS = { // ready colours for flags; besides these the user can pick any colour at all, kept as #rrggbb
  Green: '#35a873', Blue: '#4a90e2', Yellow: '#eeb127', Red: '#e5483d', Purple: '#9b5fd6', Orange: '#f5822a', Magenta: '#d9219b', Peach: '#f6a97e', Pink: '#f07fb6', Teal: '#1fa3a8',
  'Sky blue': '#55bdf0', Lime: '#94c93d', Mint: '#5fcfa3', Gold: '#cf9b1c', Brown: '#a3714a', Maroon: '#a8323e', Navy: '#3b5296', Grey: '#9a9184', Coral: '#f7826b', Violet: '#7a5cff', Olive: '#8a9a3a', Aqua: '#3fd0d4', Lavender: '#b9a3ee', Silver: '#c3bdb3',
};
const isColour = c => !!COLOURS[c] || /^#[0-9a-f]{6}$/i.test(c || '');
const solid = c => COLOURS[c] || c;
const light = c => paler(solid(c), .16); // the same colour, very light, behind words
const FIRST_FLAGS = [{ name: 'Long term', colour: 'Green' }, { name: 'Short term', colour: 'Blue' }]; // until the user makes own ones
const ACTS = { watch: 'Watch', buy: 'Buy', sell: 'Sell' };
const same = t => String(t ?? '').trim().toLowerCase();
const copy = o => JSON.parse(JSON.stringify(o));
const node = (n, p, ...kids) => { const e = Object.assign(document.createElement(n), p); e.append(...kids); return e; };

let book = { groups: [], flags: FIRST_FLAGS, views: [] }; // the second sheet; views are the filters the user has saved
let disk = null;                              // list and book as they are in the file
const rowOf = new Map();                      // stock name -> its line on screen
const mineKey = k => k + '.' + FILE;
const recall = (k, other) => { try { return JSON.parse(localStorage[mineKey(k)] || 'null') ?? other; } catch { return other; } };
const keepHere = (k, v) => { try { localStorage[mineKey(k)] = JSON.stringify(v); } catch {} };
let closed = new Set(recall('closed', []));   // groups that are folded, on this device

// ---- Reading
// The user's flags; a name that stands only at a stock or group in the Excel file counts as a flag too
function flagList() {
  const names = Object.keys(COLOURS), out = [];
  const put = (name, colour, shape) => { if (same(name) && !out.some(f => same(f.name) === same(name))) out.push({ name, colour: isColour(colour) ? colour : Object.keys(COLOURS).find(c => same(c) === same(colour)) || names.find(c => !out.some(f => f.colour === c)) || names[out.length % names.length], shape: TOONS[shape] ? shape : 'flag' }); };
  book.flags.forEach(f => put(f.name, f.colour, f.shape)); book.groups.forEach(g => put(g.flag)); stocks.forEach(s => put(s.flag));
  return out;
}
let flags = []; // flagList() of the moment, renewed by menu()
const flagBy = name => same(name) ? flags.find(f => same(f.name) === same(name)) || null : null;
const groupFlag = s => same(s.group) ? book.groups.find(g => same(g.name) === same(s.group))?.flag || '' : '';
const flagOf = s => flagBy(s.flag) || flagBy(groupFlag(s)); // its own, or that of its group
// ---- Small cartoons that wave, for those who like them more than a flag. All drawn here, on a field of 44 by 40; `c` is the user's colour.
const TOONS = { flag: 'Flag', man: 'Airport man', bear: 'Bear', rabbit: 'Rabbit', cat: 'Cat' };
const toon = (kind, c) => {
  const eye = (x, y) => `<circle class="ey tn" style="transform-origin:${x}px ${y}px" cx="${x}" cy="${y}" r="1.15" fill="#4a3b2e"/>`, smile = y => `<path d="M20 ${y}q2 1.900 4 0" fill="none" stroke="#4a3b2e" stroke-width="1" stroke-linecap="round"/>`;
  const stick = `<path d="M8.500 21V4" stroke="#9a8468" stroke-width="1.700" stroke-linecap="round"/>`;
  const cloth = stick + `<path d="M8.800 3.200C6 1.600 4 4.800.6 3.300v8.500c3.400 1.500 5.400-1.700 8.200-.1z" fill="${c}"/>`;
  const paddle = `<path d="M8.500 21v-8" stroke="#9a8468" stroke-width="2" stroke-linecap="round"/><rect x="3.600" y="2.500" width="9.800" height="11" rx="3.200" fill="${c}"/><path d="M6.300 5.300l4.400 5.400M10.700 5.300 6.300 10.700" stroke="#fff" stroke-width="1.400" stroke-linecap="round"/>`;
  const S = '#34476e', LP = '#4d638f'; // the suit and its lapels
  const sleeve = (x, y, x1, y1) => `<path d="M16 27.500 ${x} ${y}" stroke="${S}" stroke-width="4.600" stroke-linecap="round"/><path d="M${x} ${y} ${x1} ${y1}" stroke="#fff" stroke-width="4.200"/>`;
  const arm = (fur, thing) => `<path d="M12 23 8.700 19.500" stroke="${fur}" stroke-width="3.800" stroke-linecap="round"/>${sleeve(11.5, 22.5, 10.7, 21.6)}${thing}`;
  // animals hold a flag in one hand and say hello with the other
  const hand = (fur, pad) => `${sleeve(11.3, 20.7, 10.6, 19.6)}<circle cx="8.300" cy="14.500" r="3.700" fill="${fur}"/><circle cx="8.300" cy="15.500" r="1.500" fill="${pad}"/><circle cx="6.200" cy="13.100" r=".8" fill="${pad}"/><circle cx="8.300" cy="12.300" r=".8" fill="${pad}"/><circle cx="10.400" cy="13.100" r=".8" fill="${pad}"/>`;
  const both = (fur, left, pad) => `<g class="wl tn">${arm(fur, left)}</g><g transform="matrix(-1 0 0 1 44 0)">${pad ? `<path d="M2.600 10.500q-1.900 3.700 0 7.400M.2 9.500q-2.400 4.700 0 9.400" fill="none" stroke="#c9b79f" stroke-width="1.100" stroke-linecap="round"/><g class="wh tn">${hand(fur, pad)}</g>` : `<g class="wr tn">${arm(fur, left)}</g>`}</g>`;
  const body = fur => `<path d="M13.500 39c0-9.500 3-15.500 8.500-15.500S30.500 29.500 30.500 39z" fill="${fur}"/>`, glasses = (y, d) => `<g fill="#fff" fill-opacity=".14" stroke="#f4d9a4" stroke-width=".9"><circle cx="${22 - d}" cy="${y}" r="2.500"/><circle cx="${22 + d}" cy="${y}" r="2.500"/><path d="M${24.500 - d} ${y - .3}q${d - 2.500}-.8 ${2 * d - 5} 0" fill="none"/></g>`;
  // the suit, with a tie in the colour of the user
  const suit = `<path d="M13.500 39c0-9.500 3-15.500 8.500-15.500S30.500 29.500 30.500 39z" fill="${S}"/><path d="M18 22.900q4 1.500 8 0l1.200 1.400L22 36.500l-5.200-12.200z" fill="#fff"/><path d="M20.600 24.200h2.800l-.7 2.200 1.500 6.100L22 35.600l-2.200-3.100 1.500-6.100z" fill="${c}"/><path d="M17.700 23.200l-2.900 3.600 2.200 1.300-1 1.500 5.900 9.400V36.800zM26.300 23.200l2.900 3.600-2.200 1.300 1 1.500-5.900 9.400V36.800z" fill="${LP}"/><path d="M26 34.200h2.900l-.4-1.700-1 .7-.7-.9z" fill="#ffd98a"/>`;
  const draw = {
    man: () => both('#5b93d0', paddle) + `<path d="M14.300 25.300q7.700-4.600 15.400 0l.8 13.700h-17z" fill="#5b93d0"/><path d="M16.800 23.800h3.500L22 27l1.700-3.200h3.500V39H16.800z" fill="#ffd23f"/><path d="M16.800 31.500h10.400v2.400H16.800z" fill="#fff"/><path d="M18.700 22.500h6.600L22 29.500z" fill="#fff"/><path d="M21 22.900h2l-.5 1.500.9 5-1.400 1.800-1.400-1.800.9-5z" fill="${c}"/><circle cx="22" cy="14.500" r="7.300" fill="#f3c7a0"/><path d="M14.400 13.300a7.600 7.600 0 0 1 15.200 0q-7.600-2.600-15.200 0z" fill="${c}"/><circle cx="14.700" cy="15" r="2.300" fill="#7a6c5b"/><circle cx="29.300" cy="15" r="2.300" fill="#7a6c5b"/>` + eye(19.3, 15.3) + eye(24.7, 15.3) + smile(18),
    bear: () => both('#a9754a', cloth, '#ecccab') + body('#a9754a') + `<ellipse cx="22" cy="33.500" rx="5" ry="5.300" fill="#ecccab"/><circle cx="15.300" cy="8" r="3.500" fill="#a9754a"/><circle cx="28.700" cy="8" r="3.500" fill="#a9754a"/><circle cx="15.300" cy="8.300" r="1.700" fill="#ecccab"/><circle cx="28.700" cy="8.300" r="1.700" fill="#ecccab"/><circle cx="22" cy="14.300" r="8.200" fill="#a9754a"/><ellipse cx="22" cy="17.300" rx="4" ry="3.100" fill="#ecccab"/><ellipse cx="22" cy="15.900" rx="1.600" ry="1.100" fill="#4a3b2e"/>` + eye(18.7, 12.8) + eye(25.3, 12.8) + smile(18) + glasses(12.8, 3.3) + suit,
    rabbit: () => both('#ddd0c0', cloth, '#f7b9c4') + `<g stroke="#cdbda9" stroke-width=".9">${body('#fbf8f4')}<ellipse cx="18.300" cy="5.600" rx="2.500" ry="6.400" transform="rotate(-9 18.300 5.600)" fill="#fbf8f4"/><ellipse cx="25.700" cy="5.600" rx="2.500" ry="6.400" transform="rotate(9 25.700 5.600)" fill="#fbf8f4"/><circle cx="22" cy="15.800" r="7.300" fill="#fbf8f4"/></g><ellipse cx="18.300" cy="5.800" rx="1.100" ry="4.200" transform="rotate(-9 18.300 5.800)" fill="#f7b9c4"/><ellipse cx="25.700" cy="5.800" rx="1.100" ry="4.200" transform="rotate(9 25.700 5.800)" fill="#f7b9c4"/>` + eye(19.2, 15) + eye(24.8, 15) + `<ellipse cx="22" cy="17.300" rx="1.300" ry=".9" fill="#f0899b"/>` + smile(18.6) + suit,
    cat: () => both('#f0a552', cloth, '#fde6c8') + body('#f0a552') + `<ellipse cx="22" cy="33.500" rx="4.600" ry="5.200" fill="#fde6c8"/><path d="M14.600 13 14.900 4.500l5.600 3.600zM29.400 13l-.3-8.500-5.600 3.600z" fill="#f0a552" stroke="#f0a552" stroke-width="1.200" stroke-linejoin="round"/><circle cx="22" cy="14.500" r="7.900" fill="#f0a552"/><path d="M22 7.300v3M19.300 7.900l.5 2.500M24.700 7.900l-.5 2.500" stroke="#cf7f2c" stroke-width="1.200" stroke-linecap="round"/><ellipse cx="22" cy="17.600" rx="3.500" ry="2.500" fill="#fde6c8"/><path d="M12.500 15.500l4 .8M12.500 18.500l4-.6M31.500 15.500l-4 .8M31.500 18.500l-4-.6" stroke="#cf7f2c" stroke-width=".7" stroke-linecap="round"/><path d="M20.900 16.100h2.200L22 17.300z" fill="#e2747f"/>` + eye(18.8, 13.5) + eye(25.2, 13.5) + smile(17.8) + suit,
  }[kind];
  return `<svg viewBox="0 0 44 40" aria-hidden="true"><g class="bob tn">${draw()}</g></svg>`;
};

// A flag as the user wants to see it: a plain flag, or a cartoon that waves in its colour
function pic(kind, colour, title) {
  if (!kind || kind === 'flag' || !TOONS[kind]) return node('i', { className: 'fg', title: title || '', style: 'background:' + solid(colour) });
  const e = node('i', { className: 'toon', title: title || '' }); e.innerHTML = toon(kind, solid(colour)); return e;
}
const dot = f => pic(f.shape, f.colour, f.name);
// The cartoon that greets the user: at the top, on the login page and on the pop-up
function greeter(big) {
  const e = node('span', { className: 'greeter' + (big ? ' big' : '') }, pic(SET.mascot, '#f0803c'), node('span', { className: 'hi tn' }, node('b', { className: 'h1_ tn', textContent: 'Hi!' }), node('b', { className: 'h2_ tn', textContent: 'Hello!' })));
  e.setAttribute('aria-hidden', true); return e;
}
function showGreeter() {
  for (const [id, big] of [['mascot', false], ['gMascot', true]]) { $(id).hidden = SET.mascot === 'no'; $(id).replaceChildren(...(SET.mascot === 'no' ? [] : [greeter(big)])); }
}
const tint = c => { if (TINTS[c]) return TINTS[c]; if (!isColour(c)) return '#faf6f0'; const h = solid(c), [r, g, b] = h.slice(1).match(/../g).map(x => parseInt(x, 16)); return r * .3 + g * .59 + b * .11 > 222 ? h : paler(h, .22); }; // the light band of a group

// Where the price stands against the target and stop loss that the user wrote. 'Near' is within the percent chosen in Settings.
const LEVELS = { there: 'Target reached', near: 'Near target', under: 'Below stop loss', risk: 'Near stop loss' };
function levels(s) {
  const p = quotes.get(s.name)?.currency === 'INR' ? quotes.get(s.name).price : 0, pc = +SET.near, out = [];
  if (!(p > 0)) return out;
  const by = v => pc > 0 && Math.abs(p - v) / v * 100 <= pc; // with 0 only what is reached counts
  if (s.target > 0) { if (s.buy != null && s.target >= s.buy && p >= s.target) out.push('there'); else if (by(s.target)) out.push('near'); }
  if (s.stop > 0) { if (p <= s.stop) out.push('under'); else if (by(s.stop)) out.push('risk'); }
  return out;
}

// 'Buy on 5 Jan 2027 9:15 am' -> what to do and when; null if there is no date in it
function readRemind(t) {
  t = String(t ?? '').trim();
  const act = (t.match(/\b(watch|buy|sell)\b/i) || ['watch'])[0].toLowerCase();
  const d = isoDate(t.replace(/^\s*(watch|buy|sell)?\s*(on|at|by)?\s*/i, ''));
  if (!d) return null;
  const m = t.match(/(\d{1,2})[:.](\d{2})\s*([ap])\.?m?\.?\s*$/i) || t.match(/\s(\d{1,2}):(\d{2})\s*$/), [y, mo, day] = d.split('-').map(Number);
  const h = m ? +m[1] % (m[3] ? 12 : 24) + (/p/i.test(m[3] || '') ? 12 : 0) : 9;
  return { act, at: +new Date(y, mo - 1, day, h, m ? +m[2] : 15) };
}
const dateOf = t => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).replace('Sept', 'Sep');
const stampOf = t => { const d = new Date(t); return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).replace('Sept', 'Sep') + ' ' + d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true }).toLowerCase().replace(/\s/g, ' '); };
const remindText = (act, at) => ACTS[act] + ' on ' + stampOf(at);

// Notes are lines such as '27 Dec 2026 2:05 pm, Manoj: Buy above 600'. Text without that beginning is a note too.
const STAMP = /^(\d{1,2} [A-Z][a-z]{2} \d{4} \d{1,2}:\d{2} [ap]m)(?:, ([^:]{1,40}))?: (.*)$/;
function readNotes(t) {
  const out = [];
  for (const l of String(t || '').split(/\r?\n/)) {
    const m = l.match(STAMP);
    if (m) out.push({ when: m[1], who: m[2] || '', text: m[3] });
    else if (out.length) out.at(-1).text += '\n' + l;
    else if (l.trim()) out.push({ when: '', who: '', text: l.trim() });
  }
  return out;
}
const writeNotes = list => list.map(n => (n.when ? n.when + (n.who ? ', ' + n.who : '') + ': ' : '') + n.text).join('\n');
// Notes for the same stock from two places: all of them once
function bothNotes(a, b) {
  const have = new Set(readNotes(a).map(n => JSON.stringify(n))), more = readNotes(b).filter(n => !have.has(JSON.stringify(n)));
  const key = n => n.when ? Date.parse(n.when) : 0;
  return more.length ? writeNotes([...readNotes(a), ...more].sort((x, y) => key(x) - key(y))) : a;
}

// The groups in their order, each with its stocks; the last one is for stocks without a group
function groupList() {
  const names = Object.keys(TINTS), out = book.groups.map((g, i) => ({ name: g.name, colour: TINTS[g.colour] || isColour(g.colour) ? g.colour : names[i % names.length], flag: g.flag || '', list: [] }));
  const at = new Map(out.map(g => [same(g.name), g])), none = { name: '', colour: '', flag: '', list: [] };
  for (const s of stocks) {
    let g = same(s.group) ? at.get(same(s.group)) : none;
    if (!g) { g = { name: s.group, colour: names[out.length % names.length], flag: '', list: [] }; out.push(g); at.set(same(s.group), g); }
    g.list.push(s);
  }
  return [...out, none];
}

// ---- Changing: at once on screen, then into the file
let stamp = 0, writing = null;
const PARTS = ['group', 'flag', 'remind', 'note', 'lots', 'sold', 'watch'], NUMBERS = ['name', 'qty', 'buy', 'target', 'stop', 'date', 'time', 'added'];
function edit(fn) { fn(); stamp++; menu(); marks(); tellPhone(); return flush(); }
const withGroups = fn => edit(() => { book.groups = groupList().slice(0, -1).map(({ name, colour, flag }) => ({ name, colour, flag })); fn(book.groups); });
async function readFile() {
  const r = await fetch(excelUrl(), { cache: 'no-store' });
  if (!r.ok) throw Error('The app has closed. Please open it again.');
  return readBook(XLSX, await r.arrayBuffer());
}
function flush() {
  return writing ||= (async () => {
    try {
      let done;
      do {
        done = stamp;
        if (syncing) await syncing.catch(() => {});
        const now = await readFile();
        if (JSON.stringify(now.list) !== JSON.stringify(disk.list)) { // changed by Excel or another device meanwhile: only my changes go onto it
          for (const s of stocks) {
            const old = disk.list.find(x => x.row === s.row), to = old && now.list.find(x => x.name === old.name);
            if (old && to) for (const k of [...PARTS, ...NUMBERS]) if (s[k] !== old[k]) to[k] = s[k];
          }
          const gone = disk.list.filter(o => !stocks.some(s => s.row === o.row)).map(o => same(o.name));
          stocks = copy(now.list.filter(s => !gone.includes(same(s.name)))); disk.list = (await readFile()).list; relink();
        }
        await saveStocks(copy(stocks), disk.list, copy(book));
        disk = copy(await readFile());
      } while (done !== stamp);
      if (JSON.stringify(stocks) !== JSON.stringify(disk.list)) stocks = copy(disk.list);
      relink();
    } catch (e) {
      $('step').textContent = 'This change was not saved. ' + (e.message || '');
      stocks = []; writing = null; await loadExcel(); return;
    }
    writing = null; autoSync();
  })();
}
// The stock on screen is the same one in the renewed list
function relink() {
  if (cur && !cur.preview) { const s = stocks.find(x => x.name === cur.name && x.row === cur.row) || stocks.find(x => x.name === cur.name); if (s) cur = s; }
  menu(); marks(); tellPhone();
}

// ---- Sample stocks: every one shows something else that the app can do
const bookNow = () => ({ groups: groupList().slice(0, -1).map(({ name, colour, flag }) => ({ name, colour, flag })), flags: flagList(), views: copy(book.views) });
// What `more` has and `b` does not: groups, flags and saved filters
function joinBook(b, more) {
  const add = (a, x) => [...a, ...x.filter(o => !a.some(q => same(q.name) === same(o.name)))];
  return { groups: add(b.groups, more.groups || []), flags: add(b.flags, more.flags || []), views: add(b.views, more.views || []) };
}
// Groups and flags without those that came with the samples and that nothing uses any more
function noSamples(rows) {
  const b = bookNow(), alike = (o, l, k) => l.some(x => same(x.name) === same(o.name) && k.every(i => x[i] === o[i]));
  b.groups = b.groups.filter(g => rows.some(s => same(s.group) === same(g.name)) || !alike(g, SAMPLE_GROUPS, ['colour', 'flag']));
  b.flags = b.flags.filter(f => rows.some(s => same(s.flag) === same(f.name)) || b.groups.some(g => same(g.flag) === same(f.name)) || !alike(f, SAMPLE_FLAGS, ['colour', 'shape']));
  return b;
}
let sampling = false;
async function samples(on, quiet) {
  if (sampling) return; sampling = true;
  const b = $('samples'); b.disabled = $('clear').disabled = true;
  try {
    if (writing) await writing;
    if (syncing) await syncing.catch(() => {});
    if (!on) {
      const rest = stocks.filter(s => !isSampleRow(s)), n = stocks.length - rest.length;
      await saveStocks(copy(rest), copy(stocks), noSamples(rest));
      stocks = []; cur = null; await loadExcel(); autoSync();
      $('step').textContent = n + ' sample stocks cleared.' + (rest.length ? ' Your own ' + rest.length + (rest.length === 1 ? ' stock stays.' : ' stocks stay.') : '');
      return;
    }
    if (!quiet) $('step').textContent = 'Reading today’s prices for the sample stocks…';
    const price = new Map(), want = SAMPLE.filter(r => r[1]).map(r => r[0] + '.NS');
    for (let i = 0; i < want.length; i += 20) try { for (const [k, q] of await liveYahoo(want.slice(i, i + 20), apiGet)) price.set(k.slice(0, -3), q.price); } catch {}
    if (quiet && !price.size) return; // no prices now: what is there stays
    const all = sampleStocks(new Date(), n => price.get(n)), whole = isSample(stocks), mine = whole ? [] : stocks, news = all.filter(s => !mine.some(x => same(x.name) === same(s.name)));
    const seen = new Set(news.flatMap(s => [overKey(s), ...Object.keys(LEVELS).map(l => nearKey(s, l))])); keepHere('over', recall('over', []).filter(k => !seen.has(k))); // they pop up again
    const nb = joinBook(joinBook(whole ? noSamples([]) : bookNow(), { groups: SAMPLE_GROUPS }), { flags: SAMPLE_FLAGS });
    await saveStocks([...copy(mine), ...news.map(s => ({ ...s, added: today() }))], copy(stocks), nb);
    try { if (!quiet) localStorage.last = news[0]?.name || cur?.name || ''; } catch {}
    stocks = []; cur = null; await loadExcel();
    if (stocks.length === SAMPLE.length && stocks.every(isSampleRow)) keepHere('samples', { mark: markOf(stocks), at: Date.now() });
    autoSync();
    if (!quiet) $('step').textContent = news.length + ' sample stocks added.' + (news.length < all.length ? ' ' + (all.length - news.length) + ' are already in your own list and stay as they are.' : '') + ' To remove them: Add stocks, Clear sample stocks.';
  } catch (e) { $('step').textContent = 'The sample stocks were not changed. ' + (e.message || ''); if (!stocks.length) await loadExcel(); }
  finally { sampling = false; b.disabled = $('clear').disabled = false; sampleButton(); }
}
function sampleButton() {
  const on = stocks.some(isSampleRow);
  $('sample').hidden = !on; $('samples').replaceChildren(on ? 'Clear sample stocks' : 'Sample stocks', node('small', { textContent: on ? 'Your own stocks stay' : SAMPLE.length + ' stocks to try everything' }));
}
// Untouched samples from another day get the prices and dates of today
function freshSamples() {
  if (sampling || !isSample(stocks)) return;
  const at = recall('samples')?.mark === markOf(stocks) ? recall('samples').at : 0;
  if (at ? Date.now() - at > 7 * 864e5 : stocks.some(isOldSample) || new Date().toDateString() !== SAMPLE_DAY.toDateString()) samples(true, true);
}

// ---- A small window that asks for one name
function askName(title, value, go, shape, colour) { // with a shape ('fg' for a flag, 'sw' for a group) it asks for the colour too
  let c = colour, kind = 'flag';
  $('askT').textContent = title; $('askI').value = value; $('askE').textContent = '';
  $('askC').hidden = !shape; if (shape) $('askC').replaceChildren(palette(shape, colour, v => { c = v; }, 'flag', k => { kind = k; }), shape === 'fg' ? 'Press to choose flag or cartoon, and the colour' : 'Press to choose the colour');
  $('askF').onsubmit = e => {
    e.preventDefault();
    const t = $('askI').value.trim().replace(/\s+/g, ' ');
    if (!t) return $('askE').textContent = 'Please write a name.';
    const wrong = go(t, c, kind);
    if (wrong) return $('askE').textContent = wrong;
    $('ask').close();
  };
  $('ask').showModal(); $('askI').select();
}
// A button that shows its colour as a flag or a square; it opens ready colours and, below them, any colour at all
function palette(shape, colour, go, kind, goKind) {
  const group = shape === 'sw', look = v => shape === 'fg' ? pic(kind, v) : node('i', { className: shape, style: 'background:' + (group ? tint(v) : solid(v)) });
  const b = node('button', { type: 'button', className: 'cb' }), any = node('input', { type: 'color' }), kinds = node('div', { className: 'kinds', hidden: shape !== 'fg' }), all = node('div', { className: 'cols' });
  const paint = v => {
    colour = v; b.replaceChildren(look(v)); any.value = TINTS[v] || solid(v);
    b.setAttribute('aria-label', (shape === 'fg' ? TOONS[kind || 'flag'] + ', ' : 'Colour ') + v + ', press to change'); b.title = shape === 'fg' ? 'Change picture and colour' : 'Change colour';
    if (shape !== 'fg') return;
    kinds.replaceChildren(...Object.entries(TOONS).map(([k, t]) => { const x = node('button', { type: 'button', title: t }, pic(k, v), node('small', { textContent: t })); x.setAttribute('aria-pressed', k === (kind || 'flag')); x.onclick = () => { kind = k; goKind(k); paint(colour); }; return x; }));
  };
  const ready = group ? [...Object.keys(TINTS), ...Object.keys(COLOURS).filter(k => !TINTS[k])] : Object.keys(COLOURS);
  all.append(...ready.map(k => {
    const x = node('button', { type: 'button', title: k }, node('i', { className: shape === 'fg' ? 'sw' : shape, style: 'background:' + (group ? tint(k) : solid(k)) })); x.setAttribute('aria-label', k);
    x.onclick = () => { paint(k); go(k); if (shape !== 'fg') closeMenus(); }; return x;
  }));
  const ok = node('button', { type: 'button', className: 'okay', textContent: 'OK', hidden: shape !== 'fg' }); ok.onclick = () => closeMenus();
  const m = node('div', { className: 'menu pal', hidden: true }, kinds, all, node('label', {}, any, 'Any other colour', ok));
  any.oninput = () => { paint(any.value); go(any.value); }; paint(colour);
  b.setAttribute('aria-haspopup', true); b.setAttribute('aria-expanded', false); b.onclick = () => openMenu(b, m);
  return node('span', { className: 'drop' }, b, m);
}
function openMenu(b, m) { const open = m.hidden; closeMenus(); m.hidden = !open; b.setAttribute('aria-expanded', open); if (open) m.scrollIntoView({ block: 'nearest' }); }
const taken = (t, but) => groupList().some(g => g.name && same(g.name) === same(t) && same(g.name) !== same(but)) ? 'There is already a group with this name.' : '';
function newGroup(stock) {
  const names = Object.keys(TINTS);
  askName('New group', '', (t, c) => {
    const no = taken(t); if (no) return no;
    withGroups(g => { g.push({ name: t, colour: c, flag: '' }); if (stock) find(stock).group = t; });
  }, 'sw', names[(groupList().length - 1) % names.length]);
}
function renameGroup(name) {
  askName('Rename group', name, t => {
    const no = taken(t, name); if (no) return no;
    if (closed.delete(same(name))) { closed.add(same(t)); keepHere('closed', [...closed]); }
    withGroups(g => { g.find(x => same(x.name) === same(name)).name = t; for (const s of stocks) if (same(s.group) === same(name)) s.group = t; for (const v of [{ f: F }, ...book.views]) if (v.f.group) v.f.group = v.f.group.map(x => x === same(name) ? same(t) : x); });
  });
}
const moveTo = (s, name) => { if (same(s.group) !== same(name)) withGroups(() => { s.group = name; }); };

// ---- The user's own flags
function newFlag(then) {
  const list = flagList(), names = Object.keys(COLOURS);
  askName('New flag', '', (t, c, shape) => {
    if (flags.some(f => same(f.name) === same(t))) return 'There is already a flag with this name.';
    book.flags = [...flagList(), { name: t, colour: c, shape }];
    then(t);
  }, 'fg', names.find(c => !list.some(f => f.colour === c)) || names[list.length % names.length]);
}
function flagLine(f) {
  const n = node('input', { type: 'text', maxLength: 40, value: f.name, placeholder: 'Name of the flag' }), x = node('button', { type: 'button', className: 'x', textContent: '×' });
  n.setAttribute('aria-label', 'Name of the flag'); x.setAttribute('aria-label', 'Remove flag ' + f.name);
  const r = node('div', { className: 'fl' }, palette('fg', f.colour, v => { r.colour = v; touched('flagDlg'); }, f.shape, k => { r.shape = k; touched('flagDlg'); }), n, x);
  r.colour = f.colour; r.shape = f.shape || 'flag'; r.was = f.name; x.onclick = () => { r.remove(); touched('flagDlg'); };
  return r;
}
// All groups in one window: colour, name, flag and order
function groupLine(g) {
  const n = node('input', { type: 'text', maxLength: 40, value: g.name, placeholder: 'Name of the group' }), icon = node('span', { className: 'ic' });
  const f = node('select', {}, new Option('No flag', ''), ...flagList().map(x => new Option(x.name, x.name))); f.value = flagBy(g.flag)?.name || '';
  const paint = () => { const c = flagBy(f.value); icon.replaceChildren(c ? dot(c) : node('i', { className: 'fg no' })); }; paint(); f.onchange = paint;
  const b = (t, label, go) => { const x = node('button', { type: 'button', className: 'x', textContent: t }); x.setAttribute('aria-label', label); x.onclick = () => { go(); touched('grpDlg'); }; return x; };
  const r = node('div', { className: 'fl gl' }, palette('sw', g.colour, v => { r.colour = v; touched('grpDlg'); }), n, node('span', { className: 'gf' }, icon, f), node('span', { className: 'mv' },
    b('↑', 'Move up', () => { const p = r.previousElementSibling; if (p) p.before(r); else r.parentNode.append(r); }), b('↓', 'Move down', () => { const p = r.nextElementSibling; if (p) p.after(r); else r.parentNode.prepend(r); }), b('×', 'Remove group ' + g.name, () => r.remove())));
  n.setAttribute('aria-label', 'Name of the group'); f.setAttribute('aria-label', 'Flag of the group');
  r.colour = g.colour; r.was = g.name;
  return r;
}
function editGroups() {
  $('gErr').textContent = ''; const all = groupList().slice(0, -1);
  $('gRows').replaceChildren(...(all.length ? all : [{ name: '', colour: 'Peach', flag: '' }]).map(groupLine));
  clean('grpDlg'); $('grpDlg').showModal();
}
function saveGroups(e) {
  e.preventDefault();
  const rows = [...$('gRows').children].map(r => ({ was: r.was, name: r.querySelector('input[type=text]').value.trim().replace(/\s+/g, ' '), colour: r.colour, flag: r.querySelector('select').value })).filter(r => r.name || r.was);
  if (rows.some(r => !r.name)) return $('gErr').textContent = 'Please write a name for every group, or remove it with ×.';
  if (new Set(rows.map(r => same(r.name))).size < rows.length) return $('gErr').textContent = 'Two groups have the same name.';
  $('grpDlg').close();
  withGroups(groups => {
    const to = new Map(rows.filter(r => r.was).map(r => [same(r.was), r.name])), on = k => to.has(k) ? same(to.get(k)) : k;
    for (const s of stocks) if (same(s.group)) s.group = to.get(same(s.group)) || ''; // a removed group leaves its stocks in the list
    groups.splice(0, groups.length, ...rows.map(({ name, colour, flag }) => ({ name, colour, flag })));
    for (const v of [{ f: F }, ...book.views]) if (v.f.group) v.f.group = v.f.group.map(on).filter(x => !x || rows.some(r => same(r.name) === x));
    closed = new Set([...closed].map(on)); keepHere('closed', [...closed]);
  });
}
// The colour of the app: the ready ones, or any colour as a light shade
function pickLook() {
  const draw = () => {
    $('looks').replaceChildren(...Object.entries(LOOKS).filter(([k]) => k !== 'own').map(([k, l]) => {
      const b = node('button', { type: 'button', className: 'look' }, node('i', { style: 'background:' + l.head + ';border-color:' + l.edge }), node('i', { style: 'background:' + l.gold }), l.name); b.setAttribute('aria-pressed', SET.theme === k);
      b.onclick = () => { change('theme', k); draw(); }; return b;
    }));
    $('ownLook').replaceChildren(palette('sq', SET.own, v => { SET.own = solid(v); change('theme', 'own'); draw(); }), node('span', { textContent: SET.theme === 'own' ? 'My own colour, in use' : 'My own colour: press the square and choose any' }));
  };
  draw(); if (!$('colDlg').open) $('colDlg').showModal();
}
function editFlags() {
  $('fErr').textContent = ''; $('fRows').replaceChildren(...flagList().map(flagLine)); clean('flagDlg');
  $('flagDlg').showModal();
}
function saveFlags(e) {
  e.preventDefault();
  const rows = [...$('fRows').children].map(r => ({ was: r.was, name: r.querySelector('input[type=text]').value.trim().replace(/\s+/g, ' '), colour: r.colour, shape: r.shape })).filter(r => r.name || r.was);
  if (rows.some(r => !r.name)) return $('fErr').textContent = 'Please write a name for every flag, or remove it with ×.';
  if (new Set(rows.map(r => same(r.name))).size < rows.length) return $('fErr').textContent = 'Two flags have the same name.';
  $('flagDlg').close();
  withGroups(groups => {
    const to = new Map(rows.filter(r => r.was).map(r => [same(r.was), r.name]));
    for (const v of [{ f: F }, ...book.views]) if (v.f.flag) v.f.flag = v.f.flag.map(x => x && to.has(x) ? same(to.get(x)) : x).filter(x => !x || rows.some(r => same(r.name) === x)); // saved filters follow the new names
    for (const o of [...stocks, ...groups]) if (same(o.flag)) o.flag = to.get(same(o.flag)) || ''; // a removed flag leaves its stocks in the list
    book.flags = rows.map(({ name, colour, shape }) => ({ name, colour, shape }));
  });
}

// ---- Filters, as in a shop: any of the choices within one row, and all of the rows together
const NOW = () => new Date();
const daysOld = s => { const d = s.added || s.date; return d ? (Date.now() - new Date(d + 'T00:00')) / 864e5 : Infinity; };
const daysLeft = s => { const t = timeLeft(s, NOW()); return t.over ? -1 : t.end ? (t.end - Date.now()) / 864e5 : null; };
const quote = s => quotes.get(s.name) || {};
const changeOf = s => { const q = quote(s); return q.prev ? (q.price - q.prev) / q.prev * 100 : null; };
const gainOf = s => { const q = quote(s); return s.buy > 0 && q.price && q.currency === 'INR' ? (q.price - s.buy) / s.buy * 100 : null; };
const between = (a, b) => s => { const p = quote(s).price; return p != null && p >= a && p < b; };
const has = l => s => { const x = levels(s); return x.includes(l) || (l === 'near' && x.includes('there')) || (l === 'risk' && x.includes('under')); }; // near includes what is already reached
const FILTERS = [ // key, heading, choices: id, words, test
  ['flag', 'Flag', () => [...flags.map(f => [same(f.name), f.name, s => flagOf(s) === f, f]), ['', 'No flag', s => !flagOf(s)]]],
  ['group', 'Group', () => groupList().map(g => [same(g.name), g.name || 'No group', s => same(s.group) === same(g.name)])],
  ['level', 'Target and stop loss', () => [['near', LEVELS.near, has('near')], ['there', LEVELS.there, has('there')], ['risk', LEVELS.risk, has('risk')], ['under', LEVELS.under, has('under')], ['none', 'No target written', s => s.target == null]]],
  ['price', 'Today price', () => [['a', 'Under ₹100', between(0, 100)], ['b', '₹100 to ₹500', between(100, 500)], ['c', '₹500 to ₹1,000', between(500, 1000)], ['d', '₹1,000 to ₹5,000', between(1000, 5000)], ['e', '₹5,000 and more', between(5000, Infinity)]]],
  ['day', 'Today', () => [['up', 'Up today', s => changeOf(s) > 0], ['down', 'Down today', s => changeOf(s) < 0], ['up2', 'Up more than 2%', s => changeOf(s) > 2], ['down2', 'Down more than 2%', s => changeOf(s) < -2]]],
  ['gain', 'My profit or loss', () => [['profit', 'In profit', s => gainOf(s) > 0], ['loss', 'In loss', s => gainOf(s) < 0], ['p10', 'Profit above 10%', s => gainOf(s) > 10], ['l10', 'Loss above 10%', s => gainOf(s) < -10]]],
  ['year', 'Past 1 year', () => [['high', 'Near 1-year high', s => quote(s).hi > 0 && quote(s).price >= quote(s).hi * .95], ['low', 'Near 1-year low', s => quote(s).lo > 0 && quote(s).price <= quote(s).lo * 1.05]]],
  ['time', 'Time limit', () => [['w', 'Ends in 1 week', s => { const d = daysLeft(s); return d != null && d >= 0 && d <= 7; }], ['m', 'Ends in 1 month', s => { const d = daysLeft(s); return d != null && d >= 0 && d <= 30; }], ['over', 'Time over', s => daysLeft(s) === -1], ['none', 'No time limit', s => daysLeft(s) == null]]],
  ['age', 'Recent or older', () => [['w', 'Added in the last week', s => daysOld(s) <= 7], ['m', 'Last month', s => daysOld(s) <= 30], ['h', 'Last 6 months', s => daysOld(s) <= 183], ['old', 'Older than 6 months', s => daysOld(s) > 183]]],
  ['more', 'More', () => [['remind', 'With a reminder', s => !!readRemind(s.remind)], ['note', 'With notes', s => !!s.note], ['own', 'I hold it (has quantity)', s => s.qty > 0], ['fund', 'Mutual funds', isFund], ['star', 'In my watchlist', inWatch], ['watch', 'Only watching', s => !(s.qty > 0)], ['news', 'With new news', s => freshNews(s)], ['lots', 'Bought more than once', s => lotsOf(s).length > 1], ['sold', 'Sold some shares', s => readSales(s.sold).length > 0]]],
];
// The user's own conditions, such as 'Today price is less than 500' or 'Note contains results'; all of them must fit
const ABOUT = {
  price: ['Today price (₹)', s => quote(s).price], day: ['Change today (%)', changeOf], gain: ['My profit (%)', gainOf], buy: ['Buying price (₹)', s => s.buy], target: ['Target price (₹)', s => s.target], stop: ['Stop loss (₹)', s => s.stop],
  totarget: ['Distance to target (%)', s => { const g = gap('target')(s); return g == null ? null : g * 100; }], tostop: ['Distance to stop loss (%)', s => { const g = gap('stop')(s); return g == null ? null : g * 100; }],
  qty: ['Quantity', s => s.qty], left: ['Days left', s => { const d = daysLeft(s); return d === -1 ? 0 : d; }], age: ['Days since added', s => { const d = daysOld(s); return d === Infinity ? null : d; }],
  name: ['Stock name', s => s.name, true], note: ['Notes', s => s.note, true], group: ['Group', s => s.group, true],
};
const HOW = { less: 'is less than', more: 'is more than', has: 'contains', hasnot: 'does not contain' };
const ruleFits = r => s => {
  const a = ABOUT[r.k]; if (!a) return true;
  const v = a[1](s);
  if (a[2]) return same(v).includes(same(r.v)) === (r.how !== 'hasnot');
  return v != null && (r.how === 'less' ? v < r.v : v > r.v);
};
const ruleText = r => (ABOUT[r.k]?.[0] || r.k).replace(/ \((.)\)$/, '') + ' ' + HOW[r.how] + ' ' + (/\(₹\)/.test(ABOUT[r.k]?.[0]) ? '₹' : '') + r.v + (/%/.test(ABOUT[r.k]?.[0]) ? '%' : '');
let F = {}, using = '';                       // what is chosen now: { flag: ['long term'], price: ['a'], from: 100 }, and the saved filter in use
const filled = () => Object.values(F).some(v => Array.isArray(v) ? v.length : v != null && v !== '');
function tester(f) { // one test for a whole filter
  const rows = FILTERS.map(([k, , all]) => { const on = f[k]; return on?.length ? all().filter(c => on.includes(c[0])).map(c => c[2]) : null; }).filter(Boolean);
  const from = f.from > 0 ? f.from : 0, to = f.to > 0 ? f.to : Infinity, range = from || to < Infinity;
  const rules = (f.rules || []).map(ruleFits);
  return s => rows.every(r => r.some(t => t(s))) && rules.every(t => t(s)) && (!range || (quote(s).price >= from && quote(s).price <= to));
}
function toggle(k, id) { const a = F[k] || []; F = { ...F, [k]: a.includes(id) ? a.filter(x => x !== id) : [...a, id] }; using = ''; menu(); }
const inWords = f => [...FILTERS.flatMap(([k, head, all]) => (f[k] || []).map(id => { const c = all().find(x => x[0] === id); return c && [k, id, c[1]]; }).filter(Boolean)), ...(f.from > 0 || f.to > 0 ? [['range', '', f.from > 0 && f.to > 0 ? '₹' + f.from + ' to ₹' + f.to : f.from > 0 ? '₹' + f.from + ' and above' : 'Up to ₹' + f.to]] : []), ...(f.rules || []).map((r, i) => ['rules', i, ruleText(r)])];

const last = (v, w) => (v == null) - (w == null); // stocks without the value go to the end
const by = (f, down) => (a, b) => { const x = f(a), y = f(b); return last(x, y) || (x == null ? 0 : (x < y ? -1 : x > y ? 1 : 0) * (down ? -1 : 1)); };
const gap = k => s => { const p = quote(s).price; return p && s[k] > 0 ? Math.abs(p - s[k]) / s[k] : null; };
const newest = (a, b) => (b.added || b.date || '').localeCompare(a.added || a.date || '') || b.row - a.row;
const SORTS = {
  own: ['My own order'], value: ['Current value: high to low', by(s => holding(s).now, true)], value1: ['Current value: low to high', by(s => holding(s).now)], gain: ['Returns ₹: high to low', by(s => holding(s).gain, true)], gain1: ['Returns ₹: low to high', by(s => holding(s).gain)], newest: ['Newest first', newest], oldest: ['Oldest first', (a, b) => newest(b, a)],
  held: ['Held longest first', by(boughtAt)], held1: ['Held shortest first', by(boughtAt, true)],
  news: ['Newest news first', by(s => mainNews(s)?.t ?? null, true)],
  low: ['Price: low to high', by(s => quote(s).price)], high: ['Price: high to low', by(s => quote(s).price, true)],
  up: ['Most up today', by(changeOf, true)], down: ['Most down today', by(changeOf)],
  profit: ['Highest profit', by(gainOf, true)], loss: ['Highest loss', by(gainOf)],
  target: ['Closest to target', by(gap('target'))], stop: ['Closest to stop loss', by(gap('stop'))],
  time: ['Time ending first', by(s => { const t = timeLeft(s, NOW()); return t.over ? 0 : t.end ?? null; })], name: ['Name A to Z', (a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' })], name1: ['Name Z to A', (a, b) => b.name.localeCompare(a.name, 'en', { sensitivity: 'base' })],
};
const VIEWS = { group: 'My groups', flag: 'By flag', one: 'One list' };
let sort = SORTS[recall('sort')] ? recall('sort') : 'own', layout = VIEWS[recall('show')] ? recall('show') : 'group';

// ---- What the user holds, in rupees. Only stocks with a quantity, a buying price and a real price count, so that the figures fit together.
let hidden = recall('hide') === true, mode = recall('mode') || 'price';
const MODES = { price: 'Market price (1D %)', gain: 'Returns (%)', value: 'Current (invested)', day: '1D returns (%)', held: 'Time held' };
if (!MODES[mode]) mode = 'price';
const rs = (v, n = 2) => (v < 0 ? '−' : '') + '₹' + Math.abs(v).toLocaleString('en-IN', { minimumFractionDigits: n, maximumFractionDigits: n });
const signed = v => (v > 0 ? '+' : '') + rs(v), perc = v => Math.abs(v).toFixed(2) + '%', veil = t => hidden ? '₹ ••••' : t, side = v => v > .004 ? 'up' : v < -.004 ? 'dn' : '';
// How long a stock has been held: from the buying date, and from the time of buying where a note tells it, otherwise from the opening of the market
function boughtAt(s) {
  if (!s.date) return null;
  const [y, m, d] = s.date.split('-').map(Number), at = new Date(y, m - 1, d, 9, 15);
  for (const n of readNotes(s.note)) { const t = n.when && /^(bought|allot)/i.test(n.text) ? new Date(n.when) : null; if (t && +t && t.toDateString() === at.toDateString()) return +t; }
  return +at || null;
}
function heldFor(s, now = Date.now()) {
  const from = boughtAt(s); if (!from || from > now) return null;
  const a = new Date(from), b = new Date(now);
  let mo = (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth();
  if (+plusMonths(a, mo) > now) mo--;
  const y = Math.floor(mo / 12), m = mo % 12;
  return { from, head: inMonths(mo).join(' '), short: mo < 1 ? 'under 1m' : [y && y + 'y', m && m + 'm'].filter(Boolean).join(' '), brief: 'since ' + dateOf(from) };
}
function heldTick() { // the months change by themselves when a new one is full
  const box = document.getElementById('held'), h = cur && box ? heldFor(cur) : null;
  if (h && box.textContent !== h.head) box.textContent = h.head;
  if (mode === 'held' && !document.hidden) for (const [n, r] of rowOf) { const s = r.s, t = s && heldFor(s); if (t && r.price.textContent !== t.head) { r.price.textContent = t.head; r.change.textContent = t.brief; } }
}
function holding(s) {
  const q = quotes.get(s.name), p = q?.currency === 'INR' && q.price > 0 ? q.price : null, n = s.qty > 0 ? s.qty : 0;
  return { now: p && n ? n * p : null, paid: n && s.buy > 0 ? n * s.buy : null, gain: p && n && s.buy > 0 ? n * (p - s.buy) : null, day: p && n && q.prev ? n * (p - q.prev) : null, before: p && n && q.prev ? n * q.prev : null };
}
const sumBox = node('section', { id: 'sum', hidden: true }); sumBox.setAttribute('aria-label', 'Holdings');
const EYE = on => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="3"/>' + (on ? '<path d="M4 20L20 4"/>' : '') + '</svg>';
const sumBun = node('span', {}), repLink = node('button', { type: 'button', id: 'repLink', textContent: 'See the Portfolio Report ›' }); repLink.onclick = () => { repPlace[''] = 0; goReport(''); };
function holdings() {
  if (pressing && sumBox.childElementCount) return; // nothing is renewed under a finger
  const own = stocks.filter(s => s.qty > 0), wait = own.some(s => !quotes.has(s.name));
  const shut = !own.length || SET.totals === 'no', foldB = node('button', { type: 'button', id: 'sumFold', textContent: shut ? 'Show ▾' : 'Hide ▴', title: shut ? 'Show the holdings' : 'Hide the holdings' });
  foldB.onclick = () => { pressing = false; change('totals', shut ? 'yes' : 'no'); };
  sumBox.hidden = !stocks.length; sumBox.classList.toggle('shut', shut); if (sumBox.hidden) return mine();
  if (shut) { sumBox.replaceChildren(...(own.length ? [node('div', { className: 'h' }, node('span', { textContent: 'HOLDINGS (' + own.length + ')' }), foldB)] : []), repLink); return mine(); }
  const h = own.map(s => [s, holding(s)]), full = h.filter(([, x]) => x.now != null && x.paid != null), add = (k, l = full) => l.reduce((a, [, x]) => a + (x[k] || 0), 0);
  const now = add('now', h), paid = add('paid'), gain = add('gain'), day = add('day', h), before = add('before', h);
  const last = Math.max(0, ...own.map(s => quotes.get(s.name)?.time || 0)), old = last && istDay(last) !== istDay(Date.now() / 1000);
  const line = (t, v, c, tag) => node('p', {}, node('span', { textContent: t }), node('b', { textContent: v, className: c || '', id: tag }));
  const eye = node('button', { type: 'button', id: 'eye', title: hidden ? 'Show the amounts' : 'Hide the amounts' }); eye.innerHTML = EYE(hidden); eye.setAttribute('aria-label', eye.title);
  eye.onclick = () => { pressing = false; hidden = !hidden; keepHere('hide', hidden); totals(); stocks.forEach(showQuote); };
  const out = own.filter(s => !full.some(([x]) => x === s)), why = s => notListed(s.name) ? 'not listed yet' : holding(s).now == null ? 'no price' : 'no buying price';
  sumBox.replaceChildren(node('div', { className: 'h' }, node('span', { textContent: 'HOLDINGS (' + own.length + ')' }), foldB), node('div', { className: 'v', id: 'sNow', textContent: wait ? '…' : veil(rs(now, 0)) }), sumBun, eye,
    line('1D returns' + (old ? ' (' + day_(last) + ')' : ''), wait ? '…' : veil(signed(day)) + (before ? ' (' + perc(day / before * 100) + ')' : ''), side(day), 'sDay'),
    line('Total returns', wait ? '…' : !paid ? '–' : veil(signed(gain)) + ' (' + perc(gain / paid * 100) + ')', side(gain), 'sGain'), ...(wait || !paid ? [] : handLine(own)), line('Invested', wait ? '…' : paid ? veil(rs(paid, 0)) : '–', '', 'sPaid'),
    ...(out.length && !wait ? [node('small', { id: 'sOut', textContent: 'Not in the returns: ' + out.slice(0, 3).map(s => s.name + ' (' + why(s) + ')').join(', ') + (out.length > 3 ? ' and ' + (out.length - 3) + ' more' : '') })] : []), repLink);
  putBun(sumBun, SET.bunny !== 'no' && !wait && side(day) ? (day > 0 ? 'dance' : 'sad') : '');
  mine();
}
const day_ = t => new Date(t * 1000).toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short' });
// The same for the stock on screen
function mine() {
  const s = cur, own = !!s && !s.preview, on = own && (s.qty > 0 || !!s.date), box = $('mine'); box.hidden = !on; if (!on) return;
  const h = holding(s), cell = (t, v, c, x) => node('p', {}, t + (x ? ' (' + x + ')' : ''), node('b', { textContent: v, className: c || '' }));
  const t = heldFor(s), held = node('div', { id: 'heldRow' }, 'Held for ', ...(t ? [node('b', { id: 'held', textContent: t.head }), node('small', { textContent: t.brief })] : []));
  if (!t) { const b = node('button', { type: 'button', textContent: s.date ? 'the buying date is still to come' : '+ Add the buying date' }); b.onclick = () => editOne('date'); held.append(b); }
  if (!(s.qty > 0)) return box.replaceChildren(held);
  box.replaceChildren(cell(isFund(s) ? 'Units' : 'Shares', s.qty.toLocaleString('en-IN')), cell('Invested', h.paid == null ? '–' : veil(rs(h.paid))), handCell(cell('Current value', h.now == null ? '–' : veil(rs(h.now))), s),
    handCell(cell('Total returns', h.gain == null ? '–' : veil(signed(h.gain)), side(h.gain), h.gain == null ? '' : perc(h.gain / h.paid * 100)), s, true), cell('1D returns', h.day == null ? '–' : veil(signed(h.day)), side(h.day), h.day == null ? '' : perc(h.day / h.before * 100)), held);
}
// ---- Sort, as a small sheet: what, and in which direction
const SHEET = [['Current value', 'value', 'value1'], ['Returns %', 'profit', 'loss'], ['Returns in ₹', 'gain', 'gain1'], ['Day change %', 'up', 'down'], ['Stock name', 'name', 'name1', 'A to Z', 'Z to A'], ['Price', 'high', 'low'], ['Date added', 'newest', 'oldest', 'Newest first', 'Oldest first'], ['Closest to', 'target', 'stop', 'Target', 'Stop loss'], ['Time held', 'held', 'held1', 'Longest first', 'Shortest first'], ['Newest news first', 'news'], ['Time ending first', 'time'], ['My own order', 'own']];
function openSort() {
  let pick = sort, show = layout;
  const draw = () => {
    const at = $('sortDlg').scrollTop;
    $('sortBody').replaceChildren(...SHEET.flatMap(([t, a, b, ta = 'High to low', tb = 'Low to high']) => {
      const on = pick === a || pick === b, r = node('button', { type: 'button', className: 'so' }, node('i', {}), t); r.setAttribute('role', 'radio'); r.setAttribute('aria-checked', on); r.onclick = () => { if (!on) { pick = a; draw(); } };
      if (!on || !b) return [r];
      return [r, node('div', { className: 'ways' }, ...[[a, (tb === 'Low to high' ? '↓ ' : '') + ta], [b, (tb === 'Low to high' ? '↑ ' : '') + tb]].map(([k, x]) => { const c = node('button', { type: 'button', className: 'chip', textContent: x }); c.setAttribute('aria-pressed', pick === k); c.onclick = () => { pick = k; draw(); }; return c; }))];
    }), node('h3', { textContent: 'Show as' }), node('div', { className: 'ways', style: 'padding-left:0' }, ...Object.entries(VIEWS).map(([k, t]) => { const c = node('button', { type: 'button', className: 'chip', textContent: t }); c.setAttribute('aria-pressed', show === k); c.onclick = () => { show = k; draw(); }; return c; })));
    $('sortDlg').scrollTop = at;
  };
  $('sortGo').onclick = () => { sort = pick; layout = show; keepHere('sort', sort); keepHere('show', layout); $('sortDlg').close(); menu(); };
  draw(); $('sortDlg').showModal(); $('sortDlg').scrollTop = 0;
}

function openFilters() {
  const draw = () => {
    const test = tester(F), n = stocks.filter(test).length, at = $('filBody').scrollTop;
    $('filRows').replaceChildren(...FILTERS.map(([k, head, all]) => {
      const others = tester({ ...F, [k]: [] });
      const box = node('div', { className: 'pills' }, ...all().map(([id, text, t, f]) => {
        const c = stocks.filter(s => others(s) && t(s)).length, on = !!F[k]?.includes(id);
        const b = node('button', { type: 'button', className: 'chip' }, ...(f ? [dot(f)] : []), text + ' ', node('small', { textContent: c }));
        b.setAttribute('aria-pressed', on); if (!c && !on) b.classList.add('no');
        b.onclick = () => { toggle(k, id); draw(); };
        return b;
      }));
      if (k === 'price') {
        const make = (key, label) => { const i = node('input', { inputMode: 'decimal', placeholder: label, value: F[key] ?? '' }); i.setAttribute('aria-label', label); i.onchange = () => { F = { ...F, [key]: toNum(i.value) ?? '' }; using = ''; menu(); draw(); }; return i; };
        box.append(node('span', { className: 'range' }, make('from', 'From ₹'), make('to', 'To ₹')));
      }
      return node('section', {}, node('h3', { textContent: head }), box);
    }));
    // own conditions
    const a = node('select', {}, ...Object.entries(ABOUT).map(([k, x]) => new Option(x[0], k))), h = node('select', {}), v = node('input', { placeholder: 'Value' }), add = node('button', { type: 'button', className: 'btn', textContent: 'Add' });
    a.setAttribute('aria-label', 'What'); h.setAttribute('aria-label', 'Condition'); v.setAttribute('aria-label', 'Value');
    const fit = () => { const words = ABOUT[a.value][2]; h.replaceChildren(...(words ? ['has', 'hasnot'] : ['less', 'more']).map(x => new Option(HOW[x], x))); v.inputMode = words ? 'text' : 'decimal'; }; fit(); a.onchange = fit;
    const put = () => {
      const words = ABOUT[a.value][2], x = words ? v.value.trim() : /^\s*-/.test(v.value) ? -toNum(v.value) : toNum(v.value);
      if (x === '' || x == null || Number.isNaN(x)) return v.focus();
      F = { ...F, rules: [...(F.rules || []), { k: a.value, how: h.value, v: x }] }; using = ''; menu(); draw();
    };
    add.onclick = put; v.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); put(); } };
    $('filOwn').replaceChildren(node('h3', { textContent: 'Make your own condition' }), node('div', { className: 'pills' }, ...(F.rules || []).map((r, i) => {
      const b = node('button', { type: 'button', className: 'chip', textContent: ruleText(r) + ' ×' }); b.setAttribute('aria-pressed', true);
      b.onclick = () => { F = { ...F, rules: F.rules.filter((_, j) => j !== i) }; using = ''; menu(); draw(); }; return b;
    })), node('div', { className: 'rule' }, a, h, v, add));
    $('filBody').scrollTop = at;
    $('filShow').textContent = 'Show ' + n + (n === 1 ? ' stock' : ' stocks');
    $('filClear').disabled = $('filSave').disabled = !filled();
    $('filSave').textContent = using ? 'Save as another filter' : 'Save this filter';
    const saved = $('filMine'); saved.hidden = !book.views.length;
    saved.replaceChildren(node('h3', { textContent: 'My saved filters' }), node('div', { className: 'pills' }, ...book.views.map(v => {
      const go = node('button', { type: 'button', textContent: v.name }), pen = node('button', { type: 'button', textContent: 'Rename' }), x = node('button', { type: 'button', textContent: '×' });
      go.onclick = () => { useView(v); draw(); }; x.setAttribute('aria-label', 'Remove filter ' + v.name);
      pen.onclick = () => askName('Rename filter', v.name, t => { if (book.views.some(o => o !== v && same(o.name) === same(t))) return 'There is already a filter with this name.'; if (using === v.name) using = t; edit(() => { v.name = t; }); draw(); });
      const over = filled() && using !== v.name ? [node('button', { type: 'button', textContent: 'Replace', title: 'Put the choices below into this filter' })] : [];
      if (over[0]) over[0].onclick = () => { edit(() => { Object.assign(v, { f: copy(F), sort, show: layout }); }); using = v.name; draw(); };
      x.onclick = () => { if (using === v.name) using = ''; edit(() => { book.views = book.views.filter(o => o.name !== v.name); }); draw(); };
      const p = node('span', { className: 'saved' }, go, ...over, pen, x); if (using === v.name) p.classList.add('on'); return p;
    })));
  };
  $('filClear').onclick = () => { F = {}; using = ''; menu(); draw(); };
  $('filSave').onclick = () => askName('Name of this filter', '', t => {
    if (book.views.some(v => same(v.name) === same(t))) return 'There is already a filter with this name.';
    using = t; edit(() => { book.views = [...book.views, { name: t, f: copy(F), sort, show: layout }]; }); draw();
  });
  draw(); $('filDlg').showModal(); $('filBody').scrollTop = 0;
}
function useView(v) { F = copy(v.f); using = v.name; if (SORTS[v.sort]) sort = v.sort; if (VIEWS[v.show]) layout = v.show; menu(); }

// ---- On screen
function menu() {
  if (document.body.classList.toggle('none_', !stocks.length) && typeof firstCard === 'function') firstCard();
  rowOf.clear(); flags = flagList(); counters = [];
  const nav = $('list'), top = nav.scrollTop, on = filled(), test = tester(F), list = stocks.filter(test), order = SORTS[sort][1];
  const chip = (text, t, go, pressed, f) => {
    const n = node('small', { textContent: stocks.filter(t).length }), b = node('button', { type: 'button', className: 'chip' }, ...(f ? [dot(f)] : []), text + ' ', n);
    b.setAttribute('aria-pressed', pressed); if (f) b.style.setProperty('--c', light(f.colour));
    b.onclick = go; counters.push([n, t]); return b;
  };
  const isOn = (k, id) => !!F[k]?.includes(id);
  const chips = node('div', { id: 'chips' }, chip('All', () => true, () => { F = {}; using = ''; menu(); }, !on), chip('Watchlist', inWatch, () => toggle('more', 'star'), isOn('more', 'star')), ...(stocks.some(isFund) ? [chip('Mutual funds', isFund, () => toggle('more', 'fund'), isOn('more', 'fund'))] : []),
    ...flags.map(f => chip(f.name, s => flagOf(s) === f, () => toggle('flag', same(f.name)), isOn('flag', same(f.name)), f)),
    ...(+SET.near ? ['near', 'risk'].map(l => { const b = chip(LEVELS[l], has(l), () => toggle('level', l), isOn('level', l)); if (SET.bunny === 'all') b.prepend(bun(l === 'near' ? 'cheer' : 'stop')); return b; }) : []),
    ...(SET.news === 'no' ? [] : [chip('New news', freshNews, () => toggle('more', 'news'), isOn('more', 'news'))]),
    ...book.views.map(v => chip(v.name, tester(v.f), () => { if (using === v.name) { F = {}; using = ''; menu(); } else useView(v); }, using === v.name)));
  chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', 'Quick filters');
  const words = inWords(F), open = small_('Filter' + (words.length ? ' (' + words.length + ')' : ''), 'M3 5h18M6.500 12h11M10 19h4', openFilters, words.length);
  const by_ = small_(sort === 'own' ? 'Sort' : SHEET.find(r => r.includes(sort))?.[0] || 'Sort', 'M4 6h16M4 12h11M4 18h6', openSort, sort !== 'own'); by_.id = 'sortB'; by_.setAttribute('aria-label', 'Sort by: ' + SORTS[sort][0]);
  const way = small_(MODES[mode], 'M8 6l-5 6 5 6M16 6l5 6-5 6', () => { const k = Object.keys(MODES); mode = k[(k.indexOf(mode) + 1) % k.length]; keepHere('mode', mode); menu(); }); way.id = 'mode'; way.title = 'Press to change what is shown on the right';
  const bar = node('div', { id: 'slim' }, by_, open, way);
  // What is chosen, each with its ×
  const all_ = node('button', { type: 'button', className: 'bk', textContent: '‹ Back to all' }); all_.onclick = () => { F = {}; using = ''; menu(); };
  const chosen = node('div', { id: 'chosen', hidden: !words.length }, all_, ...words.map(([k, id, text]) => { const b = node('button', { type: 'button', textContent: text + ' ×' }); b.setAttribute('aria-label', 'Remove filter ' + text); b.onclick = () => { if (k === 'range' || k === 'rules') { F = k === 'range' ? { ...F, from: '', to: '' } : { ...F, rules: F.rules.filter((_, i) => i !== id) }; using = ''; menu(); } else toggle(k, id); }; return b; }));

  const groups = groupList(), mine = layout === 'group', plain = layout === 'one' || (mine && groups.length === 1);
  const parts = plain ? [{ list }] : mine ? groups.map((g, i) => ({ ...g, i, list: g.list.filter(test) })) : [...flags.map(f => ({ name: f.name, tint: light(f.colour), f, list: list.filter(s => flagOf(s) === f) })), { name: '', list: list.filter(s => !flagOf(s)) }];
  const key = p => (mine ? '' : 'flag:') + (p.name ? same(p.name) : '\t'), named = parts.filter(p => p.list.length || (p.name && !on)), shutNow = on ? folded : closed, all = named.length > 0 && named.every(p => shutNow.has(key(p)));
  if (!on) folded.clear();
  const keep = () => { if (!on) keepHere('closed', [...closed]); menu(); };
  const fold = node('button', { type: 'button', textContent: all ? 'Open all' : 'Close all', hidden: plain || !named.length });
  fold.onclick = () => { named.forEach(p => all ? shutNow.delete(key(p)) : shutNow.add(key(p))); keep(); };
  const add = node('button', { type: 'button', textContent: '+ New group' }); add.onclick = () => newGroup();
  const drawn = parts.map(p => {
    const l = order ? [...p.list].sort(order) : p.list, shut = !plain && shutNow.has(key(p));
    if (!l.length && (on || !p.name)) return '';
    const rows = shut ? '' : node('div', { className: 'rows' }, ...l.map(line1));
    if (plain) return rows;
    if (!l.length && !shut) rows.append(node('p', { textContent: mine ? 'Empty. Drag a stock here, or choose this group on a stock.' : 'No stock has this flag. Drag a stock here, or choose the flag on a stock.' }));
    const f = mine ? flagBy(p.flag) : p.f, head = node('button', { type: 'button', className: 'gname' }, ...(f ? [dot(f)] : []), node('span', { textContent: p.name || (mine ? 'No group' : 'No flag') }), node('small', { textContent: '(' + l.length + ')' }));
    const box = node('section', { className: 'grp' });
    box.style.setProperty('--c', p.tint || tint(p.colour));
    head.setAttribute('aria-expanded', !shut); head.prepend(node('span', { className: 'ar', textContent: shut ? '▸' : '▾' }));
    head.onclick = () => { shutNow.has(key(p)) ? shutNow.delete(key(p)) : shutNow.add(key(p)); keep(); };
    box.append(node('header', {}, head, ...(mine && p.name ? [...(groups.length > 2 ? [dragGroup(box, head, p.name)] : []), groupMenu(p, p.i, groups.length - 1)] : [])), rows);
    box.ondragover = e => { if (dragged) { e.preventDefault(); box.classList.add('over'); } };
    box.ondragleave = e => { if (!box.contains(e.relatedTarget)) box.classList.remove('over'); };
    box.ondrop = e => { e.preventDefault(); const s = dragged; dragged = null; if (!s) return; if (mine) moveTo(s, p.name); else edit(() => { s.flag = p.name; }); };
    return box;
  });
  nav.replaceChildren(lockRow(), sumBox, headBox, chips, bar, chosen, node('div', { id: 'lhead', hidden: plain && !on }, node('span', { textContent: on ? list.length + ' of ' + stocks.length + ' stocks' : stocks.length + (stocks.length === 1 ? ' stock' : ' stocks') }), fold, add), ...drawn);
  if (!stocks.length) nav.append(node('p', { className: 'none', textContent: 'No stocks yet. Search for a stock above, or press Add stocks.' }));
  else if (!list.length) nav.append(node('p', { className: 'none', textContent: 'No stock fits these filters now. Take one off above, or press All.' }));
  nav.scrollTop = top;
  stocks.forEach(showQuote); usedChips();
}
// A small line button: words with a tiny picture
function small_(text, path, go, on) {
  const b = node('button', { type: 'button', className: on ? 'on' : '' }, node('span', { textContent: text })); b.insertAdjacentHTML(path.startsWith('M8 6l-5') ? 'afterbegin' : 'beforeend', '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + path + '"/></svg>');
  b.onclick = go; return b;
}
// Only quick filters that show something stay on the page; the others are in Filter
function usedChips() {
  const box = $('chips'); if (!box) return;
  const l = [...box.children].slice(1); for (const c of l) c.hidden = c.querySelector('small').textContent === '0' && c.getAttribute('aria-pressed') !== 'true';
  box.hidden = l.every(c => c.hidden);
}
// Prices move, so the counts, and with a price filter or sorting the list itself, are renewed at most every 5 seconds
const folded = new Set(); // folded while a filter is on; forgotten with it
let counters = [], renewed = 0, soon = 0, had = 0;
function recount() {
  clearTimeout(soon);
  const wait = renewed + (quotes.size === had ? 5000 : 400) - Date.now(), open = $('list').querySelector('.menu:not([hidden])') || (document.activeElement?.tagName === 'SELECT' && $('list').contains(document.activeElement));
  if (wait > 0 || dragged || open || pressing) { soon = setTimeout(recount, Math.max(wait, dragged || open ? 1000 : 100)); return; }
  renewed = Date.now(); had = quotes.size;
  if (/^(low|high|up|down|profit|loss|target|stop|value1?|gain1?)$/.test(sort) || ['level', 'price', 'day', 'gain', 'year'].some(k => F[k]?.length) || F.from || F.to) return menu();
  for (const [n, t] of counters) { const c = String(stocks.filter(t).length); if (n.textContent !== c) n.textContent = c; }
  usedChips();
}
let dragged = null;
function line1(s) {
  const c = flagOf(s), r = readRemind(s.remind), n = readNotes(s.note).at(-1);
  const nw = node('em', { className: 'nw', textContent: 'News', hidden: !freshNews(s), title: freshNews(s) ? mainNews(s).head : '' });
  const price = node('b', {}), spot = node('span', {}), pct = node('span', {}), change = node('span', {}, spot, pct), near = node('em', { className: 'near', hidden: true }), inv = node('span', {});
  const b = node('button', { type: 'button', className: 'row', draggable: true },
    node('span', { className: 'nm' }, ...(c ? [dot(c)] : []), node('span', { textContent: tidyName(s.name) }), nw), price,
    node('span', { className: 'nt' + (s.qty > 0 ? ' own_' : '') }, near, ...(r ? [node('em', { textContent: ACTS[r.act] + ' ' + new Date(r.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) })] : []), s.qty > 0 ? node('span', { className: 'tx_' }, node('span', { textContent: unitsOf(s)(s.qty) }), inv, node('span', { textContent: mode === 'held' ? '' : heldFor(s)?.short || '' })) : [isFund(s) ? 'Mutual fund' : '', mode === 'held' ? '' : heldFor(s)?.short || ''].filter(Boolean).join(' · ') || (n ? n.text.replace(/\n/g, ' ') : '')), change);
  { const t = heldFor(s); if (t) b.title = 'Held for ' + t.head.toLowerCase() + ', ' + t.brief; }
  b.setAttribute('aria-current', s === cur);
  b.onclick = e => { if (e.target === nw) return openNews(s); openStock(s); };
  b.ondragstart = e => { dragged = s; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', s.name); };
  b.ondragend = () => { dragged = null; document.querySelectorAll('.over').forEach(x => x.classList.remove('over')); };
  rowOf.set(s.name, { s, nw, price, change: pct, b, near, spot, inv });
  return b;
}
// Today price and its change since the last closing price, on the stock's line
function showQuote(s) {
  const r = rowOf.get(s.name), q = quotes.get(s.name), t = levels(s)[0];
  if (!r) return;
  r.near.hidden = !t; r.near.textContent = LEVELS[t] || ''; r.near.className = /under|risk/.test(t) ? 'risk' : 'near';
  const h = holding(s), d = q?.prev ? q.price - q.prev : null, set = (el, x, c) => { el.textContent = x; el.className = c || ''; }, none = !quotes.has(s.name) ? '' : notListed(s.name) ? 'Not listed' : '–';
  { const p = s.qty > 0 && s.buy > 0 && mode !== 'value' ? veil(rs(s.qty * s.buy, 0)) : ''; if (r.inv.textContent !== p) r.inv.textContent = p; r.inv.title = p ? 'Invested' : ''; } // what was paid; the mode “Current (invested)” has it on the right
  if (q && r.was !== undefined && q.price !== r.was && mode === 'price') flash(r.price, q.price - r.was);
  r.was = q?.price;
  if (mode === 'held') { const t = heldFor(s); set(r.price, t ? t.head : '–', t ? '' : 'nol'); set(r.change, t ? t.brief : 'No buying date', 'soft'); }
  else if (mode === 'price' || !(s.qty > 0)) { set(r.price, q ? money(q.price, q.currency) : none, q ? '' : 'nol'); set(r.change, d == null ? '' : (d < 0 ? '−' : '+') + Math.abs(d).toFixed(2) + ' (' + perc(d / q.prev * 100) + ')', d == null ? '' : d < 0 ? 'dn' : 'up'); }
  else if (mode === 'value') { set(r.price, h.now == null ? none : veil(rs(h.now)), h.now == null ? 'nol' : ''); set(r.change, h.paid == null ? '' : veil(rs(h.paid)), 'soft'); }
  else { const v = mode === 'day' ? h.day : h.gain, of = mode === 'day' ? h.before : h.paid; set(r.price, v == null ? none : veil(signed(v)), v == null ? 'nol' : side(v)); set(r.change, v == null ? '' : (v < 0 ? '−' : '+') + perc(v / of * 100), side(v)); }
  const m = mode === 'gain' && s.qty > 0 && !t ? { up: 'dance', dn: 'sad' }[side(h.gain)] || '' : moodOf(s); // the bunny fits the figure beside it
  putBun(r.spot, SET.bunny === 'all' ? m : '');
}
// Moving a whole group: pull its line with the mouse, or hold it for a moment with a finger; the dots move it at once.
// All groups are folded meanwhile. The other groups step around the pulled one, so the line under the finger is never taken out of the page.
function dragGroup(box, head, name) {
  box.dataset.g = name;
  const grip = node('span', { className: 'grip', title: 'Pull to move this group' }); grip.innerHTML = '<svg viewBox="0 0 12 20" fill="currentColor" aria-hidden="true"><circle cx="3" cy="4" r="1.600"/><circle cx="9" cy="4" r="1.600"/><circle cx="3" cy="10" r="1.600"/><circle cx="9" cy="10" r="1.600"/><circle cx="3" cy="16" r="1.600"/><circle cx="9" cy="16" r="1.600"/></svg>';
  const nav = $('list'); let moving = false;
  const start = (e, atOnce) => {
    if (e.button || moving) return;
    const finger = e.pointerType !== 'mouse', x = e.clientX, y = e.clientY; let hold = 0, last = y, off = 0, pull = 0, on = true; const shown = () => [...nav.querySelectorAll('.grp[data-g]')].map(g => g.dataset.g), was = shown().join('\n');
    const begin = () => {
      moving = true; dragged = { group: name }; closeMenus(); nav.classList.add('sorting'); box.classList.add('held_');
      const r = box.getBoundingClientRect(), sc = roller(); sc.scrollTop += r.top + r.height / 2 - last; // the line comes back under the pointer as far as the page allows
      const n = box.getBoundingClientRect(); off = n.top + n.height / 2 - last; pull = setInterval(roll, 30); if (finger) navigator.vibrate?.(15);
    };
    const roller = () => /auto|scroll/.test(getComputedStyle(nav).overflowY) && nav.scrollHeight > nav.clientHeight ? nav : document.scrollingElement;
    const roll = () => { const sc = roller(), a = sc === nav ? nav.getBoundingClientRect() : { top: 0, bottom: innerHeight }, d = last < a.top + 50 ? -9 : last > a.bottom - (sc === nav ? 40 : 110) ? 9 : 0; if (d) { sc.scrollTop += d; place(); } };
    const place = () => {
      const over = document.elementFromPoint(x, last + off)?.closest('.grp'); if (!over || over === box || !over.dataset.g) return;
      const all = [...nav.querySelectorAll('.grp[data-g]')], a = all.indexOf(box), b = all.indexOf(over);
      if (b > a) box.before(...all.slice(a + 1, b + 1)); else if (b >= 0) box.after(...all.slice(b, a));
    };
    const move = e => {
      last = e.clientY;
      if (!moving) { const far = Math.hypot(e.clientX - x, last - y); if (finger && !atOnce) { if (far > 9) end(); } else if (far > 4) begin(); if (!moving) return; }
      e.preventDefault(); place();
    };
    const touch = e => { if (moving) e.preventDefault(); }, esc = e => { if (e.key === 'Escape' && moving) { e.preventDefault(); e.stopPropagation(); end(); } };
    const end = keep => {
      if (!on) return; on = false; clearTimeout(hold); clearInterval(pull);
      removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', stop); removeEventListener('keydown', esc, true); box.removeEventListener('touchmove', touch);
      if (!moving) return;
      moving = false; dragged = null; nav.classList.remove('sorting'); box.classList.remove('held_');
      const no = e => { e.preventDefault(); e.stopPropagation(); }; addEventListener('click', no, true); setTimeout(() => removeEventListener('click', no, true), 60); // letting go is not a press
      const now = shown(), k = now.indexOf(name), next = now[k + 1], before = now[k - 1];
      if (keep !== true || !box.isConnected || now.join('\n') === was) return menu();
      withGroups(l => { const [g] = l.splice(l.findIndex(g => same(g.name) === same(name)), 1), i = n => l.findIndex(g => same(g.name) === same(n)); l.splice(next ? i(next) : i(before) + 1, 0, g); });
    };
    const up = () => end(true), stop = () => end();
    addEventListener('pointermove', move, { passive: false }); addEventListener('pointerup', up); addEventListener('pointercancel', stop); addEventListener('keydown', esc, true); box.addEventListener('touchmove', touch, { passive: false });
    if (finger && !atOnce) hold = setTimeout(begin, 350);
  };
  head.addEventListener('pointerdown', e => start(e)); grip.addEventListener('pointerdown', e => start(e, true)); head.oncontextmenu = e => { if (moving) e.preventDefault(); };
  return grip;
}
function groupMenu(g, i, count) {
  const item = (text, go, off) => { const b = node('button', { type: 'button', textContent: text, disabled: !!off }); b.onclick = () => { closeMenus(); go(); }; return b; };
  const swap = d => withGroups(l => { const [x] = l.splice(i, 1); l.splice(i + d, 0, x); });
  const tints = node('div', { className: 'tints' }, ...Object.keys(TINTS).map(c => {
    const b = node('button', { type: 'button', title: c, style: 'background:' + tint(c) }); b.setAttribute('aria-label', c); b.setAttribute('aria-pressed', c === g.colour);
    b.onclick = () => { closeMenus(); withGroups(l => { l[i].colour = c; }); }; return b;
  }));
  const m = node('div', { className: 'menu', hidden: true }, item('Rename', () => renameGroup(g.name)), item('Name, any colour and flag', editGroups), tints, item('Show only this group', () => { F = { group: [same(g.name)] }; using = ''; menu(); }), item('Move up', () => swap(-1), !i), item('Move down', () => swap(1), i === count - 1), item('Sort all groups A to Z', () => withGroups(l => { l.sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base', numeric: true })); })),
    item('Remove group, keep its stocks', () => withGroups(l => { l.splice(i, 1); for (const s of stocks) if (same(s.group) === same(g.name)) s.group = ''; })));
  const b = node('button', { type: 'button', textContent: '⋯', className: 'dots' });
  b.setAttribute('aria-label', 'Change group ' + g.name); b.setAttribute('aria-haspopup', true); b.setAttribute('aria-expanded', false);
  b.onclick = () => openMenu(b, m);
  return node('div', { className: 'drop' }, b, m);
}

// ---- Group, flag, reminder and notes of the stock on screen
let marksOf = null;
function marks() {
  watchMarks();
  const s = cur, on = !!s && !s.preview;
  $('mark').hidden = $('own').hidden = !on;
  if (!on) return;
  newsHere();
  const g = $('sGroup'), names = groupList().filter(x => x.name).map(x => x.name);
  g.replaceChildren(new Option('No group', ''), ...names.map(n => new Option(n, n)), new Option('+ New group…', '\n'));
  g.value = names.find(n => same(n) === same(s.group)) || '';
  const c = flagOf(s), of = flagBy(groupFlag(s));
  const pick = v => { closeMenus(); edit(() => { find(s).flag = v; }); };
  const item = (f, text, go, on) => { const b = node('button', { type: 'button' }, ...(f ? [dot(f), ' '] : []), text); b.setAttribute('aria-pressed', !!on); b.onclick = go; return b; };
  $('fBtn').replaceChildren(c ? dot(c) : node('i', { className: 'fg no' }), node('span', { textContent: c ? c.name : 'No flag' }), ' ▾'); $('fBtn').style.background = c ? light(c.colour) : '';
  $('fMenu').replaceChildren(...flags.map(f => item(f, f.name, () => pick(f.name), flagBy(s.flag) === f)), item(null, of ? 'As the group: ' + of.name : 'No flag', () => pick(''), !s.flag),
    item(null, '+ New flag', () => { closeMenus(); newFlag(t => edit(() => { find(s).flag = t; })); }), item(null, 'Change names and colours', () => { closeMenus(); editFlags(); }));
  const r = readRemind(s.remind);
  $('rNow').hidden = !r;
  if (r) $('rText').textContent = remindText(r.act, r.at);
  { const n = lotsOf(s).length; $('lotB').textContent = n > 1 ? n + ' purchases ›' : '+ Bought again'; $('buyDt').textContent = n > 1 ? 'Average price' : 'Buying price'; const old = readSales(s.sold).length; $('selB').hidden = !(s.qty > 0) && !old; $('selB').textContent = s.qty > 0 ? '− Sold' : 'Sold ›'; $('selB').title = s.qty > 0 ? 'Take away the shares you sold; the rest stays' : 'What you sold'; }
  $('remSay').textContent = r ? remindText(r.act, r.at) : 'Set one'; $('remB').title = r ? remindText(r.act, r.at) : 'Set a reminder for this stock';
  { const l = readNotes(s.note), n = l.at(-1); $('noteSay').textContent = n ? (l.length > 1 ? '(' + l.length + ') ' : '') + n.text.replace(/\n/g, ' ') : 'Write one'; $('noteB').title = n ? n.text : 'Write a note about this stock'; }
  $('rSet').textContent = r ? 'Change reminder' : 'Set reminder';
  if (marksOf !== s.name) { // another stock: empty boxes
    marksOf = s.name; $('nText').value = '';
    $('rAct').value = r?.act || 'watch'; $('rIn').value = r ? '' : '1d'; setWhen(r ? r.at : quickTime('1d'));
  }
  const list = readNotes(s.note);
  $('notes').replaceChildren(...list.map((n, i) => {
    const x = node('button', { type: 'button', textContent: '×' }); x.setAttribute('aria-label', 'Delete this note');
    x.onclick = () => {
      if (!x.dataset.sure) { x.dataset.sure = 1; x.textContent = 'Delete?'; setTimeout(() => { delete x.dataset.sure; x.textContent = '×'; }, 4000); return; }
      edit(() => { s.note = writeNotes(list.filter((_, j) => j !== i)); });
    };
    return node('li', {}, node('div', {}, node('p', { textContent: n.text }), node('small', { textContent: [n.who, n.when].filter(Boolean).join(' · ') })), x);
  }).reverse());
}
const QUICK = [['', 'On this date'], ['1h', 'In 1 hour'], ['1d', 'Tomorrow'], ['7d', 'In 1 week'], ['1m', 'In 1 month'], ['3m', 'In 3 months'], ['6m', 'In 6 months'], ['12m', 'In 1 year']];
function quickTime(q) {
  const n = new Date();
  if (q === '1h') return +n + 3600000;
  const d = /m$/.test(q) ? plusMonths(n, parseInt(q)) : new Date(n.getFullYear(), n.getMonth(), n.getDate() + parseInt(q));
  return +new Date(d.getFullYear(), d.getMonth(), d.getDate(), 9, 15);
}
function setWhen(t) {
  const d = new Date(t), two = n => String(n).padStart(2, '0');
  $('rDate').value = d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()); $('rTime').value = two(d.getHours()) + ':' + two(d.getMinutes());
}
function setUpMarks() {
  $('rAct').append(...Object.entries(ACTS).map(([k, t]) => new Option(t, k)));
  $('rIn').append(...QUICK.map(([k, t]) => new Option(t, k)));
  $('sGroup').onchange = e => { const v = e.target.value; if (v === '\n') { marks(); newGroup(cur); } else moveTo(cur, v); };
  $('fBtn').onclick = () => openMenu($('fBtn'), $('fMenu'));
  $('sEdit').onclick = () => editOne('target');
  for (const [id, k] of [['buy', 'buy'], ['target', 'target'], ['stop', 'stop'], ['time', 'time']]) { const box = $(id).parentNode; box.title = 'Press to change'; box.onclick = () => { if (cur?.preview) $('addThis').click(); else if (cur) editOne(k); }; }
  $('fAdd').onclick = () => { const r = flagLine({ name: '', colour: Object.keys(COLOURS).find(c => ![...$('fRows').children].some(x => x.colour === c)) || 'Green' }); $('fRows').append(r); r.querySelector('input[type=text]').focus(); };
  $('fForm').onsubmit = saveFlags; $('fCancel').onclick = () => $('flagDlg').close();
  $('gForm').onsubmit = saveGroups; $('gStop').onclick = () => $('grpDlg').close(); $('gAdd').onclick = () => { const names = Object.keys(TINTS), r = groupLine({ name: '', colour: names[$('gRows').children.length % names.length], flag: '' }); $('gRows').append(r); r.querySelector('input[type=text]').focus(); };
  $('oGroups').onclick = editGroups; $('oFlags').onclick = editFlags; $('oLook').onclick = pickLook; $('oFil').onclick = openFilters;
  $('rIn').onchange = e => { if (e.target.value) setWhen(quickTime(e.target.value)); };
  $('rDate').oninput = $('rTime').oninput = () => { $('rIn').value = ''; };
  $('rForm').onsubmit = e => {
    e.preventDefault();
    const at = +new Date($('rDate').value + 'T' + ($('rTime').value || '09:15')), s = cur;
    if (!(at > Date.now())) return $('rSay').textContent = 'Please choose a time that is still to come.';
    askNotify();
    $('rSay').textContent = window.Phone?.remind ? 'Saved. It pops up in the app, and as a notification when the app is closed.' : 'Saved. It pops up while the app is open, or as soon as you open it.';
    setTimeout(() => { $('rSay').textContent = ''; }, 8000);
    edit(() => { s.remind = remindText($('rAct').value, at); });
  };
  $('remB').onclick = () => { if (cur && !cur.preview) $('remDlg').showModal(); }; $('noteB').onclick = () => { if (cur && !cur.preview) { $('noteDlg').showModal(); $('nText').focus(); } };
  $('rDel').onclick = () => { const s = cur; edit(() => { s.remind = ''; }); };
  $('nForm').onsubmit = e => {
    e.preventDefault();
    const text = $('nText').value.trim().slice(0, 1000), s = cur;
    if (!text) return $('nText').focus();
    const list = [...readNotes(s.note), { when: stampOf(Date.now()), who: (ME?.name || '').replace(/:/g, ''), text }];
    if (writeNotes(list).length > 30000) return $('step').textContent = 'This stock has very many notes. Delete some old ones first.';
    $('nText').value = '';
    edit(() => { s.note = writeNotes(list); });
  };
  $('filShow').onclick = () => $('filDlg').close();
  $('back').onclick = goHome;
  $('popClose').onclick = () => $('pop').close();
  $('pop').addEventListener('close', () => { quiet = Date.now() + 3600000; }); // closed without an answer: again in an hour, or on the next opening
}

// ---- Pop-up: reminders that are due, and stocks whose own time is over
let quiet = 0;
const askNotify = () => { try { if (window.Phone) Phone.askNotify?.(); else if (window.Notification?.permission === 'default') Notification.requestPermission().catch(() => {}); } catch {} };
const overKey = s => [s.name, s.date, s.time].join('|'), nearKey = (s, l) => [s.name, /under|risk/.test(l) ? s.stop : s.target, l].join('|');
const keyOf = d => d.s.name + (d.r?.at || d.near || 'over');
function dueNow() {
  const now = Date.now(), seen = recall('over', []);
  return stocks.flatMap(s => {
    const r = readRemind(s.remind), t = timeLeft(s, new Date(now));
    return [...(r && r.at <= now ? [{ s, r }] : []), ...(t.over && !seen.includes(overKey(s)) ? [{ s, over: true }] : []), ...levels(s).filter(l => !seen.includes(nearKey(s, l))).map(near => ({ s, near }))];
  });
}
let told = new Set(), onPop = []; // what has been shown since the window opened, and what is on the pop-up now
function checkDue() {
  if (SET.popup === 'no' || !disk || writing || document.body.classList.contains('locked') || !stocks.length) return;
  const list = dueNow(), keys = list.map(keyOf), fresh = list.filter(d => !told.has(keyOf(d)));
  if (document.hidden) {
    if (fresh.length && !window.Phone && window.Notification?.permission === 'granted') try { const n = new Notification('StockSarthi', { body: fresh.map(title).join('\n') }); n.onclick = () => window.focus(); } catch {}
    if (fresh.length) { keys.forEach(k => told.add(k)); quiet = 0; }
    return;
  }
  if ($('pop').open) { // a price that moves a little out of the range again leaves the pop-up as it is
    if (fresh.length || onPop.some(d => !d.near && !keys.includes(keyOf(d)))) after();
    return;
  }
  const busy = document.querySelector('dialog[open]') || !$('pick').hidden || !$('hits').hidden || (/INPUT|TEXTAREA/.test(document.activeElement?.tagName) && document.activeElement.value);
  if (busy || !list.length || (!fresh.length && Date.now() < quiet)) return;
  popup(list);
}
const title = d => d.over ? 'Time over: ' + d.s.name : d.near ? LEVELS[d.near] + ': ' + d.s.name : ACTS[d.r.act] + ' ' + d.s.name;
const LATER = [['1h', '1 hour'], ['1d', 'Tomorrow'], ['7d', '1 week'], ['1m', '1 month']];
function popup(list) {
  onPop = list; list.forEach(d => told.add(keyOf(d)));
  $('popHi').replaceChildren(...(SET.mascot === 'no' ? [] : [greeter()]));
  $('popList').replaceChildren(...list.map(d => {
    const s = d.s, q = quotes.get(s.name), n = readNotes(s.note).at(-1), c = flagOf(s);
    const say = [d.over ? 'The time you gave this stock (' + s.time + ') has ended.' : d.near ? { there: 'The price has reached the target you wrote.', under: 'The price is at or below the stop loss you wrote. Stay calm and follow your plan.', near: 'The price is within ' + SET.near + '% of the target you wrote.', risk: 'The price is within ' + SET.near + '% of the stop loss you wrote. Stay calm and check your plan.' }[d.near] : 'Your reminder for ' + stampOf(d.r.at) + '.', q ? 'Today price ' + money(q.price, q.currency) + '.' : '', s.buy != null ? 'Buying price ' + money(s.buy) + '.' : '', s.target != null ? 'Target ' + money(s.target) + '.' : '', s.stop != null ? 'Stop loss ' + money(s.stop) + '.' : ''].filter(Boolean).join(' ');
    const b = (t, go, cls) => { const x = node('button', { type: 'button', className: 'btn' + (cls || ''), textContent: t }); x.onclick = go; return x; };
    const done = () => { if (!d.r) { keepHere('over', [...recall('over', []).filter(k => stocks.some(x => overKey(x) === k || Object.keys(LEVELS).some(l => nearKey(x, l) === k))), ...(d.over ? [overKey(s)] : ({ there: ['there', 'near'], under: ['under', 'risk'] }[d.near] || [d.near]).map(l => nearKey(s, l)))]); after(); } else edit(() => { find(s).remind = ''; }).then(after); };
    const later = node('select', {}, new Option('Later…', ''), ...LATER.map(([k, t]) => new Option(t, k))); later.setAttribute('aria-label', 'Remind me later');
    later.onchange = () => { const at = quickTime(later.value); edit(() => { find(s).remind = remindText(d.r?.act || 'watch', at); }).then(() => { if (d.r) after(); else done(); }); };
    const kind = d.over ? 'clock' : d.near ? MOODS[d.near] : { buy: 'cheer', sell: 'party', watch: 'clock' }[d.r.act], b_ = SET.bunny !== 'no';
    return node('article', { className: (d.over || /under|risk/.test(d.near) ? 'over' : d.near ? 'buy' : d.r.act) + (b_ ? ' has' : '') }, ...(b_ ? [bun(kind)] : []), node('h3', {}, ...(c ? [dot(c)] : []), title(d)), node('p', { textContent: say }), ...(n ? [node('p', { className: 'q', textContent: n.text })] : []),
      node('div', {}, b('Done', done, ' go'), b('See chart', () => { $('pop').close(); openStock(find(s)); }), later));
  }));
  if (!$('pop').open) $('pop').showModal();
}
const find = s => stocks.find(x => x.name === s.name && x.row === s.row) || stocks.find(x => x.name === s.name) || s;
function after() { const l = dueNow(); if (l.length) popup(l); else $('pop').close(); }

// The phone itself shows what comes due while the app is closed (needs the app of version 13 or newer)
function tellPhone() {
  tellWatch();
  if (!window.Phone?.remind) return;
  const now = Date.now(), list = SET.popup === 'no' ? [] : stocks.flatMap(s => {
    const r = readRemind(s.remind), t = timeLeft(s, new Date(now)), n = readNotes(s.note).at(-1)?.text || '';
    return [...(r && r.at > now ? [{ at: r.at, title: ACTS[r.act] + ' ' + s.name, text: n || 'Your reminder for ' + stampOf(r.at) }] : []), ...(t.end > now ? [{ at: t.end, title: 'Time over: ' + s.name, text: n || 'The time you gave this stock has ended.' }] : [])];
  }).sort((a, b) => a.at - b.at).slice(0, 60);
  const text = JSON.stringify(list);
  if (text !== tellPhone.last) { tellPhone.last = text; try { Phone.remind(text); } catch {} }
}

// ---- Back: every window has it, and so has the stock on screen
const WINDOWS = ['sheet', 'costDlg', 'mailDlg', 'ask', 'pop', 'newsDlg', 'sortDlg', 'remDlg', 'noteDlg', 'lotDlg', 'subDlg', 'delDlg', 'flagDlg', 'grpDlg', 'colDlg', 'filDlg', 'dlg', 'setDlg']; // the one on top first
const changed = new Set(); // windows with typing that is not saved
const clean = id => changed.delete(id), touched = id => changed.add(id);
function goBack(id) {
  const b = document.querySelector('[data-back=' + id + ']');
  if (changed.has(id) && !b.dataset.sure) { // the first press only warns
    b.dataset.sure = 1; b.textContent = 'Not saved. Leave?'; setTimeout(() => { delete b.dataset.sure; b.textContent = '‹ Back'; }, 4000); return;
  }
  delete b.dataset.sure; b.textContent = '‹ Back'; clean(id); $(id).close();
}
const small = { get matches() { return document.documentElement.classList.contains('narrow'); } }, trail = []; // stocks opened before this one
function openStock(s) {
  repFrom = null; $('repBack').hidden = true;
  if (cur && cur !== s && cur.name !== s.name) { trail.push(cur.preview ? cur : cur.name); if (trail.length > 50) trail.shift(); }
  document.body.classList.add('one'); show(s); showBack(); scrollTo(0, 0);
}
function goHome() { // on the phone to the list, on the laptop to the stock seen before
  if (small.matches) { document.body.classList.remove('one'); scrollTo(0, 0); return; }
  while (trail.length) { const x = trail.pop(), s = typeof x === 'string' ? stocks.find(o => o.name === x) : x; if (s) { show(s); break; } }
  showBack();
}
function showBack() { $('back').textContent = '‹ Back'; $('back').hidden = !small.matches && !trail.length; }
function setUpBack() {
  document.querySelectorAll('[data-back]').forEach(b => { b.onclick = () => goBack(b.dataset.back); });
  for (const id of ['dlg', 'flagDlg', 'grpDlg', 'lotDlg', 'subDlg']) $(id).addEventListener('input', () => touched(id));
  showBack();
}

// ---- The top of the page is one small line. Its rest opens under the mouse, or when the name is pressed, and closes by itself.
let topTimer = 0, pinned = false;
function openTop(on) { clearTimeout(topTimer); if (!on) pinned = false; $('top').classList.toggle('open', on); $('mini').setAttribute('aria-expanded', on || SET.top === 'full'); }
function setUpTop() {
  showGreeter();
  const top = $('top'), mouse = matchMedia('(hover:hover) and (pointer:fine)');
  // only the name with the total and the clock open it, so that nothing drops down on the way to a button
  for (const x of [$('mini'), $('hms').parentNode]) x.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse' && mouse.matches && SET.top === 'hover' && !closeMenusOpen()) { clearTimeout(topTimer); topTimer = setTimeout(() => openTop(true), 120); } });
  top.addEventListener('pointerleave', e => { clearTimeout(topTimer); if (e.pointerType === 'mouse' && !pinned) topTimer = setTimeout(() => openTop(false), 350); });
  $('panel').addEventListener('pointerenter', () => clearTimeout(topTimer));
  $('mini').onclick = () => { if (SET.top === 'full') return change('top', 'hover'); const on = !top.classList.contains('open') || !pinned; openTop(on); pinned = on; };
  addEventListener('pointerdown', e => { if (!top.contains(e.target)) openTop(false); });
}
const closeMenusOpen = () => !!document.querySelector('#top .menu:not([hidden])');

// ---- The bunny: dances when a stock is up, is sad when it is down, and says a few calm words.
// It never promises that a price will come back: nobody can know that. The user can write own words in Settings.
const MOODS = { there: 'party', near: 'cheer', under: 'stop', risk: 'stop' };
function moodOf(s) { const l = levels(s)[0], c = changeOf(s); return l ? MOODS[l] : c > .005 ? 'dance' : c < -.005 ? 'sad' : ''; }
function putBun(spot, mood, title) { // drawn again only when the mood changes, so that the dance goes on
  if ((spot.dataset.m || '') === mood) return;
  spot.dataset.m = mood; spot.replaceChildren(...(mood ? [bun(mood, title)] : []));
}
const pc = v => Math.abs(v).toFixed(Math.abs(v) < 10 ? 2 : 1) + '%';
function wordsFor(s) {
  const l = levels(s), c = changeOf(s), p = quote(s).price, away = s.stop > 0 && p > s.stop ? (p - s.stop) / p * 100 : null;
  if (l.includes('under')) return ['The price is below your stop loss of ' + money(s.stop) + '. Stay calm and follow the plan you made.', 'Take a slow breath first, then decide.'];
  if (l.includes('risk')) return ['Close to your stop loss of ' + money(s.stop) + '. Stay calm and check your plan.', 'Take a slow breath first, then decide.'];
  if (l.includes('there')) return ['Target reached! Well done. Time to look at your plan.', 'You waited for this one!'];
  if (l.includes('near')) return ['Almost there: ' + pc((s.target - p) / p * 100) + ' to your target of ' + money(s.target) + '.', 'So close! Get ready.'];
  if (c > .005) return SET.sayUp ? [SET.sayUp] : ['Up ' + pc(c) + ' today. Happy dance!', 'A green day. Enjoy it!', ...(gainOf(s) > 0 ? ['Your profit is ' + pc(gainOf(s)) + ' now. Nice!'] : [])];
  if (c < -.005) return SET.sayDown ? [SET.sayDown] : ['Down ' + pc(c) + ' today. Stay calm, ups and downs are normal.', 'Take a slow breath. One red day is only one day.', away != null ? 'Your stop loss is still ' + pc(away) + ' away. Your plan is holding.' : 'Look at your plan before you decide anything.', 'You are doing fine. No need to hurry.'];
  return c == null ? [] : ['No change today. A quiet day.'];
}
let wordTurn = 0;
function showMood() {
  const s = cur, on = SET.bunny !== 'no' && !!s && !!data, m = on ? moodOf(s) || 'sleep' : '', words = on ? wordsFor(s) : [];
  $('mood').hidden = !on || !words.length;
  if (words.length) { $('mood').className = m; putBun($('moodBun'), m); const w = words[wordTurn % words.length]; if ($('moodSay').textContent !== w) $('moodSay').textContent = w; }
  const p = data?.price, g = s && data ? gainOf(s) : null, l = s && data ? levels(s) : [];
  { const x = s ? holding(s).gain : null; $('buyAw').textContent = g == null ? '' : (g < 0 ? 'Loss ' : 'Profit ') + (x != null && !hidden ? rs(Math.abs(x)) + ' (' + pc(g) + ')' : pc(g)); } putBun($('buyBun'), on && g != null ? (g < 0 ? 'sad' : 'dance') : '');
  const t = p && s?.target > 0 ? (s.target - p) / p * 100 : null;
  $('targetAw').textContent = t == null ? '' : l.includes('there') ? 'Reached' : pc(t) + (t < 0 ? ' below today price' : ' to go'); putBun($('targetBun'), on && t != null ? (l.includes('there') ? 'party' : l.includes('near') ? 'cheer' : 'run') : '');
  const d = p && s?.stop > 0 ? (p - s.stop) / p * 100 : null;
  $('stopAw').textContent = d == null ? '' : d <= 0 ? 'Price is below it' : pc(d) + ' away'; putBun($('stopBun'), on && d != null ? (l.some(x => /under|risk/.test(x)) ? 'stop' : 'sleep') : '');
  putBun($('timeBun'), on && timeLeft(s, new Date()).left ? 'clock' : ''); putBun($('liveBun'), on && $('live').textContent === 'Market closed' ? 'sleep' : '');
}
setInterval(() => { if (!document.hidden && !document.querySelector('dialog[open]')) { wordTurn++; if (cur && data) showMood(); } }, 7000);

// Targets and stop losses for the time when the app is closed: the phone looks every 15 minutes, the laptop program every minute until
// the market closes. Only what is not reached yet is watched. (Needs the app of version 16.)
let watchTold = '';
function tellWatch() {
  const can = window.Phone ? !!Phone.watch : typeof APP !== 'undefined' && APP >= 16; if (!can || !disk) return;
  const list = SET.popup === 'no' || SET.watch === 'no' ? [] : stocks.flatMap(s => {
    const p = quote(s).price, sym = symbolOf(s); if (!(p > 0) || !sym || quote(s).currency !== 'INR') return [];
    const t = s.target > 0 && s.target !== p && !(s.buy != null && s.target >= s.buy && p >= s.target) ? s.target : 0, stop = s.stop > 0 && p > s.stop ? s.stop : 0;
    return t || stop ? [{ n: s.name, s: sym, t, up: s.target >= p, l: stop }] : [];
  }).slice(0, 200);
  const text = JSON.stringify(list); if (text === watchTold) return; watchTold = text;
  try { if (window.Phone) Phone.watch(text); else fetch('api/watch', { method: 'POST', body: text }).catch(() => { watchTold = ''; }); } catch {}
}
