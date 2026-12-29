// ---- Check of the portfolio: how the gains cover the losses, what the named brokers say about each stock the user holds, which stocks
// many brokers name that he does not hold, and a calculator to try a change. The app has no opinion here: every line shows whose view it is
// or which limit the user has written himself. It never says that a profit will come.
const CHECK = { on: false, sell: new Map(), buy: new Map(), left: 0, busy: false, at: 0 };
const heldOnes = () => stocks.filter(s => s.qty > 0 && holding(s).now != null);
function viewOf(s) { // the brokers, one word of each house, and the chart signs of two websites
  const b = sugBook.get(s.name), brokers = [...feedCalls(s), ...brokerCalls(s)].filter(c => c.t > Date.now() - TIP_DAYS * 864e5).sort((x, y) => y.t - x.t).filter((c, i, l) => l.findIndex(x => house(x.who) === house(c.who)) === i);
  const signs = [b?.mc?.length ? { who: 'Moneycontrol', ...(b.mc.find(x => x.col === 2) || b.mc.at(-1)) } : null, b?.gw?.length ? { who: 'Groww', ...(b.gw.find(x => x.col === 3) || b.gw.at(-1)) } : null].filter(Boolean), aims = brokers.filter(c => c.target > 0).map(c => c.target);
  return { brokers, signs, buy: brokers.filter(c => c.level > 0), sell: brokers.filter(c => c.level < 0), aim: aims.length ? aims.reduce((a, x) => a + x, 0) / aims.length : null };
}
const whoList = l => l.slice(0, 3).map(c => c.who).join(', ') + (l.length > 3 ? ' and ' + (l.length - 3) + ' more' : '');
function whyLook(s, all) { // reasons, each with its owner: a broker, a website or the user himself
  const v = viewOf(s), h = holding(s), p = quote(s).price, out = [], l = levels(s), part = all > 0 ? h.now / all * 100 : 0, pct = h.paid ? h.gain / h.paid * 100 : null;
  if (l.includes('under')) out.push([5, 'Below your own stop loss of ' + money(s.stop)]);
  if (v.sell.length > v.buy.length) out.push([4 + v.sell.length, v.sell.length + ' of ' + v.brokers.length + (v.brokers.length === 1 ? ' broker is' : ' brokers are') + ' on the sell side: ' + whoList(v.sell)]);
  if (l.includes('there')) out.push([3, 'Your own target of ' + money(s.target) + ' is reached']);
  if (v.aim && v.aim < p * .98 && v.brokers.length) out.push([2, 'The price is above the brokers’ average target of ' + money(round_(v.aim, 2))]);
  if (part > 25 && heldOnes().length > 3 && !isFund(s)) out.push([2, Math.round(part) + '% of your money is in this one stock']);
  if (timeLeft(s, new Date()).over) out.push([2, 'The time you had set for it is over']);
  if (v.signs.length > 1 && v.signs.every(x => x.level < 0) && v.buy.length <= v.sell.length) out.push([1.2, 'Chart signs of Moneycontrol and Groww point down']);
  if (pct != null && pct < -25 && !v.buy.length) out.push([1, 'Down ' + Math.abs(pct).toFixed(0) + '%, and no broker found here is on the buy side']);
  return { v, h, pct, part, why: out.sort((a, b) => b[0] - a[0]), score: out.reduce((a, x) => a + x[0], 0) };
}
function newIdeas() { // two or more brokers on the buy side, not older than a month, with room to their target; not held
  const mine = new Set(stocks.filter(s => s.qty > 0).map(s => codesOf(s).nse).filter(Boolean)), l = tipCards(false).filter(c => c.side > 0 && c.agree > 1 && c.code && !mine.has(c.code) && c.t > Date.now() - 35 * 864e5).slice(0, 24);
  for (const c of l) { const a = c.tips.filter(x => x.level > 0 && x.target > 0).map(x => x.target); c.aim = a.length ? a.reduce((p, x) => p + x, 0) / a.length : null; }
  return { all: l, good: l.filter(c => c.price > 0 && c.aim > c.price * 1.05 && !c.tips.some(x => x.stop > 0 && c.price <= x.stop)).sort((a, b) => b.agree - a.agree || b.aim / b.price - a.aim / a.price).slice(0, 8) };
}
async function readCheck(again) { // the views on every stock held, three at a time
  if (CHECK.busy) return; CHECK.busy = true; const todo = heldOnes().filter(s => again || !(sugBook.get(s.name)?.at > Date.now() - 36e5)).slice(0, 80), n = todo.length; CHECK.left = n ? 1 : 0;
  try {
    const first = getTips();
    await Promise.all([0, 1, 2].map(async () => { for (let s; (s = todo.shift());) {
      const b = { at: Date.now(), wait: false, mc: [], gw: [], bad: [] };
      if (codesOf(s).nse) { try { await getNews(s, 3 * 36e5); } catch { b.bad.push('news'); } try { b.gw = await growwSays(s, quote(s).price); } catch {} }
      try { b.mc = await mcSays(s); } catch {} if (b.bad.length) b.at = 0; sugBook.set(s.name, b); CHECK.left = Math.max(1, Math.round(100 - todo.length / n * 100)); drawCheckSoon();
    } }));
    await first; await dressTips(newIdeas().all);
  } finally { CHECK.busy = false; CHECK.left = 0; CHECK.at = Date.now(); drawCheckSoon(); }
}
const drawCheckSoon = () => { if (sug && !sug.s && CHECK.on && !pressing) drawSug(true); };

// What a trial comes to: the present list on one side, the changed one on the other
function trial() {
  const c = costSet(), held = heldOnes(), sells = held.filter(s => CHECK.sell.has(s.name)).map(s => { const qty = CHECK.sell.get(s.name) < 1 ? Math.max(1, Math.floor(s.qty * CHECK.sell.get(s.name))) : s.qty; if (isFund(s)) { const q = CHECK.sell.get(s.name) < 1 ? s.qty / 2 : s.qty, o = fundSet(s), x = fundSale(s, q, quote(s).price, o, c); return { s, qty: q, ...x, ...(o.kind === 'equity' ? {} : { st: 0, lt: 0, own: Math.max(0, x.tax) }) }; } return { s, qty, ...saleOf(s, qty, quote(s).price, c) }; });
  const tax = Math.max(0, taxOn(sells.reduce((a, x) => a + x.st, 0), sells.reduce((a, x) => a + x.lt, 0), c)) + sells.reduce((a, x) => a + (x.own || 0), 0), cash = sells.reduce((a, x) => a + x.net, 0) - tax, ideas = [...CHECK.buy.values()].filter(i => i.price > 0);
  const buys = ideas.map(i => { const share = cash / ideas.length; let qty = Math.floor(share / i.price); while (qty > 0 && qty * i.price + charges('buy', qty * i.price, c).all > share) qty--; const value = qty * i.price; return { ...i, qty, value, ch: charges('buy', value, c).all }; });
  const rest = cash - buys.reduce((a, x) => a + x.value + x.ch, 0), booked = sells.reduce((a, x) => a + x.gain, 0) - tax, extra = buys.reduce((a, x) => a + x.ch, 0);
  const rows = held.map(s => { const h = holding(s), v = viewOf(s), sold = sells.find(x => x.s === s); return { now: h.now, paid: h.paid, aim: v.aim || quote(s).price, price: quote(s).price, qty: s.qty, left: s.qty - (sold ? sold.qty : 0), leftPaid: h.paid == null ? null : h.paid - (sold ? sold.paid : 0), name: tidyName(s.name) }; });
  const known_ = rows.filter(r => r.paid != null), sum = (l, f) => l.reduce((a, x) => a + f(x), 0), state = (at, after) => after ? sum(known_, r => r.left * at(r) - r.leftPaid) + booked - extra + sum(buys, b => b.qty * at(b) - b.value) : sum(known_, r => r.qty * at(r) - r.paid);
  const big = after => { const l = after ? [...rows.map(r => [r.name, r.left * r.price]), ...buys.map(b => [b.name, b.value])] : rows.map(r => [r.name, r.now]), all = sum(l, x => x[1]), top = [...l].sort((a, b) => b[1] - a[1])[0]; return all > 0 ? top[0] + ', ' + Math.round(top[1] / all * 100) + '%' : '–'; };
  return { sells, buys, tax, cash, rest, booked, extra, costs: sum(sells, x => x.ch.all) + extra, now: { today: state(r => r.price), aim: state(r => r.aim), down: state(r => r.price * .9), big: big(false), n: held.length }, then: { today: state(r => r.price, true), aim: state(r => r.aim, true), down: state(r => r.price * .9, true), big: big(true), n: rows.filter(r => r.left > 0).length + buys.filter(b => b.qty > 0).length } };
}

// ---- What is shown
function sugTabs() {
  const pickTab = on => { if (CHECK.on === on) return; CHECK.on = on; sug.key = ''; $('sug').scrollTop = 0; drawSug(); if (on) readCheck(); };
  return node('div', { className: 'seg tabs_', role: 'group', ariaLabel: 'Suggestions' }, ...[[false, 'What brokers suggest'], [true, 'Check my portfolio']].map(([on, t]) => { const b = node('button', { type: 'button', textContent: t }); b.setAttribute('aria-pressed', CHECK.on === on); b.onclick = () => pickTab(on); return b; }));
}
function drawCheck() {
  const box = $('sugBody'), at = $('sug').scrollTop, held = heldOnes(), part = (title, small, ...kids) => node('section', { className: 'rp wide_' }, node('header', {}, node('h3', { textContent: title }), ...(small ? [node('small', { textContent: small })] : [])), ...kids), cls = v => v > .004 ? 'up' : v < -.004 ? 'dn' : '';
  sug.key = 'check';
  if (!held.length) return box.replaceChildren(sugTabs(), part('Check my portfolio', '', node('p', { className: 'none', textContent: stocks.length ? 'Write the quantity and the buying price of your stocks first. Then the app can check them.' : 'Your list is empty. Add your stocks first.' })));
  const all = held.reduce((a, s) => a + holding(s).now, 0), rows = held.map(s => ({ s, ...whyLook(s, all) })), full = rows.filter(r => r.h.paid != null), paid = full.reduce((a, r) => a + r.h.paid, 0), worth = full.reduce((a, r) => a + r.h.now, 0), plus = full.filter(r => r.h.gain > 0), minus = full.filter(r => r.h.gain < 0), up = plus.reduce((a, r) => a + r.h.gain, 0), down = -minus.reduce((a, r) => a + r.h.gain, 0), gain = up - down;
  const fact = (t, v, c, small) => node('div', { className: 'bf_' }, node('span', { textContent: t }), node('b', { textContent: v, className: c || '' }), node('small', { textContent: small || '' })), many = n => n + (n === 1 ? ' stock' : ' stocks');
  // 1 how it absorbs losses
  const bar = node('div', { className: 'sb_', role: 'img', ariaLabel: 'Gains ' + rs(up, 0) + ', losses ' + rs(down, 0) }, ...[['buy_', 'Gains', up], ['sell_', 'Losses', down]].filter(x => x[2] > 0).map(([k, t, v]) => { const i = node('span', { className: k }, t); i.style.flexGrow = v; return i; }));
  const steps = [-20, -10, -5, 5, 10].map(p => { const v = worth * (1 + p / 100) - paid; return node('tr', {}, node('th', { scope: 'row', textContent: 'All prices ' + (p < 0 ? 'fall ' : 'rise ') + Math.abs(p) + '%' }), node('td', { className: cls(v), textContent: veil(signed(round_(v, 0)).replace(/\.00$/, '')) }), node('td', { className: cls(v), textContent: (v < 0 ? '−' : '+') + perc(v / paid * 100) })); });
  const absorb = part('How your portfolio absorbs losses', CHECK.left ? 'Reading the brokers’ views, ' + CHECK.left + '%' : CHECK.at ? 'read at ' + clock(CHECK.at) : '',
    node('div', { className: 'bfs_' }, fact('Your gains', veil(rs(up, 0)), 'up', 'from ' + many(plus.length)), fact('Your losses', veil((down > 0 ? '−' : '') + rs(down, 0)), down > 0 ? 'dn' : '', 'from ' + many(minus.length)), fact('Gains cover', down > 0 ? Math.round(up / down * 100) + '%' : 'all', up >= down ? 'up' : 'dn', down > 0 ? 'of the losses' : 'no stock is at a loss'),
      gain < 0 ? fact('To be at zero', '+' + perc(-gain / worth * 100), '', 'prices must rise this much on average') : fact('Cushion', perc(gain / worth * 100), 'up', 'prices can fall this much before a loss')), ...(up + down > 0 ? [bar] : []),
    node('div', { className: 'tw' }, node('table', { className: 'bt_' }, node('thead', {}, node('tr', {}, ...['If', 'Total returns', 'In %'].map(t => node('th', { textContent: t })))), node('tbody', {}, ...steps))));
  // 2 to 5 the stocks
  const chooser = (on, t, go) => { const b = node('button', { type: 'button', className: 'btn' + (on ? ' go' : ''), textContent: (on ? '✓ ' : '') + t }); b.setAttribute('aria-pressed', on); b.onclick = () => { go(); drawSug(true); }; return b; };
  const srcList = v => node('ul', {}, ...[...v.brokers.map(c => [c.who, c.from && same(c.from) !== same(c.who) ? c.from : '', c.word + (c.target ? ' ' + money(c.target) : '') + ', ' + dayOf(c.t), c.level, c.url]), ...v.signs.map(x => [x.who, 'chart signs', x.word, x.level, ''])].slice(0, 8).map(([w, f, t, k, u]) => node('li', { className: k > 0 ? 'buy_dot' : k < 0 ? 'sell_dot' : '' }, node('span', {}, u && !(window.Phone && APP < 19) ? node('a', { href: u, target: '_blank', rel: 'noopener noreferrer', textContent: w }) : node('b', { textContent: w }), f ? ' (' + f + ')' : ''), node('span', { textContent: t }))));
  const card = (r, kind) => { const { s, h, v, pct } = r, x = CHECK.sell.get(s.name), name = node('button', { type: 'button', className: 'tn_', textContent: tidyName(s.name) }); name.onclick = () => openSug(s); const cost = node('button', { type: 'button', className: 'btn', textContent: 'Charges and tax' }); cost.onclick = () => openCost(s);
    return node('article', { className: 'tc_' }, node('div', { className: 'ts_' }, node('em', { className: kind === 'look' ? 'sell_' : 'buy_', textContent: kind === 'look' ? 'LOOK' : 'HOLD' }), name), node('div', { className: 'tf_' }, node('span', {}, 'Worth now', node('b', { textContent: veil(rs(h.now, 0)) })), node('span', {}, 'Returns', node('b', { className: cls(h.gain), textContent: h.gain == null ? '–' : (pct < 0 ? '−' : '+') + perc(pct) })), node('span', {}, 'Brokers’ target', node('b', { textContent: v.aim ? money(round_(v.aim, 2)) : '–' }))),
      ...(r.why.length ? [node('ul', { className: 'why_' }, ...r.why.map(w => node('li', { textContent: w[1] })))] : []), node('div', { className: 'to_' }, node('b', { className: v.sell.length > v.buy.length ? 'gsell_' : v.buy.length > v.sell.length ? 'gbuy_' : '', textContent: v.brokers.length ? v.buy.length + ' buy, ' + v.sell.length + ' sell, ' + (v.brokers.length - v.buy.length - v.sell.length) + ' neutral' : 'No broker found for this stock in the last ' + TIP_DAYS + ' days' }), srcList(v)),
      node('div', { className: 'te_' }, chooser(x === 1, 'Try: sell all', () => x === 1 ? CHECK.sell.delete(s.name) : CHECK.sell.set(s.name, 1)), ...(s.qty > 1 ? [chooser(x === .5, 'Half', () => x === .5 ? CHECK.sell.delete(s.name) : CHECK.sell.set(s.name, .5))] : []), node('span', {}), cost)); };
  const look = rows.filter(r => r.score >= 2).sort((a, b) => b.score - a.score), keep = rows.filter(r => !look.includes(r) && r.v.buy.length > r.v.sell.length).sort((a, b) => b.v.buy.length - a.v.buy.length), other = rows.filter(r => !look.includes(r) && !keep.includes(r)), ideas = newIdeas().good;
  const idea = c => { const on = CHECK.buy.has(c.key), name = node('button', { type: 'button', className: 'tn_', textContent: c.name }); name.onclick = () => openTip(c);
    return node('article', { className: 'tc_' }, node('div', { className: 'ts_' }, node('em', { className: 'buy_', textContent: 'BUY' }), name), node('div', { className: 'tf_' }, node('span', {}, 'Price now', node('b', { textContent: money(c.price) })), node('span', {}, 'Average target', node('b', { textContent: money(round_(c.aim, 2)) })), node('span', {}, 'To target', node('b', { className: 'up', textContent: '+' + perc((c.aim - c.price) / c.price * 100) }))), node('div', { className: 'to_' }, node('b', { className: 'gbuy_', textContent: c.agree + ' of ' + c.tips.length + ' brokers are on the buy side' }), srcList({ brokers: c.tips.map(x => ({ who: x.who, from: x.from, word: x.word, target: x.target, t: x.t, level: x.level, url: x.url || x.page })), signs: [] })), node('div', { className: 'te_' }, chooser(on, 'Try: buy', () => on ? CHECK.buy.delete(c.key) : CHECK.buy.set(c.key, { key: c.key, name: c.name, price: c.price, aim: c.aim })))); };
  // 6 the calculator
  const T = CHECK.sell.size ? trial() : null, trow = (t, a, b, money_ = true) => node('tr', {}, node('th', { scope: 'row', textContent: t }), ...[a, b].map(x => node('td', { className: money_ ? cls(x) : '', textContent: money_ ? veil(signed(round_(x, 0)).replace(/\.00$/, '')) : x })));
  const example = node('button', { type: 'button', className: 'btn', textContent: 'Fill in from the brokers’ views' }); example.onclick = () => { CHECK.sell.clear(); CHECK.buy.clear(); look.filter(r => r.v.sell.length > r.v.buy.length || levels(r.s).includes('under')).slice(0, 2).forEach(r => CHECK.sell.set(r.s.name, 1)); if (!CHECK.sell.size && look[0]) CHECK.sell.set(look[0].s.name, 1); ideas.slice(0, 3).forEach(c => CHECK.buy.set(c.key, { key: c.key, name: c.name, price: c.price, aim: c.aim })); drawSug(true); $('tryBox')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  const empty = node('button', { type: 'button', className: 'btn', textContent: 'Clear the trial' }); empty.onclick = () => { CHECK.sell.clear(); CHECK.buy.clear(); drawSug(true); };
  const tryBox = part('Try a change, only on paper', 'nothing is sold or bought',
    ...(!T ? [node('p', { className: 'none', textContent: 'Press “Try: sell all” or “Half” at a stock above, and “Try: buy” at an idea. Here you then see what is left after all charges and tax, and how the portfolio would stand.' }), ...(look.length || ideas.length ? [example] : [])] : [
      node('ul', { className: 'why_' }, ...T.sells.map(x => node('li', { textContent: 'Sell ' + x.qty.toLocaleString('en-IN') + ' ' + tidyName(x.s.name) + ' at ' + money(quote(x.s).price) + ': you receive ' + rs(x.net, 0) + ', and ' + (x.gain < 0 ? 'the loss of ' : 'the profit of ') + rs(Math.abs(x.gain), 0) + ' becomes final' })), ...T.buys.map(b => node('li', { textContent: b.qty ? 'Buy ' + b.qty.toLocaleString('en-IN') + ' ' + b.name + ' at ' + money(b.price) + ': ' + rs(b.value + b.ch, 0) + ' with charges' : b.name + ': the money is not enough for one share' }))),
      node('div', { className: 'tw' }, node('table', { className: 'bt_ two_' }, node('thead', {}, node('tr', {}, ...['Total returns', 'As it is now', 'After the change'].map(t => node('th', { textContent: t })))), node('tbody', {}, trow('At today’s prices', T.now.today, T.then.today), trow('If the brokers’ targets come true', T.now.aim, T.then.aim), trow('If all these stocks fall 10%', T.now.down, T.then.down), trow('Biggest stock', T.now.big, T.then.big, false), trow('Number of stocks', String(T.now.n), String(T.then.n), false)))),
      node('p', { textContent: 'Charges ' + rs(T.costs, 0) + (T.tax > .5 ? ', tax about ' + rs(T.tax, 0) : ', no tax on these sales') + ', money left over ' + rs(Math.max(0, T.rest), 0) + '. ' + (T.booked < 0 ? 'Selling does not take a loss away, it makes it final. ' + (T.cash > 0 ? 'The new stocks must rise ' + perc(-T.booked / T.cash * 100) + ' to earn it back.' : '') : '') }), node('div', { className: 'te_' }, empty, example)]),
    node('p', { className: 'src', textContent: 'A target is a hope of the broker, not a promise; a stock without a target is counted at today’s price. Nobody can promise that a portfolio stays in profit. Charges as in “Selling charges and tax”. Before you sell or buy, ask an adviser registered with SEBI.' })); tryBox.id = 'tryBox';
  const grid = l => node('div', { className: 'tg_' }, ...l), wait = CHECK.left ? 'Still reading…' : '';
  box.replaceChildren(sugTabs(), absorb,
    node('section', { className: 'tp_' }, node('header', {}, node('h3', { textContent: 'Look at these first' }), node('small', { textContent: 'brokers on the sell side, or a limit you wrote yourself' })), look.length ? grid(look.slice(0, 12).map(r => card(r, 'look'))) : node('p', { className: 'none', textContent: wait || 'Nothing found. No broker read here is on the sell side of your stocks, and none of your own limits is reached.' })),
    ...(keep.length ? [node('section', { className: 'tp_' }, node('header', {}, node('h3', { textContent: 'Brokers are on the buy side of these' }), node('small', { textContent: 'stocks you have' })), grid(keep.slice(0, 12).map(r => card(r, 'keep'))))] : []),
    node('section', { className: 'tp_' }, node('header', {}, node('h3', { textContent: 'New ideas of the brokers' }), node('small', { textContent: 'two or more say buy, and you do not have them' })), ideas.length ? grid(ideas.map(idea)) : node('p', { className: 'none', textContent: wait || 'No stock found now that two or more brokers name with room to their target.' })),
    tryBox, ...(other.length ? [part('No clear view found', '', node('div', { className: 'lk_' }, ...other.map(r => { const b = node('button', { type: 'button', className: 'btn', textContent: tidyName(r.s.name) }); b.onclick = () => openSug(r.s); return b; })))] : []));
  $('sug').scrollTop = at;
}
