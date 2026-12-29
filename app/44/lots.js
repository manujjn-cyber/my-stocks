// The same stock bought several times, and deleting stocks.
// Purchases are lines in the column 'Purchases' of the Excel file, such as '28 Dec 2023: 100 at 473.25'. The columns Quantity, Buying price
// and Buying date hold what they come to: all shares, the average price and the first date. So every other part of the app counts with those.

const LOT = /^\s*(?:(\d{1,2} [A-Za-z]{3,4} \d{4})|no date): ([\d.]+) at ([\d.]+)\s*$/i;
const lotDay = d => d ? new Date(d + 'T00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).replace('Sept', 'Sep') : 'no date';
const readLots = t => String(t || '').split(/\r?\n/).map(l => l.match(LOT)).filter(Boolean).map(m => ({ date: m[1] ? isoDate(m[1]) : '', qty: +m[2], price: +m[3] })).filter(l => l.qty > 0 && l.price >= 0);
const writeLots = l => l.length > 1 ? l.map(x => lotDay(x.date) + ': ' + x.qty + ' at ' + x.price).join('\n') : '';
const round_ = (v, n) => Math.round(v * 10 ** n) / 10 ** n;
// What several purchases come to
function lotTotal(l) {
  const qty = round_(l.reduce((a, x) => a + x.qty, 0), 6), paid = l.reduce((a, x) => a + x.qty * x.price, 0);
  return { qty, paid, buy: qty ? round_(paid / qty, 4) : null, date: l.map(x => x.date).filter(Boolean).sort()[0] || '' };
}
// The lines count only while they fit the quantity and price of the stock: a change made there by hand is newer
function goodLots(s) {
  const l = readLots(s.lots); if (l.length < 2) return null;
  const t = lotTotal(l); return Math.abs(t.qty - s.qty) < 1e-6 && Math.abs(t.buy - s.buy) <= Math.max(.011, t.buy * .0005) ? l : null;
}
const lotsOf = s => goodLots(s) || (s.qty > 0 || s.buy > 0 ? [{ date: s.date || '', qty: s.qty > 0 ? s.qty : 0, price: s.buy > 0 ? s.buy : 0 }] : []);
function setLots(s, l) {
  l = [...l].sort((a, b) => (a.date || '9') < (b.date || '9') ? -1 : 1);
  const t = lotTotal(l); s.lots = writeLots(l); s.qty = t.qty || null; s.buy = t.buy || null; s.date = t.date || (l.length ? s.date : '');
}
// The same stock written again: another purchase of it, and not a second line in the list. A file brings the present state of a stock, so
// there only its own repeated lines are joined.
function sameAgain(rows) {
  const by = new Map(), joined = [], key = o => same(bare(o.name)), real = o => o.qty > 0 && o.buy > 0;
  if (!was && !fromFile) for (const s of stocks) if (!isSampleRow(s) && !by.has(key(s))) by.set(key(s), { ...copy(s), row: undefined, old: s });
  for (const o of [...rows]) {
    const k = key(o), a = by.get(k);
    if (!a) { by.set(k, o); continue; }
    if (!real(o) || !real(a)) { if (a.old) by.set(k, o); continue; }
    const m = { ...a }; setLots(m, [...lotsOf(a), ...lotsOf(o)]);
    const to = a.old ? o : a; // the line that is written
    Object.assign(to, { qty: m.qty, buy: m.buy, date: m.date, lots: m.lots }); for (const x of ['target', 'stop', 'time']) if (to[x] == null || to[x] === '') to[x] = (to === o ? a : o)[x] ?? to[x];
    if (to === a) rows.splice(rows.indexOf(o), 1); else { to.name = a.old.name; by.set(k, to); }
    if (!joined.includes(to.name)) joined.push(to.name);
  }
  return joined;
}

// ---- The window with the purchases of one stock
let lotOf = null;
function lotLine(l) {
  const box = (k, p, v) => { const i = node('input', { ...p, value: v ?? '', autocomplete: 'off' }); i.dataset.k = k; return i; }, x = node('button', { type: 'button', textContent: '×' }), out = node('output', {});
  const r = node('div', { className: 'lr' }, Object.assign(box('date', { type: 'date' }, l.date), { ariaLabel: 'Buying date' }), Object.assign(box('qty', { inputMode: 'decimal' }, l.qty || ''), { ariaLabel: 'Quantity' }), Object.assign(box('price', { inputMode: 'decimal' }, l.price || ''), { ariaLabel: 'Price' }), out, x);
  x.setAttribute('aria-label', 'Remove this purchase'); x.onclick = () => { r.remove(); touched('lotDlg'); lotCount(); }; r.oninput = lotCount; return r;
}
const lotRead = () => [...$('lotRows').children].map(r => { const v = k => r.querySelector('[data-k=' + k + ']').value.trim(); return { r, date: v('date'), qty: toNum(v('qty')), price: toNum(v('price')) }; });
function lotCount() {
  const p = lotOf && quote(lotOf).price > 0 ? quote(lotOf).price : null, all = lotRead(), l = all.filter(x => x.qty > 0 && x.price > 0);
  for (const x of all) {
    const g = p && x.qty > 0 && x.price > 0 ? x.qty * (p - x.price) : null, h = x.date ? heldFor({ date: x.date, note: '' }) : null;
    x.r.querySelector('output').replaceChildren(node('span', { className: side(g), textContent: g == null ? '–' : veil(signed(g)) }), node('small', { textContent: [g == null ? '' : perc((p - x.price) / x.price * 100), h ? h.short : ''].filter(Boolean).join(' · ') }));
  }
  const t = lotTotal(l), g = p && t.qty ? t.qty * p - t.paid : null, cell = (n, v, c) => node('span', {}, n, node('b', { textContent: v, className: c || '' }));
  $('lotSum').replaceChildren(cell('All shares', t.qty ? t.qty.toLocaleString('en-IN') : '–'), cell('Average price', t.qty ? money(round_(t.buy, 2)) : '–'), cell('Invested', t.qty ? veil(rs(t.paid, 0)) : '–'), cell('Total returns', g == null ? '–' : veil(signed(round_(g, 0)).replace(/\.00$/, '')) , side(g)));
}
function openLots(s, more) {
  lotOf = s; const l = lotsOf(s); $('lotT').textContent = 'Purchases: ' + s.name; $('lotErr').textContent = '';
  $('lotRows').replaceChildren(...l.map(lotLine), ...(more || !l.length ? [lotLine({ date: today() })] : [])); clean('lotDlg'); lotCount(); $('lotDlg').showModal();
  if (more) $('lotRows').lastElementChild.querySelector('[data-k=qty]').focus();
}
function saveLots() {
  const all = lotRead().filter(x => x.date || x.qty != null || x.price != null).filter(x => x.qty != null || x.price != null), bad = all.find(x => !(x.qty > 0) || !(x.price > 0)), s = find(lotOf);
  if (bad) { bad.r.querySelector(bad.qty > 0 ? '[data-k=price]' : '[data-k=qty]').focus(); return $('lotErr').textContent = 'Please write both the quantity and the price of each purchase, or remove the line with ×.'; }
  clean('lotDlg'); $('lotDlg').close();
  edit(() => setLots(s, all.map(({ date, qty, price }) => ({ date, qty, price })))); figures(); if (data) draw(); totals();
}

// ---- Shares taken away: a part is sold, the rest stays. Lines in the column 'Sold', such as '28 Dec 2026: 10 at 500, bought at 473.25'
const SALE = /^\s*(?:(\d{1,2} [A-Za-z]{3,4} \d{4})|no date): ([\d.]+)(?: at ([\d.]+))?(?:, bought at ([\d.]+))?\s*$/i;
const readSales = t => String(t || '').split(/\r?\n/).map(l => l.match(SALE)).filter(Boolean).map(m => ({ date: m[1] ? isoDate(m[1]) : '', qty: +m[2], price: +m[3] || null, cost: +m[4] || null })).filter(x => x.qty > 0);
const writeSales = l => l.map(x => lotDay(x.date) + ': ' + x.qty + (x.price > 0 ? ' at ' + x.price : '') + (x.cost > 0 ? ', bought at ' + x.cost : '')).join('\n');
const saleGain = x => x.price > 0 && x.cost > 0 ? x.qty * (x.price - x.cost) : null;
const allSales = list => { const l = list.flatMap(s => readSales(s.sold)), g = l.map(saleGain).filter(v => v != null); return { n: l.length, counted: g.length, gain: g.reduce((a, v) => a + v, 0) }; };
// The shares bought first go first, as brokers and the tax office count
function takeAway(s, qty) {
  let need = qty, paid = 0, known = true; const left = [];
  for (const l of [...lotsOf(s)].sort((a, b) => (a.date || '9') < (b.date || '9') ? -1 : 1)) {
    const n = Math.min(l.qty, need), rest = round_(l.qty - n, 6); need = round_(need - n, 6);
    if (n > 0) { paid += n * l.price; if (!(l.price > 0)) known = false; } if (rest > 0) left.push({ ...l, qty: rest });
  }
  return { left, cost: known && qty > 0 ? round_(paid / qty, 4) : null };
}
let subOf = null;
const shares_ = n => n.toLocaleString('en-IN') + (n === 1 ? ' share' : ' shares');
const subRead = () => ({ qty: toNum($('subQ').value), price: toNum($('subR').value), date: $('subD').value });
function subCount() {
  const s = subOf, x = subRead(), ok = x.qty > 0 && x.qty <= s.qty + 1e-9, t = ok ? takeAway(s, x.qty) : null, left = t ? lotTotal(t.left) : null, g = t ? saleGain({ ...x, cost: t.cost }) : null;
  const cell = (n, v, c) => node('span', {}, n, node('b', { textContent: v, className: c || '' }));
  $('subSum').replaceChildren(cell('Shares now', s.qty.toLocaleString('en-IN')), cell('Taken away', ok ? '− ' + x.qty.toLocaleString('en-IN') : '–'), cell('Shares left', left ? left.qty.toLocaleString('en-IN') : '–'), cell('Profit or loss', g == null ? '–' : veil(signed(round_(g, 2))), side(g)));
  $('subErr').textContent = x.qty > s.qty ? 'You have only ' + shares_(s.qty) + ' of this stock.' : '';
  $('subGo').textContent = ok ? left.qty ? 'Save, ' + left.qty.toLocaleString('en-IN') + ' stay' : 'Save, all are sold' : 'Save';
}
function subList() {
  const l = readSales(subOf.sold), t = allSales([subOf]); $('subOld').hidden = !l.length;
  $('subRows').replaceChildren(...l.map((x, i) => {
    const g = saleGain(x), b = node('button', { type: 'button', textContent: '×', title: 'Remove this line. The number of shares stays as it is.' }); b.setAttribute('aria-label', 'Remove this line');
    b.onclick = () => { const s = find(subOf); edit(() => { s.sold = writeSales(readSales(s.sold).filter((_, j) => j !== i)); }); subOf = s; subList(); if (data) draw(); };
    return node('div', { className: 'sl_' }, node('span', { textContent: x.date ? lotDay(x.date) : 'No date' }), node('span', { textContent: shares_(x.qty) + (x.price ? ' at ' + money(x.price) : '') }), node('b', { className: side(g), textContent: g == null ? '–' : veil(signed(round_(g, 2))) }), b);
  }));
  $('subAll').textContent = t.counted ? 'Profit or loss on sold shares: ' + veil(signed(round_(t.gain, 2))) : '';
}
function openSub(s) {
  subOf = s; const has = s.qty > 0, q = quote(s); $('subT').textContent = 'Sold shares: ' + s.name; $('subNew').hidden = !has;
  $('subQ').value = ''; $('subD').value = today(); $('subR').value = q.price > 0 ? round_(q.price, 2) : ''; $('subErr').textContent = '';
  if (has) {
    const fast = [['10', 10], ['25%', Math.floor(s.qty / 4)], ['Half', Math.floor(s.qty / 2)], ['All ' + s.qty.toLocaleString('en-IN'), s.qty]].filter(([, n], i) => n > 0 && (i === 3 || n < s.qty));
    $('subFast').replaceChildren(...fast.map(([t, n]) => { const b = node('button', { type: 'button', className: 'btn', textContent: t }); b.onclick = () => { $('subQ').value = n; touched('subDlg'); subCount(); }; return b; })); subCount();
  }
  subList(); clean('subDlg'); $('subDlg').showModal(); if (has) $('subQ').focus();
}
function saveSub() {
  const x = subRead(), s = find(subOf);
  if (!(x.qty > 0)) { $('subQ').focus(); return $('subErr').textContent = 'Please write how many shares to take away.'; }
  if (x.qty > s.qty + 1e-9) { $('subQ').focus(); return $('subErr').textContent = 'You have only ' + shares_(s.qty) + ' of this stock.'; }
  const before = { qty: s.qty, buy: s.buy, date: s.date, lots: s.lots || '', sold: s.sold || '' }, t = takeAway(s, x.qty), again = () => { figures(); if (data) draw(); totals(); };
  clean('subDlg'); $('subDlg').close();
  edit(() => { setLots(s, t.left); s.sold = writeSales([...readSales(s.sold), { ...x, cost: t.cost }]); }); again();
  const undo = node('button', { type: 'button', className: 'btn', textContent: 'Undo' }), name = s.name;
  undo.onclick = () => { const n = stocks.find(y => y.name === name); $('step').textContent = ''; if (n) { edit(() => Object.assign(n, before)); again(); } };
  $('step').replaceChildren(node('span', { textContent: s.name + ': ' + shares_(x.qty) + ' taken away, ' + (s.qty > 0 ? shares_(s.qty) + (s.qty === 1 ? ' stays. ' : ' stay. ') : 'none left. It stays in the list to watch. ') }), undo);
  setTimeout(() => { if (undo.isConnected) $('step').textContent = ''; }, 20000);
}

// ---- Deleting: one stock from its page, or several from the list; it can be undone
let delPick = new Set(), delOne = null;
function openDelete(s) {
  delOne = s || null; delPick = new Set(s ? [s] : []); $('delErr').textContent = ''; $('delQ').value = ''; $('delQ').hidden = $('delRows').hidden = !!s;
  $('delT').textContent = s ? 'Delete ' + s.name + '?' : 'Delete stocks'; $('delNo').textContent = s ? 'Keep it' : 'Cancel';
  $('delP').textContent = s ? 'It goes out of this app with its prices, notes and reminder. Your shares at your broker are not touched.' : 'Choose the stocks that should go out of this app. Your shares at your broker are not touched.';
  const some = s && s.qty > 0; $('delSome').hidden = !some; if (some) $('delP').textContent = 'You have ' + shares_(s.qty) + '. Take away only some of them, or delete the whole stock with its prices, notes and reminder. Your shares at your broker are not touched.';
  if (!s) $('delRows').replaceChildren(...stocks.map(x => { const c = node('input', { type: 'checkbox' }), r = node('label', { className: 'dl_' }, c, node('b', { textContent: x.name }), node('span', { textContent: x.qty > 0 ? unitsOf(x)(x.qty) + (x.buy > 0 ? ' · ' + veil(rs(x.qty * x.buy, 0)) : '') : 'only watched' })); r.dataset.n = same(x.name); c.onchange = () => { c.checked ? delPick.add(x) : delPick.delete(x); delWords(); }; return r; }));
  delWords(); $('delDlg').showModal();
}
function delWords() { const n = delPick.size; delete $('delGo').dataset.sure; $('delGo').disabled = !n; $('delGo').textContent = delOne ? 'Delete the whole stock' : n ? 'Delete ' + n + (n === 1 ? ' stock' : ' stocks') : 'Delete'; }
async function removeStocks(list, words) {
  if (writing) await writing; if (syncing) await syncing.catch(() => {});
  const names = new Set(list.map(s => s.name + '|' + s.row)), gone = stocks.filter(s => names.has(s.name + '|' + s.row)), keep = stocks.filter(s => !gone.includes(s));
  if (!gone.length) return;
  const order = [...rowOf.keys()], here = cur && gone.some(s => s.name === cur.name), at = order.indexOf(cur?.name), next = here ? order.slice(at + 1).concat(order.slice(0, Math.max(at, 0)).reverse()).find(n => keep.some(s => s.name === n)) : cur?.name;
  await saveStocks(copy(keep), copy(stocks), copy(book));
  try { next ? localStorage.last = next : delete localStorage.last; } catch {}
  stocks = []; if (here) cur = null; await loadExcel(); if (here && small.matches) goHome(); autoSync();
  const line_ = node('span', { textContent: (gone.length === 1 ? gone[0].name + ' is' : gone.length + ' stocks are') + ' ' + (words || 'deleted') + '. ' }), undo = node('button', { type: 'button', className: 'btn', textContent: 'Undo' });
  undo.onclick = async () => {
    undo.disabled = true; if (writing) await writing; if (syncing) await syncing.catch(() => {});
    await saveStocks([...copy(stocks), ...gone.map(s => ({ ...copy(s), row: undefined }))], copy(stocks), copy(book)); try { localStorage.last = gone[0].name; } catch {}
    stocks = []; cur = null; await loadExcel(); autoSync(); undo.parentNode?.replaceChildren(); if (sug?.s) sug.s = listed(sug.s.name) || sug.s; if (sug) drawSug();
  };
  const spot = sug ? $('sugSay') : $('step'); spot.replaceChildren(line_, undo); setTimeout(() => { if (undo.isConnected && !undo.disabled) spot.textContent = ''; }, 20000);
}
function setUpLots() {
  $('lotB').onclick = e => { e.stopPropagation(); if (cur && !cur.preview) openLots(cur, lotsOf(cur).length < 2); };
  $('lotAdd').onclick = () => { const r = lotLine({ date: today() }); $('lotRows').append(r); r.querySelector('[data-k=qty]').focus(); lotCount(); }; $('lotSave').onclick = saveLots;
  $('selB').onclick = e => { e.stopPropagation(); if (cur && !cur.preview) openSub(cur); }; $('subQ').oninput = $('subR').oninput = subCount; $('subF').onsubmit = e => { e.preventDefault(); saveSub(); };
  $('delSome').onclick = () => { const s = delOne; $('delDlg').close(); openSub(s); };
  $('sDel').onclick = () => { if (cur && !cur.preview) openDelete(cur); }; $('delMany').onclick = () => openDelete(); $('delNo').onclick = () => $('delDlg').close();
  $('delQ').oninput = () => { const q = same($('delQ').value); for (const r of $('delRows').children) r.hidden = !r.dataset.n.includes(q); };
  $('delGo').onclick = async () => {
    const b = $('delGo');
    if (!delOne && delPick.size > 1 && !b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Yes, delete these ' + delPick.size; return; }
    b.disabled = true; try { const l = [...delPick]; await removeStocks(l); $('delDlg').close(); } catch (x) { $('delErr').textContent = x.message || 'Could not delete.'; b.disabled = false; }
  };
}
