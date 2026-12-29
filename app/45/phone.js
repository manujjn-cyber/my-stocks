// ---- The phone: a bar at the bottom with the five places of the app, and a sheet with everything that is needed less often.
// Every line presses the same button that the laptop shows at the top, so both do exactly the same.
const PICS_ = {
  stocks: '<path d="M7 3.500v3M7 16v4.500M17 3.500v2.500M17 14v6.500"/><rect x="4.200" y="6.500" width="5.600" height="9.500" rx="1.600"/><rect x="14.200" y="6" width="5.600" height="8" rx="1.600"/>',
  sug: '<path d="M9 18h6M10 21h4M12 3a6.200 6.200 0 0 0-3.900 11c.6.500.900 1.200.900 2v.5h6V16c0-.8.300-1.500.900-2A6.200 6.200 0 0 0 12 3z"/>',
  add: '<path d="M12 5v14M5 12h14"/>',
  rep: '<path d="M11 4.500a8 8 0 1 0 8.500 8.500H11z"/><path d="M15 3.500a7 7 0 0 1 5.500 5.500H15z"/>',
  more: '<path d="M4.500 7h15M4.500 12h15M4.500 17h15"/>',
  find: '<circle cx="11" cy="11" r="6.500"/><path d="M16 16l4.500 4.500"/>', pen: '<path d="M4 20l1-4L16.500 4.500l3 3L8 19z"/>', file: '<path d="M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6"/>', bin: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10.500 11v5M13.500 11v5"/>',
  box: '<path d="M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8"/>', group: '<path d="M3.500 6.500h6l2 2.500h9v10h-17z"/>', flag: '<path d="M6 21V4M6 5c4-2.500 7 2 12 0v8c-5 2-8-2.500-12 0"/>', funnel: '<path d="M4 5h16l-6.200 7.500V19l-3.600-2v-4.500z"/>',
  look: '<path d="M12 3.500a8.500 8.500 0 1 0 0 17c1.600 0 2-1 1.600-2.200-.5-1.500.4-2.800 2-2.800h2.200c1.700 0 2.700-1.200 2.700-3 0-5-3.800-9-8.500-9z"/><path d="M8 11.500h.01M11 8h.01M15.500 8.500h.01"/>', gear: '<circle cx="12" cy="12" r="3.200"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.200 2.200M16.200 16.200l2.200 2.200M5.600 18.400l2.200-2.200M16.200 7.800l2.200-2.200"/>',
  cost: '<path d="M6 3.500h12v17l-2-1.300-2 1.300-2-1.300-2 1.300-2-1.300-2 1.300z"/><path d="M9 8h6M9 11h6M11.500 11c3 0 3 3.500 0 3.500H9.500l4 3"/>', check: '<path d="M12 4v16M7 20h10M5 7h14M5 7l-2.500 6h5zM19 7l-2.500 6h5z"/>',
  mail: '<rect x="3.500" y="5.500" width="17" height="13" rx="2.500"/><path d="M4.500 7.500l7.500 6 7.500-6"/>', me: '<circle cx="12" cy="8" r="4"/><path d="M4.500 20.500c.8-4 3.700-6 7.500-6s6.700 2 7.500 6"/>', sync: '<path d="M4.500 11A7.600 7.600 0 0 1 18.500 8M19.500 4v4.500H15M19.500 13a7.600 7.600 0 0 1-14 3M4.500 20v-4.500H9"/>', globe: '<circle cx="12" cy="12" r="8.500"/><path d="M3.500 12h17M12 3.500c5 5 5 12 0 17M12 3.500c-5 5-5 12 0 17"/>',
};
const icon_ = k => { const i = node('i', { className: 'pic' }); i.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + PICS_[k] + '</svg>'; return i; };
const press = id => () => $(id).click();
const SHEETS = {
  add: ['Add stocks', () => [
    ['find', 'Search a stock or mutual fund', 'Any NSE or BSE company, any fund, by name', () => { home_(); $('q').focus(); }],
    ['pen', 'Type your stocks', 'Name, quantity, buying price, target', press('enter')],
    ['file', 'Import a file', 'Excel, XML, PDF or a photo', press('addBtn')],
    ['box', $('samples').firstChild.textContent, $('samples').lastChild.textContent, press('samples')],
    ...(stocks.length ? [['bin', 'Delete stocks', 'Choose one or more', press('delMany')]] : [])]],
  more: ['More', () => [
    ['me', $('login').textContent, $('login').textContent === 'Login' ? 'To see your list on every device. Not needed to use the app' : 'Your list is kept for the next login', press('login')],
    ...($('syncBtn').hidden ? [] : [['sync', 'Sync now', 'Your list is saved in your Google Drive', press('syncBtn')]]),
    ['cost', 'Selling charges and tax', 'What is left in your hand after a sale', press('oCost')], ['check', 'Check my portfolio', 'Losses, brokers’ views, try a change', press('oCheck')], ...(MAIL_READY ? [['mail', 'Email alerts', 'News and suggestions in your Gmail', press('oMail')]] : []), ['group', 'My groups', 'Put stocks together, such as Long term', press('oGroups')], ['flag', 'My flags', 'A coloured flag or a cartoon on a stock', press('oFlags')], ['funnel', 'My filters', 'See only some stocks', press('oFil')],
    ['look', 'App colour', 'Golden peach, rose, blue and more', press('oLook')], ['gear', 'Settings', 'Text size, prices, notifications', press('setBtn')], ['globe', 'Where the prices come from', 'All websites, and how it works', press('wm')]]],
};
function openSheet(k) {
  const [title, lines] = SHEETS[k]; $('sheetT').textContent = title;
  $('sheetList').replaceChildren(...lines().map(([p, head, text, go]) => { const b = node('button', { type: 'button', className: 'sr_' }, icon_(p), node('span', {}, node('b', { textContent: head }), node('small', { textContent: text }))); b.onclick = () => { $('sheet').close(); go(); }; return b; }));
  $('sheet').showModal(); $('sheet').scrollTop = 0; $('sheet').querySelector('.sr_').focus({ preventScroll: true });
}
function home_() { closeMenus(); closeSug(); closeReport(); goHome(); }
const DOCK = [['stocks', 'Stocks', home_], ['sug', 'Suggestions', () => { closeReport(); if (sug && !sug.s) $('sug').scrollTo(0, 0); else { closeSug(); openSug(null); } }], ['add', 'Add', () => openSheet('add')], ['rep', 'Report', () => { closeSug(); if (rep && !rep.key) $('report').scrollTo(0, 0); else { closeReport(); repPlace[''] = 0; goReport(''); } }], ['more', 'More', () => openSheet('more')]];
function dockMark() { const c = document.body.classList, on = c.contains('rep') ? 'rep' : c.contains('sugon') ? 'sug' : 'stocks'; for (const b of $('dock').children) if (b.dataset.at === on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }
// Some things stand in another place on the phone: the website of the prices above the list, and Suggestions beside the price
let placed = null;
function placeAll() {
  const on = small.matches; if (on === placed) return; placed = on;
  if (on) { document.querySelector('.app').prepend($('wm')); $('price').parentNode.append($('sugOne')); } else { document.body.append($('wm')); $('watchB').after($('sugOne')); }
}
// The first screen of a new user: three clear ways to begin
function firstCard() {
  const way = (k, text, go, cls) => { const b = node('button', { type: 'button', className: 'btn ' + cls }, icon_(k), text); b.onclick = go; return b; };
  $('first').replaceChildren(...(SET.mascot === 'no' ? [] : [greeter(true)]), node('h2', { textContent: 'Welcome to StockSarthi' }), node('p', { textContent: 'Add the stocks you have or want to watch. The app then shows the price, target, stop loss and news of each one.' }),
    way('find', 'Search a stock', () => $('q').focus(), 'go'), way('file', 'Import my list', press('addBtn'), ''), way('box', 'Try with sample stocks', press('samples'), ''));
}
function setUpPhone() {
  $('dock').replaceChildren(...DOCK.map(([k, t, go]) => { const b = node('button', { type: 'button' }, icon_(k), node('span', { textContent: t })); b.dataset.at = k; b.onclick = go; return b; }));
  new MutationObserver(dockMark).observe(document.body, { attributes: true, attributeFilter: ['class'] }); dockMark();
  new MutationObserver(placeAll).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] }); placeAll();
  // a message lies above the bar; a tap takes it away, and one without a button goes by itself
  let ends = 0; const step = $('step');
  step.addEventListener('click', e => { if (small.matches && !e.target.closest('button,a')) step.textContent = ''; });
  new MutationObserver(() => { clearTimeout(ends); const t = step.textContent; if (small.matches && t && !step.querySelector('button,a') && !/…$/.test(t)) ends = setTimeout(() => { if (step.textContent === t) step.textContent = ''; }, 9000); }).observe(step, { childList: true, characterData: true, subtree: true });
}
