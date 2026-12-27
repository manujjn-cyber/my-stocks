// Reads the Excel sheet and finds prices. Used by the page.

// The first sheet as rows of numbers and text, with the same row and column positions as in Excel.
function sheetRows(XLSX, buf) {
  const wb = XLSX.read(new Uint8Array(buf), { type: 'array', cellNF: true, raw: true });
  const ws = wb.Sheets[wb.SheetNames[0]], rows = [];
  if (!ws || !ws['!ref']) return rows;
  const rg = XLSX.utils.decode_range(ws['!ref']);
  for (let r = 0; r <= Math.min(rg.e.r, rg.s.r + 2000); r++) {
    rows[r] = [];
    for (let c = rg.s.c; c <= Math.min(rg.e.c, rg.s.c + 40); c++) {
      const x = ws[XLSX.utils.encode_cell({ r, c })];
      if (x?.v == null) continue;
      rows[r][c] = typeof x.v !== 'number' ? String(x.v).trim() : x.z && XLSX.SSF.is_date(x.z) ? XLSX.SSF.format('d mmm yyyy', x.v) : x.v;
    }
  }
  return rows;
}

function toNum(v) {
  if (v == null || typeof v === 'number') return v ?? null;
  let m = v.match(/\d[\d,.]*/)?.[0].replace(/[.,]+$/, '');
  if (!m) return null;
  // Indian grouping always ends in three digits, so a last group of two after a comma is paise.
  if (/,\d{3},\d{2}$|\.\d{3}\.\d{2}$/.test(m)) m = m.slice(0, -3).replace(/[.,]/g, '') + '.' + m.slice(-2);
  m = m.replace(/,/g, '');
  return isNaN(m) ? null : +m;
}

const KINDS = [
  ['time', /time|duration|period|tenure|horizon|validity|expiry|till|until|(end|target|exit).*date/i, /trade|update/i],
  ['date', /(^|[^a-z])date([^a-z]|$)/i, /update/i],
  ['target', /target|tgt/i],
  ['stop', /stop|loss|^\s*s\.?\s*l\.?\s*$/i, /profit|gain|real/i],
  ['qty', /qty|quantity|units|no\.? of shares|^\s*shares\s*$/i, /value/i],
  ['buy', /buy|bought|purchase|avg|average|cost|entry/i, /date|value|amount/i],
  ['name', /stock|name|symbol|scrip|share|company/i],
];
const kindOf = t => KINDS.find(([, re, not]) => re.test(t) && !not?.test(t))?.[0];

// Finds the columns by their headings, in any order. Without headings: name, buy, target, stop loss, time, quantity, buying date.
function fromTable(rows) {
  let col = null, head = -1;
  const start = rows.findIndex(r => r?.some(v => v != null && v !== ''));
  for (let r = Math.max(start, 0); r <= start + 10 && r < rows.length && !col; r++) {
    const f = {};
    (rows[r] || []).forEach((v, c) => { const k = typeof v === 'string' && kindOf(v); if (k && f[k] == null) f[k] = c; });
    if (f.name != null && Object.keys(f).length >= 3) { col = f; head = r; }
  }
  if (!col) {
    const c = Math.max(0, rows[start]?.findIndex(v => v != null && v !== '') ?? 0);
    col = { name: c, buy: c + 1, target: c + 2, stop: c + 3, time: c + 4, qty: c + 5, date: c + 6 };
    head = /^[^\dA-Za-z]*\d[\d,.]*$/.test(rows[start]?.[c + 1] ?? '') ? start - 1 : start;
  }
  const unit = (String(rows[head]?.[col.time] ?? '').match(/day|week|month|year/i) || [''])[0].toLowerCase();
  const list = [];
  for (let r = head + 1; r < rows.length; r++) {
    const row = rows[r] || [], name = String(row[col.name] ?? '').trim();
    if (!name) continue;
    let t = row[col.time] ?? '';
    if (unit && /^\d+$/.test(t)) t = t + ' ' + unit + (+t === 1 ? '' : 's');
    list.push({ name, qty: toNum(row[col.qty]), buy: toNum(row[col.buy]), target: toNum(row[col.target]), stop: toNum(row[col.stop]), time: String(t).trim(), date: isoDate(row[col.date]), row: r });
  }
  return { list, col, head };
}

// '27 Dec 2026', '27/12/2026' (day first), '27-12-26' or '2026-12-27' -> '2026-12-27'; anything else -> ''
function isoDate(v) {
  const t = String(v ?? '').trim();
  let m, y, mo, d;
  if ((m = t.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/))) [y, mo, d] = [+m[1], +m[2], +m[3]];
  else if ((m = t.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?!\d)/))) [d, mo, y] = [+m[1], +m[2], +m[3]];
  else if ((m = t.match(/^(\d{1,2})(?:st|nd|rd|th)?[-\s]*([a-z]{3})[a-z]*[-\s,.]*(\d{4}|\d{2})(?!\d)/i))) [d, mo, y] = [+m[1], 'janfebmaraprmayjunjulaugsepoctnovdec'.indexOf(m[2].toLowerCase()) / 3 + 1, +m[3]];
  else return '';
  if (y < 100) y += 2000;
  const x = new Date(y, mo - 1, d);
  return Number.isInteger(mo) && x.getMonth() === mo - 1 && x.getDate() === d ? `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}` : '';
}

// '6 months', '1 year 2 months', '6 months 2 days 5 hours 20 minutes' -> amounts; null if it is something else
function readSpan(t) {
  const o = { months: 0, days: 0, minutes: 0 };
  let any = false;
  for (const [, n, u] of String(t).toLowerCase().matchAll(/(\d+(?:\.\d+)?)\s*(years?|yrs?|y|months?|mths?|mon|mo|m|weeks?|wks?|w|days?|d|hours?|hrs?|h|minutes?|mins?)(?![a-z])/g)) {
    any = true;
    if (/^y/.test(u)) o.months += Math.round(n * 12);
    else if (/^mi/.test(u)) o.minutes += +n;
    else if (/^m/.test(u)) { o.months += Math.floor(n); o.days += Math.round(n % 1 * 30); }
    else if (/^w/.test(u)) o.days += Math.round(n * 7);
    else if (/^d/.test(u)) { o.days += Math.floor(n); o.minutes += Math.round(n % 1 * 1440); }
    else o.minutes += Math.round(n * 60);
  }
  return any ? o : null;
}

const plusMonths = (d, n) => { // 31 Aug + 6 months = 28 Feb
  const x = new Date(d); x.setDate(1); x.setMonth(x.getMonth() + n);
  x.setDate(Math.min(d.getDate(), new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate()));
  return x;
};

// What to show for a stock's time: a heading and the smaller rest.
// The last day counts in full, so 6 months bought today starts at 6 months.
function timeLeft(s, now) {
  const words = a => a.filter(x => x[0]).map(([n, w]) => n + ' ' + w + (n === 1 ? '' : 's'));
  const split = (mo, d, mi) => words([[Math.floor(mo / 12), 'year'], [mo % 12, 'month'], [d + Math.floor(mi / 1440), 'day'], [Math.floor(mi % 1440 / 60), 'hour'], [mi % 60, 'minute']]);
  const until = isoDate(s.time), span = until ? null : readSpan(s.time);
  if (!until && !span) return { head: s.time || '–', rest: [] };
  if (!until && !s.date) { const [head, ...rest] = split(span.months, span.days, span.minutes); return { head: head || s.time, rest, ask: true }; }
  const [y, m, d] = (until || s.date).split('-').map(Number);
  let end = new Date(y, m - 1, d);
  if (span) end = plusMonths(end, span.months);
  end.setDate(end.getDate() + 1 + (span?.days || 0));
  if (span) end.setMinutes(end.getMinutes() + span.minutes);
  if (end - now < 60000) return { head: 'Time over', rest: [], left: true, over: true };
  let mo = (end.getFullYear() - now.getFullYear()) * 12 + end.getMonth() - now.getMonth();
  if (plusMonths(now, mo) > end) mo--;
  const mins = Math.floor((end - plusMonths(now, mo)) / 60000);
  const [head, ...rest] = split(mo, 0, mins);
  return { head, rest, left: true };
}

// The rows that the app puts into a new Stocks.xlsx
const SAMPLES = ['RELIANCE,1180,1400,1100', 'TCS,2400,2900,2200', 'HDFC Bank,840,1000,780', 'Infosys,1050,1300,970', 'Tata Steel,150,190,138'];
const isSampleRow = s => SAMPLES.includes([s.name, s.buy, s.target, s.stop].join());
const isSample = list => list.length === SAMPLES.length && list.every(isSampleRow); // only the untouched set is ever replaced without asking
const readStocks = (XLSX, buf) => fromTable(sheetRows(XLSX, buf)).list;

// ---- Prices. Each website is one reader; they take turns when one does not answer.
const found = {};   // Excel name -> Yahoo symbol, once matched
const foundMc = {}; // Excel name -> Moneycontrol code
const known = {};   // Excel name -> { nse, company }
const YEAR = 366 * 86400, fresh = p => p.length > 1 && Date.now() / 1000 - p.at(-1).t < 20 * 86400;
const candle = (t, o, h, l, c) => ({ t, c, o: o ||= c, h: Math.max(h || c, o, c), l: Math.min(l || c, o, c) }); // a missing value falls back to the close
const bare = name => name.toUpperCase().replace(/^(NSE|BSE)\s*:\s*/, '').trim();
const isSymbol = s => /^[A-Z0-9&-]+$/.test(s);
const bseCode = name => name.match(/\(BSE (\d{6})\)$/)?.[1]; // a stock picked from the search as its BSE listing: 'Alps Infosys (BSE 531924)'
const isListing = h => h.ticker && !/-(RE|PP|W|CCPS|DVR)\d*$/i.test(h.ticker); // leaves out rights and part-paid papers
const plain = name => name.replace(/\b(ltd|limited)\b\.?/gi, '').trim();

async function fromYahoo(name, get) {
  if (bseCode(name)) return null; // Yahoo knows BSE stocks by other names
  const chart = async sym => {
    const j = await get('api/chart?s=' + encodeURIComponent(sym));
    const r = j?.chart?.result?.[0], q = r?.indicators?.quote?.[0];
    if (!r?.timestamp || !q?.close || r.meta.regularMarketPrice == null) return null;
    const points = r.timestamp.map((t, i) => candle(t, q.open?.[i], q.high?.[i], q.low?.[i], q.close[i])).filter(p => p.c != null);
    if (!fresh(points)) return null; // an old, renamed symbol can still answer with stale prices
    found[name] = sym;
    const company = r.meta.longName || r.meta.shortName || sym;
    known[name] = { nse: /\.NS$/.test(sym) ? sym.slice(0, -3) : null, company };
    return { points, price: r.meta.regularMarketPrice, time: r.meta.regularMarketTime, currency: r.meta.currency, company, exchange: r.meta.fullExchangeName || r.meta.exchangeName };
  };
  if (found[name]) { const d = await chart(found[name]); if (d) return d; }
  const s = bare(name);
  let d = null;
  if (/\.(NS|BO)$/.test(s)) d = await chart(s);
  else if (isSymbol(s) && !/^\d+$/.test(s)) d = await chart(s + '.NS');
  if (d) return d;
  const hits = [];
  for (const q of new Set([name.trim(), plain(name)])) {
    const j = q && await get('api/search?q=' + encodeURIComponent(q));
    for (const x of j?.quotes || []) if (x.symbol && (x.quoteType === 'EQUITY' || x.quoteType === 'ETF')) hits.push(x);
    if (hits.some(x => x.exchange === 'NSI')) break;
  }
  // NSE first. BSE listings here often have only a few weeks of history, so try the same symbol on NSE before them.
  const nse = hits.find(x => x.exchange === 'NSI'), bse = hits.find(x => x.exchange === 'BSE');
  const tries = [nse?.symbol, bse?.symbol.replace(/\.BO$/, '.NS'), bse?.symbol, !nse && !bse && hits[0]?.symbol];
  for (const sym of new Set(tries.filter(Boolean))) if ((d = await chart(sym))) return d;
  return isSymbol(s) && !/^\d+$/.test(s) ? chart(s + '.BO') : null;
}

async function fromMoneycontrol(name, get) {
  const chart = async (code, company) => {
    const j = await get('api/mc?s=' + encodeURIComponent(code));
    if (j?.s !== 'ok' || !j.t?.length) return null;
    const from = Date.now() / 1000 - YEAR;
    const points = j.t.map((t, i) => candle(t, j.o[i], j.h[i], j.l[i], j.c[i])).filter(p => p.c != null && p.t > from);
    if (!fresh(points)) return null;
    foundMc[name] = [code, company];
    const last = points.at(-1);
    return { points, price: last.c, time: last.t, dayOnly: true, currency: 'INR', company: company || known[name]?.company || code, exchange: /^\d+$/.test(code) ? 'BSE' : 'NSE' };
  };
  let d = null;
  if (bseCode(name)) return chart(bseCode(name), name.replace(/\s*\(BSE \d+\)$/, ''));
  if (foundMc[name] && (d = await chart(...foundMc[name]))) return d;
  if (known[name]?.nse && (d = await chart(known[name].nse, known[name].company))) return d;
  const s = bare(name).replace(/\.(NS|BO)$/, '');
  if (isSymbol(s) && (d = await chart(s))) return d;
  const q = plain(name), hits = await get('api/mcfind?q=' + encodeURIComponent(q)) || [];
  const same = h => plain(h.full_name || '').toLowerCase() === q.toLowerCase();
  const stock = hits.filter(isListing);
  const order = [...stock.filter(h => h.exchange === 'NSE' && same(h)), ...stock.filter(h => h.exchange === 'NSE'), ...stock.filter(h => h.exchange === 'BSE')];
  for (const h of [...new Set(order)].slice(0, 5)) if ((d = await chart(h.ticker, h.full_name))) return d;
  return null;
}

// ---- Live prices, between the full refreshes
// Trading hours in India: Monday to Friday, 9:15 to 15:30 (with a few minutes before and after)
function marketHours(now) {
  const t = new Date(now + 19800000), d = t.getUTCDay(), m = t.getUTCHours() * 60 + t.getUTCMinutes();
  return d > 0 && d < 6 && m >= 540 && m <= 940;
}
// Minute prices of the last trading day ('today') or quarter-hour prices of the last five ('week'),
// from the website in use, or the other one if it does not have them
async function getBars(name, which, get, site) {
  const inDay = p => { const m = Math.floor((p.t + 19800) % 86400 / 60); return p.c != null && m >= 555 && m <= 930; }, dayOf = p => Math.floor((p.t + 19800) / 86400);
  const lastDays = (list, n) => {
    const count = {};
    for (const p of list) count[dayOf(p)] = (count[dayOf(p)] || 0) + 1;
    // A website can add a single stray price on a Saturday or Sunday; a real special session has many.
    const days = Object.keys(count).map(Number).filter(d => (d + 4) % 7 % 6 || count[d] > 4).sort((a, b) => a - b).slice(-n);
    return list.filter(p => days.includes(dayOf(p)));
  };
  const read = {
    yahoo: async () => {
      if (!found[name]) return null;
      const u = 'https://query1.finance.yahoo.com/v8/finance/chart/' + encodeURIComponent(found[name]) + (which === 'today' ? '?range=1d&interval=1m' : '?range=5d&interval=15m');
      const r = (await get('api/get?u=' + encodeURIComponent(u)))?.chart?.result?.[0], q = r?.indicators?.quote?.[0];
      return r?.timestamp && q?.close ? r.timestamp.map((t, i) => candle(t, q.open?.[i], q.high?.[i], q.low?.[i], q.close[i])) : null;
    },
    mc: async () => {
      const code = foundMc[name]?.[0] || known[name]?.nse;
      if (!code) return null;
      const d = Math.floor(Date.now() / 86400000) * 86400, u = 'https://priceapi.moneycontrol.com/techCharts/indianMarket/stock/history?currencyCode=INR&symbol=' + encodeURIComponent(code) + '&resolution=' + (which === 'today' ? 1 : 15) + '&from=' + (d - 12 * 86400) + '&to=' + (d + 86400) + '&countback=' + (which === 'today' ? 400 : 160);
      const j = await get('api/get?u=' + encodeURIComponent(u));
      return j?.s === 'ok' ? j.t.map((t, i) => candle(t, j.o[i], j.h[i], j.l[i], j.c[i])) : null;
    },
  };
  const own = () => listing[name] || (bseCode(name) ? { ex: 'BSE', code: bseCode(name) } : known[name]?.nse ? { ex: 'NSE', code: known[name].nse } : foundMc[name] ? { ex: /^\d+$/.test(foundMc[name][0]) ? 'BSE' : 'NSE', code: foundMc[name][0] } : null);
  read.groww = async () => {
    const l = own(); if (!l) return null;
    const j = await get(via(growwChart(l.ex, l.code) + (which === 'today' ? '/daily?intervalInMinutes=1' : '?intervalInMinutes=15&startTimeInMillis=' + (wholeDay() - 10 * 864e5) + '&endTimeInMillis=' + (wholeDay() + 864e5))));
    return (j?.candles || []).map(k => candle(k[0], k[1], k[2], k[3], k[4]));
  };
  read.cnbc = async () => {
    const l = own(); if (!l || l.ex !== 'NSE') return null;
    const j = await get(via('https://ts-api.cnbc.com/harmony/app/charts/5D.json?symbol=' + cnbcCode(l.code)));
    return (j?.barData?.priceBars || []).map(k => candle(k.tradeTimeinMills / 1000, +k.open, +k.high, +k.low, +k.close));
  };
  for (const s of [...SITES.map(x => x.id)].sort((a, b) => (b === site) - (a === site))) {
    try { const list = lastDays((await read[s]() || []).filter(inDay), which === 'today' ? 1 : 5); if (list.length > 1) return Object.assign(list, { site: SITES.find(x => x.id === s).name }); } catch {}
  }
  throw Error('none');
}
// A live price goes into its minute, or starts the next one
function addMinute(points, q) {
  const min = Math.floor(q.time / 60) * 60, last = points.at(-1);
  if (min > last.t) points.push({ t: min, o: last.c, c: q.price, h: Math.max(last.c, q.price), l: Math.min(last.c, q.price) });
  else if (min === Math.floor(last.t / 60) * 60) { last.c = q.price; last.h = Math.max(last.h, q.price); last.l = Math.min(last.l, q.price); }
}
// The latest price of many stocks in one small request: Map of Yahoo symbol -> { price, time, high, low }
async function liveYahoo(symbols, get) {
  const out = new Map();
  for (let i = 0; i < symbols.length; i += 20) {
    const j = await get('api/live?s=' + encodeURIComponent(symbols.slice(i, i + 20).join(',')));
    for (const r of j?.spark?.result || []) {
      const m = r.response?.[0]?.meta;
      if (m?.regularMarketPrice != null) out.set(r.symbol, { price: m.regularMarketPrice, time: m.regularMarketTime, high: m.regularMarketDayHigh, low: m.regularMarketDayLow, currency: m.currency });
    }
  }
  return out;
}
async function liveMoneycontrol(code, get) {
  const j = await get('api/mclive?s=' + encodeURIComponent(code));
  return j?.s === 'ok' && j.c?.length ? { price: j.c.at(-1), time: j.t.at(-1), currency: 'INR' } : null;
}
// Puts a live price into the day's candle, or starts the candle of a new day
function addLive(points, q) {
  const dayOf = t => Math.floor((t + 19800) / 86400), last = points.at(-1);
  if (dayOf(q.time) < dayOf(last.t)) return;
  if (dayOf(q.time) > dayOf(last.t)) points.push({ t: q.time, o: q.price, c: q.price, h: q.high || q.price, l: q.low || q.price });
  else { last.c = q.price; last.h = Math.max(last.h, q.price, q.high || 0); last.l = Math.min(last.l, q.price, q.low || Infinity); }
}

// Every stock on NSE and BSE that fits the words, from both websites together
async function searchStocks(q, get) {
  const [mc, y] = await Promise.allSettled([get('api/mcfind?q=' + encodeURIComponent(q)), get('api/search?q=' + encodeURIComponent(q))]);
  if (mc.status === 'rejected' && y.status === 'rejected') throw Error('No website answered. Check the internet connection.');
  const out = new Map(), put = (exchange, code, company) => { const k = exchange + code; if (!out.has(k)) out.set(k, { exchange, code, company, name: exchange === 'NSE' ? code : /^\d{6}$/.test(code) ? `${company} (BSE ${code})` : code + '.BO' }); };
  const quotes = (y.value?.quotes || []).filter(x => x.quoteType === 'EQUITY' || x.quoteType === 'ETF');
  const S = q.trim().toUpperCase();
  for (const x of quotes) if (/\.NS$/.test(x.symbol)) put('NSE', x.symbol.slice(0, -3), x.longname || x.shortname || x.symbol);
  for (const h of Array.isArray(mc.value) ? mc.value : []) if (isListing(h) && (h.exchange === 'NSE' || h.exchange === 'BSE')) put(h.exchange, h.ticker, h.full_name || h.symbol);
  if (!mc.value?.length) for (const x of quotes) if (/\.BO$/.test(x.symbol)) put('BSE', x.symbol.slice(0, -3), x.longname || x.shortname || x.symbol);
  const rank = r => (r.code === S ? 0 : r.company.toUpperCase().startsWith(S) ? 1 : r.code.startsWith(S) ? 2 : 3) + (r.exchange === 'BSE' ? .5 : 0);
  return [...out.values()].sort((a, b) => rank(a) - rank(b));
}

// Groww and CNBC go by the exchange's own code, so a company name is first looked up.
const via = url => 'api/get?u=' + encodeURIComponent(url);
const listing = {}; // Excel name -> { ex, code, company } that has answered
async function byCode(name, get, chart) {
  const tryOne = async (ex, code, company) => {
    const d = await chart(ex, code);
    if (!d || !fresh(d.points)) return null;
    listing[name] = { ex, code, company: company || known[name]?.company };
    return { currency: 'INR', exchange: ex, company: listing[name].company || code, ...d };
  };
  let d = null;
  const l = listing[name], b = bseCode(name) || bare(name).match(/^\d{6}$/)?.[0];
  if (l && (d = await tryOne(l.ex, l.code, l.company))) return d;
  if (b) return tryOne('BSE', b, name.replace(/\s*\(BSE \d+\)$/, ''));
  if (known[name]?.nse && (d = await tryOne('NSE', known[name].nse, known[name].company))) return d;
  const s = bare(name).replace(/\.(NS|BO)$/, '');
  if (isSymbol(s) && (d = await tryOne('NSE', s))) return d;
  const q = plain(name).toLowerCase(), hits = (await searchStocks(plain(name), get)).filter(h => !/\.BO$/.test(h.name));
  hits.sort((x, y) => (plain(y.company).toLowerCase() === q) - (plain(x.company).toLowerCase() === q) || (y.exchange === 'NSE') - (x.exchange === 'NSE'));
  for (const h of hits.slice(0, 5)) if ((d = await tryOne(h.exchange, h.code, h.company))) return d;
  return null;
}
const wholeDay = () => Math.floor(Date.now() / 86400000) * 86400000;

const growwChart = (ex, code) => 'https://groww.in/v1/api/charting_service/v2/chart/exchange/' + ex + '/segment/CASH/' + encodeURIComponent(code);
async function growwNow(l, get) {
  const q = await get(via('https://groww.in/v1/api/stocks_data/v1/tr_live_prices/exchange/' + l.ex + '/segment/CASH/' + encodeURIComponent(l.code) + '/latest'));
  return q?.ltp ? { price: q.ltp, time: q.lastTradeTime || Math.floor(q.tsInMillis > 1e11 ? q.tsInMillis / 1000 : q.tsInMillis), high: q.high, low: q.low, currency: 'INR' } : null;
}
const fromGroww = (name, get) => byCode(name, get, async (ex, code) => {
  const j = await get(via(growwChart(ex, code) + '?intervalInMinutes=1440&startTimeInMillis=' + (wholeDay() - 370 * 864e5) + '&endTimeInMillis=' + (wholeDay() + 864e5)));
  if (!j?.candles?.length) return null;
  const points = j.candles.map(k => candle(k[0], k[1], k[2], k[3], k[4])).filter(p => p.c != null && p.t > Date.now() / 1000 - YEAR), last = points.at(-1);
  const q = last && fresh(points) ? await growwNow({ ex, code }, get).catch(() => null) : null;
  if (q) addLive(points, q);
  return { points, price: q?.price ?? last?.c, time: q?.time ?? last?.t, dayOnly: !q };
});

const cnbcCode = code => encodeURIComponent(code + '-IN');
const cnbcNum = v => +String(v ?? '').replace(/,/g, '') || null;
async function cnbcNow(l, get) {
  const j = await get(via('https://quote.cnbc.com/quote-html-webservice/restQuote/symbolType/symbol?symbols=' + cnbcCode(l.code) + '&requestMethod=itv&noform=1&partnerId=2&fund=1&exthrs=1&output=json')), q = j?.FormattedQuoteResult?.FormattedQuote?.[0], at = /T\d/.test(q?.last_time || '') ? Date.parse(q.last_time.replace(/([+-]\d\d)(\d\d)$/, '$1:$2')) / 1000 : NaN;
  return cnbcNum(q?.last) && at ? { price: cnbcNum(q.last), time: Math.floor(at), high: cnbcNum(q.high), low: cnbcNum(q.low), currency: 'INR' } : null;
}
const fromCnbc = (name, get) => byCode(name, get, async (ex, code) => {
  if (ex !== 'NSE') return null;
  const j = await get(via('https://ts-api.cnbc.com/harmony/app/charts/1Y.json?symbol=' + cnbcCode(code)));
  const points = (j?.barData?.priceBars || []).map(k => { const [, y, m, d] = k.tradeTime.match(/^(\d{4})(\d\d)(\d\d)/); return candle(Date.UTC(y, m - 1, d, 3, 45) / 1000, +k.open, +k.high, +k.low, +k.close); }).filter(p => p.c && p.t > Date.now() / 1000 - YEAR), last = points.at(-1);
  if (!last) return null;
  const q = await cnbcNow({ ex, code }, get).catch(() => null);
  if (q) addLive(points, q);
  return { points, price: q?.price ?? last.c, time: q?.time ?? last.t, dayOnly: !q };
});

const SITES = [
  { id: 'yahoo', name: 'Yahoo Finance', read: fromYahoo },
  { id: 'groww', name: 'Groww', read: fromGroww, now: growwNow },
  { id: 'mc', name: 'Moneycontrol', read: fromMoneycontrol },
  { id: 'cnbc', name: 'CNBC', read: fromCnbc, now: cnbcNow },
];

// Asks the chosen website first, then the others. The answer says which one it came from and which ones failed.
async function getPrices(name, get, first) {
  const order = [...SITES].sort((a, b) => (b.id === first) - (a.id === first)), failed = [];
  for (const s of order) {
    try {
      const d = await s.read(name, get);
      if (d) return { ...d, site: s.id, siteName: s.name, failed };
      failed.push({ name: s.name, why: 'does not have this stock' });
    } catch { failed.push({ name: s.name, why: 'did not answer' }); }
  }
  throw Error(failed.every(f => f.why !== 'did not answer') ? 'notfound' : 'net');
}

if (typeof module !== 'undefined') module.exports = { marketHours, addLive, liveYahoo, searchStocks, readStocks, getPrices, fromMoneycontrol, SITES, timeLeft, isoDate, readSpan };
