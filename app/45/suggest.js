// The watchlist, and Suggestions: what other websites and brokers say about a stock.
// This app has no opinion of its own. It shows the words of the sources, with the name and the date of each, and says clearly that they are only suggestions.

// ---- The watchlist: stocks the user has marked, and those in the list without any shares
const inWatch = s => !!s && !s.preview && (/^y/i.test(s.watch || '') || !(s.qty > 0));
const listed = n => stocks.find(s => s.name.toUpperCase() === String(n).toUpperCase());
let watching = false;
function tellWatched(text) { const p = sug ? $('sugSay') : $('step'); p.textContent = text; clearTimeout(tellWatched.t); tellWatched.t = setTimeout(() => { if (p.textContent === text) p.textContent = ''; }, 9000); }
async function toggleWatch(r) { // r: a stock of the list, or one that search has found: { name, preview }
  if (watching) return; watching = true;
  try {
    const s = listed(r.name);
    if (s && !inWatch(s)) { await edit(() => { find(s).watch = 'Yes'; }); tellWatched(s.name + ' is in your watchlist now.'); }
    else if (s && s.qty > 0) { await edit(() => { find(s).watch = ''; }); tellWatched(s.name + ' is out of your watchlist. Your shares stay in the list.'); }
    else if (s) { // it was only watched
      const again = { name: s.name, preview: known[s.name]?.company || newsBook[s.name]?.company || s.name };
      await removeStocks([s], 'out of your watchlist'); if (sug?.s && same(sug.s.name) === same(s.name)) sug.s = again;
    } else {
      if (writing) await writing; if (syncing) await syncing.catch(() => {});
      const seen = cur?.preview && same(cur.name) === same(r.name);
      await saveStocks([{ name: r.name, added: today(), watch: 'Yes' }], null); if (r.preview) known[r.name] ||= { company: r.preview };
      if (seen) cur = null; stocks = []; try { if (seen) localStorage.last = r.name; } catch {}
      await loadExcel(); autoSync(); if (sug?.s && same(sug.s.name) === same(r.name)) sug.s = listed(r.name) || sug.s;
      tellWatched(r.name + ' is in your watchlist now.');
    }
  } catch (e) { tellWatched('The watchlist was not changed. ' + (e.message || '')); if (!stocks.length) await loadExcel(); }
  finally { watching = false; }
  watchMarks(); if (sug) drawSug();
}
const STAR = on => '<svg viewBox="0 0 24 24" aria-hidden="true" width="17" height="17" fill="' + (on ? '#f0b23c' : 'none') + '" stroke="' + (on ? '#d99a22' : 'currentColor') + '" stroke-width="1.700" stroke-linejoin="round"><path d="M12 3.300l2.700 5.500 6 .9-4.350 4.250 1.030 6L12 17.100l-5.380 2.850 1.030-6L3.300 9.700l6-.9z"/></svg>';
function dressStar(b, s, short) {
  const on = inWatch(listed(s.name)); b.innerHTML = STAR(on); b.append(short ? (on ? 'Remove' : 'Watch') : on ? 'In watchlist' : 'Watchlist');
  b.title = on ? 'Take ' + s.name + ' out of your watchlist' : 'Put ' + s.name + ' in your watchlist'; b.setAttribute('aria-label', b.title); b.setAttribute('aria-pressed', on); return b;
}
function starFor(s, short) {
  const b = node('button', { type: 'button', className: 'st_' });
  b.onclick = async e => { e.stopPropagation(); if (watching) return; b.disabled = true; await toggleWatch(s); b.disabled = false; dressStar(b, s, short); }; return dressStar(b, s, short);
}
function watchMarks() { const b = $('watchB'); b.hidden = !cur; if (cur) dressStar(b, cur); $('sugOne').hidden = !cur || SET.suggest === 'no' || isFund(cur); }

// ---- What the news says about brokers, such as "JM Financial maintains a 'buy' on Tata Power with a target of ₹419"
const BROKER = new RegExp('\\b(' + ['ICICI Direct', 'ICICI Securities', 'HDFC Securities', 'Motilal Oswal', 'Kotak Neo', 'Kotak Securities', 'Kotak Institutional Equities', 'Kotak Equities', 'JM Financial', 'Axis Securities', 'Axis Capital', 'Axis Direct', 'SBI Securities', 'SBICAP Securities', 'Nuvama', 'Emkay', 'Elara', 'Prabhudas Lilladher', 'PL Capital', 'Sharekhan', 'Mirae Asset', 'Geojit', 'Anand Rathi', 'Antique', 'Choice Broking', 'Choice Institutional', 'Centrum', 'Systematix', 'Yes Securities', 'Angel One', '5paisa', 'Religare', 'Nirmal Bang', 'IIFL', 'PhillipCapital', 'Phillip Capital', 'DAM Capital', 'Equirus', 'Ambit', 'Avendus', 'Investec', 'InCred', 'LKP Securities', 'BOB Capital', 'BOBCaps', 'Dolat Capital', 'Monarch Networth', 'Ventura', 'Asit C Mehta', 'SMC Global', 'KRChoksey', 'KR Choksey', 'Deven Choksey', 'Swastika', 'StoxBox', 'Bajaj Broking', 'Jefferies', 'Nomura', 'HSBC', 'CLSA', 'Morgan Stanley', 'Goldman Sachs', 'Citigroup', 'Citi', 'UBS', 'Bernstein', 'Macquarie', 'JPMorgan', 'JP Morgan', 'BofA', 'Bank of America', 'Barclays', 'Deutsche Bank', 'DBS', 'Daiwa', 'Mizuho', 'Berenberg', 'Wells Fargo'].join('|').replace(/ /g, '\\s?') + ')(?:\\s(?:Securities|Research|India))?\\b', 'i');
const NOT_BROKER = /\b(CRISIL|ICRA|CARE Ratings|India Ratings|S&P|Moody'?s|Fitch|ESG|credit rating|dividend|loan|bonds?|debentures?|stake)\b/i;
const RATES = [[/\bstrong buy\b/i, 2, 'Strong buy'], [/\bbuy\b(?![- ]?backs?)/i, 1, 'Buy'], [/\baccumulate\b/i, 1, 'Accumulate'], [/\badd\b/i, 1, 'Add'], [/\boutperform(?:er)?\b/i, 1, 'Outperform'], [/\boverweight\b/i, 1, 'Overweight'], [/\btop(?:\s[\w-]+){0,3}\spicks?\b/i, 1, 'Top pick'],
  [/\bstrong sell\b/i, -2, 'Strong sell'], [/\bsell\b(?![- ]?off)/i, -1, 'Sell'], [/\breduce\b/i, -1, 'Reduce'], [/\bunderperform(?:er)?\b/i, -1, 'Underperform'], [/\bunderweight\b/i, -1, 'Underweight'], [/\bhold\b/i, 0, 'Hold'], [/\bneutral\b/i, 0, 'Neutral'], [/\bequal[- ]?weight\b/i, 0, 'Equal weight'], [/\bin[- ]line\b/i, 0, 'In line'], [/\bmarket[- ]?perform(?:er)?\b/i, 0, 'Market perform']];
const rateIn = t => RATES.map(([re, level, word]) => ({ at: t.search(re), level, word })).filter(x => x.at >= 0).sort((a, b) => a.at - b.at || Math.abs(b.level) - Math.abs(a.level))[0] || null;
const TWINS = { TMCV: ['tata motors cv', 'tata motors commercial vehicles'], TMPV: ['tata motors pv', 'tata motors passenger vehicles'] }; // names so alike that only the full one counts
function isAbout(who, s) {
  const c = codesOf(s), w = who.toLowerCase().replace(/['’"“”‘]/g, '').replace(/\b(shares?|stock|ltd|limited)\b/g, '').replace(/\s+/g, ' ').trim(); if (!w) return false;
  if (TWINS[c.nse]) return TWINS[c.nse].includes(w); if (/^tata motors$/.test(w)) return false;
  return w === (c.nse || '').toLowerCase() || [newsBook[s.name]?.company, known[s.name]?.company].some(x => x && sameCompany(who.replace(/\b(shares?|stock)\b/gi, '').trim(), x, c.nse));
}
const NAME_END = "(?=\\s+(?:with|at|after|as|citing|to|from|following|amid|despite|on|for|target|post|shares?|stock)\\b|\\s*[,.;:(]|$)";
function readCall(line, s, price) {
  const m = line.match(BROKER); if (!m || NOT_BROKER.test(line)) return null;
  const rest = (line.slice(0, m.index) + ' ' + line.slice(m.index + m[0].length)).replace(/\s+/g, ' ').replace(/[‘’“”"']/g, '').trim();
  let rate, names = null;
  const plain_ = rest.match(new RegExp('^(strong buy|buy|accumulate|add|hold|neutral|reduce|sell)\\s+(.+?)[,;:]?\\s+(?:with\\s+|for\\s+)?(?:an?\\s+)?target\\b', 'i'));
  if (plain_) { rate = rateIn(plain_[1]); names = [plain_[2]]; }
  else {
    const v = rest.match(/\b(maintain|reiterat|retain|recommend|initiat|assign|upgrad|downgrad|rais|rat(?:es|ed)|giv|keep|kept|resum|start|nam|reaffirm|remain|cut|rais)\w*/i); if (!v) return null;
    const said = rest.slice(v.index), moved = said.match(/^(?:up|down)grad\w*\s+(.+?)\s+to\s+(.*)$/i);
    if (moved) { rate = rateIn(moved[2]); names = [moved[1]]; }
    else {
      rate = rateIn(said); if (!rate) return null;
      const top = said.match(/^nam\w*\s+(.+?)\s+as\s/i), on = said.match(new RegExp('\\b(?:on|for)\\s+(.+?)' + NAME_END, 'i'));
      names = top ? top[1].split(/,\s*(?:and\s+)?|\s+and\s+/) : on ? [on[1]] : null;
    }
  }
  if (!rate || !names?.some(n => isAbout(n, s))) return null;
  const t = names.length > 1 ? null : line.match(/\btarget(?:\s+price)?\b[^₹\d]{0,22}?(?:₹|Rs\.?|INR)\s?([\d,]+(?:\.\d+)?)(?!\s*(?:crore|cr\b|lakh|million|billion))/i) || line.match(/(?:₹|Rs\.?|INR)\s?([\d,]+(?:\.\d+)?)\s+(?:price\s+)?target/i);
  let target = t ? +t[1].replace(/,/g, '') : null; if (!(target > 0) || (price > 0 && (target > price * 5 || target < price / 5))) target = null;
  const h = line.match(/\b(?:in|within|over|for)\s+(?:the\s+)?(?:next\s+)?(\d+)(?:\s*(?:-|–|to)\s*(\d+))?\s*(day|week|month|year)s?\b/i), days = h ? +(h[2] || h[1]) * { day: 1, week: 7, month: 30, year: 365 }[h[3].toLowerCase()] : null;
  return { who: m[0].replace(/\s+/g, ' ').trim(), level: rate.level, word: rate.word, target, col: days == null ? 3 : days <= 10 ? 0 : days <= 45 ? 1 : days <= 120 ? 2 : 3, days };
}
function brokerCalls(s) {
  const out = [], price = quote(s).price;
  for (const n of newsBook[s.name]?.items || []) for (const line of [n.head, ...String(n.more || '').split(/(?<=[.;])\s+(?=[A-Z])/)]) {
    const c = readCall(line, s, price); if (c && !out.some(x => house(x.who) === house(c.who))) out.push({ ...c, t: n.t, from: n.from, url: n.url, line });
  }
  return out;
}

// ---- Moneycontrol: its verdict from day, week and month candles. Its own code of a stock is used only if Moneycontrol answers with the same NSE code.
const MC_CODES = Object.fromEntries('TATAPOWER TPC,WIPRO W,NTPC NTP,TMPV TEL,RELIANCE RI,INFY IT,TCS TCS,SBIN SBI,ICICIBANK ICI02,HDFCBANK HDF01,IFCI IFC,PARAS PDS01,BEL BE03,TRENT L,ITC ITC,BHARTIARTL BTV,LT LT,HINDUNILVR HU,KOTAKBANK KMB,AXISBANK UTI10,BAJFINANCE BAF,MARUTI MU01,SUNPHARMA SPI,TATASTEEL TIS,POWERGRID PGC,ONGC ONG,COALINDIA CI11,ASIANPAINT API,ULTRACEMCO UTC01,TITAN TI01,ADANIENT AE13,ADANIPORTS MPS,HCLTECH HCL02,TECHM TM4,HAL HAL,NMDC NMD02,VEDL SG,PNB PNB05,BANKBARODA BOB,CANBK CAN,YESBANK YB,IDFCFIRSTB IDF01,IRCTC IRC,IRFC IRF,RVNL RVN,SUZLON SE17,IDEA IC8,NHPC N07,M&M MM,BPCL BPC,IOC IOC,GAIL GAI,BAJAJFINSV BFS,BAJAJ-AUTO BA10,HEROMOTOCO HHM,EICHERMOT EM,DRREDDY DRL,CIPLA C,DIVISLAB DL03,JSWSTEEL JSW01,HINDALCO H,PFC PFC02,RECLTD REC02,HINDPETRO HPC,BHEL BHE,DLF D04,GRASIM GI01,INDUSINDBK IIB,NESTLEIND NI,BRITANNIA BI,TATACONSUM TT,SAIL SAI,TATACHEM TC,ACC ACC06,LUPIN L02'.split(',').map(x => x.split(' ')));
async function mcSays(s) {
  const code = codesOf(s).nse, id = MC_CODES[code]; if (!id) return [];
  const read = async p => (await apiGet(via('https://priceapi.moneycontrol.com/pricefeed/' + p + '/' + id)))?.data;
  if ((await read('nse/equitycash'))?.NSEID !== code) return [];
  const all = await Promise.all(['D', 'W', 'M'].map(k => read('techindicator/' + k).catch(() => null)));
  return all.map((d, col) => { const x = d?.sentiments, word = String(x?.indication || ''); return /^(very )?(bullish|bearish)$|^neutral$/i.test(word) ? { col, word: word[0].toUpperCase() + word.slice(1).toLowerCase(), level: (/bull/i.test(word) ? 1 : /bear/i.test(word) ? -1 : 0) * (/very/i.test(word) ? 2 : 1), more: x.totalBullish + ' up, ' + x.totalBearish + ' down signs' } : null; }).filter(Boolean);
}
// ---- Groww: the average prices on its public page, next to the price of now
async function growwSays(s, price) {
  const page = newsBook[s.name]?.page; if (!page) return [];
  const r = await fetch(via(NEWS_SITE + page + '/technicals'), { cache: 'no-store' }); if (!r.ok) return [];
  const m = (await r.text()).match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/), p = m && JSON.parse(m[1])?.props?.pageProps, h = p?.stockData?.header || {}, t = p?.stocksTechnicalsData;
  if (!t || !samePage({ nse: String(h.nseScriptCode || ''), bse: String(h.bseScriptCode || '') }, codesOf(s))) return [];
  const now = price || (quote(s).price > 0 ? quote(s).price : sug?.price); if (!(now > 0)) return [];
  return [['sma10Days', '10-day', 0], ['sma20Days', '20-day', 1], ['sma50Days', '50-day', 2], ['sma200Days', '200-day', 3]].map(([k, n, col]) => { const a = t[k]; if (!(a > 0)) return null; const d = (now - a) / a * 100; return { col, level: Math.abs(d) < .3 ? 0 : d > 0 ? 1 : -1, word: Math.abs(d) < .3 ? 'At the average' : d > 0 ? 'Above average' : 'Below average', more: n + ' average ' + money(round_(a, 2)) }; }).filter(Boolean);
}

// ---- Suggestions of the brokers for all of India: ICICI Direct and 5paisa from their own open pages, the other brokers from the
// table of broker reports of Business Standard. The pages are read at most every three hours and only as far as they are needed.
const FEEDS = [
  { id: 'icici', name: 'ICICI Direct', url: 'https://www.icicidirect.com/research/equity/investing-ideas', top: 900000, read: readIcici },
  { id: 'paisa', name: '5paisa', url: 'https://www.5paisa.com/share-market-today/stocks-to-buy-or-sell-today', top: 1500000, read: readPaisa },
  { id: 'bs', name: 'Business Standard', url: 'https://www.business-standard.com/markets/research-report', top: 1500000, read: readReports },
];
const TIP_DAYS = 60, words_ = e => (e?.textContent || '').replace(/\s+/g, ' ').trim(), num_ = t => { const n = +String(t || '').replace(/[^\d.]/g, ''); return n > 0 ? n : null; };
const safeUrl = (u, base) => { try { const x = new URL(u, base); return x.protocol === 'https:' ? x.href : ''; } catch { return ''; } };
const fromSlug = href => { const m = String(href || '').match(/([^/]+?)-share-price(?:-\d+)?(?:\.html)?\/?$/i), t = m ? m[1].replace(/%[0-9a-f]{2}/gi, ' ').replace(/[^a-z0-9&]+/gi, ' ').trim() : ''; return t.replace(/\b(ltd|limited|india)\b/gi, '').trim() ? t : ''; };
// One house counts once, also when it is written in two ways: Emkay and Emkay Global, ICICI Direct and ICICI Securities
function house(who) {
  const t = same(who).replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim(), m = t.match(/^(icici|kotak|axis|hdfc|emkay|motilal oswal|sbi|choice|jm financial|anand rathi|elara|nuvama|iifl|equirus|centrum|antique|nirmal bang|yes securities|bob ?cap|dolat|geojit|sharekhan|jefferies|nomura|hsbc|clsa|ubs|citi|macquarie|goldman|morgan stanley|jp ?morgan)/);
  return m ? m[1] : /^(prabhudas|pl capital)/.test(t) ? 'prabhudas' : /^mofsl/.test(t) ? 'motilal oswal' : t.replace(/\b(securities|research|capital|global|broking|financial services|institutional equities|india|ltd|limited)\b/g, '').replace(/\s+/g, ' ').trim() || t;
}
const tightName = t => String(t).toLowerCase().replace(/\b(limited|ltd|the)\b/g, '').replace(/[^a-z0-9]/g, '');
const titled = t => t.replace(/(^|[\s(-])[a-z]/g, c => c.toUpperCase()).replace(/\b(Ltd|Limited)\b\.?/g, '').replace(/\b(Of|And)\b/g, c => c.toLowerCase()).trim();
const rated = t => { const r = rateIn(t); return r && { level: r.level, word: r.word }; };
function readIcici(doc) {
  const table = [...doc.querySelectorAll('table')].find(t => /target/i.test(words_(t.querySelector('thead')))); if (!table) return [];
  const heads = [...table.querySelectorAll('thead th')].map(words_), at = re => heads.findIndex(h => re.test(h)), I = { name: at(/company/i), entry: at(/entry/i), target: at(/target/i), stop: at(/stop/i), date: at(/date/i), span: at(/duration/i), act: at(/action/i), rep: at(/report/i) };
  return [...table.querySelectorAll('tbody tr')].map(r => {
    const c = r.cells, a = c[I.name]?.querySelector('a'), say = rated(words_(c[I.act])), full = fromSlug(a?.getAttribute('href')); if (!a || !say) return null;
    return { who: 'ICICI Direct', full: full || words_(a), short: words_(a).replace(/`/g, '’'), ...say, entry: num_(words_(c[I.entry])), target: num_(words_(c[I.target])), stop: num_(words_(c[I.stop])), t: Date.parse(c[I.date]?.getAttribute('data-sort') || words_(c[I.date])) || 0, span: words_(c[I.span]).replace(/(\d+)\s*-\s*(\d+)/, '$1 to $2').replace(/Month\b/i, 'months').replace(/Day\b/i, 'days').toLowerCase(), url: safeUrl(c[I.rep]?.querySelector('a')?.getAttribute('href'), 'https://www.icicidirect.com/') };
  }).filter(Boolean);
}
function readPaisa(doc) {
  return [...doc.querySelectorAll('h3')].map(h => {
    const head = h.closest('header'), say = rated(words_(head?.querySelector('button'))), box = head?.parentElement; if (!say || !box) return null;
    const val = re => { const p = [...box.querySelectorAll('p')].find(x => re.test(words_(x))); return num_(words_(p?.nextElementSibling)); }, code = words_(h).toUpperCase();
    return { who: '5paisa', code, full: words_(head.querySelector('p')).replace(/\bltd\.?$/i, 'ltd') || code, ...say, entry: val(/^entry$/i), stop: val(/^stop\s?loss$/i), target: val(/^target$/i), t: 0, span: '7 to 10 days', mean: true, url: '' };
  }).filter(x => x && x.target);
}
function readReports(doc) {
  return [...doc.querySelectorAll('table tbody tr')].map(r => {
    const c = r.cells, a = c[0]?.querySelector('a'), say = rated(words_(c[1])), m = words_(c[4]).match(/^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/); if (!a || !say || !m || c.length < 5) return null;
    return { who: words_(c[3]), full: fromSlug(a.getAttribute('href')) || words_(a), short: words_(a), ...say, target: num_(words_(c[2])), t: Date.parse(m[1] + ' ' + m[2] + ' ' + m[3] + ' 09:00 GMT+0530') || 0, span: '', url: safeUrl(c[5]?.querySelector('a')?.getAttribute('href'), 'https://www.business-standard.com/') };
  }).filter(x => x && x.who);
}
const tipBook = recall('tips', {}), tipCodes = recall('tipCodes', {}), tipPrice = new Map(); // feed -> { at, list }; company -> { code, ex, company } ; symbol -> price
let tipsAsked = null, tipBad = [], scanning = 0;
// All devices read at the same hours, so that they show the same: a new list at 6, 9, 12, 15, 18 and 21 o'clock. News of later than that hour waits for the
// next list, so a laptop opened at 14:50 shows the same as one opened at 12:05.
const slotOf = t => Math.floor((t / 1000 + 19800) / 10800);
const slotNow = () => { const s = slotOf(Date.now()); return s % 8 < 2 ? s - s % 8 - 1 : s; }, thisSlot = b => !!b && slotOf(b.at) >= slotNow(), slotStart = () => (slotNow() * 10800 - 19800) * 1000;
const canTips = () => typeof APP !== 'undefined' && APP >= 33;
// The news of the big companies: every program can read it, also those of before
async function scanBig(again) {
  if (thisSlot(tipBook.news) && !again) return;
  const todo = Object.keys(BIG), list = [], all = todo.length, now = Date.now(), old = tipBook.news?.at > 0, upto = slotStart(), tidy = l => l.filter(x => x.t <= upto && x.t > upto - TIP_DAYS * 864e5).sort((x, y) => y.t - x.t || (x.code < y.code ? -1 : 1)); const late = new Set(); let fails = 0; scanning = 1;
  try {
    await Promise.all([0, 1, 2].map(async () => { for (let k; fails < 6 && (k = todo.shift());) {
      const s = { name: k };
      try { const b = await getNews(s, Math.max(6e4, now - upto)); fails = 0; for (const c of brokerCalls(s)) list.push({ who: c.who, code: k, full: b.company || k, level: c.level, word: c.word, target: c.target, t: c.t, span: c.days ? c.days + ' days' : '', from: c.from, url: c.url }); }
      catch { fails++; if (!late.has(k)) { late.add(k); todo.push(k); } }
      scanning = 100 - Math.round(todo.length / all * 100); if (sug && !sug.s && todo.length % 16 === 0) { if (!old) tipBook.news = { at: 0, list: tidy(list) }; drawSug(); }
    } }));
    if (fails >= 6) tipBad.push('the news of Groww'); else { tipBook.news = { at: now, list: tidy(list) }; keepHere('tips', tipBook); }
  } finally { scanning = 0; }
}
function getTips(again) {
  return tipsAsked ||= (async () => {
    tipBad = [];
    await Promise.all([scanBig(again), ...(canTips() ? FEEDS : []).map(async f => {
      const b = tipBook[f.id]; if (thisSlot(b) && !again) return;
      try {
        const r = await fetch(via(f.url) + '&top=' + f.top, { cache: 'no-store' }); if (!r.ok) throw Error('net');
        const now = Date.now(), upto = slotStart(), list = f.read(new DOMParser().parseFromString(await r.text(), 'text/html')).map(x => ({ ...x, t: x.t || upto })).filter(x => x.t > upto - TIP_DAYS * 864e5 && x.t < upto + 2 * 864e5);
        if (!list.length) throw Error('empty');
        tipBook[f.id] = { at: now, list: list.slice(0, 250) }; keepHere('tips', tipBook);
      } catch { tipBad.push(f.name); }
      if (sug && !sug.s) drawSug();
    })]);
    await findCodes(tipCards(false)).catch(() => {});
  })().finally(() => { tipsAsked = null; if (sug) drawSug(true); });
}
const spanCol = s => { const m = String(s).match(/(\d+)(?:\s*to\s*(\d+))?\s*(day|week|month|year)/i); if (!m) return 3; const d = +(m[2] || m[1]) * { day: 1, week: 7, month: 30, year: 365 }[m[3].toLowerCase()]; return d <= 14 ? 0 : d <= 45 ? 1 : d <= 200 ? 2 : 3; };
// All suggestions, one card for each stock: the newest word of every broker, the newest broker first. The list for everybody comes only from the common
// sources; what the news says about the user's own stocks is added under "My stocks", so two users with different stocks see the same list.
function tipCards(mine = TIPF.mine) {
  const all = [...FEEDS.flatMap(f => (tipBook[f.id]?.list || []).map(x => ({ ...x, from: f.name, page: f.url }))), ...(tipBook.news?.list || []), ...(mine ? stocks : []).flatMap(s => brokerCalls(s).map(c => ({ who: c.who, code: codesOf(s).nse, full: newsBook[s.name]?.company || s.name, own: s, level: c.level, word: c.word, target: c.target, t: c.t, span: c.days ? c.days + ' days' : '', from: c.from, url: c.url })))];
  const by = new Map(), named = new Map(all.filter(x => x.code).map(x => [tightName(x.full), x.code]));
  for (const x of all.sort((a, b) => b.t - a.t || (a.who < b.who ? -1 : a.who > b.who ? 1 : 0))) {
    const known_ = tipCodes[tightName(x.full)], code = x.code || known_?.code || named.get(tightName(x.full)) || '', k = code || tightName(x.full); let c = by.get(k);
    if (!c) by.set(k, c = { key: k, code, full: x.full, tips: [] }); if (x.own) c.own = x.own; if (!c.code && code) c.code = code;
    if (!c.tips.some(y => house(y.who) === house(x.who))) c.tips.push(x);
  }
  for (const c of by.values()) { c.own ||= stocks.find(s => c.code && codesOf(s).nse === c.code); c.name = titled(c.own && (newsBook[c.own.name]?.company || known[c.own.name]?.company) || tipCodes[tightName(c.full)]?.company || c.full); c.t = c.tips[0].t; c.price = c.own && quote(c.own).price > 0 ? quote(c.own).price : tipPrice.get(c.code)?.price; }
  for (const c of by.values()) { c.side = sign_(c.tips[0].level); c.agree = c.tips.filter(x => sign_(x.level) === c.side).length; }
  return [...by.values()].sort((a, b) => (TIPF.sort === 'agree' ? b.agree - a.agree : 0) || b.t - a.t || b.tips.length - a.tips.length || (a.key < b.key ? -1 : 1));
}
// Every stock on screen is looked up in more places: the news of brokers, the chart signs of Moneycontrol and the averages of Groww
const tipChecks = new Map(); let checksBusy = false;
async function checkTips(cards) {
  if (checksBusy) return; checksBusy = true;
  const todo = cards.map(c => c.code || tipCodes[tightName(c.full)]?.code).filter(k => k && !(tipChecks.get(k)?.at > Date.now() - 36e5));
  try {
    await Promise.all([0, 1].map(async () => { for (let k; (k = todo.shift());) {
      if (!sug || sug.s) return; // the user has gone on
      const s = stocks.find(x => codesOf(x).nse === k) || { name: k }, r = { at: Date.now(), mc: [], gw: [], calls: [] };
      await Promise.all([mcSays(s).then(l => { r.mc = l; }).catch(() => {}), getNews(s, 6 * 36e5).then(() => { r.calls = brokerCalls(s); return growwSays(s, tipPrice.get(k)?.price); }).then(l => { r.gw = l; }).catch(() => {})]);
      tipChecks.set(k, r); if (sug && !sug.s && !pressing) drawSug();
    } }));
  } finally { checksBusy = false; }
}
// All sources for one card: the brokers, and what the chart signs say for the same time
function sourcesOf(c) {
  const r = tipChecks.get(c.code), col = spanCol(c.tips[0].span), list = c.tips.map(x => ({ who: x.who, where: same(x.who) === same(x.from) ? '' : x.from, level: x.level, word: x.word, target: x.target, t: x.t, url: x.url || x.page }));
  for (const x of r?.calls || []) if (!list.some(y => house(y.who) === house(x.who))) list.push({ who: x.who, where: x.from, level: x.level, word: x.word, target: x.target, t: x.t, url: x.url });
  const near = l => l.filter(x => x.col <= col).at(-1) || l[0], m = r && near(r.mc), g = r && near(r.gw);
  if (m) list.push({ who: 'Moneycontrol', where: 'chart signs, ' + SUG_COLS[m.col].toLowerCase(), level: m.level, word: m.word });
  if (g) list.push({ who: 'Groww', where: g.more.replace(/ ₹.*/, ''), level: g.level, word: g.word });
  return { list, wait: !r && !!c.code, agree: list.filter(x => sign_(x.level) === c.side).length };
}
// The exchange codes of the companies. They are found for the whole list and not only for the cards on screen, because two names of one company
// become one card by its code, and the list must be the same on every device.
async function findCodes(cards) {
  const open = cards.filter(c => !c.code && !(tipCodes[tightName(c.full)]?.at > Date.now() - 30 * 864e5)), all = open.length; let any = false;
  await Promise.all([0, 1, 2].map(async () => { for (let c; (c = open.shift());) try {
    const q = c.full.replace(/\b(limited|ltd)\b/gi, '').trim(), hit = (await searchStocks(q, apiGet)).find(h => h.exchange === 'NSE' && (tightName(h.company) === tightName(c.full) || sameCompany(q, h.company, h.code)));
    tipCodes[tightName(c.full)] = hit ? { at: Date.now(), code: hit.code, company: hit.company } : { at: Date.now() }; any = true;
    if (all > 12 && open.length % 12 === 0) { keepHere('tipCodes', tipCodes); if (sug && !sug.s && !pressing) drawSug(); }
  } catch {} }));
  if (any) keepHere('tipCodes', tipCodes);
  return any;
}
// The present prices of the cards on screen
let tipsBusy = false;
async function dressTips(cards) {
  if (tipsBusy) return; tipsBusy = true; let any = false;
  try {
    any = await findCodes(cards);
    const want = [...new Set(cards.map(c => c.code || tipCodes[tightName(c.full)]?.code).filter(Boolean))].filter(c => !(tipPrice.get(c)?.at > Date.now() - 60000));
    if (want.length) for (const [k, q] of await liveYahoo(want.map(c => c + '.NS'), apiGet)) { tipPrice.set(k.slice(0, -3), { price: q.price, at: Date.now() }); any = true; }
  } catch {} finally { tipsBusy = false; }
  if (any && sug && !sug.s && !pressing) drawSug();
}

// ---- The page
let sug = null; // { s: the stock or null for all, from: came from the page of all }
const TIPF = { sort: 'agree', say: 'all', time: 'all', who: '', mine: false, n: 12 };
const SUG_COLS = ['Next days', 'Next weeks', 'Next 2 to 3 months', 'About 1 year'], sugBook = new Map();
const WIDGET_COLOURS = '?posCol=2fae7a&primaryCol=d99a22&negCol=ef7f72&neuCol=e0a030';
const frame_ = (src, title, cls) => { const f = node('iframe', { src, title, className: cls || '', loading: 'lazy' }); f.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-forms'); return f; };
const tradingView = (kind, o) => 'https://www.tradingview-widget.com/embed-widget/' + kind + '/?locale=in#' + encodeURIComponent(JSON.stringify({ width: '100%', height: '100%', colorTheme: 'light', isTransparent: true, ...o }));
function openSug(s) {
  if (SET.suggest === 'no') return;
  closeMenus(); sug = { s: s || null, from: !!(sug && !sug.s && s), key: '' }; $('sug').hidden = false; document.body.classList.add('sugon'); $('sugSay').textContent = ''; $('sq').value = ''; $('shits').hidden = true; $('sugBody').replaceChildren(); drawSug(); $('sug').scrollTop = 0;
  if (s) { readSug(s); getTips(); } else if (CHECK.on) readCheck();
}
function closeSug() { if (!sug) return false; sug = null; $('sug').hidden = true; $('sugBody').replaceChildren(); document.body.classList.remove('sugon'); return true; }
function backSug() { sug?.s && sug.from ? openSug() : closeSug(); }
async function readSug(s) {
  const have = sugBook.get(s.name); if (have && Date.now() - have.at < 600000) return;
  const b = { at: Date.now(), wait: true, mc: [], gw: [], bad: [] }; sugBook.set(s.name, b); drawSug();
  try { if (!(quote(s).price > 0)) sug.price = (await getPrices(s.name, apiGet, siteNow())).price; } catch {}
  const ask = async (k, n, fn) => { try { b[k] = await fn(); } catch { b.bad.push(n); } if (sug?.s?.name === s.name) drawSug(true); };
  await Promise.all([ask('mc', 'Moneycontrol', () => mcSays(s)), (async () => { try { await getNews(s, 7200000); } catch { b.bad.push('the news of Groww'); } await ask('gw', 'Groww', () => growwSays(s)); })()]);
  b.wait = false; if (b.bad.length) b.at = 0; if (sug?.s?.name === s.name) drawSug(true);
}
const side_ = v => v > 0 ? 'buy_' : v < 0 ? 'sell_' : 'mid_';
const farFrom = (target, price) => target > 0 && price > 0 ? ' (' + (target >= price ? '+' : '−') + Math.abs((target - price) / price * 100).toFixed(0) + '%)' : '';
function feedCalls(s) {
  const c = codesOf(s), co = tightName(newsBook[s.name]?.company || known[s.name]?.company || s.preview || s.name);
  return [...FEEDS, { id: 'news' }].flatMap(f => (tipBook[f.id]?.list || []).filter(x => (x.code || tipCodes[tightName(x.full)]?.code) === c.nse && c.nse || tightName(x.full) === co).map(x => ({ who: x.who, level: x.level, word: x.word, target: x.target, t: x.t, from: x.from || f.name, url: x.url || f.url, col: spanCol(x.span) }))).sort((a, b) => b.t - a.t);
}
function sugChart(s) {
  const b = sugBook.get(s.name) || { wait: true, mc: [], gw: [], bad: [] }, price = quote(s).price > 0 ? quote(s).price : sug.price, calls = [...feedCalls(s), ...brokerCalls(s)].sort((x, y) => y.t - x.t).filter((c, i, l) => l.findIndex(x => house(x.who) === house(c.who)) === i);
  const cell = (x, t) => { const d = cell_(x); d.dataset.t = t; if (!x) d.className = 'no_'; return d; }, cell_ = x => node('td', {}, ...(x ? [node('span', { className: 'sg ' + side_(x.level) + (Math.abs(x.level) > 1 ? ' far_' : '') }, node('b', { textContent: x.word }), ...(x.more ? [node('small', { textContent: x.more })] : []))] : [node('i', { textContent: '–' })]));
  const row = (name, sub, cells, url) => node('tr', {}, node('th', { scope: 'row' }, url && !(window.Phone && APP < 19) ? node('a', { href: url, target: '_blank', rel: 'noopener noreferrer', textContent: name }) : node('span', { textContent: name }), node('small', { textContent: sub })), ...SUG_COLS.map((_, i) => cell(cells.find(x => x.col === i), SUG_COLS[i])));
  const rows = [...calls.map(c => row(c.who, (c.from && same(c.from) !== same(c.who) ? 'in ' + c.from + ', ' : '') + whenOf(c.t), [{ ...c, more: c.target ? 'Target ' + money(c.target) + farFrom(c.target, price) : 'No target given' }], c.url)),
    ...(b.mc.length ? [row('Moneycontrol', 'from its candles', b.mc)] : []), ...(b.gw.length ? [row('Groww', 'price against its averages', b.gw)] : [])];
  const all = [...calls, ...b.mc, ...b.gw], n = k => all.filter(x => side_(x.level) === k).length, bar = [['buy_', 'Buy side', n('buy_')], ['mid_', 'Middle', n('mid_')], ['sell_', 'Sell side', n('sell_')]];
  return node('section', { className: 'rp wide_' }, node('header', {}, node('h3', { textContent: 'What they say' }), node('small', { textContent: price > 0 ? 'Price now ' + money(price) : '' })),
    ...(all.length ? [node('div', { className: 'sb_', role: 'img', ariaLabel: bar.map(x => x[1] + ' ' + x[2]).join(', ') }, ...bar.filter(x => x[2]).map(([k, t, v]) => { const i = node('span', { className: k }, t + ' ' + v); i.style.flexGrow = v; return i; })),
      node('div', { className: 'tw' }, node('table', { className: 'sg_' }, node('thead', {}, node('tr', {}, node('th', { textContent: 'Source' }), ...SUG_COLS.map(t => node('th', { textContent: t })))), node('tbody', {}, ...rows)))] : [node('p', { className: 'none', textContent: b.wait ? 'Asking the websites…' : 'No suggestion for this stock was found on Moneycontrol, Groww or in the news of the last 3 months.' })]),
    node('p', { className: 'src', textContent: (all.length ? 'Green is the buy side, red the sell side; the bar only counts the boxes. The time comes from the candles or averages that a website uses, no website promises a date. Brokers mostly mean about 12 months. ' + (calls.length ? 'Broker names and targets are read by the app from reports and headlines, so press the name and read the source. ' : 'No broker has written about this stock lately in the places that the app reads. ') : '') + (b.bad.length ? 'No answer now from ' + b.bad.join(' and ') + '. ' : '') + (b.wait && all.length ? 'Still reading…' : '') }));
}
const LOOK_UP = ['ICICI Direct', 'HDFC Securities', 'Motilal Oswal', 'Kotak Securities', 'Axis Securities', 'SBI Securities', 'Economic Times', 'Moneycontrol', 'Trendlyne', 'Business Standard'];
function sugMore(s) {
  const c = codesOf(s), code = c.nse || c.bse, company = s.preview || newsBook[s.name]?.company || known[s.name]?.company || s.name, out = [];
  const card = (t, sub, ...kids) => node('section', { className: 'rp wide_' }, node('header', {}, node('h3', { textContent: t }), node('small', { textContent: sub })), ...kids);
  if (c.nse) {
    const symbol = 'NSE:' + c.nse.replace(/[&-]/g, '_'), g = (interval, tabs) => tradingView('technical-analysis', { interval, symbol, showIntervalTabs: !!tabs, displayMode: 'single' });
    out.push(card('TradingView', 'its own live meter: strong sell to strong buy', small.matches ? frame_(g('1D', true), 'TradingView meter', 'tv1') : node('div', { className: 'tvs' }, ...[['1h', 'Today', '1-hour candles'], ['1D', 'Next days', '1-day candles'], ['1W', 'Next weeks', '1-week candles'], ['1M', 'Next months', '1-month candles']].map(([i, t, x]) => node('div', {}, node('b', { textContent: t }), node('small', { textContent: x }), frame_(g(i), 'TradingView meter, ' + t))))));
  }
  if (code) out.push(card('Trendlyne', 'its own scores and checklist', node('div', { className: 'tls' }, ...[['technical-widget', 'Trendlyne technical score'], ['checklist-widget', 'Trendlyne checklist before you buy'], ['swot-widget', 'Trendlyne strengths and weaknesses']].map(([w, t]) => frame_('https://trendlyne.com/web-widget/' + w + '/Poppins/' + encodeURIComponent(code) + '/' + WIDGET_COLOURS, t)))));
  if (!(window.Phone && APP < 19)) out.push(card('Look it up yourself', 'opens a web search in your browser', node('div', { className: 'lk_' }, ...LOOK_UP.map(n => node('a', { className: 'btn', target: '_blank', rel: 'noopener noreferrer', textContent: n, href: 'https://www.google.com/search?q=' + encodeURIComponent('"' + company.replace(/\s+(limited|ltd)\.?$/i, '') + '" share target price ' + n) })))));
  return out;
}
const SAYS = { 1: ['Buy', 'buy_'], 0: ['Hold', 'mid_'], [-1]: ['Sell', 'sell_'] }, sign_ = v => v > 0 ? 1 : v < 0 ? -1 : 0;
const dayOf = t => istDay(t / 1000) === istDay(Date.now() / 1000) ? 'today' : new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });
const spanWords = x => x.span ? (x.mean ? 'about ' : '') + x.span : 'not written, mostly about 12 months';
function openTip(c) { openSug(c.own || { name: c.code || titled(c.full), preview: c.name }); }
function tipCard(c) {
  const x = c.tips[0], side = c.side, p = c.price, S = sourcesOf(c), words = { 1: 'on the buy side', 0: 'in the middle', [-1]: 'on the sell side' }[side];
  const go = node('button', { type: 'button', className: 'tn_', textContent: c.name }); go.onclick = () => openTip(c);
  const face = node('i', { className: 'av_', textContent: x.who.replace(/[^A-Za-z0-9 ]/g, '').split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase() }); face.setAttribute('aria-hidden', 'true');
  const done = p > 0 && x.target > 0 && side > 0 && p >= x.target ? 'The price is already at this target.' : p > 0 && x.target > 0 && side < 0 && p <= x.target ? 'The price is already down at this target.' : p > 0 && x.stop > 0 && side > 0 && p <= x.stop ? 'The price is already at the stop loss of this idea.' : Date.now() - x.t > 30 * 864e5 ? 'This is more than a month old.' : '';
  const fact = (t, v, cls) => node('span', {}, t, node('b', { textContent: v, className: cls || '' })), far = p > 0 && x.target > 0 ? (x.target - p) / p * 100 : null;
  const facts = node('div', { className: 'tf_' + (x.stop ? ' four_' : '') }, fact('Price now', p > 0 ? money(p) : '…'), fact('Target', x.target ? money(x.target) : 'not given'), far == null ? fact('To target', '–') : fact('To target', (far >= 0 ? '+' : '−') + Math.abs(far).toFixed(1) + '%', far > 0 ? 'up' : far < 0 ? 'dn' : ''), ...(x.stop ? [fact('Stop loss', money(x.stop))] : []));
  const more = node('button', { type: 'button', className: 'btn', textContent: 'All views' }); more.onclick = () => openTip(c); const star = c.code || c.own ? starFor({ name: c.own?.name || c.code, preview: c.name }, true) : null;
  const link = (x.url || x.page) && !(window.Phone && APP < 19) ? node('a', { href: x.url || x.page, target: '_blank', rel: 'noopener noreferrer', textContent: x.url && /\.pdf/i.test(x.url) ? 'Read the report' : x.url ? 'Read the story' : 'See the source' }) : null;
  return node('article', { className: 'tc_' },
    node('div', { className: 'tw_' }, face, node('span', {}, node('b', { textContent: x.who }), ...(c.agree > 1 ? [' and ', node('b', { textContent: c.agree - 1 + (c.agree === 2 ? ' other' : ' others') })] : []), c.agree > 1 ? ' suggest' : ' suggests'), node('small', { textContent: dayOf(x.t) })),
    node('div', { className: 'ts_' }, node('em', { className: SAYS[side][1], textContent: SAYS[side][0].toUpperCase() }), go, ...(c.own?.qty > 0 ? [node('small', { textContent: 'you have it' })] : [])),
    facts, node('p', {}, 'Time: ' + spanWords(x) + (same(x.word) !== same(SAYS[side][0]) ? '. In its own word: ' + x.word : '')), ...(done ? [node('p', { className: 'tq_', textContent: done })] : []),
    node('div', { className: 'to_' }, node('b', { className: S.agree > 1 && S.agree > S.list.length / 2 ? 'g' + SAYS[side][1] : '', textContent: S.list.length === 1 ? (S.wait ? 'Source, looking for more…' : 'Only 1 source found') : S.agree + ' of ' + S.list.length + ' sources are ' + words + (S.wait ? ', looking for more…' : '') }),
      node('ul', {}, ...S.list.slice(0, 6).map(o => node('li', { className: SAYS[sign_(o.level)][1] + 'dot' }, node('span', {}, o.url && !(window.Phone && APP < 19) ? node('a', { href: o.url, target: '_blank', rel: 'noopener noreferrer', textContent: o.who }) : node('b', { textContent: o.who }), o.where ? ' (' + o.where + ')' : ''), node('span', { textContent: o.word + (o.target ? ' ' + money(o.target).replace(/\.00$/, '') : '') + (o.t ? ', ' + dayOf(o.t) : '') }))), ...(S.list.length > 6 ? [node('li', { textContent: S.list.length - 6 + ' more under All views' })] : []))),
    node('div', { className: 'te_' }, ...(link ? [link] : []), node('span'), ...(star ? [star] : []), more));
}
function tipPart() {
  const all = tipCards(), who = new Map(); for (const c of all) for (const x of c.tips) who.set(x.who, (who.get(x.who) || 0) + 1);
  const fits = c => (TIPF.say === 'all' || sign_(c.tips[0].level) === +TIPF.say) && (TIPF.time === 'all' || spanCol(c.tips[0].span) === +TIPF.time) && (!TIPF.mine || c.own);
  const pickWho = c => TIPF.who ? c.tips.some(x => x.who === TIPF.who) ? { ...c, tips: [...c.tips.filter(x => x.who === TIPF.who), ...c.tips.filter(x => x.who !== TIPF.who)], side: sign_(c.tips.find(x => x.who === TIPF.who).level), agree: c.tips.filter(x => sign_(x.level) === sign_(c.tips.find(y => y.who === TIPF.who).level)).length } : null : c;
  const list = all.map(pickWho).filter(c => c && fits(c)), show = list.slice(0, TIPF.n), again = () => { TIPF.n = 12; drawSug(); };
  const seg = (k, opts) => node('div', { className: 'seg', role: 'group' }, ...opts.map(([v, t]) => { const b = node('button', { type: 'button', textContent: t }); b.setAttribute('aria-pressed', TIPF[k] === v); b.onclick = () => { TIPF[k] = v; again(); }; return b; }));
  const some = (k, name, opts) => { if (!small.matches) return seg(k, opts); const s = node('select', { ariaLabel: name }, ...opts.map(([v, t]) => new Option(t, v))); s.value = TIPF[k]; s.onchange = () => { TIPF[k] = s.value; again(); }; return s; }; // on the phone a choice instead of a long row
  const sel = node('select', { ariaLabel: 'Broker' }, new Option('All brokers', ''), ...[...who].sort((a, b) => b[1] - a[1]).map(([w, n]) => new Option(w + ' (' + n + ')', w))); sel.value = TIPF.who; sel.onchange = () => { TIPF.who = sel.value; again(); };
  const mine_ = node('button', { type: 'button', className: 'chip_', textContent: 'My stocks' }); mine_.setAttribute('aria-pressed', TIPF.mine); mine_.onclick = () => { TIPF.mine = !TIPF.mine; again(); };
  const more = node('button', { type: 'button', className: 'btn', textContent: 'Show ' + Math.min(12, list.length - show.length) + ' more of ' + list.length }); more.onclick = () => { TIPF.n += 12; drawSug(); };
  const read = FEEDS.filter(f => tipBook[f.id]), at = Math.max(0, tipBook.news?.at || 0, ...read.map(f => tipBook[f.id].at)), waiting = !!tipsAsked;
  if (show.length) dressTips(show).then(() => checkTips(show));
  return node('section', { className: 'tp_' }, node('header', {}, node('h3', { textContent: 'What brokers suggest now' }), node('small', { textContent: all.length ? all.length + ' stocks, ' + all.filter(c => c.agree > 1).length + ' of them suggested by two or more brokers' + (scanning ? '. Still reading, ' + scanning + '%' : waiting ? '. Still reading' : '') : '' })),
    node('div', { className: 'tb_' }, some('sort', 'Order', [['agree', 'Most agree'], ['new', 'Newest']]), seg('say', [['all', 'All'], ['1', 'Buy'], ['-1', 'Sell'], ['0', 'Hold']]), some('time', 'Time', [['all', 'Any time'], ['0', 'Next days'], ['1', 'Next month'], ['2', 'Some months'], ['3', 'About 1 year']]), sel, mine_),
    ...(!canTips() ? [node('p', { className: 'tq_', textContent: 'The screens on this device are new, because they update by themselves. But the program file you installed is old, and it cannot open ICICI Direct, 5paisa and the table of Business Standard. Install the new StockSarthi file once, and it shows the same full list as the other devices.' })] : []),
    show.length ? node('div', { className: 'tg_' }, ...show.map(tipCard)) : node('p', { className: 'none', textContent: waiting ? 'Reading what the brokers say…' : all.length ? 'No suggestion fits these choices.' : 'No suggestion could be read now. Please try again later.' }),
    ...(list.length > show.length ? [more] : []),
    node('p', { className: 'src' }, 'From ' + (read.length ? 'the open pages of ' + read.map(f => f.name + (f.id === 'bs' ? ' (table of broker reports)' : '')).join(', ') + ' and ' : '') + 'the news about ' + Object.keys(BIG).length + ' big companies' + (TIPF.mine ? ' and your own stocks' : '') + (at ? ', read at ' + clock(at) : '') + '. ' + (canTips() ? 'The list is the same for every user. ' : '') + 'A new one comes at 6, 9, 12, 15, 18 and 21 o’clock. ' + (tipBad.length ? 'No answer now from ' + tipBad.join(' and ') + '. ' : '') + 'The app only repeats what each broker has published in the last ' + TIP_DAYS + ' days. A target is a hope of the broker, not a promise.'));
}
function sugAll() {
  if (CHECK.on) return drawCheck();
  const box = $('sugBody'), first = tipPart();
  const chips = node('section', { className: 'rp wide_' }, node('header', {}, node('h3', { textContent: 'Your own stocks' }), node('small', { textContent: 'press one to see everything the websites say about it' })), stocks.length ? node('div', { className: 'lk_' }, ...stocks.map(s => { const b = node('button', { type: 'button', className: 'btn', textContent: s.name }); b.onclick = () => openSug(s); return b; })) : node('p', { className: 'none', textContent: 'Your list is empty. Search for a stock above.' }));
  if (sug.key === 'all') { box.children[1].replaceWith(first); box.children[2].replaceWith(chips); return; } // the table of TradingView stays as the user has set it
  sug.key = 'all';
  box.replaceChildren(sugTabs(), first, chips, node('section', { className: 'rp wide_' }, node('header', {}, node('h3', { textContent: 'All stocks of India' }), node('small', { textContent: 'TradingView, its own technical rating. Press a heading to sort. To watch one, search for it above.' })), frame_(tradingView('screener', { defaultColumn: 'overview', defaultScreen: 'most_capitalized', market: 'india', showToolbar: true }), 'TradingView table of Indian stocks', 'scr')));
  getTips();
}
function drawSug(part) {
  if (!sug) return; const s = sug.s;
  $('sugT').textContent = s ? (small.matches ? '' : 'Suggestions: ') + (s.preview || s.name) : 'Suggestions'; $('sugStar').hidden = !s; if (s) dressStar($('sugStar'), s);
  if (!s) return sugAll();
  if (sug.key === s.name) return $('sugBody').children[0].replaceWith(sugChart(s)); // the meters below are not loaded again
  sug.key = s.name; $('sugBody').replaceChildren(sugChart(s), ...sugMore(s));
}
function setUpSug() {
  $('sugBtn').onclick = () => openSug(); $('sugOne').onclick = () => { if (cur) openSug(cur); }; $('sugX').onclick = backSug;
  $('watchB').onclick = async () => { if (cur && !watching) { $('watchB').disabled = true; await toggleWatch(cur); $('watchB').disabled = false; } };
  $('sugStar').onclick = async () => { if (sug?.s && !watching) { $('sugStar').disabled = true; await toggleWatch(sug.s); $('sugStar').disabled = false; } };
  finder($('sq'), $('shits'), r => openSug(listed(r.name) || { name: r.name, preview: r.company })); $('sf').onsubmit = e => { e.preventDefault(); $('sq').oninput(); };
  addEventListener('keydown', e => { if (e.key === 'Escape' && sug && !document.querySelector('dialog[open]')) { if (!$('shits').hidden) $('shits').hidden = true; else backSug(); } });
}
