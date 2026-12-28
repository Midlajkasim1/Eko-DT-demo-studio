/* The equipment network, indexed. The data itself lives in data/eko_dc_network.js. */
export const D = { net: null, eq: new Map(), links: [], out: new Map(), in: new Map(), type: {}, design: {}, points: {}, ids: [] };

export function load(net) {
  D.net = net; D.type = net.types; D.design = net.design; D.points = net.points; D.eq.clear(); D.links = [];
  for (const e of net.equip) D.eq.set(e.id, { ...e, refs: e.refs || [] });
  for (const c of net.context) D.eq.set(c.id, { id: c.id, t: c.type, label: c.label, ctx: true, note: c.note, tags: [], refs: [] });
  D.ids = net.equip.map(e => e.id);
  for (const id of D.eq.keys()) { D.out.set(id, []); D.in.set(id, []); }
  net.links.forEach(([a, b, kind, sub, st, ev, x], i) => {
    const l = { i, a, b, kind, sub, st, ev, ...(x || {}) };
    D.links.push(l); if (!D.eq.has(a) || !D.eq.has(b)) return;                  // a link to a unit that does not exist: nobody meets it, faults.js counts it
    D.out.get(a).push(l); D.in.get(b).push(l);
  });
  return D;
}
export const E = id => D.eq.get(id);
export const T = id => E(id).t;
export const nameOf = id => E(id).label || id;
export const isRack = id => { const t = T(id); return t === 'RACKC' || t === 'RACKA'; };
export const byType = t => D.ids.filter(id => T(id) === t);
export const feeders = id => D.in.get(id).filter(l => l.kind === 'power' || l.kind === 'backup');
export const fed = id => D.out.get(id).filter(l => l.kind === 'power' || l.kind === 'backup');
export const batchRacks = b => D.ids.filter(id => E(id).batch === b);
export const pointsFor = id => D.points[E(id).pk || E(id).t] || [];

/* the six system filters of the schematic; a link or a unit can belong to several */
export const LAYER_OF_KIND = { power: 'electrical', backup: 'electrical', glycol: 'cooling', liquid: 'liquid', air: 'cooling', standby: 'operational', monitor: 'monitor' };

/* ---- tracing ---- */
const SUPPLY = { power: 1, backup: 1, glycol: 1, liquid: 1, air: 1 };
/* everything that supplies `id` (dir 'up') or depends on it (dir 'down'), by family: power, cooling or all */
export function trace(id, dir, family = 'all') {
  const seen = new Set(), links = new Set(), todo = [id];
  const okKind = k => SUPPLY[k] && (family === 'all' || (family === 'power') === (k === 'power' || k === 'backup'));
  while (todo.length) {
    const x = todo.pop();
    for (const l of (dir === 'up' ? D.in : D.out).get(x)) {
      if (!okKind(l.kind)) continue;
      if (l.kind === 'glycol' && l.st === 'ref') continue;           // chRef is a reading of one chiller; the loop carries the supply
      const y = dir === 'up' ? l.a : l.b; links.add(l.i);
      if (!seen.has(y) && y !== id) { seen.add(y); todo.push(y); }
    }
  }
  return { nodes: seen, links };
}
/* the power path of a unit up to the utility, as an ordered list per feed */
export function chain(id, first) {
  const path = [id]; let x = id, l = first;
  while (l) { path.push(l.a); x = l.a; l = D.in.get(x).find(m => m.kind === 'power'); }
  return path;
}
/* nearest supplies two units have in common */
export function common(a, b) {
  const A = trace(a, 'up', 'power').nodes, B = trace(b, 'up', 'power').nodes, both = [...A].filter(x => B.has(x));
  const depth = x => trace(x, 'up', 'power').nodes.size;
  const near = both.filter(x => !both.some(y => y !== x && trace(y, 'up', 'power').nodes.has(x)));
  return { all: both.sort((x, y) => depth(y) - depth(x)), near };
}
