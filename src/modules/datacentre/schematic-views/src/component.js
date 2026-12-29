/* <eko-dc-schematic>: the schematic as one element for the EKO front end. Everything lives in its shadow root, so the
   styles of the page and of the schematic never touch each other. Files are loaded from the folder of this script. */
import frame from './frame.html';
import css from './all.css';
import { createApp } from './app.js';
import { setBase } from './draw.js';

const HERE = new URL('.', document.currentScript?.src || location.href).href, VERSION = '2.0.0'; let data = null;
const network = base => data ||= window.EKO_DCS_NETWORK ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement('script'); s.src = base + 'data/eko_dc_network.js'; s.onload = ok; s.onerror = () => { data = null; s.remove(); no(new Error(`The network file was not found at ${base}data/eko_dc_network.js. Keep the folder eko-dc-schematic complete, or set the attribute base="…/eko-dc-schematic/".`)); }; document.head.append(s); });
/* a font can only be declared by the page itself; fonts="host" leaves that to the page */
function addFonts(base) { if (document.getElementById('eko-dcs-fonts')) return; document.head.append(Object.assign(document.createElement('link'), { id: 'eko-dcs-fonts', rel: 'stylesheet', href: base + 'assets/fonts.css' })); }
let sheet = null; const styles = () => { if (!sheet) { sheet = new CSSStyleSheet(); sheet.replaceSync(css); } return sheet; };       // not a <style> element, so a strict security policy accepts it

class EkoDcSchematic extends HTMLElement {
  static get observedAttributes() { return ['theme', 'lang', 'only', 'drawing', 'detail', 'batch', 'selected']; }
  static get version() { return VERSION; }
  constructor() { super(); this.wait = []; this.ready = new Promise(ok => { this.ok = ok; }); }
  connectedCallback() {
    if (this.api) return this.api.pause(false); if (this.shadowRoot) return;                                  // moved or shown again: everything stays as it was
    const b = this.getAttribute('base'), base = b ? new URL(b.replace(/\/?$/, '/'), document.baseURI).href : HERE, r = this.attachShadow({ mode: 'open' }); r.adoptedStyleSheets = [styles()]; r.innerHTML = `<div class="eko-dc" lang="en">${frame}</div>`; if (this.getAttribute('fonts') !== 'host') addFonts(base); setBase(base);
    network(base).then(() => {
      if (this.off) return; const g = n => this.getAttribute(n) || undefined;
      this.api = createApp(r.querySelector('.eko-dc'), { network: window.EKO_DCS_NETWORK, base, routing: false, gate: false, panel: g('panel') !== 'none', values: g('values') || 'design', theme: this.themeNow(), lang: this.langNow(), only: g('only'), drawing: g('drawing'), detail: g('detail'), project: g('project'), server: g('server'), on: (n, d) => this.live && this.tell(n, d) });
      if (g('batch')) this.api.goBatch(+g('batch')); if (g('selected')) this.api.select(g('selected')); if (!this.isConnected) this.api.pause(true);
      this.mo = new MutationObserver(l => l.forEach(m => m.attributeName === 'lang' ? this.api?.lang(this.langNow()) : this.api?.theme(this.themeNow()))); this.mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'lang'] });
      this.wait.splice(0).forEach(f => f()); this.live = true; this.ok(this); this.tell('ready', { version: VERSION, equipment: this.api.D.ids.length });
    }).catch(e => { r.querySelector('.eko-dc').innerHTML = '<p class="fail" role="alert"></p>'; r.querySelector('.fail').textContent = e.message; this.tell('error', { message: e.message }); });
  }
  disconnectedCallback() { this.api?.pause(true); }
  tell(name, detail) { this.dispatchEvent(new CustomEvent('schematic-' + name, { detail, bubbles: true, composed: true })); }
  /* theme="auto", or no theme at all, follows <html data-theme="dark|light"> of the page, live */
  themeNow() { const t = this.getAttribute('theme'); return t === 'dark' || t === 'light' ? t : document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark'; }
  /* lang="ar" or lang="en"; without it the language of the page counts: <html lang="…">. Arabic or English */
  langNow() { return /^ar/i.test(this.getAttribute('lang') || document.documentElement.lang) ? 'ar' : 'en'; }
  attributeChangedCallback(n, a, b) { if (!this.api || a === b) return; if (n === 'theme') this.api.theme(this.themeNow()); else if (n === 'lang') this.api.lang(this.langNow()); else if (n === 'selected') this.api.select(b); else if (n === 'batch') b ? this.api.goBatch(+b) : this.api.view({}); else this.api.view({ [n]: b }); }
  when(f) { this.api ? f() : this.wait.push(f); }

  /* ---- what the page around it can call; calls made before it is ready wait for their turn ---- */
  /* values: { "UPS_A_01": { "OutputPower": 750, "UPSMode": "Normal" }, … }, by equipment name or record ID; only what changed is enough */
  setValues(o, at) { this.when(() => this.api.setValues(o, at)); }
  /* false when the page has lost its data: the flows stop and the drawing says how old its values are */
  setConnection(ok, at) { this.when(() => this.api.connection(ok, at)); }
  /* back to the design figures, after setValues() */
  design() { this.when(() => this.api.design()); }
  /* equipment name or record ID; nothing clears the selection */
  select(id) { this.when(() => this.api.select(id)); }
  /* { drawing: 'equipment' | 'single-line' | '3d', detail: 'every-unit' | 'simple', batch: 1 to 8 | null } */
  view(o) { this.when(() => this.api.view(o)); }
  /* every point the drawing can read: [{ equipment, recordId, point, kind, unit }]; wait for "ready" first */
  points() { const D = this.api?.D; return D ? D.ids.flatMap(id => (D.points[D.eq.get(id).pk || D.eq.get(id).t] || []).map(p => ({ equipment: id, recordId: D.eq.get(id).rid || null, point: p.n, kind: { N: 'Number', B: 'Bool', E: 'Str' }[p.k], unit: p.u || null }))) : []; }
  /* the design figure of every point, in the form setValues() takes; for test pages */
  designValues() { return this.api ? JSON.parse(JSON.stringify(this.api.designValues())) : {}; }
  destroy() { this.off = true; this.mo?.disconnect(); this.api?.destroy(); this.api = null; this.remove(); }
}
if (!customElements.get('eko-dc-schematic')) customElements.define('eko-dc-schematic', EkoDcSchematic);
