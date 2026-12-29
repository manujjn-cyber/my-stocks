// Google sign-in, backup and sync. The stock list (Stocks.xlsx) is kept as one file in the user's own Google Drive;
// every device signed in with the same account keeps its copy equal to that file.
// The app may see only the file it made itself (scope drive.file), nothing else in the Drive.

const G = { auth: 'https://accounts.google.com/o/oauth2/v2/auth', token: 'https://oauth2.googleapis.com/token', api: 'https://www.googleapis.com' };
// Each user of the app has an own Google sign-in and an own sync state on this device
const storeOf = file => { const mine = 'g.' + (file ? file + '.' : ''); return {
  get(k) { try { return JSON.parse(localStorage[mine + k] ?? 'null'); } catch { return null; } },
  set(k, v) { try { v == null ? localStorage.removeItem(mine + k) : localStorage[mine + k] = JSON.stringify(v); remember(); } catch {} },
}; };
const store = storeOf(FILE);
const b64url = a => btoa(String.fromCharCode(...new Uint8Array(a))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const sha = async b => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map(x => x.toString(16).padStart(2, '0')).join('');

let leaving = false;
const MAY_SEND = 'https://www.googleapis.com/auth/gmail.send';
async function signIn(mail) { // mail: also ask for the permission to send mail, only when the user turns the email alerts on
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(48))), state = b64url(crypto.getRandomValues(new Uint8Array(18)));
  // On the phone the sign-in page opens in the phone's browser and answers to a small listener in the app.
  const back = window.Phone ? 'http://127.0.0.1:' + Phone.listen() : location.origin;
  store.set('flow', { verifier, state, back, carry: asGuest, mail: mail === true });
  const url = G.auth + '?' + new URLSearchParams({
    client_id: GOOGLE.id, redirect_uri: back, response_type: 'code', scope: 'openid email profile https://www.googleapis.com/auth/drive.file' + (mail === true ? ' ' + MAY_SEND : ''),
    code_challenge: b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))), code_challenge_method: 'S256',
    state, access_type: 'offline', ...(mail === true && store.get('user') ? { prompt: 'consent', login_hint: store.get('user').email } : { prompt: 'consent select_account' }),
  });
  if (window.Phone) return Phone.open(url);
  leaving = true; // the program must stay on while the user is on Google's page
  await fetch('api/ping').catch(() => {});
  location.href = url;
}

async function askToken(fields) {
  const r = await fetch(G.token, { method: 'POST', body: new URLSearchParams({ client_id: GOOGLE.id, client_secret: GOOGLE.secret, ...fields }) });
  const j = await r.json();
  if (!r.ok) throw Object.assign(Error(j.error || 'token'), { refused: j.error === 'invalid_grant' });
  return j;
}

// Called with the answer that Google sends back after sign-in
async function signInAnswer(query) {
  const q = new URLSearchParams(query), flow = store.get('flow');
  if (!q.get('state')) return false;
  store.set('flow', null);
  if (!flow || q.get('state') !== flow.state || !q.get('code')) throw Error('Google login was not completed. Please press Login and try again.');
  const t = await askToken({ grant_type: 'authorization_code', code: q.get('code'), code_verifier: flow.verifier, redirect_uri: flow.back });
  if (!(t.scope || '').includes('drive.file')) throw Error('Google login needs one more tick: please log in again and tick the Google Drive box, so the app can keep your backup.');
  const who = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(t.id_token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)))), email = who.email;
  const maySend = (t.scope || '').includes(MAY_SEND), had = store.get('user')?.email;
  if (flow.mail && !maySend) throw Error('The mails need one more tick: please press Allow again and tick “Send email on your behalf” on the page of Google.');
  if (flow.mail && had && had !== email) throw Error('Please choose the same Google account as in the app: ' + had + '.');
  // From here on this Google account is the user, with an own list: nothing of another user's list goes into this Drive.
  const user = await googleUser(email, who.given_name || who.name || '', flow.carry), own = storeOf(user.file);
  if (own.get('email') !== email) { own.set('base', null); own.set('email', email); }
  own.set('user', { email, name: who.given_name || who.name || '', refresh: t.refresh_token, mail: maySend }); if (flow.mail) own.set('mailNew', 1);
  enterAs(user);
  return true;
}

function signOut() {
  const u = store.get('user');
  if (u) fetch('https://oauth2.googleapis.com/revoke', { method: 'POST', body: new URLSearchParams({ token: u.refresh }) }).catch(() => {});
  if (u?.mail) mailLoad().then(m => { if (m.on) { m.on = false; return mailKeep(m); } }).catch(() => {});
  store.set('user', null); access = null; // `base` stays, so that the next login knows which side has changed
}

let access = null;
async function drive(path, o = {}) {
  const u = store.get('user');
  if (!access || access.until < Date.now()) {
    const t = await askToken({ grant_type: 'refresh_token', refresh_token: u.refresh });
    access = { token: t.access_token, until: Date.now() + (t.expires_in - 60) * 1000 };
  }
  const r = await fetch(path.startsWith('https://') ? path : G.api + path, { ...o, headers: { ...o.headers, Authorization: 'Bearer ' + access.token } });
  if (r.status === 401) access = null;
  if (!r.ok) throw Error('drive ' + r.status);
  return r;
}

const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
let syncing = null;
// Makes this device and the Drive file equal. `base` is the version both had last time: whichever side differs from it has changed.
function syncNow() { return syncing ||= sync().finally(() => { syncing = null; }); }
async function sync() {
  if (!store.get('user')) return 'off';
  const found = await (await drive('/drive/v3/files?' + new URLSearchParams({ q: "appProperties has { key='app' and value='my-stocks' } and trashed=false", fields: 'files(id,sha256Checksum)', orderBy: 'createdTime', pageSize: '1' }), { cache: 'no-store' })).json();
  const far = found.files[0];
  const r = await fetch(excelUrl(), { cache: 'no-store' });
  if (!r.ok) throw Error('local');
  let buf = await r.arrayBuffer(), here = await sha(buf);
  const list = readStocks(XLSX, buf), empty = !list.length || isSample(list), base = store.get('base');
  const upload = async () => {
    if (far) await drive(`/upload/drive/v3/files/${far.id}?uploadType=media`, { method: 'PATCH', headers: { 'Content-Type': XLSX_TYPE }, body: buf });
    else {
      const meta = { name: 'My Stocks.xlsx', mimeType: XLSX_TYPE, appProperties: { app: 'my-stocks' } }, cut = 'cut' + here.slice(0, 24);
      await drive('/upload/drive/v3/files?uploadType=multipart', { method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + cut }, body: new Blob([`--${cut}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${cut}\r\nContent-Type: ${XLSX_TYPE}\r\n\r\n`, buf, `\r\n--${cut}--`]) });
    }
    store.set('base', here);
  };
  if (!far) { if (!empty) await upload(); return 'same'; }
  if (far.sha256Checksum === here) { store.set('base', here); return 'same'; }
  if (base === far.sha256Checksum) { await upload(); return 'sent'; }
  const theirs = await (await drive(`/drive/v3/files/${far.id}?alt=media`, { cache: 'no-store' })).arrayBuffer();
  await putExcel(theirs);
  if (base === here || empty) { store.set('base', await sha(theirs)); return 'received'; }
  // Both changed: keep every stock from both; for the same stock, this device's numbers stay.
  await saveStocks(list, null);
  buf = await (await fetch(excelUrl(), { cache: 'no-store' })).arrayBuffer(); here = await sha(buf);
  await upload();
  return 'received';
}
