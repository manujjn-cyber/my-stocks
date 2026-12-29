// ---- Email alerts: the user's own Gmail sends them to the user himself. The app may only send (scope gmail.send); it cannot read any mail.
// Three kinds: a = my stocks, b = suggestions of the brokers (each every day, once a week or off), now = at once when something happens.
// They also go out while the app is closed: the phone and the Windows program then open this page without a window, as index.html?mail=<list>.
// Every mail is first written down in the user's own Drive file, so that a phone and a laptop never send the same one twice.
const MAIL_FIRST = { on: true, a: 'day', b: 'day', now: 'yes', pct: 5, hour: 18, wday: 6, bg: 'yes' };
const MAIL_BIG = [[/\bdividend/i, 'Dividend'], [/\bbonus (issue|share)|\bbonus\b.*\bratio/i, 'Bonus'], [/\b(stock|share) split|\bsub-?division\b/i, 'Split'], [/\bbuy-?back\b/i, 'Buyback'], [/\brights issue\b/i, 'Rights issue'], [/\b(Q[1-4]|quarter(ly)?|net profit|results?)\b.*\b(profit|loss|results?|revenue|rises?|falls?|jumps?|up|down|declares?|reports?|posts?)\b/i, 'Results'], [/\b(merger|demerger|acqui(re|res|red|sition)|takeover|delist)/i, 'Company change'], [/\b(upper|lower) circuit\b/i, 'Circuit']];
const bigNews = head => MAIL_BIG.find(([re]) => re.test(head))?.[1] || '';
const istOf = t => { const d = new Date(t + 198e5); return { day: d.toISOString().slice(0, 10), hour: d.getUTCHours(), min: d.getUTCHours() * 60 + d.getUTCMinutes(), wday: d.getUTCDay() }; };
// What is due now. The same rule stands in mail.go and Mail.java, which wake this page.
function mailDue(m, now) {
  if (!m?.on) return [];
  const t = istOf(now), out = [];
  for (const k of ['a', 'b']) if ((m[k] === 'day' || (m[k] === 'week' && t.wday === +m.wday)) && t.hour >= +m.hour && m.sent?.[k] !== t.day) out.push(k);
  if (m.now === 'yes' && t.wday > 0 && t.wday < 6 && t.min >= 560 && t.min <= 1000 && now - (m.last || 0) >= 29 * 6e4) out.push('now');
  return out;
}

// ---- What is kept: the choices, and what has been sent. On the phone and in the new Windows program it lies outside the page, so that both can read it.
const canClosed = () => typeof APP !== 'undefined' && APP >= 39;
async function mailLoad() {
  if (canClosed() || window.Post) try { const r = await fetch('api/mail?u=' + encodeURIComponent(FILE), { cache: 'no-store' }); if (r.ok) return await r.json() || {}; } catch {}
  return recall('mail', {});
}
async function mailKeep(m) {
  const text = JSON.stringify(m); keepHere('mail', m);
  try { if (window.Post) Post.mail(FILE, text); else if (window.Phone) Phone.mail?.(FILE, text); else if (canClosed()) await fetch('api/mail?u=' + encodeURIComponent(FILE), { method: 'POST', body: text }); } catch {}
  return m;
}

// ---- Sending
const utf8 = t => new TextEncoder().encode(t), b64 = t => { let s = ''; for (const x of utf8(t)) s += String.fromCharCode(x); return btoa(s); };
const safe = t => String(t ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
function mailSubject(t) { // in short pieces, as mail programs want it
  const out = []; let part = '';
  for (const c of t.replace(/[\r\n]+/g, ' ')) { if (utf8(part + c).length > 42) { out.push(part); part = ''; } part += c; }
  return [...out, part].map(x => '=?UTF-8?B?' + b64(x) + '?=').join('\r\n ');
}
function mailText({ subject, html, text }, to) {
  const cut = 'ss' + Math.random().toString(36).slice(2) + Date.now(), body = (type, t) => `--${cut}\r\nContent-Type: ${type}; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${b64(t).replace(/.{76}/g, '$&\r\n')}\r\n`;
  return `To: ${to}\r\nFrom: StockSarthi <${to}>\r\nSubject: ${mailSubject(subject)}\r\nMIME-Version: 1.0\r\nContent-Type: multipart/alternative; boundary="${cut}"\r\n\r\n${body('text/plain', text)}${body('text/html', html)}--${cut}--`;
}
async function gmailSend(mail) {
  const u = store.get('user'); if (!u?.mail) throw Error('Please allow sending mail at Google first.');
  try { await drive('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ raw: b64(mailText(mail, u.email)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') }) }); }
  catch (e) {
    if (e.refused || / 401$/.test(e.message)) { store.set('user', { ...u, mail: false }); throw Object.assign(Error('Google does not allow it any more. Please press Allow again.'), { lost: true }); }
    throw Error(/ 403$/.test(e.message) ? 'Google refused to send. The Gmail service of the app may not be switched on yet.' : / 429$/.test(e.message) ? 'Google asks to wait a little. The app tries again later.' : 'The mail could not be sent now. The app tries again by itself.');
  }
}

// ---- The book of what has been sent, in the hidden notes of the user's own Drive file
async function mailFile() { try { const f = (await (await drive('/drive/v3/files?' + new URLSearchParams({ q: "appProperties has { key='app' and value='my-stocks' } and trashed=false", fields: 'files(id,appProperties)', orderBy: 'createdTime', pageSize: '1' }), { cache: 'no-store' })).json()).files[0]; return f || null; } catch { return null; } }
const mailMark = (f, props) => f ? drive('/drive/v3/files/' + f.id + '?fields=id', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ appProperties: props }) }).then(() => { Object.assign(f.appProperties ||= {}, props); }) : Promise.resolve();
const markOf5 = async t => (await sha(utf8(t))).slice(0, 5), marks5 = t => String(t || '').match(/.{5}/g) || [];

// ---- What the mails say
const clockM = t => new Date(t).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' });
const dayWord = t => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });
const upDown = c => (c < 0 ? '−' : '+') + Math.abs(c).toFixed(Math.abs(c) < 10 ? 1 : 0) + '%';
const fullName = s => { const n = newsBook[s.name]?.company || known[s.name]?.company || ''; return /\.(NS|BO)$/i.test(n) || same(n) === same(s.name) ? '' : n; };
async function mailFacts(days, withNews = true) { // each stock with its move, levels and news
  const since = Date.now() - days * 864e5 - 36e5, out = [], todo = [...stocks];
  await quotesAll();
  await Promise.all([0, 1, 2].map(async () => { for (let s; (s = todo.shift());) {
    const q = quotes.get(s.name), today = !!q?.time && istDay(q.time) === istDay(Date.now() / 1000); let move = today ? changeOf(s) : null, b = null;
    if (days > 1) try { const d = await getPrices(s.name, apiGet, away.get(s.name) || siteNow()), was = d.points.findLast(p => p.t * 1000 <= Date.now() - 6.5 * 864e5)?.c; move = was ? (d.price - was) / was * 100 : null; } catch { move = null; }
    if (withNews) try { b = await getNews(s, 36e5); } catch {}
    out.push({ s, q, move, today, level: levels(s).find(x => x === 'there' || x === 'under') || '', news: (b?.items || []).filter(n => n.t > since), next: (b?.next || []).filter(e => e.t < Date.now() + 15 * 864e5) });
  } }));
  if (out.length && !out.some(x => x.q)) throw Error('No price could be read. The app tries again by itself.'); // no internet is not a quiet day
  return out.sort((a, b) => stocks.indexOf(a.s) - stocks.indexOf(b.s));
}
const M = { ink: '#45392b', soft: '#776854', line: '#f0e4d3', up: '#16805a', dn: '#c5473c' };
const mLine = (left, right, small, colour) => `<tr><td style="padding:10px 0;border-top:1px solid ${M.line};font-size:16px;line-height:1.4;color:${M.ink}">${left}${small ? `<div style="font-size:13.5px;color:${M.soft}">${small}</div>` : ''}</td><td align="right" valign="top" style="padding:10px 0 10px 12px;border-top:1px solid ${M.line};font-size:16px;font-weight:bold;white-space:nowrap;color:${colour || M.ink}">${right || ''}</td></tr>`;
const mWide = (left, right, small) => `<tr><td style="padding:12px 0 2px;border-top:1px solid ${M.line};font-size:16px;line-height:1.4;color:${M.ink}">${left}</td><td align="right" valign="top" style="padding:12px 0 2px 12px;border-top:1px solid ${M.line};font-size:15px;font-weight:bold;white-space:nowrap;color:${M.ink}">${right}</td></tr><tr><td colspan="2" style="padding:0 0 12px;font-size:14px;line-height:1.5;color:${M.soft}">${small}</td></tr>`;
const mPart = (title, rows) => rows.length ? `<h2 style="margin:26px 0 8px;font-size:18px;color:#8a4b08">${safe(title)}</h2><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse">${rows.join('')}</table>` : '';
const mLink = (url, t) => url ? `<a href="${safe(url)}" style="color:${M.ink};text-decoration:underline">${safe(t)}</a>` : safe(t);
const mPage = (title, small, body, foot) => `<!DOCTYPE html><html><body style="margin:0;background:#fdf6ec"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fdf6ec"><tr><td align="center" style="padding:18px 10px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:18px;overflow:hidden;font-family:Arial,Helvetica,sans-serif"><tr><td style="padding:18px 22px;background:#fdebd3"><div style="font-size:14px;font-weight:bold;color:#8a4b08">StockSarthi</div><div style="margin-top:3px;font-size:22px;font-weight:bold;line-height:1.3;color:${M.ink}">${safe(title)}</div><div style="margin-top:3px;font-size:14px;color:${M.soft}">${safe(small)}</div></td></tr><tr><td style="padding:4px 22px 22px">${body}<p style="margin:26px 0 0;padding-top:14px;border-top:1px solid ${M.line};font-size:12.5px;line-height:1.5;color:${M.soft}">${foot}</p></td></tr></table></td></tr></table></body></html>`;
const mailFoot = 'Sent by your own StockSarthi app from your own Gmail to yourself. To change or stop it: open the app, Email alerts.';
const plainOf = html => html.replace(/<(style|title)[\s\S]*?<\/\1>/g, '').replace(/<div/g, '\n<div').replace(/<br>/g, '\n').replace(/<\/(tr|p|h2|div|table)>/g, '\n').replace(/<\/td><td[^>]*>/g, '  ').replace(/<a href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g, '$2 ($1)').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/[ \t]+\n/g, '\n').replace(/\n{2,}/g, '\n\n').trim();
const newsRow = (f, n) => mLine(`<b>${safe(f.s.name)}</b>${bigNews(n.head) ? ` <span style="padding:1px 8px;border-radius:9px;background:#fff2cc;font-size:12.5px;color:#8a5a06">${bigNews(n.head)}</span>` : ''}<br>${mLink(n.url, n.head)}`, '', safe([/^(BSE|NSE)$/.test(n.from) ? n.from + ' company filing' : n.from, dayWord(n.t)].filter(Boolean).join(' · ')));
const priceRow = (f, word) => mLine(`<b>${safe(f.s.name)}</b>${fullName(f.s) ? ' <span style="color:' + M.soft + '">' + safe(fullName(f.s)) + '</span>' : ''}`, f.move == null ? '' : upDown(f.move), 'Price ' + safe(money(f.q.price)) + (word ? '. ' + safe(word) : ''), f.move == null ? '' : f.move < 0 ? M.dn : M.up);
const levelWord = f => f.level === 'there' ? 'Your target ' + money(f.s.target) + ' is reached' : f.level === 'under' ? 'Your stop loss ' + money(f.s.stop) + ' is reached. Stay calm and follow your plan' : '';

// a: my stocks. Gives nothing on a day without trading and without news.
async function mailMine(m, test) {
  const days = m.a === 'week' ? 7 : 1, f = await mailFacts(days), pct = +m.pct * (days > 1 ? 1.6 : 1);
  const big = f.filter(x => x.move != null && Math.abs(x.move) >= pct).sort((a, b) => Math.abs(b.move) - Math.abs(a.move)), level = f.filter(x => x.level), rest = f.filter(x => x.move != null && !big.includes(x) && !x.level).sort((a, b) => b.move - a.move);
  const news = f.flatMap(x => x.news.map(n => [x, n])).sort((a, b) => !!bigNews(b[1].head) - !!bigNews(a[1].head) || b[1].t - a[1].t), next = f.flatMap(x => x.next.map(e => [x, e])).sort((a, b) => a[1].t - b[1].t);
  if (!test && !news.length && !f.some(x => x.move != null)) return null;
  const own = stocks.filter(s => s.qty > 0).map(holding).filter(h => h.day != null), day = own.reduce((a, h) => a + h.day, 0), before = own.reduce((a, h) => a + h.before, 0);
  const total = days === 1 && f.some(x => x.today) && before > 0 ? `Your holdings today: ${hidden ? '' : signed(day) + ' '}(${upDown(day / before * 100)})` : '';
  const first = [...level.map(x => x.s.name + (x.level === 'there' ? ' at target' : ' at stop loss')), ...big.map(x => x.s.name + ' ' + upDown(x.move)), news.length ? news.length + (news.length === 1 ? ' news' : ' news items') : ''].filter(Boolean).slice(0, 3).join(', ');
  const moveWord = days > 1 ? 'in this week' : 'today', body = (total ? `<p style="margin:18px 0 0;font-size:17px;font-weight:bold;color:${day < 0 ? M.dn : M.up}">${safe(total)}</p>` : '')
    + mPart('Target or stop loss reached', level.map(x => priceRow(x, levelWord(x)))) + mPart(`Moved ${days > 1 ? 'a lot' : m.pct + '% or more'} ${moveWord}`, big.map(x => priceRow(x)))
    + mPart('News, dividend and results', news.slice(0, 25).map(([x, n]) => newsRow(x, n))) + mPart('Coming up', next.slice(0, 8).map(([x, e]) => mLine(`<b>${safe(x.s.name)}</b> ${safe(e.what)}`, dayWord(e.t))))
    + mPart(big.length || level.length ? 'Your other stocks ' + moveWord : 'Your stocks ' + moveWord, rest.slice(0, 40).map(x => priceRow(x))) || `<p style="margin:18px 0 0;font-size:16px;color:${M.ink}">No price and no news could be read now.</p>`;
  return { subject: (days > 1 ? 'Your stocks this week' : 'Your stocks today') + (first ? ': ' + first : ': a quiet day') + ' (' + dayWord(Date.now()) + ')', html: mPage(days > 1 ? 'Your stocks this week' : 'Your stocks today', new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' }), body, 'Prices from Yahoo Finance and other public websites, headlines from the public news pages of Groww. They can be late or wrong. ' + mailFoot) };
}
// b: suggestions. Only what the brokers have published, each with its source; new ones first.
async function mailTips(m, test) {
  const days = m.b === 'week' ? 7 : 1, since = Date.now() - days * 864e5 - 36e5; await getTips();
  const all = tipCards(false), fresh = all.filter(c => c.tips.some(x => x.t > since)), show = [...fresh].sort((a, b) => b.agree - a.agree || b.t - a.t).slice(0, 12), top = all.filter(c => !show.includes(c) && c.agree > 1).sort((a, b) => b.agree - a.agree || b.t - a.t).slice(0, 8);
  if (!all.length) throw Error('The suggestions could not be read now. The app tries again by itself.'); if (!fresh.length && !test) return null;
  const word = c => SAYS[c.side][0], row = c => { const x = c.tips[0], who = c.tips.filter(y => sign_(y.level) === c.side);
    return mWide(`<span style="padding:2px 9px;border-radius:7px;font-size:13px;font-weight:bold;background:${c.side > 0 ? '#d5f3e3;color:#0f6b49' : c.side < 0 ? '#fde0dc;color:#a8382d' : '#f1ebdf;color:#6d5a41'}">${safe(word(c).toUpperCase())}</span> <b>${safe(c.name)}</b>`, x.target ? 'Target ' + safe(money(x.target)) : '', (c.agree > 1 ? `<b>${c.agree} brokers say the same:</b> ` : '') + who.slice(0, 6).map(y => mLink(y.url || y.page, y.who) + (y.target ? ' ' + safe(money(y.target)) : '') + ', ' + dayWord(y.t)).join('; ') + (x.stop ? '. Stop loss ' + safe(money(x.stop)) : '') + '. Time: ' + safe(spanWords(x)) + (stocks.some(s => c.code && codesOf(s).nse === c.code) ? '. <b>In your list</b>' : '')); };
  const note = `<p style="margin:18px 0 0;padding:11px 14px;border-radius:12px;background:#fff4d6;font-size:14px;line-height:1.5;color:#6d4a08"><b>Only suggestions, not proper information and not advice.</b> These are the views of the brokers named here, not of StockSarthi. They can be wrong or old. Decide yourself, or ask an adviser registered with SEBI.</p>`;
  const best = show.find(c => c.agree > 1) || top[0];
  return { subject: 'Broker suggestions ' + (days > 1 ? 'this week' : 'today') + ': ' + (fresh.length ? fresh.length + ' new' : 'none new') + (best ? ', ' + best.agree + ' brokers on ' + best.name : '') + ' (' + dayWord(Date.now()) + ')', html: mPage('What brokers suggest', fresh.length + ' new ' + (days > 1 ? 'this week' : 'today') + ', ' + all.filter(c => c.agree > 1).length + ' stocks suggested by two or more brokers', note + mPart(days > 1 ? 'New this week' : 'New today', show.map(row)) + mPart('Most brokers agree', top.map(row)), 'A target is a hope of the broker, not a promise. ' + mailFoot) };
}
// now: what has happened since the last look. Gives the mail and the marks that say what is told.
async function mailEvents(m, f, seenDay, seenOn) {
  const day = [], on = [], list = [], late = Date.now() - 20 * 36e5;
  for (const x of f) {
    if (x.today && x.move != null && Math.abs(x.move) >= +m.pct) { const k = await markOf5(x.s.name + (x.move < 0 ? '|down' : '|up')); if (!seenDay.includes(k)) { day.push(k); list.push([x.s.name + ' ' + upDown(x.move) + ' now', priceRow(x, 'A big move today'), 0]); } }
    if (x.level && x.today) { const k = await markOf5(x.s.name + '|' + x.level + (x.level === 'there' ? x.s.target : x.s.stop)); on.push(k); if (!seenOn.includes(k)) list.push([(x.level === 'there' ? 'Target reached: ' : 'Stop loss reached: ') + x.s.name, priceRow(x, levelWord(x)), 1]); }
    for (const n of x.news) if (n.t > late && bigNews(n.head)) { const k = await markOf5(n.head); if (!seenDay.includes(k)) { day.push(k); list.push([bigNews(n.head) + ': ' + x.s.name, newsRow(x, n), 0]); } }
  }
  list.sort((a, b) => b[2] - a[2]);
  return { day, on, mail: !list.length ? null : { subject: list[0][0] + (list.length > 1 ? ' and ' + (list.length - 1) + ' more' : '') + ' (' + clockM(Date.now()) + ')', html: mPage(list.length === 1 ? list[0][0] : list.length + ' updates on your stocks', dayWord(Date.now()) + ', ' + clockM(Date.now()), mPart('Just now', list.map(x => x[1])), 'You get this mail at once because something happened. ' + mailFoot) } };
}

// ---- Doing it: what is due, once, on one device only
let mailing = false;
async function sendMails(want, m, test) {
  if (mailing) return 0; mailing = true; let sent = 0;
  const today = istOf(Date.now()).day, short = today.slice(2).replace(/-/g, ''), go = x => x && gmailSend({ ...x, text: plainOf(x.html) }).then(() => { sent++; });
  try {
    if (test) { await go(await mailMine(m, true)); await go(await mailTips(m, true)); return sent; }
    m.sent ||= {}; m.last = Date.now(); m.err = ''; await mailKeep(m);
    const f = await mailFile(), told = f?.appProperties || {};
    for (const [k, make] of [['a', mailMine], ['b', mailTips]]) if (want.includes(k)) {
      if (told['m' + k] === today) { m.sent[k] = today; continue; } // another device has sent it
      const x = await make(m); await mailMark(f, { ['m' + k]: today });
      try { await go(x); } catch (e) { await mailMark(f, { ['m' + k]: '' }).catch(() => {}); throw e; }
      m.sent[k] = today; if (x) m.good = Date.now(); await mailKeep(m);
    }
    if (want.includes('now')) {
      const here = m.told?.d === short ? m.told.k : [], there = String(told.md || '').startsWith(short) ? marks5(told.md.slice(6)) : [], seenDay = [...new Set([...here, ...there])], seenOn = [...new Set([...(m.on5 || []), ...marks5(told.mt)])];
      const e = await mailEvents(m, await mailFacts(1), seenDay, seenOn), all = [...new Set([...seenDay, ...e.day])];
      if (e.mail) { await mailMark(f, { md: short + all.slice(-23).join(''), mt: e.on.slice(-23).join('') }); await go(e.mail); m.good = Date.now(); }
      m.told = { d: short, k: all.slice(-200) }; m.on5 = e.on;
    }
    return sent;
  } catch (e) { m.err = e.message || 'The mail could not be sent now.'; if (e.lost) { m.on = false; m.lost = true; } throw e; } finally { mailing = false; if (!test) await mailKeep(m); }
}
// While the app is open it looks once a minute by itself
async function mailTick() {
  if (mailing || !unlocked() || !store.get('user')?.mail || !stocks.length || isSample(stocks)) return;
  const m = await mailLoad(), want = mailDue(m, Date.now()); if (m.err && Date.now() - (m.last || 0) < 12e5) return; // after a failure, 20 minutes of rest
  if (want.length) await sendMails(want, m).catch(() => {});
}
// Without a window: reads the newest list from the Drive (or from this device), sends what is due, and tells the program that it is done
async function mailRun() {
  document.body.classList.add('locked'); looked = Date.now() + 864e5;
  try {
    const m = await mailLoad(), want = mailDue(m, Date.now());
    if (want.length && store.get('user')?.mail) {
      let buf = null; const far = await mailFile(); if (far) try { buf = await (await drive('/drive/v3/files/' + far.id + '?alt=media', { cache: 'no-store' })).arrayBuffer(); } catch {}
      buf ||= await (await fetch(excelUrl(), { cache: 'no-store' })).arrayBuffer(); const got = readBook(XLSX, buf); stocks = got.list; book = { groups: got.groups, flags: got.flags, views: got.views };
      if (stocks.length && !isSample(stocks)) await sendMails(want, m).catch(() => {}); else { m.last = Date.now(); await mailKeep(m); }
    }
  } catch {}
  await fetch('api/ok?v=' + VERSION).catch(() => {}); await fetch('api/update', { cache: 'no-store' }).catch(() => {});
  if (window.Post) Post.done(); else fetch('api/maildone', { method: 'POST' }).catch(() => {});
}

// ---- The window "Email alerts"
const HOURS_ = [[8, '8 am'], [9, '9 am'], [13, '1 pm'], [16, '4 pm, after the market'], [18, '6 pm'], [20, '8 pm'], [21, '9 pm']], WDAYS = [[6, 'Saturday'], [0, 'Sunday'], [1, 'Monday'], [5, 'Friday']];
async function openMail() {
  closeMenus(); const box = $('mailBody'), u = store.get('user'), say = t => { $('mailSay').textContent = t; }; say('');
  const row = (label, ...x) => node('div', { className: 'set' }, node('span', { textContent: label }), ...x), p = t => node('p', { textContent: t }), big = (t, go, cls = 'go') => { const b = node('button', { type: 'button', className: 'btn big_ ' + cls, textContent: t }); b.onclick = async () => { b.disabled = true; try { await go(); } catch (e) { say(e.message); } b.disabled = false; }; return b; };
  if (!$('mailDlg').open) $('mailDlg').showModal();
  if (!u?.mail) return box.replaceChildren(p('Get a mail even on a day when you do not open the app:'),
    node('ul', { className: 'ml_' }, ...['My stocks: news, dividend, results and big price moves', 'Suggestions: what the brokers say, with the source', 'At once, when a stock jumps, falls, or reaches your target or stop loss'].map(t => node('li', { textContent: t }))),
    p('Your own Gmail sends it to yourself. The app may only send. It cannot read your mails, and your list goes to nobody else.'), big(u ? 'Allow it at Google' : 'Login with Google and allow it', () => signIn(true)), node('p', { className: 'src', textContent: 'Google opens its own page. Please tick “Send email on your behalf” there. Until Google has finished its check of this new permission, it may first show the note “Google hasn’t verified this app”.' }));
  const m = await mailLoad(); if (m.on === undefined) await mailKeep(Object.assign(m, MAIL_FIRST));
  const pick = (k, label, opts) => { const s = node('select', { ariaLabel: label }, ...opts.map(([v, t]) => new Option(t, v))); s.value = String(m[k]); s.onchange = async () => { const now = await mailLoad(); m[k] = now[k] = s.value; if ((k === 'hour' || k === 'wday' || k === 'a' || k === 'b') && now.sent) { const t = istOf(Date.now()); if (t.hour < +now.hour) now.sent = {}; } await mailKeep(now); say('Saved.'); draw(); }; return row(label, s); };
  const OFTEN = [['day', 'Every day'], ['week', 'Once a week'], ['off', 'Off']], draw = () => {
    const week = m.a === 'week' || m.b === 'week', any = m.a !== 'off' || m.b !== 'off';
    box.replaceChildren(...(m.on ? [p('The mails go to ' + u.email + '.'), pick('a', 'My stocks: news, dividend, big moves', OFTEN), pick('b', 'Suggestions of the brokers', OFTEN), ...(any ? [pick('hour', 'Time of these mails', HOURS_)] : []), ...(week ? [pick('wday', 'Day of the weekly mail', WDAYS)] : []),
      pick('now', 'At once when something happens', [['yes', 'On'], ['no', 'Off']]), pick('pct', 'A big move is', [[3, '3% or more'], [5, '5% or more'], [7, '7% or more'], [10, '10% or more']]),
      ...(!window.Phone && canClosed() ? [pick('bg', 'Also when the app is closed. It then starts quietly with Windows', [['yes', 'Yes'], ['no', 'No']])] : []),
      ...(canClosed() ? [] : [node('p', { className: 'tq_', textContent: 'This device has an older program: the mails go out only while the app is open. Install the new StockSarthi file once, then they come also when it is closed.' })]),
      node('p', { className: 'src', textContent: m.err ? 'Last time it did not work: ' + m.err : m.good ? 'Last mail: ' + dayWord(m.good) + ', ' + clockM(m.good) + '.' : 'No mail has been sent yet.' }),
      big('Send me both now as a test', async () => { say('Reading the news and the suggestions. This takes up to a minute…'); if (!stocks.length) throw Error('Your list is empty. Add your stocks first.'); const n = await sendMails([], m, true); say(n ? n + ' mails sent to ' + u.email + '. Look into your Gmail.' : 'The app is just sending. Please try again in a minute.'); }), big('Stop all mails', async () => { m.on = false; await mailKeep(m); say('Stopped.'); draw(); }, '')]
      : [p(m.lost ? m.err : 'The mails are stopped.'), m.lost ? big('Allow it at Google again', () => signIn(true)) : big('Start them again', async () => { m.on = true; await mailKeep(m); say(''); draw(); })]));
  };
  draw();
}
function setUpMail() {
  $('oMail').hidden = !MAIL_READY; if (!MAIL_READY) return;
  $('oMail').onclick = openMail; setInterval(() => mailTick().catch(() => {}), 60000); setTimeout(() => mailTick().catch(() => {}), 20000);
  if (store.get('mailNew')) { store.set('mailNew', null); setTimeout(async () => { const m = await mailLoad(); if (m.on === false) await mailKeep(Object.assign(m, { on: true, lost: false, err: '' })); openMail(); }, 1500); }
}
