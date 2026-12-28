// Reads a list of stocks from an Excel, XML, PDF or picture file, and saves it into Stocks.xlsx.

async function readAnyFile(file, step) {
  let ext = (file.name.match(/\.(\w+)$/) || [])[1]?.toLowerCase() || '';
  // On a phone the name can come without its ending
  if (!/^(xls\w?|csv|xml|pdf|jpe?g|png|webp|bmp)$/.test(ext)) ext = Object.entries({ sheet: 'xlsx', excel: 'xls', csv: 'csv', xml: 'xml', pdf: 'pdf', jpeg: 'jpg', png: 'png', webp: 'webp' }).find(([k]) => file.type.includes(k))?.[1] || ext;
  if (/^(xlsx|xls|xlsm|xlsb|csv)$/.test(ext)) return fromTable(sheetRows(XLSX, await file.arrayBuffer())).list;
  if (ext === 'xml') return readXml(await file.text());
  if (ext === 'pdf') return readPdf(await file.arrayBuffer(), step);
  if (/^(jpe?g|png|webp|bmp)$/.test(ext)) return readPicture(await createImageBitmap(file), step);
  throw Error('This type of file cannot be read. Use Excel, XML, PDF or JPG.');
}

function readXml(text) {
  const doc = new DOMParser().parseFromString(text, 'text/xml');
  if (doc.querySelector('parsererror')) throw Error('This XML file is damaged and could not be read.');
  if (doc.documentElement.localName === 'Workbook') return fromTable(sheetRows(XLSX, new TextEncoder().encode(text).buffer)).list;
  // Any other XML: the element that repeats most, with at least three values in it, is one stock.
  const fields = el => [
    ...[...el.attributes].map(a => [a.localName, a.value]),
    ...[...el.children].filter(c => !c.children.length).map(c => [c.localName, c.textContent]),
  ];
  const groups = {};
  for (const el of doc.querySelectorAll('*')) if (fields(el).length >= 3) (groups[el.localName] ||= []).push(el);
  const rows = Object.values(groups).sort((a, b) => b.length - a.length)[0] || [];
  const heads = [...new Set(rows.flatMap(el => fields(el).map(f => f[0])))];
  const nice = h => h.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]/g, ' ');
  return fromTable([heads.map(nice), ...rows.map(el => { const f = Object.fromEntries(fields(el)); return heads.map(h => (f[h] || '').trim()); })]).list;
}

async function readPdf(buf, step) {
  step('Reading PDF…');
  const at = f => new URL('lib/' + f, location.href).href;
  const pdfjs = await import(at('pdf.min.mjs'));
  pdfjs.GlobalWorkerOptions.workerSrc = at('pdf.worker.min.mjs');
  let pdf;
  try { pdf = await pdfjs.getDocument({ data: buf, wasmUrl: at('wasm/') }).promise; }
  catch (e) { throw Error(e.name === 'PasswordException' ? 'This PDF is locked with a password. Save a copy without the password and try again.' : 'This PDF could not be read.'); }
  const lines = [], scans = [];
  for (let n = 1; n <= Math.min(pdf.numPages, 20); n++) {
    const page = await pdf.getPage(n), vp = page.getViewport({ scale: 1 });
    const words = [];
    for (const it of (await page.getTextContent()).items) {
      if (!it.str?.trim()) continue;
      const m = pdfjs.Util.transform(vp.transform, it.transform), h = Math.hypot(m[2], m[3]) || it.height, per = it.width / it.str.length;
      for (const p of it.str.matchAll(/\S+(?: \S+)*/g)) words.push({ t: p[0], x0: m[4] + p.index * per, x1: m[4] + (p.index + p[0].length) * per, y: m[5] - h / 2, h });
    }
    if (words.length) lines.push(...toLines(words)); else scans.push(page);
  }
  const list = fromLines(lines);
  if (list.length || !scans.length) return list;
  const out = [];
  for (const page of scans) { // a scanned PDF is a picture
    const w = page.getViewport({ scale: 1 }).width, vp = page.getViewport({ scale: 2200 / w });
    const c = Object.assign(document.createElement('canvas'), { width: vp.width, height: vp.height });
    await page.render({ canvas: c, canvasContext: c.getContext('2d'), viewport: vp }).promise;
    out.push(...await readPicture(c, step));
  }
  return out;
}

function toLines(words) {
  words.sort((a, b) => a.y - b.y);
  const lines = [];
  for (const w of words) {
    const l = lines.at(-1);
    if (l && Math.abs(w.y - l.y) < Math.max(w.h, l.h) * .5) l.words.push(w); else lines.push({ y: w.y, h: w.h, words: [w] });
  }
  return lines.map(l => l.words);
}

let reader;
async function readPicture(img, step) {
  step('Reading picture…');
  if (!window.Tesseract) await new Promise((ok, no) => document.head.append(Object.assign(document.createElement('script'), { src: 'lib/tesseract.min.js', onload: ok, onerror: () => no(Error('Could not read the picture. Please close and open the app again.')) })));
  const at = f => new URL('lib/' + f, location.href).href, lib = at('').replace(/\/$/, '');
  let pass = 0;
  reader ||= await Tesseract.createWorker('eng', 1, { workerPath: at('worker.min.js'), workerBlobURL: false, corePath: lib, langPath: lib, cacheMethod: 'none' });
  await reader.setParameters({ tessedit_pageseg_mode: '6' });
  // First as it is, then with table lines of two sizes removed; the clearest result wins.
  let best = { score: -1, list: [] };
  const tilt = findTilt(img);
  for (const len of [0, 70, 140]) {
    step('Reading picture… step ' + ++pass);
    const r = await reader.recognize(cleanPicture(img, len, tilt), {}, { blocks: true });
    const lines = (r.data.blocks || []).flatMap(b => b.paragraphs).flatMap(b => b.lines).map(l => l.words
      .map(w => ({ t: w.text.replace(/^[|[\]_—~]+|[|[\]_—~]+$/g, ''), x0: w.bbox.x0, x1: w.bbox.x1, h: (l.bbox.y1 - l.bbox.y0) * .8, sure: w.confidence }))
      .filter(w => w.t));
    const list = fromLines(lines);
    const total = list.length * 3, filled = list.reduce((a, s) => a + (s.buy != null) + (s.target != null) + (s.stop != null), 0), unsure = list.reduce((a, s) => a + s.unsure.length, 0);
    const score = filled - unsure * .3;
    if (score > best.score) best = { score, list };
    if (total && filled === total && unsure <= list.length * .5) break;
  }
  return best.list;
}

// The angle at which the text lines are sharpest, for a photo taken slightly tilted
function findTilt(img) {
  const k = Math.min(1, 900 / img.width), small = Object.assign(document.createElement('canvas'), { width: Math.round(img.width * k), height: Math.round(img.height * k) });
  small.getContext('2d').drawImage(img, 0, 0, small.width, small.height);
  const c = cleanPicture(small, 0), W = c.width, H = c.height, p = c.getContext('2d').getImageData(0, 0, W, H).data, pts = [];
  for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 3) if (p[(y * W + x) * 4] < 150) pts.push([x, y]);
  const sharp = a => {
    const n = new Float64Array(H + W), t = Math.tan(a);
    for (const [x, y] of pts) n[Math.round(y - (x - W / 2) * t + W / 4)]++;
    return n.reduce((s, v) => s + v * v, 0);
  };
  let best = 0, top = sharp(0) * 1.02;
  for (const [range, step] of [[.14, .007], [.007, .001]]) {
    const mid = best;
    for (let a = mid - range; a <= mid + range; a += step) { const s = sharp(a); if (s > top) { top = s; best = a; } }
  }
  return Math.abs(best) < .003 ? 0 : best;
}

// Even size and light, dark text on white, and table lines of at least `len` points removed.
function cleanPicture(img, len, tilt = 0) {
  const k = Math.min(img.width < 600 ? 5 : 3, Math.max(1, 2200 / img.width), 4000 / Math.max(img.width, img.height));
  const W = Math.round(img.width * k), H = Math.round(img.height * k);
  const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
  const c = canvas(W, H), g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high';
  if (tilt) { g.filter = 'blur(20px)'; g.drawImage(img, 0, 0, W, H); g.filter = 'none'; g.translate(W / 2, H / 2); g.rotate(-tilt); g.translate(-W / 2, -H / 2); }
  g.drawImage(img, 0, 0, W, H); g.resetTransform();
  // The light around each point, from a tiny copy stretched back
  const s = canvas(Math.ceil(W / 40), Math.ceil(H / 40)), sg = s.getContext('2d'); sg.imageSmoothingQuality = 'high'; sg.drawImage(c, 0, 0, s.width, s.height);
  const l = canvas(W, H), lg = l.getContext('2d', { willReadFrequently: true }); lg.drawImage(s, 0, 0, W, H);
  const d = g.getImageData(0, 0, W, H), p = d.data, q = lg.getImageData(0, 0, W, H).data, v = new Uint8ClampedArray(W * H);
  for (let i = 0, j = 0; j < v.length; i += 4, j++) {
    let a = p[i] * .3 + p[i + 1] * .59 + p[i + 2] * .11, b = q[i] * .3 + q[i + 1] * .59 + q[i + 2] * .11;
    if (b < 110) { a = 255 - a; b = 255 - b; }
    v[j] = a / b * 235;
  }
  if (len) {
    const dark = v.map(x => x < 185 ? 1 : 0);
    const wipe = (n, m, at, min) => { // runs of dark points along one direction
      for (let r = 0; r < n; r++) for (let i = 0, from = -1, gap = 0; i <= m; i++) {
        const on = i < m && dark[at(r, i)];
        if (on) { if (from < 0) from = i; gap = 0; }
        else if (from >= 0 && (++gap > 2 || i === m)) {
          if (i - gap - from >= min) for (let t = from; t < i; t++) for (let o = -2; o <= 2; o++) if (r + o >= 0 && r + o < n) v[at(r + o, t)] = 255;
          from = -1; gap = 0;
        }
      }
    };
    wipe(H, W, (r, i) => r * W + i, len * 1.3);
    wipe(W, H, (r, i) => i * W + r, len);
  }
  for (let i = 0, j = 0; j < v.length; i += 4, j++) p[i] = p[i + 1] = p[i + 2] = v[j];
  g.putImageData(d, 0, 0);
  return c;
}

// A picture of a watchlist, as in Zerodha Kite: 'Aug (3)', then 'THERMAX -23.90 -0.88% 2677.70' with a note below it
function fromWatchlist(rows) {
  const out = [], tidy = t => t.replace(/[\s|[\]{}<>~_^=©®»«*•]+$|^[\s|[\]{}<>~_^=©®»«*•]+/g, '').trim();
  let group = '', last = null, seen = 0;
  for (const r of rows) {
    const t = r.map(c => c.t).join(' ').replace(/[−–—]/g, '-').replace(/\s+/g, ' ').trim(), sure = Math.min(...r.map(c => c.sure));
    const s = t.match(/^(.*?[A-Za-z].*?)\s+[-+]?\s?[\d,]+[.,]\d{1,2}\s+[-+]?\s?\d+[.,]\d{1,2}\s?%.*?\d[\d,]*[.,]\d{1,2}\D*$/), g = t.match(/^(.*?)\s*\((\d{1,3})\)\W*[a-z]{0,2}\W*$/i);
    if (s) { last = { name: tidy(s[1]).toUpperCase(), qty: null, buy: null, target: null, stop: null, time: '', date: '', group, flag: '', remind: '', note: '', unsure: sure < 80 ? ['name'] : [] }; if (last.name) { out.push(last); seen++; } else last = null; }
    else if (g && tidy(g[1])) { group = tidy(g[1]); last = null; }
    else if (last && !last.note && /[A-Za-z]/.test(t)) last.note = tidy(t);
    else last = null;
  }
  return seen >= 1 && seen >= rows.length * .15 ? out : [];
}

// Lines of words with positions -> table -> stocks
function fromLines(lines) {
  const price = t => /^[^\dA-Za-z]?(rs\.?)?\d[\d,.]*(\/-)?$/i.test(t);
  const rows = lines.map(ws => {
    const cells = [];
    for (const w of [...ws].sort((a, b) => a.x0 - b.x0)) {
      const c = cells.at(-1);
      if (c && w.x0 - c.x1 < .8 * w.h && !(price(c.t) && price(w.t))) { c.t += ' ' + w.t; c.x1 = w.x1; c.sure = Math.min(c.sure, w.sure ?? 100); }
      else cells.push({ t: w.t, x0: w.x0, x1: w.x1, sure: w.sure ?? 100 });
    }
    return cells;
  }).filter(r => r.length);
  const watch = fromWatchlist(rows);
  if (watch.length) return watch;
  const hi = rows.findIndex(r => new Set(r.map(c => kindOf(c.t)).filter(Boolean)).size >= 3);
  const unsure = [];
  let table;
  if (hi >= 0) {
    const H = rows[hi];
    table = [H.map(c => c.t)];
    for (const r of rows.slice(hi + 1)) {
      const row = [], bad = [];
      for (const c of r) {
        const gap = h => Math.max(h.x0 - c.x1, c.x0 - h.x1); // below zero: they overlap
        const i = H.reduce((b, h, j) => gap(h) < gap(H[b]) ? j : b, 0);
        row[i] = row[i] ? row[i] + ' ' + c.t : c.t;
        if (c.sure < 80) bad[i] = true;
      }
      unsure[table.length] = bad;
      table.push(row);
    }
  } else {
    table = [];
    for (const r of rows) {
      const first = r.findIndex((c, i) => i && price(c.t));
      if (first < 1) continue;
      const nums = []; let i = first;
      while (i < r.length && nums.length < 3 && price(r[i].t)) nums.push(toNum(r[i++].t));
      while (nums.length < 3) nums.push(null);
      unsure[table.length] = [true, true, true, true, true, true, true]; // no headings, so the order is a guess
      table.push([r.slice(0, first).map(c => c.t).join(' '), ...nums, r.slice(i).map(c => c.t).join(' ')]);
    }
  }
  const { list, col } = fromTable(table);
  // The rupee sign can be read as a digit in front of the price: 298.75 becomes 3298.75. Those are corrected, and stay yellow.
  const scanned = rows.some(r => r.some(c => c.sure < 100)), commas = rows.some(r => r.some(c => /\d,\d{3}/.test(c.t)));
  if (scanned) for (const s of list) for (const k of ['buy', 'target', 'stop']) {
    const cut = +String(s[k]).slice(1), rest = { ...s, [k]: cut };
    if (s[k] == null || !(cut > 0)) continue;
    const order = o => (o.stop == null || o.buy == null || o.stop < o.buy) && (o.target == null || o.buy == null || o.target > o.buy);
    if ((commas && /^\D*\d{4,}(\.\d+)?$/.test(table[s.row][col[k]])) || (!order(s) && order(rest))) { s[k] = cut; (unsure[s.row] ||= [])[col[k]] = true; }
  }
  const out = list.filter(s => s.buy != null || s.target != null || s.stop != null);
  for (const s of out) s.unsure = Object.keys(col).filter(k => unsure[s.row]?.[col[k]]);
  // An unclear picture: every number needs a look, not only the doubtful ones.
  if (out.reduce((a, s) => a + s.unsure.length, 0) > out.length * 2) for (const s of out) s.unsure = [...new Set([...s.unsure, 'qty', 'buy', 'target', 'stop'])];
  return out;
}

const TITLES = { name: 'Stock name', buy: 'Buying price', target: 'Target price', stop: 'Stop loss', time: 'Time duration', qty: 'Quantity', date: 'Buying date', group: 'Group', flag: 'Flag', remind: 'Reminder', note: 'Notes', lots: 'Purchases', sold: 'Sold', watch: 'Watched', added: 'Added on' };
const OPTIONAL = ['group', 'flag', 'remind', 'note', 'lots', 'sold', 'watch', 'added']; // these columns are made when they are first used

// Writes stocks into the user's Excel file.
// Adding: a stock already there is updated, the others go at the end.
// Editing (was = the list as it was shown): rows are changed in place, and rows no longer in the list are removed.
async function saveStocks(rows, was, book) {
  if (!window.ExcelJS) await new Promise((ok, no) => document.head.append(Object.assign(document.createElement('script'), { src: 'lib/exceljs.min.js', onload: ok, onerror: () => no(Error('Could not save. Please close and open the app again.')) })));
  const r = await fetch(excelUrl(), { cache: 'no-store' }), buf = await r.arrayBuffer();
  const isXlsx = /\.xlsx$/i.test(decodeURIComponent(r.headers.get('X-File') || ''));
  let { list, col, head } = fromTable(sheetRows(XLSX, buf));
  if (was && JSON.stringify(was) !== JSON.stringify(list)) throw Error('Stocks.xlsx was changed in Excel while this was open. Press Cancel and open it again.');
  let wb = new ExcelJS.Workbook();
  if (isXlsx) try { await wb.xlsx.load(buf); } catch { // some files, such as those with comments on cells, are only read the plain way
    const plain = XLSX.read(buf, { cellNF: true, cellFormula: true });
    for (const n of plain.SheetNames) for (const k in plain.Sheets[n]) if (k[0] !== '!') delete plain.Sheets[n][k].c;
    wb = new ExcelJS.Workbook(); await wb.xlsx.load(XLSX.write(plain, { type: 'array', bookType: 'xlsx' }));
  }
  else { // an .xls or .csv list moves to a new Stocks.xlsx
    wb.addWorksheet('Stocks').addRow(Object.values(TITLES).slice(0, 7));
    if (!was) rows = [...list, ...rows];
    rows.forEach(s => delete s.row);
    list = []; head = 0; col = { name: 0, buy: 1, target: 2, stop: 3, time: 4, qty: 5, date: 6 };
  }
  const ws = wb.worksheets[0];
  if (!ws.rowCount) { ws.addRow(Object.values(TITLES).slice(0, 7)); head = 0; }
  if (!was && isSample(list)) {
    book ||= noSamples([]);
    for (const s of list) for (const k in col) ws.getCell(s.row + 1, col[k] + 1).value = null;
    list = [];
  }
  ws.getRow(1).eachCell(c => { if (String(c.value).startsWith('These 5 rows are only samples')) c.value = null; });
  const need = k => col[k] != null || !OPTIONAL.includes(k) || rows.some(s => s[k]);
  // New columns go after everything in the sheet, so the user's own columns are never touched. The app's own hints are cleared first.
  if (Object.keys(TITLES).some(k => col[k] == null && need(k))) ws.getRow(2).eachCell(c => { if (/^Name: company name or NSE symbol/.test(String(c.value))) c.value = null; });
  for (const k in col) if (col[k] == null) delete col[k];
  let width = Math.max(...Object.values(col));
  ws.eachRow(row => row.eachCell((c, n) => { if (c.value != null) width = Math.max(width, n - 1); }));
  for (const k in TITLES) if (col[k] == null && need(k)) {
    col[k] = ++width;
    if (head < 0) continue;
    const c = ws.getCell(head + 1, width + 1);
    c.value = TITLES[k]; c.style = { ...ws.getCell(head + 1, col.name + 1).style };
    ws.getColumn(width + 1).width = k === 'note' || k === 'lots' || k === 'sold' ? 50 : k === 'remind' ? 28 : 14;
  }
  let end = head + 1, formulas = false;
  ws.eachRow((row, n) => {
    for (const k in col) if (row.getCell(col[k] + 1).value != null) end = Math.max(end, n);
    row.eachCell(c => { if (c.formula) formulas = true; });
  });
  const pattern = {}; // look of the first stock row, for new rows
  for (const k in col) pattern[k] = { ...ws.getCell(Math.max(head + 2, 1), col[k] + 1).style };
  const taken = new Set();
  for (const s of rows) {
    const hit = was ? list.find(o => o.row === s.row) : list.find(o => !taken.has(o) && o.name.trim().toLowerCase() === s.name.trim().toLowerCase());
    if (hit) taken.add(hit);
    const real = !was && hit && isSampleRow(hit) && !isSampleRow(s); // the user's own stock takes the place of a sample
    if (!was && hit && !isSampleRow(hit) && isSampleRow(s)) continue; // and a sample never changes the user's own
    const n = hit ? hit.row + 1 : ++end;
    for (const k in TITLES) {
      if (col[k] == null || (hit && s[k] === undefined && !real)) continue; // not in the sheet, or not touched here
      if (k === 'added' && hit && !was && !real) continue; // the day it first came into the list stays
      let v = s[k] === '' ? null : s[k] ?? null;
      if (k === 'note' && !was && !real && hit?.note && v) v = bothNotes(hit.note, v);
      const cell = ws.getCell(n, col[k] + 1);
      if (!hit) cell.style = pattern[k];
      // Only cells that changed are written, so formulas and dates in the sheet stay as they are.
      if (hit ? v !== (hit[k] === '' ? null : hit[k]) && (was || real || v != null) : v != null) {
        if ((k === 'date' || k === 'added') && v) { cell.value = new Date(v + 'T00:00:00Z'); cell.style = { ...cell.style, numFmt: 'd mmm yyyy' }; }
        else cell.value = v;
      }
    }
  }
  if (was) for (const o of list.filter(o => !taken.has(o)).reverse()) {
    for (const k in col) ws.getCell(o.row + 1, col[k] + 1).value = null;
    if (!formulas) ws.spliceRows(o.row + 1, 1); // with formulas around, leave the row empty so none of them shifts
  }
  if (book) {
    let gs = wb.worksheets.find((w, i) => i && /^Groups$/i.test(w.name));
    if (gs && (gs.getCell('A1').value !== 'Group' || gs.getCell('E1').value !== 'Flag')) gs = null, book = null; // a sheet of the user's own
    if (book) {
      gs ||= wb.addWorksheet('Groups');
      const n = Math.max(gs.rowCount, book.groups.length + 1, book.flags.length + 1, book.views.length + 1);
      for (let i = 1; i <= n; i++) {
        const g = book.groups[i - 2], f = book.flags[i - 2], w = book.views[i - 2], line = i === 1 ? ['Group', 'Colour', 'Flag of the group', null, 'Flag', 'Flag colour', 'Picture', 'Saved filter', 'What is chosen in it'] : [g?.name ?? null, g?.colour || null, g?.flag || null, null, f?.name ?? null, f?.colour || null, f ? TOONS[f.shape] || TOONS.flag : null, w?.name ?? null, w ? JSON.stringify({ f: w.f, sort: w.sort, show: w.show }) : null];
        line.forEach((v, c) => { gs.getCell(i, c + 1).value = v; if (i === 1) gs.getCell(1, c + 1).font = { bold: true }; });
      }
      [24, 12, 20, 4, 24, 12, 14, 24, 40].forEach((w, c) => { gs.getColumn(c + 1).width = w; });
    }
  }
  await putExcel(await wb.xlsx.writeBuffer());
}

// Replaces Stocks.xlsx on this device; the version before it is kept as a backup.
async function putExcel(buf) {
  if (window.Phone) {
    const a = new Uint8Array(buf);
    let s = '';
    for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode(...a.subarray(i, i + 8192));
    const err = Phone.save(btoa(s), FILE);
    if (err) throw Error(err);
    return;
  }
  const res = await fetch(excelUrl(), { method: 'POST', body: buf });
  if (!res.ok) throw Error(await res.text());
}
