// News of a stock: the headlines of its public news page on Groww, which names the newspaper or the exchange behind each one.
// A page is used only if it carries the exchange code of the very same stock. Headlines once seen are kept for three months.

const NEWS_KEEP = 92 * 864e5, NEWS_SITE = 'https://groww.in/stocks/';
const newsBook = recall('news', {}); // Excel name -> { page, at, items: [{ t, head, more, from, url }], next }
const keepNews = () => keepHere('news', Object.fromEntries(Object.entries(newsBook).filter(([n]) => stocks.some(s => s.name === n))));

// The pages of the big companies, some of which still have an older name. As everywhere, a page counts only if it carries the stock's own code.
const BIG = Object.fromEntries('TCS tata-consultancy-services-ltd,HDFCBANK hdfc-bank-ltd,RELIANCE reliance-industries-ltd,ICICIBANK icici-bank-ltd,BHARTIARTL bharti-airtel-ltd,INFY infosys-ltd,SBIN state-bank-of-india,LT larsen-toubro-ltd,ITC itc-ltd,HINDUNILVR hindustan-unilever-ltd,AXISBANK axis-bank-ltd,BAJFINANCE bajaj-finance-ltd,MARUTI maruti-suzuki-india-ltd,KOTAKBANK kotak-mahindra-bank-ltd,TITAN titan-company-ltd,SUNPHARMA sun-pharmaceutical-industries-ltd,M&M mahindra-mahindra-ltd,NTPC ntpc-ltd,ULTRACEMCO ultratech-cement-ltd,POWERGRID power-grid-corporation-of-india-ltd,ONGC oil-natural-gas-corporation-ltd,TATASTEEL tata-steel-ltd,COALINDIA coal-india-ltd,JSWSTEEL jsw-steel-ltd,HINDALCO hindalco-industries-ltd,ADANIENT adani-enterprises-ltd,ADANIPORTS adani-ports-and-special-economic-zone-ltd,ASIANPAINT asian-paints-ltd,NESTLEIND nestle-india-ltd,ETERNAL zomato-ltd,TATACONSUM tata-global-beverages-ltd,WIPRO wipro-ltd,HCLTECH hcl-technologies-ltd,TECHM tech-mahindra-ltd,BAJAJ-AUTO bajaj-auto-ltd,BAJAJFINSV bajaj-finserv-ltd,EICHERMOT eicher-motors-ltd,HEROMOTOCO hero-motocorp-ltd,DRREDDY dr-reddys-laboratories-ltd,CIPLA cipla-ltd,APOLLOHOSP apollo-hospitals-enterprise-ltd,GRASIM grasim-industries-ltd,DIVISLAB divis-laboratories-ltd,BRITANNIA britannia-industries-ltd,INDUSINDBK indusind-bank-ltd,SBILIFE sbi-life-insurance-company-ltd,BEL bharat-electronics-ltd,HAL hindustan-aeronautics-ltd,TRENT trent-ltd,SHRIRAMFIN shriram-transport-finance-company-ltd,JIOFIN jio-financial-services-ltd,DLF dlf-ltd,LODHA lodha-developers-ltd,GODREJPROP godrej-properties-ltd,HDFCLIFE hdfc-standard-life-insurance-co-ltd,VBL varun-beverages-ltd,PIDILITIND pidilite-industries-ltd,DMART avenue-supermarts-ltd,SIEMENS siemens-ltd,INDIGO interglobe-aviation-ltd,TVSMOTOR tvs-motor-company-ltd,TATAPOWER tata-power-company-ltd,ABB abb-india-ltd,HAVELLS havells-india-ltd,ADANIPOWER adani-power-ltd,JSWENERGY jsw-energy-ltd,PFC power-finance-corporation-ltd,IOC indian-oil-corporation-ltd,RECLTD rec-ltd,BPCL bharat-petroleum-corporation-ltd,GAIL gail-india-ltd,VEDL vedanta-ltd,JINDALSTEL jindal-steel-power-ltd,CANBK canara-bank,BANKBARODA bank-of-baroda,PNB punjab-national-bank,IDFCFIRSTB idfc-bank-ltd,FEDERALBNK the-federal-bank-ltd,CHOLAFIN cholamandalam-investment-finance-company-ltd,MUTHOOTFIN muthoot-finance-ltd,ICICIGI icici-lombard-general-insurance-co-ltd,NAUKRI info-edge-india-ltd,POLICYBZR pb-fintech-ltd,SWIGGY swiggy-ltd,NYKAA fsn-ecommerce-ventures-ltd,DIXON dixon-technologies-india-ltd,POLYCAB polycab-india-ltd,CUMMINSIND cummins-india-ltd,BHARATFORG bharat-forge-ltd,MOTHERSON motherson-sumi-systems-ltd,BOSCHLTD bosch-ltd,ASHOKLEY ashok-leyland-ltd,LUPIN lupin-ltd,AUROPHARMA aurobindo-pharma-ltd,ZYDUSLIFE cadila-healthcare-ltd,TORNTPHARM torrent-pharmaceuticals-ltd,MAXHEALTH max-healthcare-institute-ltd,BSE bse-ltd,MCX multi-commodity-exchange-of-india-ltd,HDFCAMC hdfc-asset-management-company-ltd,PERSISTENT persistent-systems-ltd,COFORGE niit-technologies-ltd,MARICO marico-ltd,DABUR dabur-india-ltd,COLPAL colgatepalmolive-india-ltd,GODREJCP godrej-consumer-products-ltd,UPL upl-ltd,SRF srf-ltd,AMBUJACEM ambuja-cements-ltd,ACC acc-ltd,SUZLON suzlon-energy-ltd,WAAREEENER waaree-energies-ltd'.split(',').map(x => x.split(' ')));

// The exchange codes of a stock
function codesOf(s) {
  const n = bare(s.name).replace(/\.(NS|BO)$/, ''), y = symbolOf(s) || '';
  return { nse: isSymbol(n) && !/^\d+$/.test(n) ? n : /\.NS$/.test(y) ? y.slice(0, -3) : listing[s.name]?.ex === 'NSE' ? listing[s.name].code : '', bse: bseCode(s.name) || n.match(/^\d{6}$/)?.[0] || '' };
}
const slugWords = t => t.toLowerCase().replace(/&/g, ' ').replace(/\blimited\b/g, 'ltd').replace(/[^a-z0-9]+/g, '-').split('-').filter(w => w && !/^(the|and|ltd|\d{1,13})$/.test(w));
const slugOf = c => c.toLowerCase().replace(/^the /, '').replace(/&/g, ' ').replace(/\blimited\b/g, 'ltd').replace(/['.()]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// The names of all pages, read once a month
let pagesAsked = null;
const allPages = () => pagesAsked ||= (async () => {
  try { const m = JSON.parse(localStorage.newsmap || 'null'); if (m?.at > Date.now() - 30 * 864e5) return m.list.split('\n'); } catch {}
  const r = await fetch(via('https://groww.in/stocks-sitemap.xml'), { cache: 'no-store' });
  if (!r.ok) throw Error('net');
  const list = [...(await r.text()).matchAll(/<loc>https:\/\/groww\.in\/stocks\/([a-z0-9-]+)<\/loc>/g)].map(m => m[1]);
  if (list.length > 500) try { localStorage.newsmap = JSON.stringify({ at: Date.now(), list: list.join('\n') }); } catch {}
  return list;
})().catch(e => { pagesAsked = null; throw e; });

// One news page: the codes it stands for, its headlines, and the company's dates
async function newsPage(slug) {
  const r = await fetch(via(NEWS_SITE + slug + '/market-news'), { cache: 'no-store' });
  if (r.status === 404) return null;
  if (!r.ok) throw Error('net');
  return readNewsPage(await r.text());
}
function readNewsPage(html) {
  const m = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!m) return null;
  const p = JSON.parse(m[1])?.props?.pageProps || {}, h = p.stockData?.header || {}, day = t => +new Date(String(t).slice(0, 19) + '+05:30');
  if (!h.nseScriptCode && !h.bseScriptCode) return null;
  return {
    nse: String(h.nseScriptCode || ''), bse: String(h.bseScriptCode || ''), company: h.displayName || '',
    items: (Array.isArray(p.newsData) ? p.newsData : []).map(n => {
      const [head, ...more] = String(n.title || '').split('\n').map(x => x.trim()).filter(Boolean);
      return { t: day(n.pubDate), head: head || '', more: more.join(' '), from: String(n.source || ''), url: /^https:\/\//.test(n.url || '') ? n.url : '' };
    }).filter(n => n.head && n.t > 0).sort((a, b) => b.t - a.t),
    next: (Array.isArray(p.eventsData) ? p.eventsData : []).map(e => ({ t: day(e.primaryDate), what: String(e.eventTitle || '') })).filter(e => e.what && e.t > Date.now() - 864e5).sort((a, b) => a.t - b.t).slice(0, 2),
  };
}
const samePage = (p, c) => !!p && !!((c.nse && p.nse === c.nse) || (c.bse && p.bse === c.bse));

// Finds the page of a stock by its company name, and takes it only if the code on the page is the stock's own
async function findNews(s) {
  if (typeof isFund === 'function' && isFund(s)) throw Error('notfund');
  const c = codesOf(s), have = newsBook[s.name]?.page || BIG[c.nse];
  if (notListed(s.name)) throw Error('notlisted');
  if (have) { const p = await newsPage(have); if (samePage(p, c)) return [have, p]; }
  let names = [known[s.name]?.company, listing[s.name]?.company];
  try {
    const hits = (await searchStocks(c.nse || c.bse || plain(s.name), apiGet)).filter(h => c.nse || c.bse ? h.code === c.nse || h.code === c.bse : sameCompany(s.name, h.company, h.code));
    if (!c.nse && !c.bse && hits[0]) c[hits[0].exchange === 'NSE' ? 'nse' : 'bse'] = hits[0].code;
    names.push(...hits.map(h => h.company));
  } catch (e) { if (!c.nse && !c.bse) throw Error('net'); }
  names = [...new Set([...names, plain(s.name)].filter(Boolean))];
  if (!c.nse && !c.bse) throw Error('notfound');
  const tried = new Set(), attempt = async slug => { if (!slug || tried.has(slug)) return null; tried.add(slug); const p = await newsPage(slug); return samePage(p, c) ? [slug, p] : null; };
  let silent = false; const all = await allPages().catch(() => { silent = true; return []; }), first = names.map(slugOf).filter(x => !all.length || all.includes(x));
  for (const x of first.slice(0, 3)) { const p = await attempt(x); if (p) return p; }
  const want = names.map(slugWords).filter(w => w.length), score = x => { const w = slugWords(x); return Math.max(0, ...want.map(m => 2 * m.filter(k => w.includes(k)).length / (m.length + w.length))); };
  const near = all.map(x => [score(x), x]).filter(([n]) => n >= .55).sort((a, b) => b[0] - a[0]).slice(0, 5);
  for (const [, x] of near) { const p = await attempt(x); if (p) return p; }
  throw Error(silent || !all.length ? 'net' : 'notfound'); // no answer is not the same as no page
}

const newsAsked = new Map();
// The news of one stock: from memory while it is fresh enough, otherwise read again
function getNews(s, old) {
  const b = newsBook[s.name];
  if (b && Date.now() - b.at < old) return Promise.resolve(b);
  if (!newsAsked.has(s.name)) newsAsked.set(s.name, (async () => {
    try {
      const [page, p] = await findNews(s), was = b?.page === page ? b.items : [], seen = new Set(p.items.map(n => n.head));
      return newsBook[s.name] = { page, at: Date.now(), company: p.company, next: p.next, items: [...p.items, ...was.filter(n => !seen.has(n.head))].filter(n => n.t > Date.now() - NEWS_KEEP).sort((a, b) => b.t - a.t).slice(0, 60) };
    } catch (e) {
      if (/^not/.test(e.message)) return newsBook[s.name] = { at: Date.now(), none: e.message, items: [] };
      throw Error('The news website did not answer. Check the internet, then press Read again.');
    } finally { newsAsked.delete(s.name); keepNews(); newsMark(s); }
  })());
  return newsAsked.get(s.name);
}

const whenOf = t => { const m = (Date.now() - t) / 60000; return m < 60 ? Math.max(1, Math.round(m)) + ' min ago' : m < 1440 ? Math.round(m / 60) + (Math.round(m / 60) === 1 ? ' hour ago' : ' hours ago') : new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' }); };
const NEWS_NONE = { notfund: 'Mutual funds have no news page in the app.', notlisted: 'This company is not listed yet, so there is no news page for it.', notfound: 'No news page was found for this stock.' };

// ---- The window
let newsOf = null;
async function openNews(s, again) {
  newsOf = s;
  $('newsT').textContent = 'News: ' + s.name; $('newsMove').replaceChildren(); $('newsList').replaceChildren(node('p', { className: 'none', textContent: newsBook[s.name]?.items.length ? '' : 'Reading the news…' }));
  if (newsBook[s.name]) showNews(s, newsBook[s.name]);
  if (!$('newsDlg').open) $('newsDlg').showModal();
  $('newsAgain').disabled = true; showMove(s);
  try { const b = await getNews(s, again ? 0 : 300000); if (newsOf === s) { showNews(s, b); newsRead(s); $('newsSay').textContent = again ? 'Read again just now.' : ''; } }
  catch (e) { if (newsOf === s) { $('newsSay').textContent = e.message; if (!newsBook[s.name]) $('newsList').replaceChildren(); } }
  $('newsAgain').disabled = false; headline(); newsLine();
}
function showNews(s, b) {
  const recent = Date.now() - 7 * 864e5, latest = b.items.filter((n, i) => n.t > recent || i < 1), older = b.items.filter(n => !latest.includes(n));
  const line = n => {
    const link = n.url && !(window.Phone && APP < 19), h = link ? node('a', { href: n.url, target: '_blank', rel: 'noopener noreferrer', textContent: n.head }) : node('span', { textContent: n.head });
    return node('li', {}, h, ...(n.more ? [node('p', { textContent: n.more })] : []), node('small', { textContent: [/^(BSE|NSE)$/.test(n.from) ? n.from + ' company filing' : n.from, whenOf(n.t)].filter(Boolean).join(' · ') }));
  };
  const part = (t, l) => l.length ? [node('h3', { textContent: t }), node('ul', {}, ...l.map(line))] : [];
  const more = 'https://news.google.com/search?hl=en-IN&gl=IN&ceid=IN:en&q=' + encodeURIComponent('"' + (b.company || plain(s.name)) + '" share when:90d');
  const reach = b.items.at(-1), short = b.items.length >= 10 && reach.t > Date.now() - 80 * 864e5;
  $('newsList').replaceChildren(
    ...(b.next?.length ? [node('p', { className: 'soon', textContent: 'Coming up: ' + b.next.map(e => e.what + ', ' + new Date(e.t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' })).join(' · ') })] : []),
    ...(b.items.length ? [...part(latest[0]?.t > recent ? 'Latest, last 7 days' : 'Latest', latest), ...part('Last 3 months', older)] : [node('p', { className: 'none', textContent: NEWS_NONE[b.none] || 'No news in the last 3 months.' })]),
    node('p', { className: 'src' }, (b.items.length ? 'Headlines from the public news page of Groww, read at ' + clock(b.at) + '. ' + (short ? 'It gives the newest 10, here back to ' + whenOf(reach.t) + '. The app keeps those it has seen for 3 months. ' : '') : ''),
      ...(window.Phone && APP < 19 ? ['To open the full stories, install the new version of the app.'] : b.none === 'notlisted' ? [] : [node('a', { href: more, target: '_blank', rel: 'noopener noreferrer', textContent: 'All news of 3 months on Google News' })])));
}
// How the price has moved: today, a week, a month and three months, with the highest and lowest
async function showMove(s) {
  let d = s === cur && data ? data : null;
  try { d ||= await getPrices(s.name, apiGet, away.get(s.name) || siteNow()); } catch { return; }
  if (newsOf !== s || !d?.points?.length) return;
  const now = d.price, at = n => d.points.findLast(p => p.t * 1000 <= Date.now() - n * 864e5)?.c, was = quotes.get(s.name)?.prev ?? prevOf(d);
  const cell = (t, from) => { const p = from ? (now - from) / from * 100 : null; return node('span', { className: p == null ? '' : p > .004 ? 'up' : p < -.004 ? 'dn' : '' }, node('small', { textContent: t }), p == null ? '–' : (p > 0 ? '+' : p < 0 ? '−' : '') + Math.abs(p).toFixed(2) + '%'); };
  const last = d.points.filter(p => p.t * 1000 > Date.now() - 92 * 864e5), hi = Math.max(...last.map(p => p.h ?? p.c)), lo = Math.min(...last.map(p => p.l ?? p.c));
  $('newsMove').replaceChildren(node('b', { textContent: money(now, d.currency) }), cell('Last day', was), cell('1 week', at(7)), cell('1 month', at(30)), cell('3 months', at(91)), ...(last.length ? [node('span', {}, node('small', { textContent: '3-month low to high' }), money(lo) + ' to ' + money(hi))] : []));
}

// The one line for a stock: the newest story that names the company itself, because some stories are about several companies
function mainNews(s) {
  const b = newsBook[s.name], l = b?.items || [], c = codesOf(s), word = slugWords(b?.company || '')[0] || '';
  const names = [c.nse, word.length > 2 ? word : ''].filter(Boolean).map(x => new RegExp('(^|[^a-z0-9])' + x.replace(/[^a-z0-9]/gi, '.?') + '([^a-z0-9]|$)', 'i')), told = t => names.some(r => r.test(t));
  const recent = l.filter(n => n.t > (l[0]?.t || 0) - 14 * 864e5), n = recent.find(x => told(x.head)) || recent.find(x => told(x.more)) || l[0];
  return n && { t: n.t, from: n.from, head: !told(n.head) && told(n.more) ? n.more : n.head };
}

// New: a story of the last seven days that came after the user last opened the news of this stock. At the very beginning, of the last three days.
const newsSeen = recall('newsSeen', {});
const freshNews = s => { const t = SET.news === 'no' ? 0 : mainNews(s)?.t || 0; return t > Date.now() - 7 * 864e5 && t > (newsSeen[s.name] ?? Date.now() - 3 * 864e5); };
function newsMark(s) { // the small mark in the list
  const r = rowOf.get(s.name), on = freshNews(s); if (cur?.name === s.name) $('newsBox').classList.toggle('new_', on);
  if (!r?.nw || r.nw.hidden === !on) return;
  r.nw.hidden = !on; r.nw.title = on ? mainNews(s).head : ''; recount();
}
function newsRead(s) { newsSeen[s.name] = Date.now(); keepHere('newsSeen', Object.fromEntries(Object.entries(newsSeen).filter(([n]) => stocks.some(x => x.name === n)))); newsMark(s); }

// ---- One line under the notes of the stock on screen
function newsLine() {
  const s = cur; if (!s || s.preview) return;
  const n = mainNews(s);
  $('newsOne').textContent = n ? n.head : newsBook[s.name] ? NEWS_NONE[newsBook[s.name].none] || 'No news in the last 3 months.' : 'Press to read the news of this stock.';
  $('newsBox').classList.toggle('new_', freshNews(s));
  $('newsOne').title = n ? n.head + '\n' + [n.from, whenOf(n.t)].filter(Boolean).join(' · ') : '';
  $('newsWhen').textContent = n ? [n.from, whenOf(n.t)].filter(Boolean).join(' · ') : '';
}
let newsFor = null;
function newsHere() { // read once the stock has been on the screen for a moment
  newsLine();
  const s = cur; if (!s || s.preview || newsFor === s) return;
  newsFor = s;
  setTimeout(() => { if (cur === s) getNews(s, 3 * 3600000).then(() => { if (cur === s) newsLine(); headline(); }).catch(() => {}); }, 1200);
}

// ---- One headline on the home page: the newest news of the user's own stocks, one after the other
const headBox = node('button', { id: 'headline', type: 'button', hidden: true });
let headTurn = 0;
const ownFirst = () => { const own = stocks.filter(s => s.qty > 0 && !notListed(s.name)); return (own.length ? own.sort((a, b) => (quotes.get(b.name)?.price || 0) * b.qty - (quotes.get(a.name)?.price || 0) * a.qty) : stocks.filter(s => !notListed(s.name))).slice(0, own.length ? 25 : 10); };
function headline() {
  const list = SET.news === 'no' ? [] : ownFirst().map(s => [s, mainNews(s)]).filter(([, n]) => n && n.t > Date.now() - 30 * 864e5).sort((a, b) => b[1].t - a[1].t).slice(0, 6);
  headBox.hidden = !list.length; if (!list.length) return;
  const [s, n] = list[headTurn % list.length], text = s.name + ': ' + n.head;
  if (headBox.title === text) return;
  headBox.title = text; headBox.replaceChildren(node('small', { textContent: 'News' }), node('span', { textContent: text })); headBox.onclick = () => openNews(s);
}
let newsRound = 0;
// All stocks, so that the list can show who has news: first what the user holds, then those with a target or a flag, then the others
const newsOrder = () => { const own = ownFirst(), w = s => (s.qty > 0 ? 4 : 0) + (s.target > 0 || s.stop > 0 ? 2 : 0) + (flagOf(s) ? 1 : 0); return [...own, ...stocks.filter(s => !own.includes(s) && !notListed(s.name)).sort((a, b) => w(b) - w(a))].slice(0, 60); };
async function newsAll() { // slowly, one stock after the other: held ones every two hours, the others every eight
  if (SET.news === 'no' || document.hidden || !unlocked() || !stocks.length) return;
  const me = ++newsRound;
  for (const s of newsOrder()) {
    if (newsBook[s.name] && Date.now() - newsBook[s.name].at < (newsBook[s.name].none ? 7 * 864e5 : s.qty > 0 ? 2 * 3600000 : 8 * 3600000)) continue;
    try { await getNews(s, 3600000); } catch { return; }
    if (me !== newsRound) return;
    headline(); await new Promise(r => setTimeout(r, 1500)); if (me !== newsRound || document.hidden) return;
  }
}
function setUpNews() {
  $('newsB').onclick = $('newsOne').onclick = () => { if (cur && !cur.preview) openNews(cur); };
  $('newsAgain').onclick = () => newsOf && openNews(newsOf, true);
  $('newsDlg').addEventListener('close', () => { newsOf = null; $('newsSay').textContent = ''; });
  setInterval(() => { if (!document.hidden && !headBox.matches(':hover,:focus') && !document.querySelector('dialog[open]')) { headTurn++; headline(); } }, 12000);
  setTimeout(newsAll, 9000); setInterval(newsAll, 1800000);
}
