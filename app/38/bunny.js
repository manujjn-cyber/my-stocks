// The bunny that shows how a stock is doing, dressed for the office: navy suit, white shirt, and a tie in the colour of its mood. Drawn here, on a field of 48 by 48; every moving part has the class "tn" and one of its own.
// Moods: dance (up), party (target reached), cheer (near the target), sad (down), stop (near or below the stop loss), clock (time), sleep (market closed), run (loading)
const BUNNY = {};
function bunny(mood) {
  if (BUNNY[mood]) return BUNNY[mood];
  const W = '#fdfaf6', L = '#b7a08a', P = '#f8b4c2', D = '#4a3b2e';
  const at = (x, y) => `style="transform-origin:${x}px ${y}px"`, part = (cls, x, y, body) => `<g class="tn ${cls}" ${at(x, y)}>${body}</g>`;
  const line = (d, w = 1.3, c = D) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const ear = (x, tilt, cls) => part(cls, x, 15.5, `<g transform="rotate(${tilt} ${x} 15.500)"><ellipse cx="${x}" cy="8.300" rx="2.900" ry="7.600" fill="${W}" stroke="${L}" stroke-width=".9"/><ellipse cx="${x}" cy="8.800" rx="1.300" ry="5.200" fill="${P}"/></g>`);
  const S = '#34476e', SE = '#25335a', LP = '#4d638f'; // the suit, its edge, its lapels
  const foot = (x, cls) => part(cls, x, 45, `<ellipse cx="${x}" cy="45" rx="4" ry="2.200" fill="#5b3a24" stroke="#3d2616" stroke-width=".7"/>`);
  const arm = (side, turn, cls, thing = '') => { const x = side < 0 ? 17.5 : 30.5; return part(cls, x, 34, `<g transform="rotate(${turn} ${x} 34)"><path d="M${x - 2.300} 39.400h4.600" stroke="#dbe4f2" stroke-width="1.500"/><circle cx="${x}" cy="41.600" r="2.300" fill="${W}" stroke="${L}" stroke-width=".8"/><path d="M${x} 34v3.300" stroke="${SE}" stroke-width="5.200" stroke-linecap="round"/><path d="M${x} 34v3.300" stroke="${S}" stroke-width="4" stroke-linecap="round"/>${thing}</g>`); };
  const tie = { dance: '#1fa56d', party: '#e8a51c', cheer: '#1fa56d', sad: '#4a90e2', stop: '#e5483d', clock: '#e8a51c', sleep: '#9b7fe0', run: '#f07f2e' }[mood];
  const body = `<path d="M15.200 44.500c0-9 3-14.500 8.800-14.500s8.800 5.500 8.800 14.500q-8.800 2-17.600 0z" fill="${S}" stroke="${SE}" stroke-width=".9"/><path d="M19.700 30.500h8.600L24 41.200z" fill="#fff"/><path d="M22.700 31.300h2.600l-.6 2 1.300 5.300-2 2.600-2-2.600 1.300-5.300z" fill="${tie}"/><path d="M19.900 30.300l-2.300 3.200 1.900 1.300-.9 1.300 5.200 6.600.200-1.600zM28.100 30.300l2.300 3.200-1.900 1.300.9 1.300-5.200 6.600-.2-1.600z" fill="${LP}"/><path d="M27.900 38.400h2.700l-.4-1.600-.9.700-.7-.9z" fill="#ffd98a"/><circle cx="24" cy="43.700" r=".65" fill="#e9c77c"/>`;
  const cheeks = `<circle cx="17.600" cy="25.500" r="1.800" fill="${P}" opacity=".75"/><circle cx="30.400" cy="25.500" r="1.800" fill="${P}" opacity=".75"/>`, nose = `<path d="M22.900 23.900h2.200L24 25.200z" fill="#ef8398"/>`;
  const glasses = `<g fill="#fff" fill-opacity=".55" stroke="#8a5a1c" stroke-width=".8"><circle cx="19.800" cy="22.100" r="3"/><circle cx="28.200" cy="22.100" r="3"/><path d="M22.800 21.700q1.200-.8 2.400 0" fill="none"/></g>`;
  const face = {
    happy: line('M18.300 22.300q1.500-2.200 3 0M26.700 22.300q1.500-2.200 3 0', 1.4) + cheeks + nose + `<path d="M21.300 26.300q2.700 3.700 5.400 0z" fill="#e2566f" stroke="${D}" stroke-width=".9" stroke-linejoin="round"/>`,
    smile: glasses + `<circle cx="19.800" cy="22" r="1.300" fill="${D}"/><circle cx="28.200" cy="22" r="1.300" fill="${D}"/>` + cheeks + nose + line('M21.800 26.300q2.200 2 4.400 0', 1.1),
    sad: `<circle cx="19.700" cy="22.800" r="1.900" fill="${D}"/><circle cx="28.300" cy="22.800" r="1.900" fill="${D}"/><circle cx="20.300" cy="22.100" r=".6" fill="#fff"/><circle cx="28.900" cy="22.100" r=".6" fill="#fff"/>` + line('M17.400 19.900 21 18.600M30.600 19.900 27 18.600', 1.1) + cheeks + nose + line('M21.900 28.200q2.100-2 4.200 0', 1.2),
    worry: glasses + `<circle cx="19.800" cy="22.200" r="1.500" fill="${D}"/><circle cx="28.200" cy="22.200" r="1.500" fill="${D}"/>` + line('M18 19.400 21.300 18.700M30 19.400 26.700 18.700', 1) + cheeks + nose + line('M21.600 27.300q1.200-1.100 2.400 0t2.400 0', 1.1),
    sleep: line('M18.300 22.300q1.500 1.500 3 0M26.700 22.300q1.500 1.500 3 0', 1.3) + cheeks + nose + line('M22.600 26.500q1.400 1 2.800 0', 1),
  };
  const head = (ears, look, extra = '') => ears + `<circle cx="24" cy="22.500" r="9" fill="${W}" stroke="${L}" stroke-width=".9"/>` + face[look] + extra;
  const up = [ear(19.500, -8, 'el') + ear(28.500, 8, 'er')], down = ear(18, -118, 'ed') + ear(30, 118, 'ee');
  const note = (x, y, c, cls) => part(cls, x, y, `<path d="M${x} ${y}v-5.500l3.800-1v5.300" fill="none" stroke="${c}" stroke-width="1.200" stroke-linejoin="round"/><ellipse cx="${x - 1.100}" cy="${y}" rx="1.600" ry="1.200" fill="${c}"/><ellipse cx="${x + 2.700}" cy="${y - 1.200}" rx="1.600" ry="1.200" fill="${c}"/>`);
  const tear = (x, cls) => part(cls, x, 26, `<path d="M${x} 24.800q2 2.700 0 4.100-2-1.400 0-4.100z" fill="#7cc4f2"/>`);
  const star = (x, y, r, c) => `<path d="${[...Array(10)].map((_, i) => { const a = Math.PI * i / 5 - Math.PI / 2, q = i % 2 ? r * .45 : r; return (i ? 'L' : 'M') + (x + q * Math.cos(a)).toFixed(1) + ' ' + (y + q * Math.sin(a)).toFixed(1); }).join('')}z" fill="${c}"/>`;
  const bits = [[5, 9, '#f07fb6'], [41, 7, '#4a90e2'], [9, 21, '#eeb127'], [43, 22, '#35a873'], [13, 4, '#9b5fd6'], [36, 3, '#f5822a']].map(([x, y, c], i) => part('cf c' + i % 3, x, y, i % 2 ? `<rect x="${x - 1}" y="${y - 1}" width="2.400" height="2.400" rx=".5" fill="${c}"/>` : `<circle cx="${x}" cy="${y}" r="1.300" fill="${c}"/>`)).join('');
  const sign = `<g><path d="M30.500 41v8" stroke="#a48f73" stroke-width="1.600" stroke-linecap="round"/><path d="M27.900 47.500h5.200l3.700 3.700v5.200l-3.700 3.700h-5.200l-3.700-3.700v-5.200z" fill="#e5483d" stroke="#fff" stroke-width="1"/><path d="M27 53.800h7" stroke="#fff" stroke-width="2.200" stroke-linecap="round"/></g>`;
  const aim = `<g><path d="M30.500 41v6" stroke="#a48f73" stroke-width="1.600" stroke-linecap="round"/><circle cx="30.500" cy="51.500" r="5.600" fill="#35a873"/><circle cx="30.500" cy="51.500" r="3.500" fill="#fff"/><circle cx="30.500" cy="51.500" r="1.600" fill="#35a873"/></g>`;
  const cup = `<g transform="rotate(180 30.500 47)"><path d="M26.300 42.500h8.400v3.200a4.200 4.200 0 0 1-8.400 0z" fill="#f5b81f" stroke="#c98a12" stroke-width=".7"/><path d="M26.300 43.500c-3 0-2.800 3.600.6 3.800M34.700 43.500c3 0 2.800 3.600-.6 3.800" fill="none" stroke="#c98a12" stroke-width="1"/><path d="M30.500 50v2M28 52.600h5" stroke="#c98a12" stroke-width="1.500" stroke-linecap="round"/></g>`;
  const bag = `<g><path d="M28.500 43.500v-1.600h4v1.600" fill="none" stroke="#6d4320" stroke-width="1.100"/><rect x="25.300" y="43.300" width="10.400" height="7" rx="1.300" fill="#a9682f" stroke="#6d4320" stroke-width=".8"/><path d="M25.300 46.300h10.400" stroke="#6d4320" stroke-width=".7"/><rect x="29.500" y="45.400" width="2" height="1.900" rx=".4" fill="#ffd98a"/></g>`;
  const clock = `<circle cx="24" cy="38.500" r="6.300" fill="#fff" stroke="#eeb127" stroke-width="1.800"/>` + line('M24 38.500v-2.600', 1.2) + part('ck', 24, 38.5, line('M24 38.500v-4', 1));
  const zed = (x, y, s, cls) => part(cls, x, y, line(`M${x} ${y}h${s}l-${s} ${s}h${s}`, 1.3, '#8fb8e0'));
  const draw = {
    dance: () => note(4, 17, '#d9219b', 'n1') + note(41, 14, '#4a90e2', 'n2') + part('dn', 24, 45, foot(19.500, 'f1') + foot(28.500, 'f2') + arm(-1, 128, 'a1') + arm(1, -128, 'a2') + body + part('hd', 24, 31, head(up, 'happy'))),
    party: () => bits + part('jp', 24, 45, foot(19, '') + foot(29, '') + arm(-1, 150, 'a1') + arm(1, -150, 'a2', cup) + body + part('hd', 24, 31, head(up, 'happy'))),
    cheer: () => part('dn', 24, 45, foot(19.500, '') + foot(28.500, '') + arm(-1, 140, 'a1') + arm(1, -140, 'a3', aim) + body + part('hd', 24, 31, head(up, 'happy'))),
    sad: () => part('sb', 24, 45, foot(19, '') + foot(29, '') + arm(-1, 14, '') + arm(1, -14, '') + body + part('sh', 24, 31, head(down, 'sad', tear(17.800, 't1') + tear(30.200, 't2')))),
    stop: () => part('wo', 24, 45, foot(19.500, '') + foot(28.500, '') + arm(-1, 20, '') + arm(1, -150, 'a4', sign) + body + head(up, 'worry', part('t1', 14.5, 17, `<path d="M14.300 15q2.200 3 0 4.500-2.200-1.500 0-4.500z" fill="#7cc4f2"/>`))),
    clock: () => part('br', 24, 45, foot(19, '') + foot(29, '') + body + part('hd', 24, 31, head(up, 'smile')) + arm(-1, -38, '') + arm(1, 38, '') + clock),
    sleep: () => zed(35, 15, 3.2, 'z1') + zed(40, 7, 4.2, 'z2') + part('br', 24, 45, foot(19, '') + foot(29, '') + arm(-1, 10, '') + arm(1, -10, '') + body + part('sh', 24, 31, head(down, 'sleep'))),
    run: () => part('jp', 24, 45, foot(18.500, 'f1') + foot(29.500, 'f2') + arm(-1, 60, 'a1') + arm(1, -32, 'a2', bag) + body + head(up, 'smile')),
  }[mood];
  return BUNNY[mood] = draw();
}
// The bunny as a small picture for the page
function bun(mood, title) {
  const e = document.createElement('i'); e.className = 'toon bun ' + mood; if (title) e.title = title;
  e.innerHTML = `<svg viewBox="0 0 48 48" aria-hidden="true">${bunny(mood)}</svg>`; return e;
}
