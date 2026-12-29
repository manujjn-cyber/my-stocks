// ---- Mutual funds. A fund stands in the list like a stock, with units instead of shares and its NAV, one price for each working day.
// The NAV is that of AMFI, read through the free service mfapi.in. A fund carries its AMFI code in its name, such as
// "Parag Parikh Flexi Cap Fund - Direct Plan - Growth (MF 122639)", so that never the price of another plan is shown.
const FUND_API = 'https://api.mfapi.in/mf/', FUND_SITE = 'AMFI, through mfapi.in';
const foundFund = recall('funds', {}); // a name written without code -> its code, if exactly one fund has all its words
const fundCode = name => String(name || '').match(/\(MF (\d{5,7})\)\s*$/i)?.[1] || foundFund[name] || '';
const isFund = s => !!fundCode(s?.name);
const looksFund = name => /\b(fund|elss|fof|scheme)\b/i.test(name) && !isSymbol(bare(name));
const tidyName = name => String(name).replace(/\s*\((MF|BSE) \d+\)\s*$/i, ''); // without the code, for the screen
const unitsOf = s => n => n.toLocaleString('en-IN', { maximumFractionDigits: 3 }) + (isFund(s) ? n === 1 ? ' unit' : ' units' : n === 1 ? ' share' : ' shares');
async function fundGet(path) { // through the program; an older program may not open this website, then the page asks it itself
  try { const r = await fetch(via(FUND_API + path), { cache: 'no-store' }); if (r.ok) return await r.json(); if (r.status === 404) return null; } catch {}
  const r = await fetch(FUND_API + path, { cache: 'no-store' }); if (r.status === 404) return null; if (!r.ok) throw Error('net'); return r.json();
}
const fundRank = n => (/direct/i.test(n) ? 0 : 2) + (/growth/i.test(n) ? 0 : 1) + (/idcw|dividend|payout|reinvest|bonus|segregated/i.test(n) ? 4 : 0);
async function searchFunds(q) {
  const l = await fundGet('search?q=' + encodeURIComponent(q)); if (!Array.isArray(l)) return [];
  return l.filter(x => x.schemeCode && x.schemeName).map(x => ({ exchange: 'Fund', code: String(x.schemeCode), company: x.schemeName.trim(), name: x.schemeName.trim().replace(/\s+/g, ' ') + ' (MF ' + x.schemeCode + ')' })).sort((a, b) => fundRank(a.company) - fundRank(b.company) || (a.company < b.company ? -1 : 1));
}
const fundWords = n => [...new Set(tidyName(n).toLowerCase().replace(/[^a-z0-9]+/g, ' ').split(' ').filter(w => w && !/^(plan|option|the|an|open|ended|scheme|fund|mutual|mf)$/.test(w)))].sort().join(' ');
async function fundByName(name) { // only when one single fund has exactly these words, plan and option included
  const want = fundWords(name), l = await searchFunds(want.split(' ').filter(w => !/^(direct|regular|growth|idcw)$/.test(w)).slice(0, 4).join(' ')), hit = l.filter(x => fundWords(x.company) === want);
  if (hit.length !== 1) return ''; foundFund[name] = hit[0].code; keepHere('funds', foundFund); if (typeof menu === 'function') setTimeout(menu, 50); return hit[0].code;
}
const fundBook = new Map(); // code -> { at, points, company, kind }
async function fromFund(name) {
  const code = fundCode(name); let b = fundBook.get(code);
  if (!b || Date.now() - b.at > 36e5) {
    const j = await fundGet(code), list = (j?.data || []).map(x => { const m = String(x.date).match(/^(\d{2})-(\d{2})-(\d{4})$/), v = +x.nav; return m && v > 0 ? { t: Date.UTC(+m[3], +m[2] - 1, +m[1], 10) / 1000, v } : null; }).filter(Boolean).sort((a, b) => a.t - b.t);
    if (!list.length) throw Error('notfound');
    b = { at: Date.now(), points: list.map(x => ({ t: x.t, o: x.v, h: x.v, l: x.v, c: x.v })), company: j.meta?.scheme_name || tidyName(name), house: j.meta?.fund_house || '', kind: j.meta?.scheme_category || '' }; fundBook.set(code, b);
  }
  const all = b.points, last = all.at(-1), year = Date.now() / 1000 - 372 * 86400, points = all.filter(p => p.t > year), kinds = recall('fundkinds', {}); if (b.kind && kinds[code] !== b.kind) { kinds[code] = b.kind; keepHere('fundkinds', kinds); }
  return { points: points.length ? points.map(p => ({ ...p })) : all.slice(-250).map(p => ({ ...p })), older: all, price: last.c, time: last.t, dayOnly: true, currency: 'INR', company: b.company, exchange: [b.house, b.kind.replace(/^.*Scheme - /, '')].filter(Boolean).join(' · ') || 'Mutual fund', site: 'fund', siteName: FUND_SITE, failed: [] };
}
const fundKind = s => { const k = recall('fundkinds', {})[fundCode(s.name)] || ''; return /equity|elss|aggressive|arbitrage|balanced advantage|dynamic asset|index fund|nifty|sensex/i.test(k + ' ' + (/index/i.test(k) ? s.name : '')) && !/debt|gilt|sdl|bond|gold|silver|conservative/i.test(k + ' ' + s.name) ? 'equity' : 'other'; };
