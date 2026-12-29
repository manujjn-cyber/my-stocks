// Users of this app on this device. Each one has an own stock list, and logs in with a PIN, with Google, or both.
// The first user keeps the list that is already there; every other user starts with an empty one.

// Who is logged in. With a PIN this lasts while the app is open; with Google alone, until the user logs out.
const MAILRUN = new URLSearchParams(location.search).get('mail'); // this page runs without a window, only to send the mails of this list
const ME = (() => { try { return JSON.parse(sessionStorage.me || localStorage.me || 'null'); } catch { return null; } })();
// On the laptop the program keeps a copy of what the page remembers, so that a login lasts
function remember() {
  if (window.Phone || MAILRUN !== null) return;
  try { localStorage.stamp = Date.now(); navigator.sendBeacon('api/keep', JSON.stringify(Object.fromEntries(Object.entries({ ...localStorage }).filter(([k]) => !/^(isins|symbols|news)/.test(k))))); } catch {}
}
// The list in use. Login is never needed: without it the app keeps a list of its own on this device, apart from the lists of those who log in.
const FILE = MAILRUN !== null ? MAILRUN : ME ? ME.file : (() => { try { return localStorage.guest || ''; } catch { return ''; } })();
let asGuest = false; // the app is open without login
const freeName = users => { let f = 'Guest'; for (let n = 2; users.some(u => u.file.toLowerCase() === f.toLowerCase()); n++) f = 'Guest ' + n; return f; };
const excelUrl = () => 'api/excel' + (FILE ? '?u=' + encodeURIComponent(FILE) : '');

async function getUsers() {
  const r = await fetch('api/users', { cache: 'no-store' });
  if (!r.ok) throw Error('The list of users could not be read.');
  return r.json();
}

// The PIN itself is never saved, only a slow one-way mark of it.
async function pinMark(pin, salt) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 300000 }, key, 256);
  return [...new Uint8Array(bits)].map(b => b.toString(16).padStart(2, '0')).join('');
}

function checkPin(pin) { return /^\d{4,8}$/.test(pin); }

async function writeUsers(list) {
  const all = JSON.stringify(list);
  if (window.Phone) { const err = Phone.saveUsers(all); if (err) throw Error(err); return; }
  const r = await fetch('api/users', { method: 'POST', body: all });
  if (!r.ok) throw Error(await r.text());
}
const newSalt = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');

// A file name of its own for a new user; the first user has none, and so keeps the present list
function newFile(users, name) {
  if (!users.length) return '';
  const base = name.replace(/[^\p{L}\p{M}\p{N} ]/gu, '').trim().slice(0, 30).replace(/backup$/i, 'backup user') || 'User';
  let file = base;
  for (let n = 2; users.some(u => u.file.toLowerCase() === file.toLowerCase()); n++) file = base + ' ' + n;
  return file;
}

const ownFile = (users, name, carry) => carry && users.length && !users.some(u => u.file === FILE) ? FILE : newFile(users, name); // who used the app without login keeps that list
async function addUser(name, pin, again) {
  name = name.trim().replace(/\s+/g, ' ');
  if (!name) throw Error('Please write a name.');
  if (!checkPin(pin)) throw Error('The PIN must be 4 to 8 digits.');
  if (pin !== again) throw Error('The two PINs are not the same.');
  const users = await getUsers();
  if (users.some(u => u.name.toLowerCase() === name.toLowerCase())) throw Error('This name is already used. Choose another name.');
  const file = ownFile(users, name, asGuest);
  const salt = newSalt(), user = { name, file, salt, pin: await pinMark(pin, salt) };
  await writeUsers([...users, user]);
  enterAs(user);
}

// Changes the name or PIN of the user who is logged in
async function editUser(name, pin, next, again) {
  name = name.trim().replace(/\s+/g, ' ');
  if (!name) throw Error('Please write a name.');
  const users = await getUsers(), me = users.find(u => u.name === ME.name);
  if (!me || (me.pin && await pinMark(pin, me.salt) !== me.pin)) throw Error('The present PIN is not right.');
  if (users.some(u => u !== me && u.name.toLowerCase() === name.toLowerCase())) throw Error('This name is already used. Choose another name.');
  if (next || again) {
    if (!checkPin(next)) throw Error('The new PIN must be 4 to 8 digits.');
    if (next !== again) throw Error('The two new PINs are not the same.');
    me.salt = newSalt(); me.pin = await pinMark(next, me.salt);
  }
  me.name = name;
  await writeUsers(users);
  ME.name = name; (sessionStorage.me ? sessionStorage : localStorage).me = JSON.stringify(ME);
  try { localStorage.lastUser = name; } catch {}
}

// The user for a Google account that has just logged in: the one who is using the app now, a known one, or a new one
async function googleUser(email, name, carry) {
  const users = await getUsers();
  let user = users.find(u => u.google === email);
  if (!user && ME) { user = users.find(u => u.name === ME.name && u.file === ME.file && !u.google); if (user) user.google = email; }
  if (!user) {
    const first = name || email.split('@')[0];
    let own = first;
    for (let n = 2; users.some(u => u.name.toLowerCase() === own.toLowerCase()); n++) own = first + ' ' + n;
    user = { name: own, file: ownFile(users, own, carry), google: email };
    users.push(user);
  }
  await writeUsers(users);
  return user;
}

let wrong = 0, waitUntil = 0;
async function logIn(name, pin) {
  if (Date.now() < waitUntil) throw Error('Too many wrong PINs. Try again in ' + Math.ceil((waitUntil - Date.now()) / 1000) + ' seconds.');
  const user = (await getUsers()).find(u => u.name === name && u.pin);
  if (!user || await pinMark(pin, user.salt) !== user.pin) {
    if (++wrong >= 5) { wrong = 0; waitUntil = Date.now() + 30000; }
    throw Error('Wrong PIN. Please try again.');
  }
  enterAs(user);
}

// Starting the page afresh makes sure that nothing of one user stays on screen for another.
function enterAs(user) {
  const me = JSON.stringify({ name: user.name, file: user.file, pin: !!user.pin });
  if (user.pin) { delete localStorage.me; sessionStorage.me = me; } else { delete sessionStorage.me; localStorage.me = me; }
  remember();
  location.reload();
}
function logOut() { delete sessionStorage.me; delete localStorage.me; delete sessionStorage.free; sessionStorage.bye = 1; remember(); location.reload(); }
