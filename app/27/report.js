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

// The parts of the report: each with its lines, and each line with its stocks
function repParts() {
  const line = (key, name, list, more) => ({ key, name, list, ...more }), pick = f => stocks.filter(f), out = [];
  const rows = stocks.map(s => [s, holding(s).now || 0]).sort((a, b) => b[1] - a[1]).filter(x => x[1] > 0);
  const top = rows.length > 7 ? rows.slice(0, 6) : rows.slice(0, 6), rest = rows.slice(top.length);
  out.push({ id: 'money', title: 'Where your money is', graph: true, lines: [...top.map(([s], i) => line('stock:' + s.name, s.name, [s], { colour: PIE[i], stock: s })), ...(rest.length ? [line('rest:', rest.length + ' others', rest.map(x => x[0]), { colour: REST })] : [])] });
  out.push({ id: 'flag', title: 'By flag', graph: true, lines: [...flags.map(f => line('flag:' + same(f.name), f.name, pick(s => flagOf(s) === f), { colour: solid(f.colour), flag: f })), line('flag:', 'No flag', pick(s => !flagOf(s)), { colour: REST })] });
  const g = groupList(); if (g.length > 1) out.push({ id: 'group', title: 'By group', graph: true, lines: g.filter(x => x.name || x.list.length).map((x, i) => line('group:' + same(x.name), x.name || 'No group', x.list, { colour: x.name ? PIE[i % PIE.length] : REST })) });
  out.push({ id: 'held', title: 'Time held', graph: true, lines: [line('held:1', 'Over 1 year', pick(s => yearsHeld(s) === 1), { colour: PIE[2] }), line('held:0', 'Under 1 year', pick(s => yearsHeld(s) === 0), { colour: PIE[3] }), line('held:', 'No buying date', pick(s => yearsHeld(s) == null), { colour: REST })].filter(l => l.key !== 'held:' || l.list.length) });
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
    e.append(node('span', { className: 'rn' }, mark(l), node('span', { textContent: l.name })), node('span', { textContent: l.stock ? (l.stock.qty || 0).toLocaleString('en-IN') : p.id === 'money' ? '' : l.list.length }), node('span', { className: 'w_', textContent: o.paid ? amt(o.paid) : '–' }), node('span', {}, o.now ? amt(o.now) : '–', pct), node('span', { className: side(o.gain) }, o.paid ? amtS(o.gain) : '–', node('small', { textContent: o.paid ? part(o.gain, o.paid).trim().replace(/[()]/g, '') : '' })));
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
function stockTable(list, title) {
  const o = sumOf(list), by = COLS.find(c => c[0] === repSort[0]), l = [...list].sort((a, b) => { const x = by[2](a), y = by[2](b); return (x < y ? -1 : x > y ? 1 : 0) * repSort[1] || a.name.localeCompare(b.name); });
  const head = node('tr', {}, ...COLS.map(([k, t]) => { const b = node('button', { type: 'button', textContent: t + (repSort[0] === k ? repSort[1] < 0 ? ' ↓' : ' ↑' : '') }), h = node('th', { scope: 'col' }, b); b.onclick = () => { repSort = repSort[0] === k ? [k, -repSort[1]] : [k, k === 'name' || k === 'time' || k === 'held' ? 1 : -1]; drawReport(); }; h.setAttribute('aria-sort', repSort[0] === k ? repSort[1] < 0 ? 'descending' : 'ascending' : 'none'); return h; }));
  const rows = l.map(s => { const r = opens(node('tr', {}, ...COLS.map(([, t, , f]) => { const d = node('td', {}, ...[f(s)].flat()); d.dataset.t = t; return d; })), 'stock:' + s.name); r.tabIndex = 0; return r; });
  const total = { name: 'Total', paid: o.paid ? amt(o.paid) : '–', now: o.now ? amt(o.now) : '–', gain: o.paid ? [node('span', { className: side(o.gain) }, amtS(o.gain), node('small', { textContent: part(o.gain, o.paid).trim() }))] : '–', day: o.before ? [node('span', { className: side(o.day) }, amtS(o.day), node('small', { textContent: part(o.day, o.before).trim() }))] : '–', target: o.tn ? [node('span', {}, amt(o.tv), node('small', { textContent: 'value, ' + cnt(o.tn) }))] : '', stop: o.sn ? [node('span', {}, amt(o.sv), node('small', { textContent: 'value, ' + cnt(o.sn) }))] : '' };
  const foot = node('tr', { className: 'sum_' }, ...COLS.map(([k, t]) => { const d = node('td', {}, ...[total[k] || ''].flat()); d.dataset.t = t; if (!total[k]) d.className = 'no_'; return d; }));
  const pickSort = node('select', { className: 'sortBy' }, ...COLS.map(([k, t]) => new Option('Sort: ' + t, k))); pickSort.value = repSort[0]; pickSort.setAttribute('aria-label', 'Sort the stocks'); pickSort.onchange = () => { repSort = [pickSort.value, pickSort.value === 'name' || pickSort.value === 'time' || pickSort.value === 'held' ? 1 : -1]; drawReport(); };
  return node('section', { className: 'rp wide_ tab_' }, node('header', {}, node('h3', { textContent: title }), node('small', { textContent: cnt(list.length) + ', press one to open it' }), pickSort), node('div', { className: 'tw' }, node('table', {}, node('thead', {}, head), node('tbody', {}, ...rows), ...(list.length > 1 ? [node('tfoot', {}, foot)] : []))));
}
const tiles = (o, all, list) => node('div', { className: 'rts' },
  tile('Value today', amt(o.now), o.noPrice ? cnt(o.noPrice) + ' without a price' : 'at today price'), tile('Invested', amt(o.paid), 'at buying price'), tile('Total returns', o.paid ? amtS(o.gain) : '–', o.paid ? part(o.gain, o.paid).replace(/[()]/g, '').trim() : '', side(o.gain)), tile('Returns today', o.before ? amtS(o.day) : '–', o.before ? part(o.day, o.before).replace(/[()]/g, '').trim() : '', side(o.day)),
  tile(all ? 'Your stocks' : 'Stocks', String(o.n), o.held + ' held' + (o.n - o.held ? ', ' + (o.n - o.held) + ' only watched' : ''), '', all ? 'all:' : null), tile('Value at your targets', o.tn ? amt(o.tv) : '–', o.tn ? amtS(o.tg) + ' if all are reached, ' + cnt(o.tn) : 'No target written yet', '', all && o.tn ? 't:has' : null), tile('Value at your stop losses', o.sn ? amt(o.sv) : '–', o.sn ? amtS(o.sg) + ' if all are hit, ' + cnt(o.sn) : 'No stop loss written yet', '', all && o.sn ? 's:has' : null),
  (() => { const y = list.filter(s => yearsHeld(s) === 1), u = list.filter(s => yearsHeld(s) === 0), v = sumOf(y).now; return tile('Held over 1 year', String(y.length), (v ? amt(v) + ', and ' : '') + u.length + ' under 1 year', '', all && y.length ? 'held:1' : null); })());

// ---- The page
function drawReport() {
  if (!rep) return;
  const box = $('repBody'), at = $('report').scrollTop, wide = box.querySelector('.tw')?.scrollLeft || 0; repDrawn = Date.now();
  const l = rep.key ? repLine(rep.key) : null; if (rep.key && !l) rep = { key: '' };
  $('repT').textContent = l ? l.name : 'Portfolio Report'; $('repX').textContent = l ? '‹ Portfolio Report' : '‹ Back';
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
async function reportPicture() {
  const W = 1360, all = repAll; repAll = true; drawReport();
  const root = document.documentElement, head = $('repT').textContent, box = document.createElement('div');
  box.id = 'report'; box.setAttribute('style', `position:static;overflow:visible;width:${W}px;background:#fffdfa`);
  const top = node('header', { style: 'position:static' }, node('div', { className: 'rin' }, node('h2', { textContent: head }), node('small', { textContent: $('repWhen').textContent }), node('b', { textContent: 'My Stocks', style: 'font-size:17px;font-weight:600' })));
  const body = $('repBody').cloneNode(true); body.style.paddingBottom = '34px';
  for (const e of body.querySelectorAll('.seg button[aria-pressed=false], .sortBy, .tab_ header small, .rp > .btn')) e.remove();
  box.append(top, body); repAll = all; drawReport();
  const css = [...document.querySelectorAll('style')].map(s => s.textContent).join('\n'), look = [...root.classList].filter(c => !/^(narrow|fix|mid|tight|fit|tuck|peek|big|wave.*)$/.test(c)).join(' '), vars = root.getAttribute('style')?.replace(/zoom:[^;]*;?/, '') || '';
  const bs = getComputedStyle(document.body), paper = `font:${bs.fontWeight} 16px/1.5 ${bs.fontFamily.replace(/"/g, "'")};color:var(--ink);background:#fffdfa;margin:0;padding:0`;
  // how tall it gets: measured in a page of its own that nobody sees
  const f = document.createElement('iframe'); f.setAttribute('style', `position:fixed;left:-99999px;top:0;width:${W}px;height:900px;border:0;visibility:hidden`); document.body.append(f);
  let H;
  try {
    const d = f.contentDocument; d.open(); d.write('<!DOCTYPE html><html><head><style></style></head><body style="margin:0;padding:0"></body></html>'); d.close();
    d.documentElement.className = look; d.documentElement.setAttribute('style', vars); d.querySelector('style').textContent = css + '\n*{animation:none!important;transition:none!important}'; d.body.setAttribute('style', paper); d.body.append(d.importNode(box, true));
    await new Promise(r => setTimeout(r, 60)); H = Math.ceil(d.getElementById('report').getBoundingClientRect().height) + 6;
  } finally { f.remove(); }
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), fo = document.createElementNS(NS, 'foreignObject'), st = document.createElementNS(NS, 'style'), page = document.createElement('div');
  svg.setAttribute('width', W); svg.setAttribute('height', H); svg.setAttribute('class', look); svg.setAttribute('style', vars); fo.setAttribute('width', '100%'); fo.setAttribute('height', '100%');
  st.textContent = css + '\n*{animation:none!important;transition:none!important}'; page.setAttribute('style', paper);
  page.append(box); fo.append(page); svg.append(st, fo);
  const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg)); await img.decode();
  const k = Math.min(window.Phone ? 1.5 : 2, 16000 / H, Math.sqrt((window.Phone ? 14e6 : 36e6) / (W * H))), c = document.createElement('canvas'); c.width = Math.round(W * k); c.height = Math.round(H * k);
  const g = c.getContext('2d'); g.fillStyle = '#fffdfa'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
  return new Promise((ok, no) => { try { c.toBlob(x => x ? ok(x) : no(Error('empty')), 'image/jpeg', .92); } catch (e) { no(e); } });
}
async function saveJpg() {
  const say_ = (t, ...more) => $('repSay').replaceChildren(t, ...more), b = $('repJpg'); if (b.disabled) return;
  if (window.Phone && !Phone.picture) return say_('To save a JPG on the phone, install the newest My Stocks app once (version 1.27). On the laptop it works already.');
  b.disabled = true; say_('Making the picture…'); $('repTip').hidden = true; await new Promise(r => setTimeout(r, 30));
  try {
    const x = await reportPicture(), name = (rep?.key ? $('repT').textContent + ' report' : 'Portfolio Report').replace(/[^\p{L}\p{N} ]/gu, '').trim() + ' ' + new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).replace('Sept', 'Sep');
    if (window.Phone) {
      const data = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.onerror = no; r.readAsDataURL(x); }), at = Phone.picture(data, name);
      if (!at) throw Error('phone');
      const s = node('button', { type: 'button', className: 'btn', textContent: 'Share' }); s.onclick = () => Phone.share(at); say_('Saved in your gallery, album My Stocks.', s);
    } else {
      const u = URL.createObjectURL(x), a = node('a', { href: u, download: name + '.jpg' }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); say_('Saved in your Downloads folder: ' + name + '.jpg');
    }
  } catch { say_('The picture could not be made. Please try again.' + (window.Phone ? ' It needs Android 10 or newer.' : ' You can also press Print or PDF.')); }
  b.disabled = false; const t = $('repSay').textContent; setTimeout(() => { if ($('repSay').textContent === t) $('repSay').textContent = ''; }, 15000);
}
function setUpReport() {
  $('repJpg').onclick = saveJpg;
  $('repBtn').onclick = () => { repPlace[''] = 0; goReport(''); }; $('repX').onclick = backReport; $('repBack').onclick = () => { const k = repFrom || '', at = repPlace[k] || 0; $('repBack').hidden = true; goReport(k); $('report').scrollTop = at; };
  $('repEye').onclick = () => { hidden = !hidden; keepHere('hide', hidden); totals(); stocks.forEach(showQuote); drawReport(); };
  $('repPrint').hidden = !!window.Phone; $('repPrint').onclick = () => { repAll = true; drawReport(); print(); };
  const r = $('report'), tip = $('repTip');
  r.addEventListener('click', e => { const o = e.target.closest('[data-open]'); if (o && !o.disabled) openFrom(o.dataset.open); });
  r.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'TR') openFrom(e.target.dataset.open); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && rep && !document.querySelector('dialog[open]')) backReport(); });
  r.addEventListener('pointermove', e => { const o = e.pointerType !== 'touch' && e.target.closest('[data-tip]'); tip.hidden = !o; if (!o) return; tip.textContent = o.dataset.tip; const z = +SET.size, x = e.clientX / z, y = e.clientY / z; tip.style.left = Math.min(x + 14, innerWidth / z - tip.offsetWidth - 8) + 'px'; tip.style.top = Math.max(6, y - tip.offsetHeight - 12) + 'px'; });
  r.addEventListener('pointerleave', () => { tip.hidden = true; });
}
