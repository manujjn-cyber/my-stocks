// The chart: ranges (Today to 5 years), candles of 1 minute to 1 month, zoom and pan.
// Everything lies on one scale of trading days, counted back from the end: -1 to 0 is the last trading day, and a time of day is a part
// of it. So zooming goes smoothly from years down to minutes, and finer prices are fetched when the user comes close enough.

const RANGES = [['today', 'Today'], ['week', '1W'], ['1m', '1M'], ['3m', '3M'], ['6m', '6M'], ['1y', '1Y'], ['5y', '5Y']];
const DAYS = { '1m': 31, '3m': 92, '6m': 183, '1y': 366, '5y': 1830 };
const SIZES = [ // candle sizes: id, minutes or days in it, words, which prices it is made from
  ['1', 1, '1 minute', 'minute'], ['2', 2, '2 minutes', 'minute'], ['3', 3, '3 minutes', 'minute'], ['5', 5, '5 minutes', 'minute'], ['10', 10, '10 minutes', 'minute'],
  ['15', 15, '15 minutes', 'quarter'], ['30', 30, '30 minutes', 'quarter'], ['60', 60, '1 hour', 'hour'],
  ['day', 375, '1 day', 'day'], ['week', 1875, '1 week', 'day'], ['month', 7900, '1 month', 'day'],
];
const WIDTH = { today: 1, week: 5, '1m': 21, '3m': 63, '6m': 125, '1y': 248, '5y': 1240 }; // trading days in each range
const REACH = { minute: 7, quarter: 60, hour: 245, day: Infinity }; // trading days that the websites give for each
let range = '1y', view = null, frame = null, tiers = {}, asked_ = {};
try { if (RANGES.some(r => r[0] === localStorage.range)) range = localStorage.range; } catch {}
const istDay = t => Math.floor((t + 19800) / 86400), istSec = t => (t + 19800) % 86400;
const partOf = t => Math.min(Math.max((istSec(t) - 33300) / 22500, 0), .9999); // 9:15 is 0, 15:30 is 1

// All prices of the stock on screen, by fineness, and the row of trading days they lie on
let calendar = null;
const daily = () => tiers.old ? [...tiers.old, ...data.points] : data.points;
function days() {
  if (!data) return null;
  const last = data.points.at(-1), key = data.points.length + '|' + last.t + '|' + (tiers.old?.length || 0) + '|' + (tiers.minute?.at(-1)?.t || 0) + data.points[0].t;
  if (calendar?.key !== key || calendar.name !== cur.name) {
    const set = [...new Set([...daily(), ...(tiers.minute || []).slice(-1)].map(p => istDay(p.t)))].sort((a, b) => a - b);
    calendar = { key, name: cur.name, list: set, at: new Map(set.map((d, i) => [d, i - set.length])) };
  }
  return calendar;
}
const loaded = k => k === 'day' ? data.points : tiers[k];
// Today is today only. While the market is open the graph grows with the day, so that the candles are never tiny.
function todayEnd() {
  const now = Date.now() / 1000;
  return days().list.at(-1) !== istDay(now) || istSec(now) >= 55800 ? 1 : Math.min(1, Math.max(.2, partOf(now) * 1.12 + .02));
}
function preset() {
  const c = days(), n = c.list.length;
  if (range === 'today') return [-1, todayEnd() - 1];
  if (range === 'week') return [-Math.min(5, n), 0];
  const from = c.list.at(-1) - DAYS[range], i = c.list.findIndex(d => d >= from);
  return [i - n, 0];
}
const closest = u0 => SET.candle !== 'auto' ? Math.max(8 * (SIZES.find(s => s[0] === SET.candle)?.[1] || 1) / 375, 8 / 375) : u0 >= -7 ? 12 / 375 : u0 >= -60 ? .5 : u0 >= -245 ? 1.8 : 8;
// What may be seen: the chosen range, or the dates chosen by hand. Zooming and dragging never leave it.
const limits = () => frame || preset();
function shown() {
  const [a, b] = limits();
  if (!view) return [a, b];
  const span = Math.min(Math.max(view[1] - view[0], closest(view[0])), b - a), u0 = Math.min(Math.max(view[0], a), b - span);
  return [u0, u0 + span];
}
function pickRange(k) { range = k; view = frame = null; try { localStorage.range = k; } catch {} }
// The candle size for what is on screen: the chosen one or, if it is on automatic, the smallest that is wide enough to be seen
function sizeFor(u0, u1, pw, ready) {
  const per = pw / (u1 - u0) / 375, min = SET.candle === 'auto' ? 0 : Math.max(0, SIZES.findIndex(s => s[0] === SET.candle));
  return SIZES.slice(min).find((s, i) => {
    const have = loaded(s[3]);
    if (ready && !have?.length) return false;
    const reach = s[3] === 'day' ? Infinity : have?.length ? -placeOf(have[0]) : REACH[s[3]];
    return u0 >= -reach - .01 && s[1] * per >= (!i && min ? 1.4 : 2.9);
  }) || SIZES.at(-1);
}
const placeOf = p => (days().at.get(istDay(p.t)) ?? -Infinity) + partOf(p.t);
// Joins prices into candles; each knows its place from `a` to `b` on the scale of trading days
function candles(size) {
  const [id, step, , tier] = size, c = days(), src = tier === 'day' ? daily() : tiers[tier], out = [];
  let key = null;
  for (const p of src) {
    const d = c.at.get(istDay(p.t)); if (d == null) continue;
    const slot = tier === 'day' ? 0 : Math.floor(partOf(p.t) * 375 / step);
    const k = tier !== 'day' ? d * 1000 + slot : id === 'day' ? d : id === 'week' ? Math.floor((istDay(p.t) + 3) / 7) : day(p.t, { month: 'numeric', year: 'numeric' });
    const g = out.at(-1);
    if (g && k === key) { g.h = Math.max(g.h, p.h); g.l = Math.min(g.l, p.l); g.c = p.c; g.to = p.t; if (tier === 'day') g.b = d + 1; }
    else out.push({ ...p, to: p.t, a: tier === 'day' ? d : d + slot * step / 375, b: tier === 'day' ? d + 1 : d + Math.min((slot + 1) * step / 375, 1) });
    key = k;
  }
  return out;
}

// Fetches finer or older prices once they are needed. A website that does not have them is not asked again for a minute.
async function fetchBars(k) {
  const s = cur, d = data, id = s.name + k;
  if (asked_[id] > Date.now()) return;
  asked_[id] = Date.now() + 60000;
  try {
    const got = await getBars(s.name, k, apiGet, d.site);
    if (s !== cur || !data) return;
    if (k === 'old') { const first = data.points[0].t, older = got.filter(p => istDay(p.t) < istDay(first)); older.site = got.site; tiers.old = older; }
    else tiers[k] = got;
    tiers.read = Date.now();
  } catch { if (s === cur) tiers.failed = { ...tiers.failed, [k]: true }; }
  if (s === cur) draw();
}
// While the market is open: today's minutes are read again once a minute, and the latest price goes into them every 5 seconds
async function freshBars() {
  if (!tiers.minute || Date.now() - tiers.read < 60000 || !marketHours(Date.now())) return;
  tiers.read = Date.now();
  const s = cur;
  try {
    const got = await getBars(s.name, 'today', apiGet, data.site);
    if (s !== cur || !tiers.minute) return;
    const from = istDay(got[0].t), site = tiers.minute.site;
    tiers.minute = Object.assign([...tiers.minute.filter(p => istDay(p.t) < from), ...got], { site }); draw();
  } catch {}
}
function liveBars(q) {
  for (const [k, step] of [['minute', 1], ['quarter', 15], ['hour', 60]]) {
    const b = tiers[k]; if (!b?.length || partOf(q.time) >= .9999 || istSec(q.time) < 33300) continue;
    const t = q.time - (istSec(q.time) - 33300) % (step * 60), last = b.at(-1);
    if (t > last.t && !(istDay(t) === istDay(last.t) && Math.floor(partOf(t) * 375 / step) === Math.floor(partOf(last.t) * 375 / step))) b.push({ t, o: q.price, c: q.price, h: q.price, l: q.price });
    else if (istDay(t) === istDay(last.t)) { last.c = q.price; last.h = Math.max(last.h, q.price); last.l = Math.min(last.l, q.price); }
  }
}

function tools() {
  $('ranges').replaceChildren(...RANGES.map(([k, t]) => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = t; b.dataset.k = k;
    b.onclick = () => { pickRange(k); if (SET.candle !== 'auto') change('candle', 'auto'); draw(); };
    return b;
  }));
}

let reading = null; // where the user is reading the graph
function draw() {
  const svg = $('svg');
  if (!data || !cur) return;
  const W = svg.clientWidth, H = svg.clientHeight, R = W < 520 ? 92 : 108, T = 26, B = 26, pw = W - R, ph = H - T - B;
  if (pw < 60 || ph < 60) return;
  if (range === '5y' && !frame && !tiers.old && !tiers.failed?.old) { fetchBars('old'); svg.replaceChildren(); $('kind').textContent = ''; return say('Loading…'); }
  const [u0, u1] = shown(), want = sizeFor(u0, u1, pw), need = want[3];
  if (need !== 'day' && !tiers[need] && !tiers.failed?.[need]) fetchBars(need);
  const size = sizeFor(u0, u1, pw, true), per = pw / (u1 - u0), all = candles(size), line = SET.chart === 'line' || data.site === 'fund', whole = !view && !frame && (range === '1y' || range === '5y');
  let p = all.filter(g => g.b > u0 + 1e-9 && g.a < u1 - 1e-9);
  for (const b of $('ranges').children) b.setAttribute('aria-pressed', !frame && b.dataset.k === range);
  const thin = p.length < 4 && size !== want; // the finer prices are on their way, or no website has them
  if (thin) {
    svg.replaceChildren(); $('kind').textContent = '';
    if (!tiers.failed?.[need]) return say('Loading…');
    say(data.site === 'fund' ? 'A mutual fund has one price a day, its NAV. Choose 1M or longer.' : 'The websites did not give the ' + { minute: 'minute', quarter: '15-minute', hour: 'hourly' }[need] + ' prices of this stock now. Choose 1M or longer.');
    $('zout').disabled = $('full').disabled = false; return;
  }
  say('');
  const x = g => ((g.a + g.b) / 2 - u0) * per;

  // The whole year shows buying price, target and stop loss always. Closer in, the candles fill the height, and a line outside is named at the edge.
  const lines = [['Target', cur.target, '--target'], ['Buy', cur.buy, '--buy'], ['Stop', cur.stop, '--stop']].filter(l => l[1] != null && SET.lines === 'yes');
  let lo = Math.min(...p.map(a => a.l), ...(whole ? lines.map(l => l[1]) : [])), hi = Math.max(...p.map(a => a.h), ...(whole ? lines.map(l => l[1]) : []));
  const before = range === 'today' && !frame && quotes.get(cur.name)?.prev, room0 = (hi - lo || hi * .004) * .6;
  if (before && before > lo - room0 && before < hi + room0) { lo = Math.min(lo, before); hi = Math.max(hi, before); } // yesterday's close, when it is near
  const pad = (hi - lo || hi * .01) * .05; lo -= pad; hi += pad;
  const y = v => T + (hi - v) / (hi - lo) * ph;
  const N = (n, a, txt) => { const e = document.createElementNS('http://www.w3.org/2000/svg', n); for (const k in a) e.setAttribute(k, a[k]); if (txt != null) e.textContent = txt; return e; };
  const out = [], top = [], num = v => v.toLocaleString('en-IN', { maximumFractionDigits: 2 });
  const clip = N('clipPath', { id: 'plot' }); clip.append(N('rect', { x: 0, y: 0, width: pw, height: H })); out.push(clip);
  const plot = N('g', { 'clip-path': 'url(#plot)' });

  // price scale
  const raw = (hi - lo) / 5, mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 5, 10].map(m => m * mag).find(m => m >= raw);
  for (let v = Math.ceil(lo / step) * step; v < hi; v += step) {
    out.push(N('line', { x1: 0, x2: pw, y1: y(v), y2: y(v), stroke: 'var(--line)' }));
    if (y(v) > T + 12) top.push(N('text', { x: 0, y: y(v) - 4, style: 'paint-order:stroke;stroke:var(--bg);stroke-width:4px;stroke-linejoin:round' }, v.toLocaleString('en-IN', { maximumFractionDigits: step < 1 ? 2 : 0 })));
  }

  // time scale: times when close, then dates, months and years, always the finest that has room
  const c = days(), room = 62, ticks = [], i0 = Math.floor(u0), i1 = Math.min(Math.ceil(u1), 0), dayOf = i => c.list[c.list.length + i] * 86400 - 19800 + 33300;
  const mins = [1, 2, 5, 10, 15, 30, 60, 120].find(m => m / 375 * per >= room);
  if (mins && size[3] !== 'day') {
    for (let i = i0; i < i1; i++) for (let m = 555; m < 930; m++) {
      const u = i + (m - 555) / 375;
      if (m === 555 && u1 - u0 > .98) ticks.push([u, day(dayOf(i), { day: 'numeric', month: 'short' }), true]); else if (m % mins === 0) ticks.push([u, day(dayOf(i) + (m - 555) * 60, { hour: 'numeric', minute: '2-digit', hour12: SET.hours !== '24' })]);
    }
  } else {
    const k = [1, 2, 5, 10].find(n => n * per >= room);
    const monthOf = i => { const d = new Date(dayOf(i) * 1000 + 19800000); return d.getUTCFullYear() * 12 + d.getUTCMonth(); };
    if (k) { for (let i = i0; i < i1; i++) if (i % k === 0) ticks.push([i + (size[3] === 'day' ? .5 : 0), day(dayOf(i), { day: 'numeric', month: 'short' }), size[3] !== 'day']); }
    else {
      const m = [1, 2, 3, 6, 12].find(n => n * 21 * per >= room) || 12;
      for (let i = Math.max(i0, 1 - c.list.length); i < i1; i++) if (monthOf(i) !== monthOf(i - 1) && monthOf(i) % m === 0) ticks.push([i, day(dayOf(i), m === 12 ? { year: 'numeric' } : { month: 'short', year: '2-digit' }), true]);
    }
  }
  let end = -room;
  const put = ticks.filter(t => { const X = (t[0] - u0) * per; return X > 20 && X < pw - 16; });
  for (const [i, [u, t, edge]] of put.entries()) {
    const X = (u - u0) * per, next = put[i + 1];
    if (X - end < room * .92 || (!edge && next?.[2] && (next[0] - u) * per < room * .92)) continue; // a new day goes before a time next to it
    if (edge) out.push(N('line', { x1: X, x2: X, y1: T, y2: T + ph, stroke: 'var(--line)' }));
    out.push(N('text', { x: X, y: H - 7, 'text-anchor': 'middle', ...(edge && mins ? { style: 'fill:var(--ink)' } : {}) }, t)); end = X;
  }

  // buying price, target, stop loss
  const day0 = quotes.get(cur.name)?.prev, nowC = !day0 || Math.abs(data.price - day0) < 1e-9 ? '#776854' : data.price > day0 ? '#16805a' : '#c5473c'; // the present price: a line of its own, with its figure in a filled box
  const lab = [...lines, ['Now', data.price, nowC, true]].map(l => ({ l, v: l[1], at: Math.min(Math.max(y(l[1]), T + 4), T + ph) })).sort((a, c) => c.v - a.v);
  for (let i = 1; i < lab.length; i++) lab[i].at = Math.max(lab[i].at, lab[i - 1].at + 16);
  const over = lab.length ? lab.at(-1).at - (T + ph) : 0;
  if (over > 0) { lab.at(-1).at -= over; for (let i = lab.length - 2; i >= 0; i--) lab[i].at = Math.min(lab[i].at, lab[i + 1].at - 16); }
  for (const { l: [n, v, c, now], at } of lab) {
    if (now) {
      const t = (R > 100 ? 'Now ' : '') + v.toLocaleString('en-IN', { minimumFractionDigits: v < 10000 ? 2 : 0, maximumFractionDigits: v < 10000 ? 2 : 0 }) + (v > hi ? ' ↑' : v < lo ? ' ↓' : '');
      if (v >= lo && v <= hi) out.push(N('line', { x1: 0, x2: pw + 4, y1: y(v), y2: y(v), stroke: c, 'stroke-width': 1.2, 'stroke-dasharray': '2 3', class: 'nowl' }));
      top.push(N('rect', { x: pw + 4, y: at - 9, width: Math.min(R - 5, t.length * 7 + 12), height: 18, rx: 5, fill: c }), N('text', { x: pw + 10, y: at + 4, style: 'fill:#fff;font-weight:600' }, t)); continue;
    }
    const off = v > hi ? ' ↑' : v < lo ? ' ↓' : '';
    if (!off) out.push(N('line', { x1: 0, x2: pw, y1: y(v), y2: y(v), stroke: `var(${c})`, 'stroke-width': 1.5, 'stroke-dasharray': '6 4' }));
    out.push(N('text', { x: pw + 6, y: at + 4, style: `fill:var(${c});font-weight:600` }, n + ' ' + v.toLocaleString('en-IN', { maximumFractionDigits: v < 1000 || W >= 520 ? 2 : 0 }) + off));
  }

  if (before && before >= lo && before <= hi) { out.push(N('line', { x1: 0, x2: pw, y1: y(before), y2: y(before), stroke: 'var(--soft)', 'stroke-width': 1, 'stroke-dasharray': '1.500 5', 'stroke-linecap': 'round' })); if (lab.every(l => Math.abs(l.at - y(before)) > 14)) out.push(N('text', { x: pw + 6, y: y(before) + 4 }, W < 520 ? 'Close ' + before.toLocaleString('en-IN', { maximumFractionDigits: before < 1000 ? 1 : 0 }) : 'Last close ' + num(before))); }

  if (picked > lo && picked < hi) out.push(N('line', { x1: 0, x2: pw, y1: y(picked), y2: y(picked), stroke: 'var(--ink)', 'stroke-width': 1, 'stroke-dasharray': '3 3' }));
  draw.price = clientY => { const b = svg.getBoundingClientRect(), Y = (clientY - b.top) * H / b.height; if (Y < T || Y > T + ph) return null; const v = hi - (Y - T) / ph * (hi - lo), per1 = (hi - lo) / ph, m = 10 ** Math.floor(Math.log10(per1)), st = Math.max(.05, [1, 2, 5, 10].map(k => k * m).find(k => k >= per1)); return Math.max(.05, +(Math.round(v / st) * st).toFixed(2)); };

  // candles: green when the close is at or above the open, red when below
  if (line) plot.append(N('path', { d: 'M' + p.map(a => x(a).toFixed(1) + ' ' + y(a.c).toFixed(1)).join('L'), fill: 'none', stroke: 'var(--ink)', 'stroke-width': 1.8, 'stroke-linejoin': 'round' }));
  else {
    const w = p.length > 1 ? (p.at(-1).b - p[0].a) / p.length * per : per, bw = Math.max(1.6, Math.min(22, w * .68)), wick = { up: '', down: '' }, body = { up: '', down: '' };
    for (const a of p) {
      const s = a.c >= a.o ? 'up' : 'down', X = x(a), t = y(Math.max(a.o, a.c)), e = Math.max(y(Math.min(a.o, a.c)), t + 1);
      wick[s] += `M${X.toFixed(2)} ${y(a.h).toFixed(1)}V${y(a.l).toFixed(1)}`;
      body[s] += `M${(X - bw / 2).toFixed(2)} ${t.toFixed(1)}h${bw.toFixed(2)}V${e.toFixed(1)}h${(-bw).toFixed(2)}z`;
    }
    for (const [s, c] of [['up', 'var(--up)'], ['down', 'var(--down)']]) plot.append(N('path', { d: wick[s] || 'M0 0', stroke: c, 'stroke-width': w < 5 ? .9 : 1.3, fill: 'none' }), N('path', { d: body[s] || 'M0 0', fill: c }));
  }
  // the highest and the lowest price on screen, written at their candles
  if (p.length > 7) {
    const H1 = p.reduce((m, a) => a.h > m.h ? a : m), L1 = p.reduce((m, a) => a.l < m.l ? a : m), tag = (a, v, up) => { const X = x(a), right = X > pw * .72; top.push(N('text', { x: Math.min(Math.max(X + (right ? -7 : 7), 4), pw - 4), y: up ? Math.max(y(v) + 3, T + 2) : Math.min(y(v) + 5, T + ph - 2), 'text-anchor': right ? 'end' : 'start', class: 'peak', style: 'fill:var(--ink);font-weight:600;paint-order:stroke;stroke:var(--bg);stroke-width:4px;stroke-linejoin:round' }, (up ? 'High ' : 'Low ') + num(v))); };
    tag(H1, H1.h, true); tag(L1, L1.l, false);
  }
  // each purchase and each sale, at its day and price
  if (size[3] === 'day' && !cur.preview) for (const l of [...lotsOf(cur), ...readSales(cur.sold).map(x => ({ ...x, sale: true }))]) {
    if (!l.date || !(l.price > lo && l.price < hi)) continue;
    const d = Math.floor(Date.parse(l.date + 'T00:00Z') / 864e5), a = p.find(q => istDay(q.t) <= d && istDay(q.to) >= d) || (size[0] !== 'day' && p.findLast(q => istDay(q.t) <= d && d - istDay(q.t) < 32)); if (!a) continue;
    top.push(N('circle', { cx: x(a), cy: y(l.price), r: 7, fill: l.sale ? 'var(--stop)' : 'var(--buy)', stroke: '#fff', 'stroke-width': 1.5, class: l.sale ? 'lot_ sale_' : 'lot_' }), N('text', { x: x(a), y: y(l.price) + 3.4, 'text-anchor': 'middle', style: 'fill:#fff;font-weight:700;font-size:9.5px' }, l.sale ? 'S' : 'B'));
  }
  out.push(plot, ...top);

  // The bunny on the graph: it stands on the last candle and dances or is sad for the time on screen; others stand on the target and stop loss lines
  const from0 = range === 'today' && !view && !frame && quotes.get(cur.name)?.prev || p[0].o, moved = (p.at(-1).c - from0) / from0 * 100;
  if (SET.bunny !== 'no') {
    const put = (mood, X, Y, k) => { const e = N('svg', { x: X - k / 2, y: Y - k, width: k, height: k, viewBox: '0 0 48 48', class: 'bun bunfig', style: `width:${k}px;height:${k}px;overflow:visible;pointer-events:none` }); e.innerHTML = bunny(mood); out.push(e); };
    const k = W < 520 ? 40 : 50, a = p.at(-1), X = Math.min(Math.max(x(a), k / 2), pw - k / 2), near = p.filter(q => Math.abs(x(q) - X) < k / 2), over = y(Math.max(...near.map(q => q.h))) - 3;
    put(Math.abs(moved) < .005 ? 'sleep' : moved > 0 ? 'dance' : 'sad', X, over - k >= 0 ? over : Math.min(y(Math.min(...near.map(q => q.l))) + k + 3, H - 4), k);
    const lv = levels(cur), s = W < 520 ? 26 : 32;
    if (SET.lines === 'yes') for (const [v, mood, at] of [[cur.target, lv.includes('there') ? 'party' : 'cheer', .16], [cur.stop, 'stop', .16]]) if (v > lo && v < hi && y(v) - s > -6) put(mood, pw * at, y(v) + 1, s);
  }

  // what is on screen, in words
  const D = (t, o) => day(t, { day: 'numeric', month: 'short', ...o }), g0 = p[0], g1 = p.at(-1), lastDay = c.list.at(-1), small = W < 520, near = size[3] !== 'day';
  const what = view || frame ? (near && istDay(g0.t) === istDay(g1.to) ? D(g0.t) + ', ' + clockTime(g0.t) + ' to ' + clockTime(g1.to) : near ? D(g0.t) + ', ' + clockTime(g0.t) + ' to ' + D(g1.to) + ', ' + clockTime(g1.to) : D(g0.t, { year: 'numeric' }) + ' to ' + D(g1.to, { year: 'numeric' }))
    : range === 'today' ? (lastDay === istDay(Date.now() / 1000) ? 'Today' : 'Last trading day, ' + D(g1.t, { year: 'numeric' })) : { week: 'Last 5 trading days', '1m': '1 month', '3m': '3 months', '6m': '6 months', '1y': '1 year', '5y': c.list.at(-1) - c.list[0] > 1700 ? '5 years' : 'All prices there are' }[range];
  const site = near ? tiers[size[3]].site : tiers.old?.site;
  $('kind').textContent = what + (line ? ', closing prices' : ', each candle is ' + size[2]) + (site && site !== data.siteName && (near || range === '5y') && !small ? ', from ' + site : '') + (Math.abs(moved) < .005 ? '' : moved > 0 ? ' · up ' + moved.toFixed(1) + '%' : ' · down ' + (-moved).toFixed(1) + '%');
  $('full').disabled = !view && !frame; $('zin').disabled = u1 - u0 <= closest(u0) * 1.02; $('zout').disabled = !view && !frame && range === '5y';
  if ($('size').value !== SET.candle) $('size').value = SET.candle;

  // reading one candle
  const g = N('g', { visibility: 'hidden' }), vl = N('line', { y1: T, y2: T + ph, stroke: '#d9b06a' }), hl = N('line', { x1: 0, x2: pw + 4, stroke: '#d9b06a', 'stroke-dasharray': '4 3' }), pb = N('rect', { x: pw + 4, height: 20, rx: 5, fill: '#45392b' }), pt = N('text', { x: pw + 10, style: 'fill:#fff;font-weight:600', class: 'atp' }), db = N('rect', { y: H - 22, height: 20, rx: 5, fill: '#45392b' }), dt_ = N('text', { y: H - 8, 'text-anchor': 'middle', style: 'fill:#fff;font-weight:500', class: 'atd' }), bg = N('rect', { y: 0, height: 22, rx: 8, fill: '#fff8ea', stroke: '#f0cf95' }), tx = N('text', { y: 15, style: 'fill:var(--ink)' });
  g.append(vl, hl, bg, tx, pb, pt, db, dt_); out.push(g);
  svg.replaceChildren(...out);
  for (const e of svg.querySelectorAll('.bunfig')) for (const a of e.getAnimations({ subtree: true })) try { a.currentTime = performance.now(); } catch {}
  draw.read = (clientX, clientY) => { // the candle under the cursor, and on the right the price at the height of the cursor
    if (clientX == null) { reading = null; return g.setAttribute('visibility', 'hidden'); }
    const box = svg.getBoundingClientRect(), Y = clientY == null ? -1 : (clientY - box.top) * H / box.height, inside = Y >= T && Y <= T + ph, at = u0 + (clientX - box.left) * W / box.width / per, a = p.reduce((m, q) => Math.abs((q.a + q.b) / 2 - at) < Math.abs((m.a + m.b) / 2 - at) ? q : m);
    const n = v => small ? (a.c < 1000 ? num(v) : Math.round(v).toLocaleString('en-IN')) : num(v), X = Math.min(Math.max(x(a), 0), pw);
    vl.setAttribute('x1', X); vl.setAttribute('x2', X);
    const when = near ? (istDay(g0.t) === istDay(g1.t) ? '' : D(a.t) + ', ') + clockTime(a.t) : size[0] === 'month' ? day(a.t, { month: 'long', year: 'numeric' }) : D(a.t, small ? {} : { year: 'numeric' }) + (a.to === a.t ? '' : ' – ' + D(a.to));
    tx.textContent = line ? when + '  ' + money(a.c, data.currency) : small ? `${when}  O ${n(a.o)} H ${n(a.h)} L ${n(a.l)} C ${n(a.c)}` : `${when}   Open ${n(a.o)}   High ${n(a.h)}   Low ${n(a.l)}   Close ${n(a.c)}`;
    const w = tx.getComputedTextLength() + 16, left = Math.max(0, Math.min(W - w, X - w / 2));
    bg.setAttribute('width', w); bg.setAttribute('x', left); tx.setAttribute('x', left + 8);
    for (const e of [hl, pb, pt]) e.setAttribute('visibility', inside ? 'inherit' : 'hidden');
    if (inside) {
      const v = hi - (Y - T) / ph * (hi - lo), t = v.toLocaleString('en-IN', { minimumFractionDigits: v < 10000 ? 2 : 0, maximumFractionDigits: v < 10000 ? 2 : 0 });
      hl.setAttribute('y1', Y); hl.setAttribute('y2', Y); pb.setAttribute('y', Y - 10); pb.setAttribute('width', Math.min(R - 5, t.length * 7 + 14)); pt.setAttribute('y', Y + 4); pt.textContent = t;
    }
    dt_.textContent = when; { const wd = dt_.getComputedTextLength() + 14, xd = Math.min(Math.max(X, wd / 2), pw - wd / 2); db.setAttribute('width', wd); db.setAttribute('x', xd - wd / 2); dt_.setAttribute('x', xd); }
    g.setAttribute('visibility', 'visible'); reading = [clientX, clientY];
  };
  if (reading != null) draw.read(...reading);
  draw.at = clientX => { const box = svg.getBoundingClientRect(); return Math.min(Math.max((clientX - box.left) * W / box.width / pw, 0), 1); }; // 0 to 1 across the candles
}
// ---- Target or stop loss from the graph: a press gives the price at that height, and the box takes it as it is or corrected
let picked = null;
function openPick(e) {
  if (!cur || cur.preview || !data || !draw.price) return closePick();
  const v = draw.price(e.clientY), box = $('pick'); if (v == null) return closePick();
  picked = v; $('pickAt').value = v; box.hidden = false;
  const c = $('chart').getBoundingClientRect(), z = +SET.size, w = box.offsetWidth, h = box.offsetHeight, x = (e.clientX - c.left) / z, y = (e.clientY - c.top) / z;
  box.style.left = Math.max(0, Math.min(x + 14, $('chart').clientWidth - w)) + 'px'; box.style.top = (y + 12 + h > $('chart').clientHeight ? Math.max(0, y - h - 12) : y + 12) + 'px';
  draw();
}
function closePick() { if (picked == null && $('pick').hidden) return; picked = null; $('pick').hidden = true; if (data) draw(); }
function setLevel(k) {
  const v = +$('pickAt').value, s = cur, was = s[k], name = k === 'target' ? 'Target' : 'Stop loss';
  if (!(v > 0)) return $('pickAt').focus();
  const put = x => { edit(() => { find(s)[k] = x; }); for (const d of dueNow()) if (d.s.name === s.name) told.add(keyOf(d)); if (quiet < Date.now()) quiet = Date.now() + 3600000; figures(); draw(); }; // the user knows what was just set: no pop-up about it
  picked = null; $('pick').hidden = true; put(v);
  const undo = Object.assign(document.createElement('button'), { type: 'button', className: 'btn', textContent: 'Undo' }), line = document.createElement('span');
  line.textContent = name + ' of ' + s.name + ' is now ' + money(v) + '. '; undo.onclick = () => { put(was ?? null); $('step').textContent = ''; };
  $('step').replaceChildren(line, undo); setTimeout(() => { if (undo.isConnected) $('step').textContent = ''; }, 12000);
}
const clockTime = t => day(t, { hour: 'numeric', minute: '2-digit', hour12: SET.hours !== '24' });

// ---- zoom and pan
const settle = () => { view = shown(); const [a, b] = limits(); if (view[0] <= a + 1e-6 && view[1] >= b - 1e-6) view = null; }; // all of the range is on screen again
function zoom(k, at = 1) { // k below 1 goes closer; `at` is the place that stays still
  if (!data) return;
  const [u0, u1] = shown(), mid = u0 + at * (u1 - u0), least = closest(k < 1 ? mid : u0), span = Math.max((u1 - u0) * k, Math.min(least, u1 - u0));
  view = [mid - at * span, mid - at * span + span];
  settle(); draw();
}
function pan(part) { // part of the width; above 0 goes back in time
  if (!data || !view) return;
  const [u0, u1] = shown(), d = part * (u1 - u0);
  view = [u0 - d, u1 - d]; settle(); draw();
}
// The candle size chosen by hand: if it does not fit what is on screen, come closer to the newest candle on screen
function setSize(id) {
  change('candle', id);
  const s = SIZES.find(z => z[0] === id); if (!s || !data) return draw();
  const pw = $('svg').clientWidth - 100, reach = REACH[s[3]], most = pw / 6 * s[1] / 375, wide = view || frame ? shown()[1] - shown()[0] : WIDTH[range];
  if (wide * 375 / s[1] < 12) pickRange(RANGES.map(r => r[0]).find(k => WIDTH[k] >= 40 * s[1] / 375) || '5y'); // too few of these candles: the next longer range
  const [u0, u1] = shown();
  if (u1 - u0 > most || u0 < -reach) { const to = Math.max(u1, -reach + Math.min(most, reach)); view = [Math.max(to - most, -reach), to]; }
  if (view) settle(); draw();
}
function showDates(e) {
  e.preventDefault();
  const a = Date.parse($('dFrom').value + 'T00:00Z') / 864e5, b = Date.parse($('dTo').value + 'T00:00Z') / 864e5;
  if (!data || !(a <= b)) return $('dSay').textContent = 'The first date must be before the second.';
  $('dSay').textContent = '';
  const go = () => {
    const c = days(), n = c.list.length, i = c.list.findIndex(d => d >= a), j = c.list.findLastIndex(d => d <= b);
    if (i < 0 || j < i) return $('dSay').textContent = 'There was no trading between these dates.';
    frame = [i - n, j - n + 1]; view = null; draw();
  };
  a < days().list[0] && !tiers.old && !tiers.failed?.old ? fetchBars('old').then(go) : go();
}
function setUpChart() {
  const svg = $('svg');
  tools();
  $('size').append(...CHOICES.map(([v, t]) => new Option(v === 'auto' ? 'Candle: automatic' : t, v))); $('size').value = SET.candle; $('size').onchange = () => setSize($('size').value);
  $('dBtn').onclick = () => { const f = $('dForm'); f.hidden = !f.hidden; $('dBtn').setAttribute('aria-expanded', !f.hidden); if (!f.hidden && data) { const c = days(), [u0, u1] = shown(), iso = i => new Date(c.list[Math.min(Math.max(c.list.length + i, 0), c.list.length - 1)] * 864e5).toISOString().slice(0, 10); $('dFrom').value = iso(Math.floor(u0 + 1e-6)); $('dTo').value = iso(Math.ceil(u1 - 1e-6) - 1); } };
  $('dForm').onsubmit = showDates;
  $('zin').onclick = () => zoom(.6); $('zout').onclick = () => { if (view) return zoom(1 / .6); if (frame) frame = null; else pickRange(RANGES[Math.min(RANGES.findIndex(r => r[0] === range) + 1, RANGES.length - 1)][0]); draw(); }; // all is seen already: the next longer range
  $('full').onclick = () => { view = frame = null; draw(); };
  svg.ondblclick = () => { view = null; picked = null; $('pick').hidden = true; draw(); };
  svg.addEventListener('wheel', e => { // a wheel or two fingers on a touchpad
    if (!data || (!view && (e.deltaY > 0 || Math.abs(e.deltaX) > Math.abs(e.deltaY)))) return; // nothing more to show: the page may scroll
    e.preventDefault();
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) pan(-e.deltaX / svg.clientWidth); else zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * (e.ctrlKey ? .01 : .004)), draw.at(e.clientX));
  }, { passive: false });
  let last = null, moved = 0, two = null, todo = null;
  svg.onpointerdown = e => { last = e.clientX; moved = 0; if (e.pointerType === 'mouse') svg.setPointerCapture(e.pointerId); };
  svg.onpointermove = e => {
    if (two || !draw.read) return;
    const held = last != null && (e.pointerType !== 'mouse' || e.buttons);
    if (held) { const d = e.clientX - last; moved += Math.abs(d); last = e.clientX; pan(d / (svg.getBoundingClientRect().width * .85)); if (e.pointerType === 'mouse' || !view) draw.read(e.clientX, e.clientY); }
    else draw.read(e.clientX, e.clientY);
  };
  svg.onpointerup = e => { if (!two && moved < 6 && draw.read && last != null && !e.button) { draw.read(e.clientX, e.clientY); openPick(e); } last = null; };
  $('pickT').onclick = () => setLevel('target'); $('pickS').onclick = () => setLevel('stop'); $('pickX').onclick = closePick;
  $('pickAt').oninput = () => { picked = +$('pickAt').value || null; if (data) draw(); }; $('pick').onkeydown = e => { if (e.key === 'Escape') closePick(); };
  addEventListener('pointerdown', e => { if (!$('pick').hidden && !$('chart').contains(e.target)) closePick(); });
  svg.onpointercancel = () => { last = null; };
  svg.onpointerleave = e => { if (e.pointerType === 'mouse') draw.read?.(null); };
  addEventListener('pointerdown', e => { if (!svg.contains(e.target)) draw.read?.(null); });
  // two fingers on a touch screen
  const gap = t => Math.max(20, Math.abs(t[0].clientX - t[1].clientX) + Math.abs(t[0].clientY - t[1].clientY) * .5), mid = t => (t[0].clientX + t[1].clientX) / 2;
  svg.addEventListener('touchstart', e => { if (e.touches.length === 2) { e.preventDefault(); two = { gap: gap(e.touches), mid: mid(e.touches) }; last = null; draw.read?.(null); } }, { passive: false });
  svg.addEventListener('touchmove', e => {
    if (!two || e.touches.length !== 2) return;
    e.preventDefault();
    const g = gap(e.touches), m = mid(e.touches), k = two.gap / g, d = (m - two.mid) / (svg.getBoundingClientRect().width * .85), at = draw.at(m);
    two = { gap: g, mid: m };
    if (todo) { todo.k *= k; todo.d += d; todo.at = at; return; } // gathered up, so there is one drawing per screen refresh
    todo = { k, d, at };
    requestAnimationFrame(() => { const t = todo; todo = null; if (t.d) pan(t.d); zoom(t.k, t.at); });
  }, { passive: false });
  const done = e => { if (e.touches.length < 2) two = null; };
  svg.addEventListener('touchend', done); svg.addEventListener('touchcancel', done);
}
