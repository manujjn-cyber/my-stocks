// The chart: ranges (Today to 1 year), candles or a line, zoom and pan.
// `base` is the row of points that the range is made of: days for 1M to 1Y, minutes for Today, quarter hours for 1W.
// `view` is the part of it on screen, [from, to] counted in points; null means the whole range as chosen.

const RANGES = [['today', 'Today'], ['week', '1W'], ['1m', '1M'], ['3m', '3M'], ['6m', '6M'], ['1y', '1Y']];
const DAYS = { '1m': 31, '3m': 92, '6m': 183 };
let range = '1y', view = null, bars = null, barsBusy = 0;
try { if (RANGES.some(r => r[0] === localStorage.range)) range = localStorage.range; } catch {}
const intraday = () => range === 'today' || range === 'week';
const istDay = t => Math.floor((t + 19800) / 86400), istSec = t => (t + 19800) % 86400;

function base() {
  if (!data) return null;
  if (!intraday()) return data.points;
  return bars && bars.name === cur.name && bars.range === range ? bars.points : null;
}
function preset(b) { // the part of `b` that the chosen range means
  if (!DAYS[range]) return [0, b.length];
  const from = b.at(-1).t - DAYS[range] * 86400;
  return [Math.max(0, b.findIndex(p => p.t >= from)), b.length];
}
function shown(b) {
  if (!view) return preset(b);
  const span = Math.min(Math.max(view[1] - view[0], Math.min(8, b.length)), b.length), v0 = Math.min(Math.max(view[0], 0), b.length - span);
  return [v0, v0 + span];
}

// Joins points into bigger candles. `keyOf` says which candle a point belongs to.
function join(b, keyOf) {
  const out = [];
  let key = null;
  b.forEach((p, i) => {
    const k = keyOf(p), g = out.at(-1);
    if (g && k === key) { g.h = Math.max(g.h, p.h); g.l = Math.min(g.l, p.l); g.c = p.c; g.to = p.t; g.i1 = i; }
    else out.push({ ...p, to: p.t, i0: i, i1: i });
    key = k;
  });
  return out;
}
const stepOf = b => { let m = 60; for (let i = 1; i < b.length; i++) { const d = Math.round((b[i].t - b[i - 1].t) / 60); if (d > 0 && d < m) m = d; } return [1, 2, 3, 5, 10, 15, 30, 60].findLast(x => x <= m) || 1; }; // minutes between two points
// Candles big enough to be seen: the smallest step that leaves each at least about 3 points of width
function candles(b, count, pw) {
  const fits = n => pw / (count / n) >= 2.9;
  if (intraday()) {
    const one = stepOf(b), step = [1, 2, 3, 5, 10, 15, 30, 60].filter(m => m >= one).find(m => fits(m / one)) || 60;
    return { list: join(b, p => istDay(p.t) * 10000 + Math.floor((istSec(p.t) - 33300) / 60 / step)), n: step / one, name: step === 60 ? '1 hour' : step + (step === 1 ? ' minute' : ' minutes') };
  }
  const week = SET.candle === 'week' || (SET.candle === 'auto' && !fits(1));
  return week ? { list: join(b, p => Math.floor((istDay(p.t) + 3) / 7)), n: 5, name: '1 week' } : { list: join(b, p => p.t), n: 1, name: '1 day' };
}

function tools() {
  $('ranges').replaceChildren(...RANGES.map(([k, t]) => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = t; b.setAttribute('aria-pressed', k === range);
    b.onclick = () => { range = k; view = null; try { localStorage.range = k; } catch {} tools(); draw(); if (intraday()) loadBars(); };
    return b;
  }));
}

async function loadBars() {
  const s = cur, r = range, id = ++barsBusy;
  if (!data || !intraday()) return;
  try {
    const got = await getBars(s.name, r, apiGet, data.site);
    if (id !== barsBusy || s !== cur || r !== range) return;
    const old = base(), atEnd = view && old && view[1] >= old.length - 1.5, grown = old ? got.length - old.length : 0;
    bars = { name: s.name, range: r, points: got, read: Date.now() };
    if (atEnd && grown > 0) view = [view[0] + grown, view[1] + grown];
    say(''); draw();
  } catch {
    if (id === barsBusy && s === cur && r === range && !base()) { $('svg').replaceChildren(); $('kind').textContent = ''; say('The websites did not give the ' + (r === 'today' ? 'minute' : 'week') + ' prices of this stock now. Choose 1M or longer.'); }
  }
}

function draw() {
  const svg = $('svg');
  if (!data || !cur) return;
  const b = base();
  if (!b) { svg.replaceChildren(); $('kind').textContent = ''; say('Loading…'); return; }
  if ($('msg').textContent === 'Loading…') say('');
  const W = svg.clientWidth, H = svg.clientHeight, R = W < 520 ? 92 : 108, T = 26, B = 26, pw = W - R, ph = H - T - B;
  if (pw < 60 || ph < 60) return;
  const [v0, v1] = shown(b), count = v1 - v0, slot = pw / count, line = SET.chart === 'line', whole = !view && range === '1y';
  const all = line ? { list: join(b, p => p.t), n: 1, name: '' } : candles(b, count, pw);
  const p = all.list.filter(g => g.i1 + 1 > v0 && g.i0 < v1);
  const x = g => ((g.i0 + g.i1 + 1) / 2 - v0) * slot;

  // The whole year shows buying price, target and stop loss always. Closer in, the candles fill the height, and a line outside is named at the edge.
  const lines = [['Target', cur.target, '--target'], ['Buy', cur.buy, '--buy'], ['Stop', cur.stop, '--stop']].filter(l => l[1] != null && SET.lines === 'yes');
  let lo = Math.min(...p.map(a => a.l), ...(whole ? lines.map(l => l[1]) : [])), hi = Math.max(...p.map(a => a.h), ...(whole ? lines.map(l => l[1]) : []));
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

  // time scale: the finest set of labels that has room
  const from = Math.max(0, Math.ceil(v0)), to = Math.min(b.length, Math.floor(v1)), need = 60;
  const ticks = [];
  if (intraday() && (range === 'today' || count * stepOf(b) <= 600)) {
    const per = stepOf(b), m = [5, 10, 15, 30, 60, 120].filter(k => k >= per).find(k => k / per * slot >= need) || 120;
    for (let i = from; i < to; i++) if (Math.floor(istSec(b[i].t) / 60) % m === 0) ticks.push([i, day(b[i].t, { hour: 'numeric', minute: '2-digit', hour12: SET.hours !== '24' })]);
  } else if (intraday()) {
    for (let i = Math.max(from, 0); i < to; i++) if (!i || istDay(b[i].t) !== istDay(b[i - 1].t)) ticks.push([i, day(b[i].t, { day: 'numeric', month: 'short' })]);
  } else if (count > 130) {
    for (let i = Math.max(from, 1); i < to; i++) if (day(b[i].t, { month: 'numeric' }) !== day(b[i - 1].t, { month: 'numeric' })) ticks.push([i, day(b[i].t, { month: 'short', year: '2-digit' })]);
  } else {
    const k = [1, 2, 5, 10, 15, 20, 30].find(n => n * slot >= need) || 30;
    for (let i = from; i < to; i++) if (i % k === 0) ticks.push([i, day(b[i].t, { day: 'numeric', month: 'short' })]);
  }
  let end = -need;
  for (const [i, t] of ticks) { const X = (i + .5 - v0) * slot; if (X > 20 && X < pw - 20 && X - end >= need) { out.push(N('text', { x: X, y: H - 7, 'text-anchor': 'middle' }, t)); end = X; } }

  // buying price, target, stop loss
  const lab = lines.map(l => ({ l, v: l[1], at: Math.min(Math.max(y(l[1]), T + 4), T + ph) })).sort((a, c) => c.v - a.v);
  for (let i = 1; i < lab.length; i++) lab[i].at = Math.max(lab[i].at, lab[i - 1].at + 16);
  const over = lab.length ? lab.at(-1).at - (T + ph) : 0;
  if (over > 0) { lab.at(-1).at -= over; for (let i = lab.length - 2; i >= 0; i--) lab[i].at = Math.min(lab[i].at, lab[i + 1].at - 16); }
  for (const { l: [n, v, c], at } of lab) {
    const off = v > hi ? ' ↑' : v < lo ? ' ↓' : '';
    if (!off) out.push(N('line', { x1: 0, x2: pw, y1: y(v), y2: y(v), stroke: `var(${c})`, 'stroke-width': 1.5, 'stroke-dasharray': '6 4' }));
    out.push(N('text', { x: pw + 6, y: at + 4, style: `fill:var(${c});font-weight:600` }, n + ' ' + v.toLocaleString('en-IN', { maximumFractionDigits: v < 100 ? 2 : 0 }) + off));
  }

  // candles: green when the close is at or above the open, red when below
  if (line) plot.append(N('path', { d: 'M' + p.map(a => x(a).toFixed(1) + ' ' + y(a.c).toFixed(1)).join('L'), fill: 'none', stroke: 'var(--ink)', 'stroke-width': 1.8, 'stroke-linejoin': 'round' }));
  else {
    const w = slot * all.n, bw = Math.max(1.8, Math.min(16, w * .68)), wick = { up: '', down: '' }, body = { up: '', down: '' };
    for (const a of p) {
      const s = a.c >= a.o ? 'up' : 'down', X = x(a), t = y(Math.max(a.o, a.c)), e = Math.max(y(Math.min(a.o, a.c)), t + 1);
      wick[s] += `M${X.toFixed(2)} ${y(a.h).toFixed(1)}V${y(a.l).toFixed(1)}`;
      body[s] += `M${(X - bw / 2).toFixed(2)} ${t.toFixed(1)}h${bw.toFixed(2)}V${e.toFixed(1)}h${(-bw).toFixed(2)}z`;
    }
    for (const [s, c] of [['up', 'var(--up)'], ['down', 'var(--down)']]) plot.append(N('path', { d: wick[s] || 'M0 0', stroke: c, 'stroke-width': w < 5 ? .9 : 1.3, fill: 'none' }), N('path', { d: body[s] || 'M0 0', fill: c }));
  }
  out.push(plot, ...top);

  // what is on screen, in words
  const D = (t, o) => day(t, { day: 'numeric', month: 'short', ...o }), a0 = b[from], a1 = b[to - 1] || b.at(-1);
  const today = istDay(b.at(-1).t) === istDay(Date.now() / 1000);
  const what = view ? (range === 'today' ? D(a0.t) + ', ' + clockTime(a0.t) + ' to ' + clockTime(a1.t) : D(a0.t, { year: 'numeric' }) + ' to ' + D(a1.t, { year: 'numeric' }))
    : range === 'today' ? (today ? 'Today' : 'Last trading day, ' + D(b.at(-1).t, { year: 'numeric' })) : { week: 'Last 5 trading days', '1m': '1 month', '3m': '3 months', '6m': '6 months', '1y': '1 year' }[range];
  $('kind').textContent = what + (line ? ', closing prices' : ', each candle is ' + all.name) + (b.site && b.site !== data.siteName ? ', from ' + b.site : '');
  $('full').disabled = !view; $('zin').disabled = count <= 8; $('zout').disabled = count >= b.length;

  // reading one candle
  const g = N('g', { visibility: 'hidden' }), vl = N('line', { y1: T, y2: T + ph, stroke: '#d9b06a' }), bg = N('rect', { y: 0, height: 22, rx: 8, fill: '#fff8ea', stroke: '#f0cf95' }), tx = N('text', { y: 15, style: 'fill:var(--ink)' });
  g.append(vl, bg, tx); out.push(g);
  svg.replaceChildren(...out);
  draw.read = clientX => {
    if (clientX == null) return g.setAttribute('visibility', 'hidden');
    const box = svg.getBoundingClientRect(), at = v0 + (clientX - box.left) * W / box.width / slot, a = p.reduce((m, c) => Math.abs((c.i0 + c.i1 + 1) / 2 - at) < Math.abs((m.i0 + m.i1 + 1) / 2 - at) ? c : m);
    const small = W < 520, n = v => small ? (a.c < 1000 ? num(v) : Math.round(v).toLocaleString('en-IN')) : num(v), X = Math.min(Math.max(x(a), 0), pw);
    vl.setAttribute('x1', X); vl.setAttribute('x2', X);
    const when = intraday() ? (range === 'today' ? '' : D(a.t) + ', ') + clockTime(a.t) : D(a.t, small ? {} : { year: 'numeric' }) + (a.to === a.t ? '' : ' – ' + D(a.to));
    tx.textContent = line ? when + '  ' + money(a.c, data.currency) : small ? `${when}  O ${n(a.o)} H ${n(a.h)} L ${n(a.l)} C ${n(a.c)}` : `${when}   Open ${n(a.o)}   High ${n(a.h)}   Low ${n(a.l)}   Close ${n(a.c)}`;
    const w = tx.getComputedTextLength() + 16, left = Math.max(0, Math.min(W - w, X - w / 2));
    bg.setAttribute('width', w); bg.setAttribute('x', left); tx.setAttribute('x', left + 8);
    g.setAttribute('visibility', 'visible');
  };
  draw.at = clientX => { const box = svg.getBoundingClientRect(); return Math.min(Math.max((clientX - box.left) * W / box.width / pw, 0), 1); }; // 0 to 1 across the candles
}
const clockTime = t => day(t, { hour: 'numeric', minute: '2-digit', hour12: SET.hours !== '24' });

// ---- zoom and pan
function zoom(k, at = 1) { // k below 1 goes closer; `at` is the place that stays still
  const b = base(); if (!b) return;
  const [v0, v1] = shown(b), span = Math.min(Math.max((v1 - v0) * k, Math.min(8, b.length)), b.length), mid = v0 + at * (v1 - v0);
  view = [mid - at * span, mid - at * span + span];
  view = shown(b); draw();
}
function pan(part) { // part of the width; above 0 goes back in time
  const b = base(); if (!b) return;
  const [v0, v1] = shown(b), span = v1 - v0, to = Math.min(Math.max(v0 - part * span, 0), b.length - span);
  view = [to, to + span]; draw();
}
function setUpChart() {
  const svg = $('svg');
  tools();
  $('zin').onclick = () => zoom(.6); $('zout').onclick = () => zoom(1 / .6); $('full').onclick = () => { view = null; draw(); };
  svg.ondblclick = () => { view = null; draw(); };
  svg.addEventListener('wheel', e => { // a wheel or two fingers on a touchpad
    if (!base()) return;
    e.preventDefault();
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) pan(-e.deltaX / svg.clientWidth); else zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * (e.ctrlKey ? .01 : .004)), draw.at(e.clientX));
  }, { passive: false });
  let last = null, moved = 0, two = null, todo = null;
  svg.onpointerdown = e => { last = e.clientX; moved = 0; if (e.pointerType === 'mouse') svg.setPointerCapture(e.pointerId); };
  svg.onpointermove = e => {
    if (two || !draw.read) return;
    const b = base(), held = last != null && (e.pointerType !== 'mouse' || e.buttons), zoomed = b && shown(b)[1] - shown(b)[0] < b.length;
    if (held && zoomed) { const d = e.clientX - last; moved += Math.abs(d); last = e.clientX; pan(d / (svg.getBoundingClientRect().width * .85)); if (e.pointerType === 'mouse') draw.read(e.clientX); }
    else draw.read(e.clientX);
  };
  svg.onpointerup = e => { if (!two && moved < 6 && draw.read) draw.read(e.clientX); last = null; };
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
