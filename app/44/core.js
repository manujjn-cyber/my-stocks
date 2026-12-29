// Reads the Excel sheet and finds prices. Used by the page.

// One sheet as rows of numbers and text, with the same row and column positions as in Excel.
const openBook = (XLSX, buf) => XLSX.read(new Uint8Array(buf), { type: 'array', cellNF: true, raw: true });
const sheetRows = (XLSX, buf) => rowsOfSheet(XLSX, openBook(XLSX, buf), 0);
function rowsOfSheet(XLSX, wb, at) {
  const ws = wb.Sheets[wb.SheetNames[at]], rows = [];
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
  ['lots', /^\s*(my )?purchases\s*$/i],
  ['sold', /^\s*sold\s*$/i],
  ['watch', /^\s*watched\s*$/i],
  ['group', /^\s*(my )?(group|watch ?list|category|basket)( name)?\s*$/i],
  ['flag', /^\s*(flag|colou?r)( colou?r| name)?\s*$/i],
  ['remind', /^\s*(reminder|remind me|remind|alert)( date| on| at)?\s*$/i],
  ['added', /^\s*added( on)?\s*$/i],
  ['note', /^\s*(my )?(notes?|remarks?|comments?)\s*$/i],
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
    list.push({ name, qty: toNum(row[col.qty]), buy: toNum(row[col.buy]), target: toNum(row[col.target]), stop: toNum(row[col.stop]), time: String(t).trim(), date: isoDate(row[col.date]), ...Object.fromEntries(['group', 'flag', 'remind', 'note', 'lots', 'sold', 'watch'].map(k => [k, String(row[col[k]] ?? '').trim()])), added: isoDate(row[col.added]), row: r });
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

// Time is shown in years and months only, everywhere
const UNDER_MONTH = 'Less than 1 month';
const inMonths = mo => mo < 1 ? [UNDER_MONTH] : [[Math.floor(mo / 12), 'year'], [mo % 12, 'month']].filter(x => x[0]).map(([n, w]) => n + ' ' + w + (n === 1 ? '' : 's'));

// What to show for a stock's time: a heading and the smaller rest.
// The last day counts in full, so 6 months bought today starts at 6 months. What is left is given in the nearest month.
function timeLeft(s, now) {
  const until = isoDate(s.time), span = until ? null : readSpan(s.time);
  if (!until && !span) return { head: s.time || '–', rest: [] };
  if (!until && !s.date) { const [head, ...rest] = inMonths(span.months + Math.floor((span.days + span.minutes / 1440) / 30)); return { head, rest, ask: true }; }
  const [y, m, d] = (until || s.date).split('-').map(Number);
  let end = new Date(y, m - 1, d);
  if (span) end = plusMonths(end, span.months);
  end.setDate(end.getDate() + 1 + (span?.days || 0));
  if (span) end.setMinutes(end.getMinutes() + span.minutes);
  if (end - now < 60000) return { head: 'Time over', rest: [], left: true, over: true };
  let mo = (end.getFullYear() - now.getFullYear()) * 12 + end.getMonth() - now.getMonth();
  if (plusMonths(now, mo) > end) mo--;
  if (mo > 0 && end - plusMonths(now, mo) >= 15 * 864e5) mo++;
  const [head, ...rest] = inMonths(mo);
  return { head, rest, left: true, end: +end };
}

// The last day of a stock's time as '2027-06-30', from a date or from the buying date and a span; '' if it cannot be told
function lastDay(s) {
  const end = timeLeft(s, new Date(0)).end; // far back in time, so that a time that is over still has its day
  if (!end) return '';
  const d = new Date(end - 864e5); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

// The sample stocks. Name, price of 24 Dec 2026, buying price, target, stop loss, time, quantity, buying date (days ago), group, flag, reminder [what, in days, hour, minute], note.
// When they are added on another day, the numbers and dates move along with the price and the day, so that each one still shows what its note says.
const SAMPLE = [
  ['HINDALCO', 917.5, 780, 900, 720, '6 months', 0, 103, 'Target test', 'Long term', 0, 'Target reached. The bunny holds a gold cup.'],
  ['SBIN', 1090.8, 950, 1105, 880, '6 months', 0, 78, 'Target test', 'Long term', 0, 'Near the target. The bunny cheers.'],
  ['ITC', 296.5, 330, 400, 305, '1 year', 20, 209, 'Stop loss test', 'Sell soon', 0, 'Below the stop loss. The bunny holds a stop sign.'],
  ['WIPRO', 182.13, 210, 260, 180, '1 year', 10, 179, 'Stop loss test', 'Sell soon', 0, 'Near the stop loss.'],
  ['RELIANCE', 1228.8, 1228, 1233, 1224, '1 month', 0, 3, 'Notification test', 'Watch closely', 0, 'Target and stop loss are very close to the price, so a notification comes soon after the market opens.'],
  ['ICICIBANK', 1630, 1630, 1636, 1624, '1 month', 0, 3, 'Notification test', 'Watch closely', 0, 'A notification comes soon after the market opens.'],
  ['TATASTEEL', 158.41, 158, 159, 157.8, '1 month', 0, 3, 'Notification test', 'Watch closely', 0, 'A notification comes soon after the market opens.'],
  ['INFY', 1083.5, 1083, 1088, 1079, '1 month', 4, 3, 'Notification test', 'Watch closely', 0, 'A notification comes soon after the market opens.'],
  ['YESBANK', 19.69, 18, 26, 15, '6 months', 500, 26, 'Up and down', 'Short term', 0, 'The bunny dances if the stock is up today, and is sad if it is down.'],
  ['ADANIENT', 2287.3, 2100, 2700, 1900, '6 months', 0, 54, 'Up and down', 'Short term', 0, 'The bunny dances if the stock is up today, and is sad if it is down.'],
  ['COFORGE', 2180, 2050, 2800, 1800, '6 months', 0, 83, 'Up and down', 'Short term', 0, 'The bunny dances if the stock is up today, and is sad if it is down.'],
  ['TECHM', 890.7, 1000, 1250, 800, '9 months', 5, 132, 'Up and down', 'Short term', 0, 'In loss.'],
  ['CIPLA', 1533.6, 1480, 1800, 1350, '2 months', 0, 117, 'Time test', '', 0, 'The time is over. A pop-up says so.'],
  ['NTPC', 315.25, 300, 360, 270, 4, 0, 87, 'Time test', '', 0, 'The time is written as a till date. Only a few days are left.'],
  ['LT', 4216.9, 3800, 6000, 3200, '3 years', 0, 356, 'Time test', 'Long term', 0, 'About two years are left.'],
  ['TITAN', 4783, 4500, 5800, 4000, '1 year 2 months 10 days', 0, 37, 'Time test', 'Long term', 0, 'Time written with years, months and days.'],
  ['MARUTI', 13230, 12500, 16000, 11500, '1 year', 0, 26, 'Reminder test', 'Buy more', ['Buy', 0], 'This reminder is due now, so it pops up at once.'],
  ['TRENT', 3208, 2900, 3800, 2600, '1 year', 0, 41, 'Reminder test', 'Sell soon', ['Sell', 1, 10, 0], 'This reminder pops up tomorrow at 10:00 am.'],
  ['BEL', 0, 0, 0, 0, '', 0, null, 'Reminder test', 'Buy more', ['Watch', 6, 9, 30], 'A reminder for later. It needs no prices.'],
  ['ETERNAL', 0, 0, 0, 0, '', 0, null, 'Only watching', '', 0, 'Only watching. The price boxes stay empty.'],
  ['Asian Paints', 0, 0, 0, 0, '', 0, null, 'Only watching', '', 0, 'A company name works as well as the NSE symbol.'],
  ['M&M', 0, 0, 0, 0, '', 0, null, 'Only watching', '', 0, 'A name with a special sign.'],
  ['BAJAJ-AUTO', 0, 0, 0, 0, '', 0, null, 'Only watching', '', 0, 'A name with a dash.'],
  ['TCS', 2474.9, 2300, 2900, 2100, '1 year', 5, 146, '', 'Family', 0, 'Read these notes and add your own.\n24 Dec 2026 3:45 pm: भाव 2600 के ऊपर जाए तो आधा बेचना है।'],
  ['HDFCBANK', 859.8, 800, 1000, 750, '1 year', 10, 230, '', 'Family', 0, 'A stock without a group.'],
  ['JIOFIN', 202.49, 195, 300, 170, '1 year', 0, null, '', '', 0, 'The buying date is missing, so the app asks for it.'],
  ['KOTAKBANK', 510, 500, 0, 0, '6 months', 0, 17, '', '', 0, 'The target and stop loss are missing.'],
];
const SAMPLE_GROUPS = [['Target test', 'Mint'], ['Stop loss test', 'Rose'], ['Notification test', 'Lemon'], ['Up and down', 'Sky'], ['Time test', 'Peach'], ['Reminder test', 'Lilac'], ['Only watching', 'Silver']].map(([name, colour]) => ({ name, colour, flag: '' }));
const SAMPLE_FLAGS = [['Sell soon', 'Yellow', 'man'], ['Watch closely', 'Red', 'bear'], ['Buy more', 'Purple', 'rabbit'], ['Family', 'Orange', 'cat']].map(([name, colour, shape]) => ({ name, colour, shape }));
const SAMPLE_DAY = new Date(2026, 11, 27, 9, 15); // the day of the samples that come with the app
function sampleStocks(now, price = () => 0) {
  const MON = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' '), on = n => new Date(now.getFullYear(), now.getMonth(), now.getDate() + n), text = d => d.getDate() + ' ' + MON[d.getMonth()] + ' ' + d.getFullYear();
  const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  return SAMPLE.map(([name, base, buy, target, stop, time, qty, ago, group, flag, remind, note]) => {
    const f = base && price(name) > 0 ? price(name) / base : 1, v = x => { if (!x) return null; const y = x * f, d = f === 1 ? 100 : y >= 100 ? 10 : 100; return Math.round(y * d) / d; };
    let r = '';
    if (remind) { const [act, days, h = now.getHours(), m = now.getMinutes()] = remind; r = act + ' on ' + text(on(days)) + ' ' + (h % 12 || 12) + ':' + String(m).padStart(2, '0') + (h < 12 ? ' am' : ' pm'); }
    return { name, qty: qty || null, buy: v(buy), target: v(target), stop: v(stop), time: typeof time === 'number' ? text(on(time)) : time, date: ago == null ? '' : iso(on(-ago)), group, flag, remind: r, note: 'Sample: ' + note };
  });
}
const OLD_SAMPLES = ['RELIANCE,1180,1400,1100', 'TCS,2400,2900,2200', 'HDFC Bank,840,1000,780', 'Infosys,1050,1300,970', 'Tata Steel,150,190,138']; // of the versions before 17
const isOldSample = s => OLD_SAMPLES.includes([s.name, s.buy, s.target, s.stop].join());
// A sample stock keeps its note, which begins with "Sample:"; the user can change everything else and still clear it with one press
const isSampleRow = s => isOldSample(s) || (/^Sample: /.test(s.note || '') && SAMPLE.some(r => r[0] === s.name));
const markOf = list => JSON.stringify(list.map(s => ['name', 'qty', 'buy', 'target', 'stop', 'time', 'date', 'group', 'flag', 'remind', 'note'].map(k => s[k] ?? '')));
// Only the untouched set is ever replaced without asking
const isSample = list => (list.length === OLD_SAMPLES.length && list.every(isOldSample)) || (list.length === SAMPLE.length && list.every(isSampleRow) && [markOf(sampleStocks(SAMPLE_DAY)), recall('samples')?.mark].includes(markOf(list)));
const readStocks = (XLSX, buf) => fromTable(sheetRows(XLSX, buf)).list;
// The list together with the sheet "Groups": the groups with colour and flag, the user's flags with their colour, and the saved filters
function readBook(XLSX, buf) {
  const wb = openBook(XLSX, buf), at = wb.SheetNames.findIndex((n, i) => i && /^Groups$/i.test(n)), out = { list: fromTable(rowsOfSheet(XLSX, wb, 0)).list, groups: [], flags: FIRST_FLAGS, views: [] };
  const rows = at > 0 ? rowsOfSheet(XLSX, wb, at) : [];
  if (rows[0]?.[0] !== 'Group' || rows[0]?.[4] !== 'Flag') return out;
  out.flags = [];
  for (const r of rows.slice(1)) {
    const [name, colour, gflag, , flag, fcolour, picture] = [0, 1, 2, 3, 4, 5, 6].map(i => String(r?.[i] ?? '').trim());
    if (name && !out.groups.some(g => g.name.toLowerCase() === name.toLowerCase())) out.groups.push({ name, colour, flag: gflag });
    const v = String(r?.[7] ?? '').trim();
    if (v) try { const x = JSON.parse(r[8]); if (x.f) out.views.push({ name: v, f: x.f, sort: x.sort, show: x.show }); } catch {}
    if (flag && !out.flags.some(f => f.name.toLowerCase() === flag.toLowerCase())) out.flags.push({ name: flag, colour: fcolour, shape: Object.keys(TOONS).find(k => TOONS[k].toLowerCase() === picture.toLowerCase()) || 'flag' });
  }
  return out;
}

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
// A stock that is not on NSE or BSE yet: it has no market price, so no website is asked
const notListed = name => /\b(pre[- ]?ipo|un-?listed|not listed)\b/i.test(name);
// How many letters differ between two words
function lettersOff(a, b) {
  let row = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] !== b[j - 1])); row = next; }
  return row[b.length];
}
// Is this really the company that was meant? A search on a website also gives companies that only look a little alike,
// and a wrong company would mean a wrong price and a wrong total. So the first real word of the name must be in the company's name
// (a small spelling mistake is fine), or the name must be its NSE symbol or its first letters. If not, no price is shown.
const RENAMED = { zomato: 'eternal' }; // companies known by an older name
function sameCompany(name, company, symbol) {
  const letters = t => String(t || '').toLowerCase().replace(/&/g, ' and ').replace(/\(.*?\)/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim(), tight = t => String(t || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const code = tight(String(symbol || '').replace(/\.(NS|BO)$/i, '')), mine = tight(plain(bare(name).replace(/\.(NS|BO)$/, '')));
  if (code && (code === mine || (mine.length >= 3 && isSymbol(bare(name)) && code.startsWith(mine)))) return true;
  const of = letters(plain(String(company || ''))).split(' ').filter(Boolean), want = letters(plain(name)).split(' ').filter(w => w && !/^(the|and|of|m|s)$/.test(w));
  const real = of.filter(w => w !== 'and'), first = RENAMED[want[0]] || want[0];
  if (!first || !of.length) return false;
  if (mine.length >= 2 && real.map(w => w[0]).join('').startsWith(mine)) return true; // SBI, M&M
  if (mine.length >= 2 && of.map(w => w === 'and' ? '' : w[0]).join('') === mine) return true;
  const near = w => w === first || (first.length >= 3 && w.startsWith(first)) || (w.length >= 4 && first.startsWith(w)) || (first.length >= 5 && lettersOff(first, w) <= Math.floor(first.length / 5));
  if (!real.some(near)) return false;
  // a first word that many companies share (Tata, HDFC, Bank of ...) needs a second word that fits as well
  const rest = want.slice(1).filter(w => w.length >= 3 && !/^(india|indian|company|corporation|corp|industries|enterprises|share|shares|stock|equity)$/.test(w));
  return !rest.length || rest.some(r => real.some(w => w.startsWith(r.slice(0, 4)) || r.startsWith(w.slice(0, 4)))) || real.length === 1;
}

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
    return { points, price: settled(r.meta, points.at(-1).c, points.at(-1).t), time: r.meta.regularMarketTime, currency: r.meta.currency, company, exchange: r.meta.fullExchangeName || r.meta.exchangeName };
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
    for (const x of j?.quotes || []) if (x.symbol && (x.quoteType === 'EQUITY' || x.quoteType === 'ETF') && (sameCompany(name, x.longname, x.symbol) || sameCompany(name, x.shortname, x.symbol))) hits.push(x);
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
  const stock = hits.filter(h => isListing(h) && sameCompany(name, h.full_name, h.ticker));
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
// Finer or older prices than the daily ones of the past year, from the website in use or the next one that has them:
// 'today' and 'minute' (1 minute, 1 or 7 trading days), 'quarter' (15 minutes, 60 days), 'hour' (1 hour, 1 year), 'old' (1 day, 5 years)
async function getBars(name, which, get, site) {
  if (site === 'fund') { if (which !== 'old') throw Error('one price a day'); return Object.assign([...(await fromFund(name)).older], { site: FUND_SITE }); }
  const old = which === 'old', inDay = p => { const m = Math.floor((p.t + 19800) % 86400 / 60); return p.c != null && (old || (m >= (which === 'hour' ? 510 : 555) && m <= 945)); }, dayOf = p => Math.floor((p.t + 19800) / 86400);
  const lastDays = (list, n) => {
    if (old) return list;
    const count = {};
    for (const p of list) count[dayOf(p)] = (count[dayOf(p)] || 0) + 1;
    // A website can add a single stray price on a Saturday or Sunday; a real special session has many.
    const days = new Set(Object.keys(count).map(Number).filter(d => (d + 4) % 7 % 6 || count[d] > 4).sort((a, b) => a - b).slice(-n));
    return list.filter(p => days.has(dayOf(p)));
  };
  const own = () => listing[name] || (bseCode(name) ? { ex: 'BSE', code: bseCode(name) } : known[name]?.nse ? { ex: 'NSE', code: known[name].nse } : foundMc[name] ? { ex: /^\d+$/.test(foundMc[name][0]) ? 'BSE' : 'NSE', code: foundMc[name][0] } : null);
  const read = {
    yahoo: async () => {
      if (!found[name]) return null;
      const r = (await get(via('https://query1.finance.yahoo.com/v8/finance/chart/' + encodeURIComponent(found[name]) + { today: '?range=1d&interval=1m', minute: '?range=7d&interval=1m', quarter: '?range=60d&interval=15m', hour: '?range=1y&interval=60m', old: '?range=5y&interval=1d' }[which])))?.chart?.result?.[0], q = r?.indicators?.quote?.[0];
      return r?.timestamp && q?.close ? r.timestamp.map((t, i) => candle(t, q.open?.[i], q.high?.[i], q.low?.[i], q.close[i])) : null;
    },
    mc: async () => {
      const code = foundMc[name]?.[0] || known[name]?.nse;
      if (!code) return null;
      const d = Math.floor(Date.now() / 86400000) * 86400, [step, back, count] = { today: [1, 12, 400], minute: [1, 12, 2700], quarter: [15, 95, 1600], hour: [60, 370, 2000], old: ['1D', 1830, 1300] }[which];
      const j = await get(via('https://priceapi.moneycontrol.com/techCharts/indianMarket/stock/history?currencyCode=INR&symbol=' + encodeURIComponent(code) + '&resolution=' + step + '&from=' + (d - back * 86400) + '&to=' + (d + 86400) + '&countback=' + count));
      return j?.s === 'ok' ? j.t.map((t, i) => candle(t, j.o[i], j.h[i], j.l[i], j.c[i])) : null;
    },
    groww: async () => {
      const l = own(); if (!l) return null;
      const span = { minute: [1, 10], quarter: [15, 60], hour: [60, 370], old: [1440, 1830] }[which];
      const j = await get(via(growwChart(l.ex, l.code) + (span ? '?intervalInMinutes=' + span[0] + '&startTimeInMillis=' + (wholeDay() - span[1] * 864e5) + '&endTimeInMillis=' + (wholeDay() + 864e5) : '/daily?intervalInMinutes=1')));
      return (j?.candles || []).map(k => candle(k[0], k[1], k[2], k[3], k[4]));
    },
    cnbc: async () => { // 5-minute prices of the last 5 days are all it has
      const l = own(); if (!l || l.ex !== 'NSE' || (which !== 'today' && which !== 'minute')) return null;
      const j = await get(via('https://ts-api.cnbc.com/harmony/app/charts/5D.json?symbol=' + cnbcCode(l.code)));
      return (j?.barData?.priceBars || []).map(k => candle(k.tradeTimeinMills / 1000, +k.open, +k.high, +k.low, +k.close));
    },
  };
  read.upstox = async () => {
    const l = own(), isin = l?.ex === 'NSE' && await isinOf(l.code); if (!isin) return null;
    return upstoxBars(isin, ...{ today: ['I1', 400, 1], minute: ['I1', 1000, 3], quarter: ['I15', 1000, 2], hour: ['I60', 1000, 2], old: ['1D', 1300, 1] }[which], get);
  };
  for (const s of [...SITES.map(x => x.id)].sort((a, b) => (b === site) - (a === site))) {
    try { const list = lastDays((await read[s]() || []).filter(inDay), { today: 1, minute: 7, quarter: 60 }[which] || 999); if (list.length > 1) return Object.assign(list, { site: SITES.find(x => x.id === s).name }); } catch {}
  }
  throw Error('none');
}
// Yahoo's 'market price' stays at the last trade after closing, a little off the exchange's official closing price.
// That one is in the day's candle, so it is used once trading has stopped.
function settled(m, close, t) {
  const now = Date.now() / 1000, end = m.currentTradingPeriod?.regular?.end, over = now - m.regularMarketTime > 1200 || (end && now > end + 600);
  return over && close > 0 && Math.floor((t + 19800) / 86400) === Math.floor((m.regularMarketTime + 19800) / 86400) ? close : m.regularMarketPrice;
}
// The latest price of many stocks in one small request: Map of Yahoo symbol -> { price, time, high, low }
async function liveYahoo(symbols, get) {
  const out = new Map();
  for (let i = 0; i < symbols.length; i += 20) {
    const j = await get('api/live?s=' + encodeURIComponent(symbols.slice(i, i + 20).join(',')));
    for (const r of j?.spark?.result || []) {
      const a = r.response?.[0], m = a?.meta;
      if (m?.regularMarketPrice != null) out.set(r.symbol, { price: settled(m, a.indicators?.quote?.[0]?.close?.at(-1), a.timestamp?.at(-1)), time: m.regularMarketTime, high: m.regularMarketDayHigh, low: m.regularMarketDayLow, prev: m.chartPreviousClose, hi: m.fiftyTwoWeekHigh, lo: m.fiftyTwoWeekLow, currency: m.currency });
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
  const q = plain(name).toLowerCase(), hits = (await searchStocks(plain(name), get)).filter(h => !/\.BO$/.test(h.name) && sameCompany(name, h.company, h.code));
  hits.sort((x, y) => (plain(y.company).toLowerCase() === q) - (plain(x.company).toLowerCase() === q) || (y.exchange === 'NSE') - (x.exchange === 'NSE'));
  for (const h of hits.slice(0, 5)) if ((d = await tryOne(h.exchange, h.code, h.company))) return d;
  return null;
}
const wholeDay = () => Math.floor(Date.now() / 86400000) * 86400000;

const growwChart = (ex, code) => 'https://groww.in/v1/api/charting_service/v2/chart/exchange/' + ex + '/segment/CASH/' + encodeURIComponent(code);
async function growwNow(l, get, second) { // `second`: the price of this very second, not one kept from a moment ago
  const q = await get(via('https://groww.in/v1/api/stocks_data/v1/tr_live_prices/exchange/' + l.ex + '/segment/CASH/' + encodeURIComponent(l.code) + '/latest' + (second ? '?t=' + Math.floor(Date.now() / 1000) % 60 : '')));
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
async function cnbcNow(l, get, any) { // any: also when only the day of the price is known, as after closing
  const j = await get(via('https://quote.cnbc.com/quote-html-webservice/restQuote/symbolType/symbol?symbols=' + cnbcCode(l.code) + '&requestMethod=itv&noform=1&partnerId=2&fund=1&exthrs=1&output=json')), q = j?.FormattedQuoteResult?.FormattedQuote?.[0], at = /T\d/.test(q?.last_time || '') ? Date.parse(q.last_time.replace(/([+-]\d\d)(\d\d)$/, '$1:$2')) / 1000 : NaN;
  if (any && cnbcNum(q?.last) && !at && q.last_time) return { price: cnbcNum(q.last), time: Date.parse(q.last_time.slice(0, 10) + 'T10:00Z') / 1000, currency: 'INR' };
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

// Upstox goes by ISIN. Which stock has which is in the list that Upstox publishes for apps; it is read once in two weeks.
let isins = null;
async function isinOf(code) {
  const KEY = 'isins', fits = m => m && m.at > Date.now() - 14 * 864e5;
  if (!isins) try { const m = JSON.parse(localStorage[KEY] || 'null'); if (fits(m)) isins = Promise.resolve(m.map); } catch {}
  isins ||= (async () => {
    const r = await fetch(via('https://assets.upstox.com/market-quote/instruments/exchange/NSE.json.gz'), { cache: 'no-store' });
    if (!r.ok) throw Error('net');
    const read = r.body.pipeThrough(new DecompressionStream('gzip')).pipeThrough(new TextDecoderStream()).getReader(), map = {};
    let rest = '';
    for (;;) { // the list is long, mostly futures and options, so it is gone through in pieces
      const { done, value } = await read.read(); if (done) break;
      rest += value;
      const cut = rest.lastIndexOf('}'); if (cut < 0) continue;
      for (const x of rest.slice(0, cut).split(/\}\s*,\s*\{/)) {
        if (!x.includes('"NSE_EQ"')) continue;
        const of = k => x.match(new RegExp('"' + k + '"\\s*:\\s*"([^"]*)"'))?.[1];
        if (/^(EQ|BE|BZ|SM|ST)$/.test(of('instrument_type')) && of('isin')) map[of('trading_symbol')] = of('isin');
      }
      rest = rest.slice(cut);
    }
    if (Object.keys(map).length < 500) throw Error('net');
    try { localStorage[KEY] = JSON.stringify({ at: Date.now(), map }); } catch {}
    return map;
  })();
  try { return (await isins)[code] || null; } catch (e) { isins = null; throw e; }
}
// Candles of Upstox, oldest first. On a day without trading it names the time to go on from.
async function upstoxBars(isin, size, limit, pages, get) {
  let from = wholeDay() + 864e5 - 19800001 + (Date.now() % 864e5 >= 66600000 ? 864e5 : 0), out = []; // the end of today in India
  for (let hop = 0, got = 0; hop < 6 && got < pages; hop++) {
    const j = await get(via('https://service.upstox.com/chart/open/v3/candles?instrumentKey=' + encodeURIComponent('NSE_EQ|' + isin) + '&interval=' + size + '&from=' + from + '&limit=' + limit));
    if (!j?.success) throw Error('net');
    const k = j.data?.candles || [];
    if (k.length) { got++; out.push(...k); from = k.at(-1)[0] - 1; if (k.length < limit) break; }
    else if (j.data?.meta?.prevTimestamp && j.data.meta.prevTimestamp < from) from = j.data.meta.prevTimestamp; else break;
  }
  return out.map(k => candle(k[0] / 1000, k[1], k[2], k[3], k[4])).sort((a, b) => a.t - b.t);
}
async function upstoxNow(l, get) {
  const isin = l.ex === 'NSE' && await isinOf(l.code), p = isin && (await upstoxBars(isin, 'I1', 2, 1, get)).at(-1);
  return p ? { price: p.c, time: Math.min(p.t + 59, Math.floor(Date.now() / 1000)), currency: 'INR' } : null;
}
const fromUpstox = (name, get) => byCode(name, get, async (ex, code) => {
  const isin = ex === 'NSE' && await isinOf(code); if (!isin) return null;
  const points = (await upstoxBars(isin, '1D', 300, 1, get)).filter(p => p.t > Date.now() / 1000 - YEAR), last = points.at(-1);
  if (!last) return null;
  const q = await upstoxNow({ ex, code }, get).catch(() => null);
  if (q) addLive(points, q);
  return { points, price: q?.price ?? last.c, time: q?.time ?? last.t, dayOnly: !q };
});

const SITES = [
  { id: 'yahoo', name: 'Yahoo Finance', read: fromYahoo },
  ...(typeof APP !== 'undefined' && APP >= 14 ? [{ id: 'upstox', name: 'Upstox', read: fromUpstox, now: upstoxNow }] : []), // needs the program of version 13
  { id: 'groww', name: 'Groww', read: fromGroww, now: growwNow },
  { id: 'mc', name: 'Moneycontrol', read: fromMoneycontrol },
  { id: 'cnbc', name: 'CNBC', read: fromCnbc, now: cnbcNow },
];

// The latest price of one stock from every website, to compare them
async function askAll(name, get) {
  const code = listing[name]?.ex === 'NSE' ? listing[name].code : known[name]?.nse || (foundMc[name] && !/^\d+$/.test(foundMc[name][0]) ? foundMc[name][0] : null);
  const l = code ? { ex: 'NSE', code } : listing[name];
  const one = {
    yahoo: async () => found[name] ? (await liveYahoo([found[name]], get)).get(found[name]) : null,
    mc: async () => { const c = foundMc[name]?.[0] || code; return c ? liveMoneycontrol(c, get) : null; },
    groww: async () => l ? growwNow(l, get) : null, upstox: async () => l ? upstoxNow(l, get) : null, cnbc: async () => l?.ex === 'NSE' ? cnbcNow(l, get, true) : null,
  };
  return Promise.all(SITES.map(async s => { try { const q = await one[s.id](); return { id: s.id, name: s.name, ...(q || { why: 'does not have it' }) }; } catch { return { id: s.id, name: s.name, why: 'did not answer' }; } }));
}
// One stock of the list: its price from the list against two other websites, and a third if these do not settle it
async function checkOne(code, now, get) {
  const l = { ex: 'NSE', code }, ask = (id, name, go) => go().then(q => ({ id, name, ...(q || {}) }), () => ({ id, name }));
  const list = [{ id: 'list', name: 'list', ...now }, ...await Promise.all([...(typeof APP !== 'undefined' && APP >= 14 ? [ask('upstox', 'Upstox', () => upstoxNow(l, get))] : []), ask('mc', 'Moneycontrol', () => liveMoneycontrol(code, get))])];
  let r = compare(list, Date.now());
  if (r.agree < 2 || !r.list[0].ok) r = compare([...list, await ask('groww', 'Groww', () => growwNow(l, get))], Date.now());
  return { ...r, right: !!r.list[0].ok, sure: r.agree > 1 };
}
// Which of them are right: the price most of them agree on, and who is late or different
function compare(list, now) {
  const have = list.filter(q => q.price > 0 && (q.currency || 'INR') === 'INR'), newest = Math.max(...have.map(q => q.time), 0);
  const on = marketHours(now) && now / 1000 - newest < 600, allow = on ? .004 : .0004;
  for (const q of have) q.late = on ? now / 1000 - q.time > 180 : newest - q.time > 40000;
  const fresh = have.filter(q => !q.late), near = (a, b) => Math.abs(a - b) <= Math.max(b * allow, .051);
  const votes = q => fresh.filter(o => near(o.price, q.price)).length, best = [...fresh].sort((a, b) => votes(b) - votes(a))[0];
  for (const q of have) q.ok = !!best && !q.late && near(q.price, best.price);
  return { list, best, agree: have.filter(q => q.ok).length, asked: have.length };
}

// Asks the chosen website first, then the others. The answer says which one it came from and which ones failed.
async function getPrices(name, get, first) {
  if (notListed(name)) throw Error('notlisted');
  if (typeof fundCode === 'function' && (fundCode(name) || (looksFund(name) && await fundByName(name).catch(() => '')))) return fromFund(name);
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

if (typeof module !== 'undefined') module.exports = { sameCompany, notListed, marketHours, addLive, liveYahoo, searchStocks, readStocks, getPrices, fromMoneycontrol, SITES, compare, settled, timeLeft, isoDate, readSpan };
