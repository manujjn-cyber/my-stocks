// Portfolio Report: a page of its own with everything about the user's stocks in totals and graphs. Every line and every part of a graph
// opens the stocks behind it, and every stock opens its own page. It only reads; nothing is changed here.

const PIE = ['#3f86d9', '#ef7d45', '#1fae94', '#eaa315', '#e77fa9', '#7a5fd0'], REST = '#c9bfb1'; // told apart also by colour-blind eyes; the rest is grey
let rep = null, repSort = ['now', -1], repBars = 'gain', repAll = false, repDrawn = 0, repPlace = { '': 0 };
const short_ = v => { const a = Math.abs(v), s = v < 0 ? '−₹' : '₹'; return a >= 1e7 ? s + (a / 1e7).toFixed(2) + ' Cr' : a >= 1e5 ? s + (a / 1e5).toFixed(2) + ' L' : s + Math.round(a).toLocaleString('en-IN'); };
const yearsHeld = s => { const t = boughtAt(s); return t ? +plusMonths(new Date(t), 12) <= Date.now() ? 1 : 0 : null; };
const cnt = n => n + (n === 1 ? ' stock' : ' stocks');

// The sums of any list of stocks
function sumOf(list) {
  const o = { n: list.length, held: 0, now: 0, paid: 0, gain: 0, day: 0, before: 0, tv: 0, tn: 0, tg: 0, sv: 0, sn: 0, sg: 0, noPrice: 0 };
  for (const s of list) {
    const h = holding(s), q = s.qty > 0 ? s.qty : 0;
    if (q) o.held++;
    if (q && h.now == null) o.noPrice++;
    o.now += h.now || 0; o.day += h.day || 0; o.before += h.before || 0;
    if (h.now != null && h.paid != null) { o.paid += h.paid; o.gain += h.gain; }
    if (q && s.target > 0) { o.tn++; o.tv += q * s.target; if (s.buy > 0) o.tg += q * (s.target - s.buy); }
    if (q && s.stop > 0) { o.sn++; o.sv += q * s.stop; if (s.buy > 0) o.sg += q * (s.stop - s.buy); }
  }
  return o;
}

// Every purchase as a stock of its own, for the time held
const perLot = () => stocks.flatMap(s => { const l = goodLots(s); return l ? l.map(x => ({ ...s, qty: x.qty, buy: x.price, date: x.date, lots: '' })) : [s]; });
const names_ = l => new Set(l.map(s => s.name)).size;
// The parts of the report: each with its lines, and each line with its stocks
function repParts() {
  const line = (key, name, list, more) => ({ key, name, list, ...more }), pick = f => stocks.filter(f), out = [];
  const rows = stocks.map(s => [s, holding(s).now || 0]).sort((a, b) => b[1] - a[1]).filter(x => x[1] > 0);
  const top = rows.length > 7 ? rows.slice(0, 6) : rows.slice(0, 6), rest = rows.slice(top.length);
  out.push({ id: 'money', title: 'Where your money is', graph: true, lines: [...top.map(([s], i) => line('stock:' + s.name, s.name, [s], { colour: PIE[i], stock: s })), ...(rest.length ? [line('rest:', rest.length + ' others', rest.map(x => x[0]), { colour: REST })] : [])] });
  out.push({ id: 'flag', title: 'By flag', graph: true, lines: [...flags.map(f => line('flag:' + same(f.name), f.name, pick(s => flagOf(s) === f), { colour: solid(f.colour), flag: f })), line('flag:', 'No flag', pick(s => !flagOf(s)), { colour: REST })] });
  if (stocks.some(isFund)) out.push({ id: 'group kind', title: 'Stocks and mutual funds', graph: true, lines: [line('kind:s', 'Stocks', pick(s => !isFund(s)), { colour: PIE[0] }), line('kind:f', 'Mutual funds', pick(isFund), { colour: PIE[2] })] });
  const g = groupList(); if (g.length > 1) out.push({ id: 'group', title: 'By group', graph: true, lines: g.filter(x => x.name || x.list.length).map((x, i) => line('group:' + same(x.name), x.name || 'No group', x.list, { colour: x.name ? PIE[i % PIE.length] : REST })) });
  out.push({ id: 'held', title: 'Time held', graph: true, lines: [line('held:1', 'Over 1 year', perLot().filter(s => yearsHeld(s) === 1), { colour: PIE[2] }), line('held:0', 'Under 1 year', perLot().filter(s => yearsHeld(s) === 0), { colour: PIE[3] }), line('held:', 'No buying date', perLot().filter(s => yearsHeld(s) == null), { colour: REST })].filter(l => l.key !== 'held:' || l.list.length) });
  const own = f => pick(s => s.qty > 0 && f(s));
  out.push({ id: 'gain', title: 'Profit and loss', lines: [line('gain:up', 'In profit', own(s => holding(s).gain > 0), { colour: '#35b07c' }), line('gain:down', 'In loss', own(s => holding(s).gain < 0), { colour: '#ee7f73' }), line('day:up', 'Up today', own(s => holding(s).day > 0), { colour: '#35b07c' }), line('day:down', 'Down today', own(s => holding(s).day < 0), { colour: '#ee7f73' })] });
  out.push({ id: 'level', title: 'Target and stop loss', lines: [line('t:has', 'With a target', pick(s => s.target > 0), { bun: 'run' }), line('t:near', 'Near target', pick(s => levels(s).includes('near')), { bun: 'cheer' }), line('t:there', 'Target reached', pick(s => levels(s).includes('there')), { bun: 'party' }), line('t:none', 'Without a target', pick(s => !(s.target > 0))),
    line('s:has', 'With a stop loss', pick(s => s.stop > 0), { bun: 'sleep' }), line('s:near', 'Near stop loss', pick(s => levels(s).includes('risk')), { bun: 'stop' }), line('s:under', 'Below stop loss', pick(s => levels(s).includes('under')), { bun: 'stop' }), line('s:none', 'Without a stop loss', pick(s => !(s.stop > 0)))] });
  return out;
}
const repLine = key => key === 'all:' ? { key, name: 'All stocks', list: stocks } : key === 'watch:' ? { key, name: 'Only watching', list: stocks.filter(s => !(s.qty > 0)) } : key === 'own:' ? { key, name: 'Stocks you hold', list: stocks.filter(s => s.qty > 0) } : repParts().flatMap(p => p.lines).find(l => l.key === key);

// ---- Pieces
const amt = (v, n = 0) => veil(rs(v, n)), amtS = v => veil((v > 0 ? '+' : '') + rs(v, 0)), part = (v, of) => of ? ' (' + (v < 0 ? '−' : v > 0 ? '+' : '') + perc(v / of * 100) + ')' : '';
function opens(e, key) { e.dataset.open = key; return e; }
function mark(l) { return l.flag ? dot(l.flag) : l.bun && SET.bunny !== 'no' ? bun(l.bun) : node('i', { className: 'sw_', style: 'background:' + (l.colour || REST) }); }
function tile(name, value, more, c, key) {
  const e = node(key ? 'button' : 'div', { className: 'rt' }, node('span', { textContent: name }), node('b', { textContent: value, className: c || '' }), ...(more ? [node('small', { textContent: more })] : []));
  if (key) { e.type = 'button'; opens(e, key); } return e;
}
// A circle graph; the parts go by today's value, or by the number of stocks where nothing is held
function circle(lines, name) {
  const val = lines.map(l => sumOf(l.list).now), byN = !val.some(v => v > 0), v = byN ? lines.map(l => l.list.length) : val, all = v.reduce((a, b) => a + b, 0), R = 66, W = 24, C = 2 * Math.PI * R;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), N = (n, a, t) => { const e = document.createElementNS('http://www.w3.org/2000/svg', n); for (const k in a) e.setAttribute(k, a[k]); if (t != null) e.textContent = t; return e; };
  svg.setAttribute('viewBox', '0 0 168 168'); svg.setAttribute('class', 'pie_'); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', name + ': ' + lines.map((l, i) => l.name + ' ' + Math.round(v[i] / (all || 1) * 100) + '%').join(', '));
  if (!all) svg.append(N('circle', { cx: 84, cy: 84, r: R, fill: 'none', stroke: '#f4ebdf', 'stroke-width': W }));
  let at = 0; const many = v.filter(x => x > 0).length > 1, gap = many ? 2.5 : 0;
  lines.forEach((l, i) => {
    if (!v[i]) return;
    const len = v[i] / all * C, a = N('circle', { cx: 84, cy: 84, r: R, fill: 'none', stroke: l.colour, 'stroke-width': W, 'stroke-dasharray': Math.max(len - gap, 1) + ' ' + C, 'stroke-dashoffset': -at, transform: 'rotate(-90 84 84)' });
    a.dataset.open = l.key; a.dataset.tip = l.name + '\n' + (byN ? cnt(v[i]) : veil(rs(v[i], 0))) + '  ·  ' + (v[i] / all * 100).toFixed(1) + '%\n' + (l.stock ? 'Press to open' : cnt(l.list.length) + ', press to see them'); svg.append(a); at += len;
  });
  svg.append(N('text', { x: 84, y: 82, 'text-anchor': 'middle', class: 'pv' }, byN ? all : hidden ? '₹ ••••' : short_(all)), N('text', { x: 84, y: 101, 'text-anchor': 'middle', class: 'pn' }, byN ? 'stocks' : 'today'));
  return svg;
}
// The lines of a part, like the lines of a day book: number of stocks, invested, today's value, returns
function book_(p) {
  const all = p.lines.reduce((a, l) => a + sumOf(l.list).now, 0);
  const head = node('div', { className: 'rl head' }, node('span', {}), node('span', { textContent: p.id === 'money' ? 'Shares' : 'Stocks' }), node('span', { className: 'w_', textContent: 'Invested' }), node('span', { textContent: 'Value today' }), node('span', { textContent: 'Returns' }));
  return node('div', { className: 'book' }, head, ...p.lines.map(l => {
    const o = sumOf(l.list), e = opens(node('button', { type: 'button', className: 'rl' + (l.list.length ? '' : ' zero') }), l.key), pct = all && p.graph && o.now ? node('small', { textContent: (o.now / all * 100).toFixed(o.now / all < .1 ? 1 : 0) + '% of all' }) : '';
    e.append(node('span', { className: 'rn' }, mark(l), node('span', {}, l.name, node('small', { className: 'cnt_', textContent: l.stock ? (l.stock.qty || 0).toLocaleString('en-IN') + ' shares' : /^(rest:|none)$/.test(l.key) ? '' : cnt(l.list.length) }))), node('span', { textContent: l.stock ? (l.stock.qty || 0).toLocaleString('en-IN') : p.id === 'money' ? '' : l.list.length }), node('span', { className: 'w_', textContent: o.paid ? amt(o.paid) : '–' }), node('span', {}, o.now ? amt(o.now) : '–', pct), node('span', { className: side(o.gain) }, o.paid ? amtS(o.gain) : '–', node('small', { textContent: o.paid ? part(o.gain, o.paid).trim().replace(/[()]/g, '') : '' })));
    e.disabled = !l.list.length; return e;
  }));
}
// Target and stop loss: what they come to in rupees
function levelBook(p) {
  const head = node('div', { className: 'rl head' }, node('span', {}), node('span', { textContent: 'Stocks' }), node('span', { className: 'w_', textContent: 'Value today' }), node('span', { textContent: 'At that price' }), node('span', { textContent: 'Profit or loss then' }));
  return node('div', { className: 'book' }, head, ...p.lines.map(l => {
    const o = sumOf(l.list), t = l.key[0] === 't', v = t ? o.tv : o.sv, g = t ? o.tg : o.sg, none = /none$/.test(l.key), e = opens(node('button', { type: 'button', className: 'rl' + (l.list.length ? '' : ' zero') + (l.key === 's:has' ? ' cut' : '') }), l.key);
    e.append(node('span', { className: 'rn' }, mark(l), node('span', { textContent: l.name })), node('span', { textContent: l.list.length }), node('span', { className: 'w_', textContent: o.now ? amt(o.now) : '–' }), node('span', { textContent: none || !v ? '–' : amt(v) }), node('span', { className: none || !v ? '' : side(g), textContent: none || !v ? '–' : amtS(g) }));
    e.disabled = !l.list.length; return e;
  }));
}
const BARS = { gain: ['Total ₹', s => holding(s).gain, v => amtS(v)], pct: ['Total %', s => { const h = holding(s); return h.gain == null ? null : h.gain / h.paid * 100; }, v => (v > 0 ? '+' : '−') + perc(v)], day: ['Today ₹', s => holding(s).day, v => amtS(v)], dayp: ['Today %', s => s.qty > 0 ? changeOf(s) : null, v => (v > 0 ? '+' : v < 0 ? '−' : '') + perc(v)] };
function barGraph(list) {
  const [, of, say_] = BARS[repBars], all = list.map(s => [s, of(s)]).filter(x => x[1] != null).sort((a, b) => b[1] - a[1]), many = all.length > 24 && !repAll, l = many ? [...all.slice(0, 12), ...all.slice(-12)] : all, up = Math.max(0, ...l.map(x => x[1])), dn = Math.max(0, ...l.map(x => -x[1])), full = up + dn || 1, zero = dn / full * 100;
  const pickers = node('div', { className: 'seg' }, ...Object.entries(BARS).map(([k, [t]]) => { const b = node('button', { type: 'button', textContent: t }); b.setAttribute('aria-pressed', k === repBars); b.onclick = () => { repBars = k; drawReport(); }; return b; }));
  const rows = l.map(([s, v]) => {
    const w = Math.abs(v) / full * 100, e = opens(node('button', { type: 'button', className: 'barl_' }), 'stock:' + s.name), hide = hidden && /gain|day$/.test(repBars);
    e.dataset.tip = s.name + '\n' + BARS[repBars][0].replace(/ .$/, '') + ': ' + say_(v) + '\nPress to open';
    e.append(node('span', { textContent: s.name }), node('i', {}, node('u', { style: `left:${zero}%` }), node('b', { className: v < 0 ? 'dn_' : 'up_', style: `left:${v < 0 ? zero - w : zero}%;width:${Math.max(w, .4)}%` })), node('span', { className: side(v), textContent: hide ? '₹ ••••' : say_(v) })); return e;
  });
  return node('section', { className: 'rp wide_' }, node('header', {}, node('h3', { textContent: 'Profit or loss of each stock' }), pickers), rows.length ? node('div', { className: 'bars_' }, ...rows) : node('p', { className: 'none', textContent: 'Write quantity and buying price of your stocks to see this graph.' }), ...(all.length > 24 ? [(() => { const b = node('button', { type: 'button', className: 'btn', textContent: many ? 'Show all ' + all.length : 'Show fewer' }); b.onclick = () => { repAll = !repAll; drawReport(); }; return b; })()] : []));
}
// How far each stock has come from its buying price to its target
function wayGraph(list) {
  const l = list.filter(s => s.target > 0 && s.buy > 0 && s.target !== s.buy && quote(s).price > 0).map(s => [s, (quote(s).price - s.buy) / (s.target - s.buy) * 100]).sort((a, b) => b[1] - a[1]).slice(0, 24); if (!l.length) return null;
  return node('section', { className: 'rp wide_' }, node('header', {}, node('h3', { textContent: 'On the way to your target' }), node('small', { textContent: 'From the buying price to the target price' })), node('div', { className: 'bars_' }, ...l.map(([s, w]) => {
    const e = opens(node('button', { type: 'button', className: 'barl_' }), 'stock:' + s.name), go = (s.target - quote(s).price) / quote(s).price * 100;
    e.dataset.tip = s.name + '\nBuying ' + money(s.buy) + '  ·  Today ' + money(quote(s).price) + '  ·  Target ' + money(s.target);
    e.append(node('span', { textContent: s.name }), node('i', { className: 'way' }, node('b', { className: 'up_', style: `left:0;width:${Math.min(Math.max(w, 0), 100)}%` })), node('span', { textContent: w >= 100 ? 'Reached' : perc(go) + ' to go' })); return e;
  })));
}
// The complete list: one line for each stock, with everything about it
const COLS = [
  ['name', 'Stock', s => s.name.toLowerCase(), s => [node('span', { className: 'rn' }, ...(flagOf(s) ? [dot(flagOf(s))] : []), node('b', { textContent: s.name }))]],
  ['qty', 'Shares', s => s.qty || 0, s => s.qty > 0 ? s.qty.toLocaleString('en-IN') : '–'],
  ['buy', 'Buying price', s => s.buy || 0, s => s.buy > 0 ? money(s.buy) : '–'],
  ['price', 'Today price', s => quote(s).price || 0, s => quote(s).price > 0 ? money(quote(s).price, quote(s).currency) : notListed(s.name) ? 'Not listed' : '–'],
  ['paid', 'Invested', s => holding(s).paid || 0, s => holding(s).paid ? amt(holding(s).paid) : '–'],
  ['now', 'Value today', s => holding(s).now || 0, s => holding(s).now ? amt(holding(s).now) : '–'],
  ['gain', 'Returns', s => holding(s).gain ?? -Infinity, s => { const h = holding(s); return h.gain == null ? '–' : [node('span', { className: side(h.gain) }, amtS(h.gain), node('small', { textContent: part(h.gain, h.paid).trim() }))]; }],
  ['day', 'Today', s => changeOf(s) ?? -Infinity, s => { const h = holding(s), c = changeOf(s); return c == null ? '–' : [node('span', { className: side(c) }, h.day == null ? '' : amtS(h.day), node('small', { textContent: (h.day == null ? '' : '(') + (c > 0 ? '+' : c < 0 ? '−' : '') + perc(c) + (h.day == null ? '' : ')') }))]; }],
  ['target', 'Target', s => s.target || 0, s => s.target > 0 ? [node('span', {}, money(s.target), node('small', { textContent: quote(s).price > 0 ? levels(s).includes('there') ? 'reached' : perc((s.target - quote(s).price) / quote(s).price * 100) + ' to go' : '' }))] : '–'],
  ['stop', 'Stop loss', s => s.stop || 0, s => s.stop > 0 ? [node('span', {}, money(s.stop), node('small', { textContent: quote(s).price > 0 ? levels(s).includes('under') ? 'price is below' : perc((quote(s).price - s.stop) / quote(s).price * 100) + ' away' : '' }))] : '–'],
  ['time', 'Time left', s => timeLeft(s, new Date()).end || Infinity, s => { const t = timeLeft(s, new Date()); return t.over ? 'Time over' : t.left ? [node('span', {}, t.head, node('small', { textContent: t.rest[0] || '' }))] : s.time || '–'; }],
  ['held', 'Held for', s => boughtAt(s) || Infinity, s => { const t = heldFor(s); return t ? [node('span', { textContent: t.short, title: [t.head, ...t.rest].join(', ') })] : '–'; }],
];
// The same list for a picture or a PDF: fewer and fuller columns, so that everything fits and the letters stay big
const two = (a, b, c) => [node('span', { className: c || '' }, a, node('small', { textContent: b }))];
const SHORT = [
  ['name', 'Stock', 0, s => [node('span', { className: 'rn' }, ...(flagOf(s) ? [dot(flagOf(s))] : []), node('span', {}, node('b', { textContent: s.name }), node('small', { textContent: s.qty > 0 ? s.qty.toLocaleString('en-IN') + (s.qty === 1 ? ' share' : ' shares') : 'Only watched' })))]],
  ['price', 'Today price', 0, s => quote(s).price > 0 ? two(money(quote(s).price, quote(s).currency), s.buy > 0 ? 'bought ' + money(s.buy) : '') : notListed(s.name) ? 'Not listed' : '–'],
  ['now', 'Value today', 0, s => holding(s).now ? two(amt(holding(s).now), holding(s).paid ? 'invested ' + amt(holding(s).paid) : '') : '–'],
  ...COLS.filter(c => ['gain', 'day', 'target', 'stop', 'time', 'held'].includes(c[0])),
];
const shortFor = list => SHORT.filter(([k, , , f]) => !['target', 'stop', 'time', 'held'].includes(k) || list.some(s => f(s) !== '–'));
function stockTable(list, title, cols = COLS) {
  const o = sumOf(list), by = COLS.find(c => c[0] === repSort[0]), l = [...list].sort((a, b) => { const x = by[2](a), y = by[2](b); return (x < y ? -1 : x > y ? 1 : 0) * repSort[1] || a.name.localeCompare(b.name); });
  const head = node('tr', {}, ...cols.map(([k, t]) => { const b = node('button', { type: 'button', textContent: t + (repSort[0] === k ? repSort[1] < 0 ? ' ↓' : ' ↑' : '') }), h = node('th', { scope: 'col' }, b); b.onclick = () => { repSort = repSort[0] === k ? [k, -repSort[1]] : [k, k === 'name' || k === 'time' || k === 'held' ? 1 : -1]; drawReport(); }; h.setAttribute('aria-sort', repSort[0] === k ? repSort[1] < 0 ? 'descending' : 'ascending' : 'none'); return h; }));
  const rows = l.map(s => { const r = opens(node('tr', {}, ...cols.map(([, t, , f]) => { const d = node('td', {}, ...[f(s)].flat()); d.dataset.t = t; return d; })), 'stock:' + s.name); r.tabIndex = 0; return r; });
  const total = { name: 'Total', paid: o.paid ? amt(o.paid) : '–', now: !o.now ? '–' : cols === COLS ? amt(o.now) : two(amt(o.now), o.paid ? 'invested ' + amt(o.paid) : ''), gain: o.paid ? [node('span', { className: side(o.gain) }, amtS(o.gain), node('small', { textContent: part(o.gain, o.paid).trim() }))] : '–', day: o.before ? [node('span', { className: side(o.day) }, amtS(o.day), node('small', { textContent: part(o.day, o.before).trim() }))] : '–', target: o.tn ? [node('span', {}, amt(o.tv), node('small', { textContent: 'value, ' + cnt(o.tn) }))] : '', stop: o.sn ? [node('span', {}, amt(o.sv), node('small', { textContent: 'value, ' + cnt(o.sn) }))] : '' };
  const foot = node('tr', { className: 'sum_' }, ...cols.map(([k, t]) => { const d = node('td', {}, ...[total[k] || ''].flat()); d.dataset.t = t; if (!total[k]) d.className = 'no_'; return d; }));
  const pickSort = node('select', { className: 'sortBy' }, ...COLS.map(([k, t]) => new Option('Sort: ' + t, k))); pickSort.value = repSort[0]; pickSort.setAttribute('aria-label', 'Sort the stocks'); pickSort.onchange = () => { repSort = [pickSort.value, pickSort.value === 'name' || pickSort.value === 'time' || pickSort.value === 'held' ? 1 : -1]; drawReport(); };
  return node('section', { className: 'rp wide_ tab_' }, node('header', {}, node('h3', { textContent: title }), node('small', { textContent: cnt(list.length) + ', press one to open it' }), pickSort), node('div', { className: 'tw' }, node('table', {}, node('thead', {}, head), node('tbody', {}, ...rows), ...(list.length > 1 ? [node('tfoot', {}, foot)] : []))));
}
const tiles = (o, all, list) => node('div', { className: 'rts' },
  tile('Value today', amt(o.now), o.noPrice ? cnt(o.noPrice) + ' without a price' : 'at today price'), tile('Invested', amt(o.paid), 'at buying price'), tile('Total returns', o.paid ? amtS(o.gain) : '–', o.paid ? part(o.gain, o.paid).replace(/[()]/g, '').trim() + (x => x.paid > 0 ? ', in hand after tax ' + amtS(x.gain) : '')(inHand(list)) : '', side(o.gain)), tile('Returns today', o.before ? amtS(o.day) : '–', o.before ? part(o.day, o.before).replace(/[()]/g, '').trim() : '', side(o.day)),
  tile(all ? 'Your stocks' : 'Stocks', String(o.n), o.held + ' held' + (o.n - o.held ? ', ' + (o.n - o.held) + ' only watched' : ''), '', all ? 'all:' : null), tile('Value at your targets', o.tn ? amt(o.tv) : '–', o.tn ? cnt(o.tn) + ', ' + amtS(o.tg) + ' if reached' : 'No target written yet', '', all && o.tn ? 't:has' : null), tile('Value at your stop losses', o.sn ? amt(o.sv) : '–', o.sn ? cnt(o.sn) + ', ' + amtS(o.sg) + ' if hit' : 'No stop loss written yet', '', all && o.sn ? 's:has' : null),
  (() => { const lots_ = list === stocks ? perLot() : list, y = lots_.filter(s => yearsHeld(s) === 1), u = lots_.filter(s => yearsHeld(s) === 0), v = sumOf(y).now; return tile('Held over 1 year', String(names_(y)), (v ? amt(v) + ', and ' : '') + names_(u) + ' under 1 year', '', all && y.length ? 'held:1' : null); })(),
  ...(() => { const t = allSales(list); return t.counted ? [tile('Profit or loss on sold shares', amtS(t.gain), t.n + (t.n === 1 ? ' sale' : ' sales') + ', not in the figures above', side(t.gain))] : []; })());

// ---- The page
function drawReport() {
  if (!rep) return;
  const box = $('repBody'), at = $('report').scrollTop, wide = box.querySelector('.tw')?.scrollLeft || 0; repDrawn = Date.now();
  const l = rep.key ? repLine(rep.key) : null; if (rep.key && !l) rep = { key: '' };
  $('repT').textContent = l ? l.name : 'Portfolio Report'; $('repX').textContent = l && !small.matches ? '‹ Portfolio Report' : '‹ Back';
  $('repWhen').textContent = (marketHours(Date.now()) ? 'Live, ' : 'Market closed, ') + new Date().toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: SET.hours !== '24' });
  $('repEye').innerHTML = EYE(hidden); $('repEye').title = hidden ? 'Show the amounts' : 'Hide the amounts'; $('repEye').setAttribute('aria-label', $('repEye').title);
  if (!stocks.length) box.replaceChildren(node('p', { className: 'none', textContent: 'No stocks yet. Add your stocks first, then the report fills itself.' }));
  else if (l) {
    const own = l.list.filter(s => holding(s).now > 0).sort((a, b) => holding(b).now - holding(a).now), top = own.slice(0, 6), more = own.slice(6), p = { id: 'money', graph: true, title: 'Where this money is', lines: [...top.map((s, i) => ({ key: 'stock:' + s.name, name: s.name, list: [s], colour: PIE[i], stock: s })), ...(more.length ? [{ key: 'none', name: more.length + ' others', list: more, colour: REST }] : [])] };
    box.replaceChildren(tiles(sumOf(l.list), false, l.list), stockTable(l.list, l.name), ...(own.length > 1 ? [Object.assign(panel(p), { className: 'rp wide_' })] : []), ...(own.length > 1 ? [barGraph(l.list)] : []), ...[wayGraph(l.list)].filter(Boolean));
  } else {
    const parts = repParts();
    box.replaceChildren(tiles(sumOf(stocks), true, stocks), node('div', { className: 'col_' }, ...parts.filter(p => /flag|group|held/.test(p.id)).map(panel)), node('div', { className: 'col_' }, ...parts.filter(p => (p.id === 'money' && p.lines.length) || p.id === 'gain').map(panel)), ...parts.filter(p => p.id === 'level').map(panel), barGraph(stocks), ...[wayGraph(stocks)].filter(Boolean), stockTable(stocks, 'All stocks'));
  }
  $('report').scrollTop = at; const t = box.querySelector('.tw'); if (t) t.scrollLeft = wide;
}
function panel(p) { return node('section', { className: 'rp' + (p.id === 'level' ? ' lev' : '') }, node('header', {}, node('h3', { textContent: p.title })), node('div', { className: p.graph ? 'duo' : '' }, ...(p.graph ? [circle(p.lines, p.title)] : []), p.id === 'level' ? levelBook(p) : book_(p))); }
function goReport(key) {
  if (rep) repPlace[rep.key] = $('report').scrollTop;
  rep = { key: key || '' }; $('report').hidden = false; document.body.classList.add('rep'); closeMenus(); drawReport(); $('report').scrollTop = key ? 0 : repPlace[''] || 0;
}
function closeReport() { if (!rep) return false; repPlace[rep.key] = $('report').scrollTop; rep = null; $('report').hidden = true; $('repTip').hidden = true; document.body.classList.remove('rep'); return true; }
function backReport() { $('repTip').hidden = true; rep?.key ? goReport('') : closeReport(); }
let repFrom = null; // the place in the report from which the stock on screen was opened
function openFrom(key) {
  $('repTip').hidden = true;
  if (!key.startsWith('stock:')) { if (key !== 'none') goReport(key); return; }
  const s = stocks.find(x => x.name === key.slice(6)); if (!s) return;
  const from = rep?.key || ''; closeReport(); openStock(s); repFrom = from; $('repBack').hidden = false;
}
function liveReport() { if (rep && !pressing && Date.now() - repDrawn > 2500 && !document.querySelector('#report select:focus')) drawReport(); }
// ---- A picture of the page on screen (the whole report, or the part that is open), always in the wide form, so that it looks the same from phone and laptop
async function reportImage() {
  const W = 1120, all = repAll; repAll = true; drawReport();
  const root = document.documentElement, head = $('repT').textContent, box = document.createElement('div');
  box.id = 'report'; box.className = 'exp_'; box.setAttribute('style', `position:static;overflow:visible;width:${W}px;background:#fffdfa`);
  const top = node('header', { style: 'position:static' }, node('div', { className: 'rin' }, node('h2', { textContent: head }), node('small', { textContent: $('repWhen').textContent }), node('b', { textContent: 'StockSarthi', style: 'font-size:17px;font-weight:600' })));
  const body = $('repBody').cloneNode(true);
  { const l = rep.key ? repLine(rep.key) : null, list = l ? l.list : stocks; body.querySelector('.tab_')?.replaceWith(stockTable(list, l ? l.name : 'All stocks', shortFor(list))); }
  for (const e of body.querySelectorAll('.seg button[aria-pressed=false], .sortBy, .tab_ header small, .rp > .btn')) e.remove();
  box.append(top, body); repAll = all; drawReport();
  const css = [...document.querySelectorAll('style')].map(s => s.textContent).join('\n'), look = [...root.classList].filter(c => !/^(narrow|fix|mid|tight|fit|tuck|peek|big|wave.*)$/.test(c)).join(' '), vars = root.getAttribute('style')?.replace(/zoom:[^;]*;?/, '') || '';
  const bs = getComputedStyle(document.body), paper = `font:${bs.fontWeight} 16px/1.5 ${bs.fontFamily.replace(/"/g, "'")};color:var(--ink);background:#fffdfa;margin:0;padding:0`;
  // how tall it gets: measured in a page of its own that nobody sees
  const f = document.createElement('iframe'); f.setAttribute('style', `position:fixed;left:-99999px;top:0;width:${W}px;height:900px;border:0;visibility:hidden`); document.body.append(f);
  let H, blocks, head_, table;
  try {
    const d = f.contentDocument; d.open(); d.write('<!DOCTYPE html><html><head><style></style></head><body style="margin:0;padding:0"></body></html>'); d.close();
    d.documentElement.className = look; d.documentElement.setAttribute('style', vars); d.querySelector('style').textContent = css + '\n*{animation:none!important;transition:none!important}'; d.body.setAttribute('style', paper); d.body.append(d.importNode(box, true));
    await new Promise(r => setTimeout(r, 60));
    { const tw = d.querySelector('.tw'), wide = tw && tw.querySelector('table').getBoundingClientRect().width, small_z = wide > tw?.clientWidth ? (tw.clientWidth / wide - .003).toFixed(4) : 0; if (small_z) for (const x of [d, box]) x.querySelector('.tw table').style.zoom = small_z; } // never wider than the page
    H = Math.ceil(d.getElementById('report').getBoundingClientRect().height) + 6;
    // what must stay in one piece when the report is cut into pages
    const at = e => { const r = e.getBoundingClientRect(); return [r.top, r.bottom]; }, tab = d.querySelector('.tab_');
    blocks = [...d.querySelectorAll('header, .rts, .rp:not(.tab_), .tab_ tbody tr, .tab_ tfoot tr')].map(at);
    if (tab) { const th = tab.querySelector('thead'), first = tab.querySelector('tbody tr'), end = tab.querySelector('table'); head_ = at(th); table = [at(first || th)[1], at(end)[1]]; blocks.push([at(tab)[0], at(first || th)[1]]); }
  } finally { f.remove(); }
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), fo = document.createElementNS(NS, 'foreignObject'), st = document.createElementNS(NS, 'style'), page = document.createElement('div');
  svg.setAttribute('width', W); svg.setAttribute('height', H); svg.setAttribute('class', look); svg.setAttribute('style', vars); fo.setAttribute('width', '100%'); fo.setAttribute('height', '100%');
  st.textContent = css + '\n*{animation:none!important;transition:none!important}'; page.setAttribute('style', paper);
  page.append(box); fo.append(page); svg.append(st, fo);
  const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg)); await img.decode();
  return { img, W, H, blocks, head_, table };
}
const toJpeg = c => new Promise((ok, no) => { try { c.toBlob(x => x ? ok(x) : no(Error('empty')), 'image/jpeg', .95); } catch (e) { no(e); } });
const sheet_ = (w, h) => { const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h); const g = c.getContext('2d'); g.fillStyle = '#fffdfa'; g.fillRect(0, 0, c.width, c.height); return [c, g]; };
// Where the pages end: never through a box or a line of the table
function pageCuts(H, blocks, room, table, headH) {
  const cuts = [0], ends = [...new Set(blocks.flat().map(y => Math.round(y)))].filter(y => !blocks.some(([a, b]) => a + 1 < y && y < b - 1)).sort((a, b) => a - b);
  while (H - cuts.at(-1) > 1 && cuts.length < 200) {
    const s = cuts.at(-1), left = room - (s && table && s >= table[0] - 2 && s < table[1] - 2 ? headH : 0);
    if (H - s <= left) { cuts.push(H); break; }
    const y = ends.filter(e => e > s + 40 && e <= s + left).at(-1); cuts.push(y || s + left);
  }
  return cuts;
}
// Draws the pages between the cuts. The heading of the table is written again on each page that goes on with it.
async function drawPages({ img, W, head_, table }, cuts, k, fixed) {
  const out = [], headH = head_ ? head_[1] - head_[0] : 0, last = cuts.length - 1;
  for (let i = 0; i < last; i++) {
    const s = cuts[i], h = cuts[i + 1] - s, again = s && table && s >= table[0] - 2 && s < table[1] - 2; let y = i ? 24 : 0;
    const high = fixed || y + (again ? headH : 0) + h + 48, [c, g] = sheet_(W * k, high * k);
    if (again) { g.drawImage(img, 0, head_[0], W, headH, 0, y * k, W * k, headH * k); y += headH; }
    g.drawImage(img, 0, s, W, h, 0, y * k, W * k, h * k);
    g.fillStyle = '#5f5140'; g.font = 15 * k + 'px ' + getComputedStyle(document.body).fontFamily; g.textAlign = 'center'; g.fillText('StockSarthi  ·  ' + $('repT').textContent + (last > 1 ? '  ·  Page ' + (i + 1) + ' of ' + last : ''), W * k / 2, (high - 17) * k);
    out.push([await toJpeg(c), c.width, c.height]); c.width = c.height = 0;
  }
  return out;
}
// One or two clear pictures, each of a height that a phone can show well; only very long lists need more
async function reportPictures() {
  const r = await reportImage(), { W, H, blocks, head_, table } = r, n = Math.max(1, Math.ceil((H - 60) / (W * 2.05))), headH = head_ ? head_[1] - head_[0] : 0;
  let cuts = [0, H]; if (n > 1) for (let room = H / n; ; room += 15) { cuts = pageCuts(H, blocks, room, table, headH); if (cuts.length - 1 <= n) break; }
  const tall = Math.max(...cuts.slice(1).map((c, i) => c - cuts[i])) + 110, k = Math.min(window.Phone ? 2 : 2.4, 15000 / tall);
  return (await drawPages(r, cuts, k)).map(x => x[0]);
}
async function reportPdf() {
  const r = await reportImage(), { W, H, blocks, head_, table } = r, PW = 595.28, PH = 841.89, high = W * PH / PW, cuts = pageCuts(H, blocks, high - 72, table, head_ ? head_[1] - head_[0] : 0), pics = [];
  for (const [b, w, h] of await drawPages(r, cuts, window.Phone ? 1.8 : 2.2, high)) pics.push([new Uint8Array(await b.arrayBuffer()), w, h]);
  const enc = new TextEncoder(), parts = [], at = []; let n = 0;
  const put = x => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); n += b.length; }, obj = (i, ...x) => { at[i] = n; put(i + ' 0 obj\n'); x.forEach(put); put('\nendobj\n'); };
  put('%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n');
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>'); obj(2, '<< /Type /Pages /Count ' + pics.length + ' /Kids [' + pics.map((_, i) => 4 + i * 3 + ' 0 R').join(' ') + '] >>'); obj(3, '<< /Title (StockSarthi Portfolio Report) /Producer (StockSarthi) >>');
  pics.forEach(([b, w, h], i) => {
    const o = 4 + i * 3, draw_ = `q ${PW} 0 0 ${PH} 0 0 cm /P Do Q`;
    obj(o, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources << /XObject << /P ${o + 2} 0 R >> >> /Contents ${o + 1} 0 R >>`);
    obj(o + 1, `<< /Length ${draw_.length} >>\nstream\n${draw_}\nendstream`);
    obj(o + 2, `<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${b.length} >>\nstream\n`, b, '\nendstream');
  });
  const x = n; put('xref\n0 ' + at.length + '\n0000000000 65535 f \n' + at.slice(1).map(v => String(v).padStart(10, '0') + ' 00000 n \n').join('') + 'trailer\n<< /Size ' + at.length + ' /Root 1 0 R /Info 3 0 R >>\nstartxref\n' + x + '\n%%EOF');
  return new Blob(parts, { type: 'application/pdf' });
}
async function saveReport(kind) {
  const pdf = kind === 'pdf', say_ = (t, ...more) => $('repSay').replaceChildren(t, ...more), b = [$('repJpg'), $('repPdf')]; if (b[0].disabled) return;
  if (window.Phone && !(pdf ? Phone.saveFile : Phone.picture)) return say_('To save a ' + (pdf ? 'PDF' : 'JPG') + ' on the phone, install the newest app once (version 1.28). On the laptop it works already.');
  b.forEach(x => { x.disabled = true; }); say_(pdf ? 'Making the PDF…' : 'Making the picture…'); $('repTip').hidden = true; await new Promise(r => setTimeout(r, 30));
  try {
    const files = pdf ? [await reportPdf()] : await reportPictures(), end = pdf ? '.pdf' : '.jpg', of = i => files.length > 1 ? ', page ' + (i + 1) : '', name = (rep?.key ? $('repT').textContent + ' report' : 'Portfolio Report').replace(/[^\p{L}\p{N} ]/gu, '').trim() + ' ' + new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).replace('Sept', 'Sep');
    const key = (t, go) => { const e = node('button', { type: 'button', className: 'btn', textContent: t }); e.onclick = go; return e; };
    if (window.Phone) {
      const at = [];
      for (const [i, x] of files.entries()) {
        const data = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.onerror = no; r.readAsDataURL(x); }), u = pdf ? Phone.saveFile(data, name + end, 'application/pdf') : Phone.picture(data, name + of(i));
        if (!u) throw Error('phone'); at.push(u);
      }
      say_((pdf ? 'Saved in Downloads, folder My Stocks.' : (at.length > 1 ? at.length + ' pages saved' : 'Saved') + ' in your gallery, album My Stocks.'), ...(Phone.openFile ? [key('Open', () => Phone.openFile(at[0])), key('Share', () => Phone.share(at.join('\n')))] : at.map((u, i) => key('Share' + of(i).replace(',', ''), () => Phone.share(u)))));
    } else {
      const down = i => { const u = URL.createObjectURL(files[i]), a = node('a', { href: u, download: name + of(i) + end }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); };
      for (const i of files.keys()) { if (i) await new Promise(r => setTimeout(r, 700)); down(i); }
      say_('Saved in your Downloads folder: ' + name + end + (files.length > 1 ? ' in ' + files.length + ' pages. If a page is missing, press it here:' : ''), ...(files.length > 1 ? [...files.keys()].map(i => key('Page ' + (i + 1), () => down(i))) : []));
    }
  } catch { say_('The file could not be made. Please try again.' + (window.Phone ? ' It needs Android 10 or newer.' : ' You can also press Print.')); }
  b.forEach(x => { x.disabled = false; }); const t = $('repSay').textContent; setTimeout(() => { if ($('repSay').textContent === t) $('repSay').textContent = ''; }, 20000);
}
function setUpReport() {
  $('repJpg').onclick = () => saveReport('jpg'); $('repPdf').onclick = () => saveReport('pdf');
  $('repX').onclick = backReport; $('repBack').onclick = () => { const k = repFrom || '', at = repPlace[k] || 0; $('repBack').hidden = true; goReport(k); $('report').scrollTop = at; };
  $('repEye').onclick = () => { hidden = !hidden; keepHere('hide', hidden); totals(); stocks.forEach(showQuote); drawReport(); };
  $('repPrint').hidden = !!window.Phone; $('repPrint').onclick = () => { repAll = true; drawReport(); print(); };
  const r = $('report'), tip = $('repTip');
  r.addEventListener('click', e => { const o = e.target.closest('[data-open]'); if (o && !o.disabled) openFrom(o.dataset.open); });
  r.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'TR') openFrom(e.target.dataset.open); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && rep && !document.querySelector('dialog[open]')) backReport(); });
  r.addEventListener('pointermove', e => { const o = e.pointerType !== 'touch' && e.target.closest('[data-tip]'); tip.hidden = !o; if (!o) return; tip.textContent = o.dataset.tip; const z = +SET.size, x = e.clientX / z, y = e.clientY / z; tip.style.left = Math.min(x + 14, innerWidth / z - tip.offsetWidth - 8) + 'px'; tip.style.top = Math.max(6, y - tip.offsetHeight - 12) + 'px'; });
  r.addEventListener('pointerleave', () => { tip.hidden = true; });
}
