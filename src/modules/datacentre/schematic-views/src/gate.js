/* Sign-in screen, the same demo account as the other EKO twins. It keeps casual visitors out of a presentation;
   it is not security: the page and its data are readable in the file. Only a SHA-256 of the account is stored. */
import logoDark from './logo-dark.svg';
import logoLight from './logo-light.svg';
const HASH = '77c90ef189b8a9fa77637238d70dac1e7fcdb07181763afb59234205c6171e15', KEY = 'eko.schematic.session.v1', HOURS = 12;
function sha256(str) {                                                         // plain JavaScript, so it also works on http pages of the local network
  const K = [], H0 = []; let p = 2; const fr = x => (x - Math.floor(x)) * 4294967296 | 0; while (K.length < 64) { let ok = true; for (let i = 2; i * i <= p; i++) if (p % i === 0) { ok = false; break; } if (ok) { if (H0.length < 8) H0.push(fr(Math.sqrt(p))); K.push(fr(Math.cbrt(p))); } p++; }
  const b = new TextEncoder().encode(str), l = b.length, n = ((l + 9 + 63) >> 6) << 6, m = new Uint8Array(n), dv = new DataView(m.buffer), w = new Int32Array(64), r = (x, s) => (x >>> s) | (x << (32 - s)); m.set(b); m[l] = 0x80; dv.setUint32(n - 4, l * 8); let H = H0;
  for (let o = 0; o < n; o += 64) { for (let i = 0; i < 16; i++) w[i] = dv.getInt32(o + i * 4); for (let i = 16; i < 64; i++) { const a = w[i - 15], c = w[i - 2]; w[i] = w[i - 16] + (r(a, 7) ^ r(a, 18) ^ (a >>> 3)) + w[i - 7] + (r(c, 17) ^ r(c, 19) ^ (c >>> 10)) | 0; } let [a, c, d, e, f, g, h, j] = H; for (let i = 0; i < 64; i++) { const t1 = j + (r(f, 6) ^ r(f, 11) ^ r(f, 25)) + ((f & g) ^ (~f & h)) + K[i] + w[i] | 0, t2 = (r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & c) ^ (a & d) ^ (c & d)) | 0; j = h; h = g; g = f; f = e + t1 | 0; e = d; d = c; c = a; a = t1 + t2 | 0; } H = [a, c, d, e, f, g, h, j].map((v, i) => H[i] + v | 0); }
  return H.map(v => (v >>> 0).toString(16).padStart(8, '0')).join('');
}
const store = { get() { try { const s = JSON.parse(localStorage.getItem(KEY) || sessionStorage.getItem(KEY) || 'null'); return !!s && s.h === HASH && (!s.exp || s.exp > Date.now()); } catch { return false; } }, set(keep) { try { (keep ? localStorage : sessionStorage).setItem(KEY, JSON.stringify({ h: HASH, user: 'su', exp: keep ? Date.now() + HOURS * 36e5 : 0 })); } catch { /* private window */ } }, clear() { try { localStorage.removeItem(KEY); sessionStorage.removeItem(KEY); } catch { /* private window */ } } };
export const gate = {
  shown: false, tries: 0,
  start(R, enter) { this.enter = enter; if (window.EKO_DCS_NO_GATE || store.get()) return enter(); this.show(R); },
  out(R) { store.clear(); this.show(R, 'You are signed out.'); },
  show(R, msg = '') {
    const g = R.querySelector('#gate'); this.shown = true; g.hidden = false;
    g.innerHTML = `<form autocomplete="on"><span class="glogo d">${logoDark}</span><span class="glogo l">${logoLight.replace(/ekoLight/g, 'ekoL2')}</span><h1>Data Center</h1><p>Sign in to open the schematic.</p><label>User name<input name="u" autocomplete="username" required spellcheck="false" autocapitalize="none"></label><label>Password<input name="p" type="password" autocomplete="current-password" required></label><label class="keep"><input type="checkbox" name="k"><span class="sw"></span>Keep me signed in for 12 hours</label><button class="pri">Sign in</button><p class="msg" role="alert">${msg}</p></form>`;
    const f = g.querySelector('form'), m = g.querySelector('.msg'); setTimeout(() => f.u.focus(), 60);
    f.onsubmit = e => { e.preventDefault(); if (this.lock > Date.now()) return; if (sha256('eko-twin|' + f.u.value.trim() + '|' + f.p.value) === HASH) { store.set(f.k.checked); this.shown = false; this.tries = 0; g.classList.add('leave'); setTimeout(() => { g.hidden = true; g.classList.remove('leave'); g.innerHTML = ''; }, 420); return this.enter(); } f.p.value = ''; f.p.focus(); f.classList.remove('shake'); void f.offsetWidth; f.classList.add('shake'); if (++this.tries >= 5) { this.lock = Date.now() + 30e3; this.tries = 0; m.textContent = 'Too many attempts. Try again in 30 seconds.'; } else m.textContent = 'The user name or password is not correct.'; };
  }
};
