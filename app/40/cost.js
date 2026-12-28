// ---- Selling charges and tax, in a window of its own. Everything is counted here on the device, from the rates below.
// Checked on 28 December 2026: charges on the price pages of Zerodha and Groww (STT, stamp duty, exchange, SEBI, GST, demat fee);
// tax of the tax year 2026-27 (Income-tax Act 2025, sections 196 and 198). When a rate changes, only this block changes, by an update.
const RATE = { when: 'December 2026', year: '2026-27', stt: .001, stamp: .00015, sebi: .000001, ex: { NSE: .0000307, BSE: .0000375 }, gst: .18, st: .20, lt: .125, free: 125000, cess: .04 };
const BROKERS = { zerodha: { name: 'Zerodha', fee: () => 0, dp: 13 }, groww: { name: 'Groww', fee: v => Math.max(5, Math.min(20, v * .001)), dp: 20 }, own: { name: 'Another broker' } };
const costSet = () => ({ broker: 'zerodha', ex: 'NSE', pct: .1, max: 20, dp: 20, st: 0, lt: 0, ...recall('cost', {}) });
const feeOf = (c, v) => c.broker === 'own' ? (c.max > 0 ? Math.min(+c.max, v * c.pct / 100) : v * c.pct / 100) : (BROKERS[c.broker] || BROKERS.zerodha).fee(v);
const dpOf = (c, v) => c.broker === 'own' ? +c.dp || 0 : c.broker === 'groww' && v < 100 ? 0 : (BROKERS[c.broker] || BROKERS.zerodha).dp;
// The charges of one delivery order: what the broker takes off when selling, or adds when buying
const isEtf = s => !!s?.name && /BEES\b|ETF/i.test(s.name) && !isFund(s); // its STT is 0.001%, and only when selling
function charges(kind, v, c = costSet(), etf) {
  if (!(v > 0)) return { brokerage: 0, stt: 0, ex: 0, sebi: 0, gst: 0, dp: 0, stamp: 0, all: 0 };
  const brokerage = feeOf(c, v), ex = v * RATE.ex[c.ex], sebi = v * RATE.sebi, dp = kind === 'sell' ? dpOf(c, v) : 0, stt = etf ? kind === 'sell' ? v * .00001 : 0 : v * RATE.stt, stamp = kind === 'buy' ? v * RATE.stamp : 0, gst = (brokerage + ex + sebi + dp) * RATE.gst;
  return { brokerage, stt, ex, sebi, gst, dp, stamp, all: brokerage + stt + ex + sebi + gst + dp + stamp };
}
// Tax of a year on short-term and long-term gains together. A short-term loss lowers both kinds of gain, a long-term loss only long-term gains.
function yearTax(st, lt) { if (st < 0) { lt += st; st = 0; } lt = Math.max(0, lt); return (st * RATE.st + Math.max(0, lt - RATE.free) * RATE.lt) * (1 + RATE.cess); }
const taxOn = (st, lt, c = costSet()) => yearTax(+c.st + st, +c.lt + lt) - yearTax(+c.st, +c.lt); // what this sale adds to the tax of the year; below zero it lowers it
const longFrom = d => { const x = plusMonths(new Date(d + 'T00:00'), 12); x.setDate(x.getDate() + 1); return x; }; // the first day on which shares bought on d are long term
// The oldest shares are sold first, as the demat account counts
function soldLots(s, qty, noDate = 'short', now = new Date()) {
  const out = []; let left = qty;
  for (const l of [...lotsOf(s)].sort((a, b) => (a.date || '0') < (b.date || '0') ? -1 : 1)) { const q = Math.min(left, l.qty); if (q > 1e-9) { out.push({ qty: q, price: l.price, date: l.date, long: l.date ? now >= longFrom(l.date) : noDate === 'long' }); left -= q; } if (left <= 1e-9) break; }
  return out;
}
// Everything about one sale
function saleOf(s, qty, price, c = costSet(), noDate) {
  const value = qty * price, ch = charges('sell', value, c, isEtf(s)), lots = soldLots(s, qty, noDate), off = value > 0 ? (ch.all - ch.stt) / value : 0; // STT may not be taken off the gain
  let st = 0, lt = 0; for (const l of lots) { const g = l.qty * (price * (1 - off) - l.price); if (l.long) lt += g; else st += g; }
  const paid = lots.reduce((a, l) => a + l.qty * l.price, 0), net = value - ch.all;
  return { value, ch, lots, st, lt, paid, net, gain: net - paid };
}

// A mutual fund: exit load of the fund house, STT only for equity funds, no broker and no demat fee; other funds are taxed by the user's own tax slab
function fundSale(s, qty, nav, o, c = costSet(), noDate) {
  const value = qty * nav, load = value * (+o.load || 0) / 100, stt = o.kind === 'equity' ? value * .00001 : 0, lots = soldLots(s, qty, noDate), paid = lots.reduce((a, l) => a + l.qty * l.price, 0); let st = 0, lt = 0;
  for (const l of lots) { const g = l.qty * (nav * (1 - (+o.load || 0) / 100) - l.price); if (o.kind === 'equity' && l.long) lt += g; else st += g; }
  const net = value - load - stt, tax = o.kind === 'equity' ? taxOn(st, lt, c) : Math.max(0, st + lt) * (+o.slab || 0) / 100 * (1 + RATE.cess); return { value, load, stt, lots, paid, net, gain: net - paid, st, lt, tax, ch: { all: load + stt } };
}
const fundSet = s => ({ kind: fundKind(s), load: 0, slab: 20, ...recall('fundcost', {})[fundCode(s.name)] });
let costOf_ = null;
function openCost(s, qty) {
  const own = stocks.filter(x => x.qty > 0), c = costSet(); s = s && own.includes(s) ? s : own.includes(cur) ? cur : own[0];
  if (!s) { $('costBody').replaceChildren(node('p', { textContent: 'Write a quantity and a buying price at one of your stocks first. Then this window counts what is left after a sale.' })); if (!$('costDlg').open) $('costDlg').showModal(); return; }
  costOf_ = s; const box = $('costBody'), p0 = quote(s).price > 0 ? round_(quote(s).price, 2) : '';
  const field = (label, x) => node('label', {}, label, x), num = v => node('input', { inputMode: 'decimal', autocomplete: 'off', value: v }), sel = (opts, v) => { const x = node('select', {}, ...opts.map(([k, t]) => new Option(t, k))); x.value = v; return x; };
  const which = sel(own.map((x, i) => [i, tidyName(x.name)]), own.indexOf(s)), q = num(qty || s.qty), p = num(p0), br = sel(Object.entries(BROKERS).map(([k, b]) => [k, b.name]), c.broker), ex = sel([['NSE', 'NSE'], ['BSE', 'BSE']], c.ex), pct = num(c.pct), max = num(c.max), dp = num(c.dp), st = num(c.st || ''), lt = num(c.lt || ''), held = sel([['short', 'No, 12 months or less'], ['long', 'Yes, more than 12 months']], 'short');
  const F0 = isFund(s), fast = node('div', { className: 'fast_' }, ...[['25%', .25], ['Half', .5], ['All', 1]].map(([t, f]) => { const b = node('button', { type: 'button', className: 'btn', textContent: t }); b.onclick = () => { q.value = f === 1 ? s.qty : F0 ? round_(s.qty * f, 3) : Math.max(1, Math.floor(s.qty * f)); show(); }; return b; }));
  const ownBox = node('div', { className: 'cf_' }, field('Brokerage in %', pct), field('Highest brokerage in ₹', max), field('Demat (DP) fee in ₹', dp)), noDate = node('div', { className: 'cf_' }, field('Held more than 12 months?', held)), out = node('div', {});
  const more = node('details', {}, node('summary', { textContent: 'Other gains or losses of this tax year' }), node('p', { textContent: 'They matter because the first ₹1,25,000 of long-term gain in a year is free of tax, and losses can lower the tax. Write a loss with a minus.' }), node('div', { className: 'cf_' }, field('Short term so far in ₹', st), field('Long term so far in ₹', lt)));
  if (+c.st || +c.lt) more.open = true;
  const F = isFund(s) ? fundSet(s) : null, fk = F && sel([['equity', 'Equity fund'], ['other', 'Debt or other fund']], F.kind), fl = F && num(F.load), fs = F && sel([5, 10, 15, 20, 25, 30].map(x => [x, x + '%']), F.slab), slabF = F && field('My tax slab', fs);
  const line = (t, v, cls, small) => node('div', { className: 'cl_ ' + (cls || '') }, node('span', {}, t, ...(small ? [node('small', { textContent: small })] : [])), node('b', { textContent: v })), minus = v => v > .004 ? '−' + rs(v) : rs(0);
  const show = () => {
    const set = { broker: br.value, ex: ex.value, pct: toNum(pct.value) || 0, max: toNum(max.value) || 0, dp: toNum(dp.value) || 0, st: +String(st.value).replace(/[,₹\s]/g, '').replace('−', '-') || 0, lt: +String(lt.value).replace(/[,₹\s]/g, '').replace('−', '-') || 0 }; keepHere('cost', set);
    ownBox.hidden = br.value !== 'own'; const n = toNum(q.value), at = toNum(p.value); noDate.hidden = !lotsOf(s).some(l => !l.date);
    if (F) { ownBox.hidden = true; slabF.hidden = fk.value === 'equity'; const all = recall('fundcost', {}); all[fundCode(s.name)] = { kind: fk.value, load: toNum(fl.value) || 0, slab: +fs.value }; keepHere('fundcost', all); }
    if (!(n > 0) || !(at > 0)) return out.replaceChildren(node('p', { className: 'none', textContent: 'Write the number of shares and the selling price.' }));
    if (n > s.qty + 1e-9) return out.replaceChildren(node('p', { className: 'none', textContent: 'You have only ' + shares_(s.qty) + ' of this stock.' }));
    if (F) {
      const x = fundSale(s, n, at, fundSet(s), set, held.value), tax = Math.max(0, x.tax), end = x.gain - tax, eq = fk.value === 'equity', cl = v => v > .004 ? 'up' : v < -.004 ? 'dn' : '';
      return out.replaceChildren(node('section', {}, node('h3', { textContent: 'What the fund house pays you' }), line('Value', rs(x.value), '', unitsOf(s)(n) + ' at ' + money(at)), line('Exit load', minus(x.load), '', (toNum(fl.value) || 0) + '%, see the page of your fund'), line('STT (securities tax)', minus(x.stt), '', eq ? '0.001%, equity funds only' : 'not for this kind of fund'), line('Brokerage, demat fee, stamp duty', rs(0), '', 'stamp duty of 0.005% was taken when you bought'), line('You receive', rs(x.net), 'sum_')),
        node('section', {}, node('h3', { textContent: 'Profit or loss, and tax' }), line('These units had cost', rs(x.paid)), line(x.gain < 0 ? 'Loss after charges' : 'Profit after charges', signed(x.gain), cl(x.gain)), line('Tax with 4% cess, about', minus(tax), '', eq ? 'short term 20%, long term 12.5% above ₹1,25,000 a year' : 'the gain counts as income, ' + fs.value + '% slab'), line(end < 0 ? 'Loss in the end' : 'Profit in the end', signed(end), 'sum_ ' + cl(end)), line('In your hand after everything', rs(x.net - tax), 'sum_')),
        node('p', { className: 'src', textContent: 'An estimate, not a tax calculation. Tax year ' + RATE.year + '. “By my tax slab” is right for debt funds bought since 1 April 2023; for older units and for gold, silver, foreign and mixed funds other rules can count. ELSS units are locked for 3 years. The app does not know the exit load of your fund, please write it. For the tax return ask your CA.' }));
    }
    const x = saleOf(s, n, at, set, held.value), tax = taxOn(x.st, x.lt, set), end = x.gain - Math.max(0, tax), h = x.ch, B = br.value === 'own' ? 'your broker' : BROKERS[br.value].name;
    const ltQ = x.lots.filter(l => l.long).reduce((a, l) => a + l.qty, 0), stQ = n - ltQ, young = x.lots.filter(l => !l.long && l.date && at > l.price), last = young.length ? new Date(Math.max(...young.map(l => longFrom(l.date)))) : null;
    const later = last ? taxOn(0, x.st + x.lt, set) : 0, wait = last ? Math.ceil((last - new Date()) / 864e5) : 0, side_ = v => v > .004 ? 'up' : v < -.004 ? 'dn' : '';
    const whole = inHand(own), now_ = own.reduce((a, y) => a + (holding(y).now || 0), 0);
    out.replaceChildren(
      node('section', {}, node('h3', { textContent: 'What the broker pays you' }), line('Selling value', rs(x.value), '', shares_(n) + ' at ' + money(at)), line('Brokerage', minus(h.brokerage), '', B), line('STT (securities tax)', minus(h.stt), '', isEtf(s) ? '0.001%, the rate of an ETF' : '0.1% of the selling value'), line('Exchange charge', minus(h.ex), '', ex.value), line('SEBI fee', minus(h.sebi), '', '₹10 for each crore'), line('Demat (DP) fee', minus(h.dp), '', 'once for a stock on a day'), line('GST', minus(h.gst), '', '18% of the fees, not of STT'), line('Stamp duty', rs(0), '', 'only when buying, 0.015%'), line('You receive', rs(x.net), 'sum_', 'charges in all ' + rs(h.all) + ', ' + perc(h.all / x.value * 100))),
      node('section', {}, node('h3', { textContent: 'Profit or loss, and tax' }), line('These shares had cost', rs(x.paid)), line(x.gain < 0 ? 'Loss after charges' : 'Profit after charges', signed(x.gain), side_(x.gain)),
        ...(stQ > 1e-9 ? [line('Short term: ' + shares_(round_(stQ, 6)), signed(x.st), side_(x.st), 'held 12 months or less, taxed at 20%')] : []), ...(ltQ > 1e-9 ? [line('Long term: ' + shares_(round_(ltQ, 6)), signed(x.lt), side_(x.lt), 'held more than 12 months, taxed at 12.5% above ₹1,25,000 a year')] : []),
        line('Tax with 4% cess, about', tax > .004 ? minus(tax) : rs(0), '', tax > .004 ? 'you pay it with your yearly tax, the broker does not take it' : 'no tax on this sale'),
        line(end < 0 ? 'Loss in the end' : 'Profit in the end', signed(end), 'sum_ ' + side_(end)), line('In your hand after everything', rs(x.net - Math.max(0, tax)), 'sum_')),
      ...(tax < -.5 ? [node('p', { className: 'tip_', textContent: 'This loss can lower the tax on your other gains of this year by about ' + rs(-tax, 0) + '.' })] : x.gain < 0 ? [node('p', { className: 'tip_', textContent: 'A loss is not only gone: written in your tax return in time, it can lower the tax on gains of this year and of the next 8 years.' })] : []),
      ...(last && tax - later > 1 ? [node('p', { className: 'tip_', textContent: 'From ' + last.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) + ' (in ' + wait + (wait === 1 ? ' day' : ' days') + ') all these shares are long term. At the same price the tax would then be about ' + rs(Math.max(0, later), 0) + ' and not ' + rs(tax, 0) + '. The price can change until then.' })] : []),
      ...(own.length > 1 ? [node('section', {}, node('h3', { textContent: 'If you sold your whole portfolio today' }), line('Value now', rs(now_, 0)), line('All charges', minus(whole.ch)), line('Tax, about', minus(whole.tax)), line('In your hand', rs(whole.hand, 0), 'sum_', 'stocks without a buying price are left out'))] : []),
      node('p', { className: 'src', textContent: (isEtf(s) ? 'ETFs of gold, silver, debt or foreign shares are taxed by other rules than shown here. ' : '') + 'An estimate for delivery shares, not a tax calculation. Rates of ' + RATE.when + ', tax year ' + RATE.year + ', from the price pages of Zerodha and Groww and the Income-tax Act 2025. Surcharge on high incomes, shares bought before 1 February 2018 and small rounding are not counted. Your contract note counts. For the tax return ask your CA.' }));
  };
  box.replaceChildren(node('div', { className: 'cf_' }, field('Stock or fund', which), field(F ? 'Units to sell' : 'Shares to sell', q), field(F ? 'NAV' : 'Selling price', p), ...(F ? [field('Kind of fund', fk), field('Exit load in %', fl), slabF] : [field('Broker', br), field('Exchange', ex)])), fast, ownBox, noDate, more, out);
  box.oninput = show; which.onchange = () => openCost(own[+which.value]); show(); if (!$('costDlg').open) { $('costDlg').showModal(); $('costDlg').scrollTop = 0; }
}

// What is left in the hand when everything of one stock, or the whole portfolio, is sold at today's price
function inHand(list) { const c = costSet(); let net = 0, st = 0, lt = 0, ch = 0, more = 0; for (const s of list) { if (!(s.qty > 0) || !(quote(s).price > 0) || quotes.get(s.name)?.currency !== 'INR' || !(s.buy > 0)) continue; if (isFund(s)) { const o = fundSet(s), x = fundSale(s, s.qty, quote(s).price, o, c); net += x.net; ch += x.ch.all; if (o.kind === 'equity') { st += x.st; lt += x.lt; } else more += Math.max(0, x.tax); continue; } const x = saleOf(s, s.qty, quote(s).price, c); net += x.net; st += x.st; lt += x.lt; ch += x.ch.all; } const tax = Math.max(0, taxOn(st, lt, c)) + more; return { hand: net - tax, tax, ch }; }
function handCell(p, s) { // a small line under the current value; pressing it opens the window with every charge
  if (!(s.qty > 0) || !(s.buy > 0) || holding(s).now == null) return p; const b = node('button', { type: 'button', className: 'hand_', title: 'After all charges and tax. Press to see each one.', textContent: 'In hand ' + veil(rs(inHand([s]).hand, 0)) }); b.onclick = () => openCost(s); p.append(b); return p;
}
function setUpCost() { $('oCost').onclick = () => { closeMenus(); openCost(cur); }; $('oCheck').onclick = () => { closeMenus(); closeSug(); closeReport(); CHECK.on = true; openSug(null); }; }
