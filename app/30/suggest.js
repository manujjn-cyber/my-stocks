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
function watchMarks() { const b = $('watchB'); b.hidden = !cur; if (cur) dressStar(b, cur); $('sugOne').hidden = !cur || SET.suggest === 'no'; }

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
    const c = readCall(line, s, price); if (c && !out.some(x => same(x.who) === same(c.who))) out.push({ ...c, t: n.t, from: n.from, url: n.url, line });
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
async function growwSays(s) {
  const page = newsBook[s.name]?.page; if (!page) return [];
  const r = await fetch(via(NEWS_SITE + page + '/technicals'), { cache: 'no-store' }); if (!r.ok) return [];
  const m = (await r.text()).match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/), p = m && JSON.parse(m[1])?.props?.pageProps, h = p?.stockData?.header || {}, t = p?.stocksTechnicalsData;
  if (!t || !samePage({ nse: String(h.nseScriptCode || ''), bse: String(h.bseScriptCode || '') }, codesOf(s))) return [];
  const now = quote(s).price > 0 ? quote(s).price : sug?.price; if (!(now > 0)) return [];
  return [['sma10Days', '10-day', 0], ['sma20Days', '20-day', 1], ['sma50Days', '50-day', 2], ['sma200Days', '200-day', 3]].map(([k, n, col]) => { const a = t[k]; if (!(a > 0)) return null; const d = (now - a) / a * 100; return { col, level: Math.abs(d) < .3 ? 0 : d > 0 ? 1 : -1, word: Math.abs(d) < .3 ? 'At the average' : d > 0 ? 'Above average' : 'Below average', more: n + ' average ' + money(round_(a, 2)) }; }).filter(Boolean);
}

// ---- The page
let sug = null; // { s: the stock or null for all, from: came from the page of all }
const SUG_COLS = ['Next days', 'Next weeks', 'Next 2 to 3 months', 'About 1 year'], sugBook = new Map();
const WIDGET_COLOURS = '?posCol=2fae7a&primaryCol=d99a22&negCol=ef7f72&neuCol=e0a030';
const frame_ = (src, title, cls) => { const f = node('iframe', { src, title, className: cls || '', loading: 'lazy' }); f.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-forms'); return f; };
const tradingView = (kind, o) => 'https://www.tradingview-widget.com/embed-widget/' + kind + '/?locale=in#' + encodeURIComponent(JSON.stringify({ width: '100%', height: '100%', colorTheme: 'light', isTransparent: true, ...o }));
function openSug(s) {
  if (SET.suggest === 'no') return;
  closeMenus(); sug = { s: s || null, from: !!(sug && !sug.s && s), key: '' }; $('sug').hidden = false; document.body.classList.add('sugon'); $('sugSay').textContent = ''; $('sq').value = ''; $('shits').hidden = true; $('sugBody').replaceChildren(); drawSug(); $('sug').scrollTop = 0;
  if (s) readSug(s);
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
function sugChart(s) {
  const b = sugBook.get(s.name) || { wait: true, mc: [], gw: [], bad: [] }, price = quote(s).price > 0 ? quote(s).price : sug.price, calls = brokerCalls(s);
  const cell = (x, t) => { const d = cell_(x); d.dataset.t = t; if (!x) d.className = 'no_'; return d; }, cell_ = x => node('td', {}, ...(x ? [node('span', { className: 'sg ' + side_(x.level) + (Math.abs(x.level) > 1 ? ' far_' : '') }, node('b', { textContent: x.word }), ...(x.more ? [node('small', { textContent: x.more })] : []))] : [node('i', { textContent: '–' })]));
  const row = (name, sub, cells, url) => node('tr', {}, node('th', { scope: 'row' }, url && !(window.Phone && APP < 19) ? node('a', { href: url, target: '_blank', rel: 'noopener noreferrer', textContent: name }) : node('span', { textContent: name }), node('small', { textContent: sub })), ...SUG_COLS.map((_, i) => cell(cells.find(x => x.col === i), SUG_COLS[i])));
  const rows = [...calls.map(c => row(c.who, (c.from ? 'in ' + c.from + ', ' : '') + whenOf(c.t), [{ ...c, more: c.target ? 'Target ' + money(c.target) + farFrom(c.target, price) : 'No target given' }], c.url)),
    ...(b.mc.length ? [row('Moneycontrol', 'from its candles', b.mc)] : []), ...(b.gw.length ? [row('Groww', 'price against its averages', b.gw)] : [])];
  const all = [...calls, ...b.mc, ...b.gw], n = k => all.filter(x => side_(x.level) === k).length, bar = [['buy_', 'Buy side', n('buy_')], ['mid_', 'Middle', n('mid_')], ['sell_', 'Sell side', n('sell_')]];
  return node('section', { className: 'rp wide_' }, node('header', {}, node('h3', { textContent: 'What they say' }), node('small', { textContent: price > 0 ? 'Price now ' + money(price) : '' })),
    ...(all.length ? [node('div', { className: 'sb_', role: 'img', ariaLabel: bar.map(x => x[1] + ' ' + x[2]).join(', ') }, ...bar.filter(x => x[2]).map(([k, t, v]) => { const i = node('span', { className: k }, t + ' ' + v); i.style.flexGrow = v; return i; })),
      node('div', { className: 'tw' }, node('table', { className: 'sg_' }, node('thead', {}, node('tr', {}, node('th', { textContent: 'Source' }), ...SUG_COLS.map(t => node('th', { textContent: t })))), node('tbody', {}, ...rows)))] : [node('p', { className: 'none', textContent: b.wait ? 'Asking the websites…' : 'No suggestion for this stock was found on Moneycontrol, Groww or in the news of the last 3 months.' })]),
    node('p', { className: 'src', textContent: (all.length ? 'Green is the buy side, red the sell side; the bar only counts the boxes. The time comes from the candles or averages that a website uses, no website promises a date. Brokers mostly mean about 12 months. ' + (calls.length ? 'Broker names and targets are read from headlines by the app, so press the name and read the story. ' : 'No broker was named in the latest news of this stock. ') : '') + (b.bad.length ? 'No answer now from ' + b.bad.join(' and ') + '. ' : '') + (b.wait && all.length ? 'Still reading…' : '') }));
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
function sugAll() {
  const list = stocks.flatMap(s => brokerCalls(s).map(c => [s, c])).sort((a, b) => b[1].t - a[1].t), box = $('sugBody');
  const head = node('tr', {}, ...['Stock', 'Broker', 'Says', 'Target', 'Price now', ''].map(t => node('th', { textContent: t })));
  const rows = list.map(([s, c]) => { const p = quote(s).price, go = node('button', { type: 'button', className: 'lk1', textContent: s.name }); go.onclick = () => openSug(s); return node('tr', {}, node('td', {}, go), node('td', {}, c.who, node('small', { textContent: [c.from, whenOf(c.t)].filter(Boolean).join(', ') })), node('td', {}, node('span', { className: 'sg ' + side_(c.level) }, node('b', { textContent: c.word }))), node('td', {}, c.target ? money(c.target) : '–', node('small', { textContent: c.target ? farFrom(c.target, p).replace(/[ ()]/g, '') : '' })), node('td', { textContent: p > 0 ? money(p) : '–' }), node('td', {}, starFor(s, true))); });
  const mine_ = node('div', { className: 'lk_' }, ...stocks.map(s => { const b = node('button', { type: 'button', className: 'btn', textContent: s.name }); b.onclick = () => openSug(s); return b; }));
  const first = node('section', { className: 'rp wide_' }, node('header', {}, node('h3', { textContent: 'Your stocks' }), node('small', { textContent: 'press one to see what the websites say about it' })), stocks.length ? mine_ : node('p', { className: 'none', textContent: 'Your list is empty. Search for a stock above.' }));
  const calls = node('section', { className: 'rp wide_' }, node('header', {}, node('h3', { textContent: 'Brokers in the news about your stocks' }), node('small', { textContent: 'last 3 months, newest first' })), list.length ? node('div', { className: 'tw' }, node('table', { className: 'sc_' }, node('thead', {}, head), node('tbody', {}, ...rows))) : node('p', { className: 'none', textContent: 'No broker has been named in the news that the app has read about your stocks.' }));
  if (sug.key === 'all') { box.children[0].replaceWith(first); box.children[1].replaceWith(calls); return; } // the table of TradingView stays as the user has set it
  sug.key = 'all';
  box.replaceChildren(first, calls, node('section', { className: 'rp wide_' }, node('header', {}, node('h3', { textContent: 'All stocks of India' }), node('small', { textContent: 'TradingView, its own technical rating. Press a heading to sort. To watch one, search for it above.' })), frame_(tradingView('screener', { defaultColumn: 'overview', defaultScreen: 'most_capitalized', market: 'india', showToolbar: true }), 'TradingView table of Indian stocks', 'scr')));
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
