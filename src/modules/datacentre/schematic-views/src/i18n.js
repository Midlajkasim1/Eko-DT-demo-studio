/* Another language, laid over the finished page.
   The interface is written in English and stays that way: nothing here runs for English. For another language, every text
   that appears on the page is looked up in one file of words (src/lang/ar.js) and replaced where it stands. A phrase that
   the file does not have stays in English, so a missing word can never break the drawing. */
const LRI = '\u2066', RLI = '\u2067', PDI = '\u2069', OTHER = /[\u0600-\u06FF\u200F]/, LATIN = /[A-Za-z]/;
const TOKEN = /[A-Za-z]+(?:[_-][A-Za-z0-9]+)+|\d+(?:[.,]\d+)*/g;                                       // equipment names and numbers
const VALUE = /^[–-]?\d[\d.,:]*(?: ?(?:kWh|kW|MW|kV|VDC|V|A|Hz|°C|%RH|%|min|L\/min|CFM|kPa|Pa|h|U|K))?$/;     // a figure with its unit
const PLAIN = /^(?:[A-Z0-9_]+|×\d+|R\d+|[+–-])$/;                                                        // UPS, UPS_DB, R4: the same in every language
const iso = s => LRI + s + PDI;

export function translator(dict, isName) {
  const rules = dict.rules.map(([r, t]) => [new RegExp(r), t]), seen = new Map();
  const noun = (n, k) => { const f = dict.nouns[k], v = parseInt(n.replace(/,/g, ''), 10), m = v % 100; return v === 1 ? f[0] : v === 2 ? f[1] : iso(n) + ' ' + f[m >= 3 && m <= 10 ? 2 : 3]; };
  const fill = (t, v) => t.replace(/\{(\d)(?::(\w+)|( [^}]+))?\}/g, (_, i, k, p) => k ? noun(v[i - 1], k) : iso(v[i - 1] + (p || '')));
  function find(s) {
    if (s in dict.words) return dict.words[s]; if (VALUE.test(s) || PLAIN.test(s) || isName(s) || !LATIN.test(s)) return iso(s);
    const c = s.match(/^(\d[\d,]*) (.+)$/); if (c && dict.count[c[2]]) return noun(c[1], dict.count[c[2]]);
    const v = [], key = s.replace(TOKEN, m => { if (/^\d/.test(m)) { v.push(m); return '{n}'; } if (isName(m)) { v.push(m); return '{id}'; } return m.replace(/\d+/g, d => { v.push(d); return '{n}'; }); }); if (key in dict.words) return fill(dict.words[key], v); if (key + '.' in dict.words) return fill(dict.words[key + '.'], v).replace(/\.$/, '');
    for (const [r, t] of rules) { const m = s.match(r); if (!m) continue; const p = m.slice(1).map(x => tr(x.trim())); if (p.every(x => x != null)) return t.replace(/\$(\d)/g, (_, i) => p[i - 1]); }
    return null;
  }
  function tr(s) { let r = seen.get(s); if (r === undefined) { if (seen.size > 6000) seen.clear(); seen.set(s, r = find(s)); } return r; }                    // null: not known
  return tr;
}

export class Overlay {
  constructor(root, tr) { this.root = root; this.tr = tr; this.text = new WeakMap(); this.mo = new MutationObserver(l => this.seen(l)); }
  on() { this.walk(this.root); this.mo.observe(this.root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTR }); }
  /* back to English: every changed text gets its own words again */
  off() { this.mo.disconnect(); const w = document.createTreeWalker(this.root, NodeFilter.SHOW_TEXT); while (w.nextNode()) { const o = this.text.get(w.currentNode); if (o && w.currentNode.data === o[1]) w.currentNode.data = o[0]; } this.root.querySelectorAll('[data-en]').forEach(e => { for (const [a, v] of Object.entries(JSON.parse(e.dataset.en))) e.setAttribute(a, v); delete e.dataset.en; }); }
  seen(list) { for (const m of list) { if (m.type === 'characterData') this.node(m.target); else if (m.type === 'attributes') this.attr(m.target); else for (const n of m.addedNodes) n.nodeType === 3 ? this.node(n) : n.nodeType === 1 && this.walk(n); } }
  walk(e) { const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); while (w.nextNode()) this.node(w.currentNode); if (e.matches?.(SEL)) this.attr(e); e.querySelectorAll?.(SEL).forEach(x => this.attr(x)); }
  node(t) {
    const raw = t.data, s = raw.trim(), p = t.parentElement; if (!s || !p || OTHER.test(s) || /[\u2066-\u2069]/.test(s) || /^(CODE|KBD|STYLE|SCRIPT|TEXTAREA)$/.test(p.tagName)) return;
    const r = this.tr(s.replace(/\s+/g, ' ')); if (r == null) return; const svg = p.namespaceURI !== 'http://www.w3.org/1999/xhtml';
    if (!OTHER.test(r)) { if (svg || !/[\d%]/.test(s) || !/[^\w]/.test(s)) return; }                                 // a figure needs help only inside right-to-left text
    const out = raw.replace(s, () => svg && OTHER.test(r) ? RLI + r + PDI : r); this.text.set(t, [raw, out]); t.data = out;
  }
  attr(e) { for (const a of ATTR) { const v = e.getAttribute(a); if (!v || OTHER.test(v)) continue; const r = this.tr(v.trim()); if (r == null || !OTHER.test(r)) continue; e.dataset.en = JSON.stringify({ ...JSON.parse(e.dataset.en || '{}'), [a]: v }); e.setAttribute(a, r.replace(/[\u2066-\u2069]/g, '')); } }
}
const ATTR = ['aria-label', 'title', 'placeholder'], SEL = '[aria-label],[title],[placeholder]';
