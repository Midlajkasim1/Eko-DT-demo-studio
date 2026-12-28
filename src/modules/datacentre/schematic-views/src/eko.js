/* Live values from the EKO server, read only. The page must be served by that server (as an extension), so the
   operator's own sign-in is used and nothing is stored here.
   1. reads every equipment and point once and matches them by name (navName) or by record ID;
   2. opens a watch, so later polls bring only the points that changed;
   3. if a watch is refused, falls back to reading the points again at a slower pace. */
import { D, E, pointsFor } from './data.js';

export function val(v) {                                                       // Haystack JSON version 3 ("n:22.5 °C") and version 4 ({_kind:"number", val})
  if (v == null) return null;
  if (typeof v === 'object') { const k = v._kind; if (k === 'number') return typeof v.val === 'number' ? v.val : parseFloat(v.val); if (k === 'marker') return true; if (k === 'ref') return String(v.val).replace(/^@/, ''); return v.val ?? v.dis ?? null; }
  if (typeof v === 'string') { if (v[1] === ':') { const t = v[0], r = v.slice(2); if (t === 'n') return parseFloat(r); if (t === 'r') return r.split(' ')[0].replace(/^@/, ''); if (t === 's' || t === 'u') return r; if (t === 'm') return true; if (t === '-') return null; } return v; }
  return v;
}
const zstr = s => '"' + String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"', norm = s => String(s || '').trim().toUpperCase();

/* names as they stand in EKO today, and the name they were meant to have */
const ALIAS = { SOUREB_AVAILABLE: 'SOURCEB_AVAILABLE' };

export class Eko {
  constructor(on) { this.on = on; this.cfg = { base: '', proj: '', every: 5 }; this.key = null; this.timer = 0; this.stop = true; }
  url(op) { return `${this.cfg.base}/api/${encodeURIComponent(this.cfg.proj)}/${op}`; }
  async get(filter) {
    const r = await fetch(this.url('read') + '?filter=' + encodeURIComponent(filter), { headers: { Accept: 'application/json' }, credentials: 'include' });
    if (r.status === 401 || r.status === 403 || r.redirected && /login|user/.test(r.url)) throw new Error('EKO asks for a sign-in. Sign in to EKO in this browser, then connect again.');
    if (r.status === 404) throw new Error(`There is no project called "${this.cfg.proj}" at this address.`); if (!r.ok) throw new Error(`EKO answered with status ${r.status}.`);
    const g = await r.json(); if (g.meta?.err) throw new Error(val(g.meta.dis) || 'EKO could not run the query.'); return g;
  }
  async attest() { if (this.key != null) return this.key; const r = await fetch(this.cfg.base + '/finStackAuth', { method: 'POST', credentials: 'include' }); this.key = r.headers.get('fin-stack-auth') || ''; return this.key; }
  async post(op, body) {
    const h = { 'Content-Type': 'text/zinc; charset=utf-8', Accept: 'application/json' }, k = await this.attest().catch(() => ''); if (k) h['skyarc-attest-key'] = k;
    const r = await fetch(this.url(op), { method: 'POST', headers: h, body, credentials: 'include' }); if (!r.ok) { this.key = null; throw new Error(`${op}: status ${r.status}`); } const g = await r.json(); if (g.meta?.err) throw new Error(val(g.meta.dis) || op); return g;
  }
  async connect(cfg) {
    Object.assign(this.cfg, cfg); this.close(); this.stop = false; this.could = false; this.bad = 0; const byName = new Map(D.ids.map(id => [norm(id), id])), byRid = new Map(D.ids.filter(id => E(id).rid).map(id => [E(id).rid.replace(/^@/, ''), id]));
    const eq = (await this.get('equip')).rows || [], at = new Map(); this.V = {};
    for (const r of eq) { const id = val(r.id), n = byName.get(norm(val(r.navName) ?? val(r.dis))) || byRid.get(id); if (n) { at.set(id, n); this.V[n] ||= {}; } }
    if (!at.size) throw new Error('This project has none of the equipment of this data center.');
    const pts = (await this.get('point and equipRef')).rows || []; this.pt = new Map(); let hit = 0; const want = new Set(D.ids.flatMap(id => pointsFor(id).map(p => id + '|' + norm(p.n)))), names = new Map(D.ids.flatMap(id => pointsFor(id).map(p => [id + '|' + norm(p.n), p.n]))), seen = new Set();
    for (const r of pts) { const q = at.get(val(r.equipRef)); if (!q) continue; const nn = norm(val(r.navName) ?? val(r.dis)), k = q + '|' + (ALIAS[nn] || nn), n = names.get(k) || val(r.navName) || val(r.dis); if (want.has(k) && !seen.has(k)) { seen.add(k); hit++; } this.pt.set(val(r.id), [q, n]); this.V[q][n] = this.cur(r); }
    this.report = { equip: new Set(at.values()).size, equipAll: D.ids.length, points: hit, pointsAll: want.size, missingEquip: D.ids.filter(id => !this.V[id]), missingPoints: [...want].filter(k => this.V[k.split('|')[0]] && !seen.has(k)).map(k => names.get(k) + ' on ' + k.split('|')[0]) };
    this.watch = null; try { await this.sub(); } catch (e) { this.why = e.message; } this.on.data(this.V, this.report); this.plan(); return this.report;
  }
  cur(r) { const s = val(r.curStatus); return s && s !== 'ok' && r.curVal == null ? null : val(r.curVal); }
  async sub() {
    const ids = [...this.pt.keys()]; if (!ids.length) throw new Error('no points'); const g = await this.post('watchSub', `ver:"3.0" watchDis:${zstr('EKO Data Center schematic')} lease:2min\nid\n` + ids.map(i => '@' + i).join('\n') + '\n');
    this.watch = val(g.meta?.watchId); if (!this.watch) throw new Error('no watch'); this.could = true; this.take(g.rows);
  }
  take(rows) { let n = 0; for (const r of rows || []) { const p = this.pt.get(val(r.id)); if (p) { this.V[p[0]][p[1]] = this.cur(r); n++; } } return n; }
  plan() { clearTimeout(this.timer); if (!this.stop) this.timer = setTimeout(() => this.poll(), this.cfg.every * 1000 * (this.watch || this.could || this.bad ? 1 : 3)); }
  async poll() {
    try {
      if (this.watch) this.take((await this.post('watchPoll', `ver:"3.0" watchId:${zstr(this.watch)}\nempty\n`)).rows); else if (this.could) await this.sub(); else this.take((await this.get('point and cur')).rows);
      this.bad = 0; this.on.data(this.V, this.report);
    } catch (e) {
      /* a watch can simply run out (a laptop that slept): ask for a new one before calling the connection lost */
      const had = this.watch; this.watch = null; let back = false; if (had) try { await this.sub(); back = true; } catch (x) { this.why = x.message; }
      if (this.stop) return; if (back) { this.bad = 0; this.on.data(this.V, this.report); } else { this.bad = (this.bad || 0) + 1; this.on.lost(e.message); }
    }
    this.plan();
  }
  close() { this.stop = true; clearTimeout(this.timer); if (this.watch) this.post('watchUnsub', `ver:"3.0" watchId:${zstr(this.watch)} close\nid\n`).catch(() => {}); this.watch = null; }
}
