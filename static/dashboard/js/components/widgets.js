/* ============================================================================
   EKO component library — pure render functions, structure and geometry
   carried from the approved reference (see /docs/parity-diff.md). No
   component holds state; no visible string or number lives here: strings
   come from /js/i18n, numbers from /js/data, composition from /js/layouts.
   Interactivity is declared with data-act attributes; app.js delegates.
   ============================================================================ */
window.EKO_C = (function(){
  'use strict';

  const esc = s => String(s ?? '').replace(/[&<>"']/g,
    c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  /* Drop extra digits; 73.958 → 73.9. Counts pass d=0. */
  function truncDec(n, d){
    const x = Number(n);
    if(!isFinite(x)) return NaN;
    if(d <= 0) return Math.trunc(x + (x < 0 ? -1e-9 : 1e-9));
    const f = Math.pow(10, d);
    return Math.trunc(x * f + (x < 0 ? -1e-9 : 1e-9)) / f;
  }
  const fmt = (n, d=1) => {
    if(n == null || n === '') return '--';
    const t = truncDec(n, d);
    if(!isFinite(t)) return '--';
    return t.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  };
  function chartScale(min, max, height = 100) {
    const low = Math.min(0, min);
    const high = Math.max(0, max) || (low === 0 ? 1 : 0);
    const span = high - low;
    const y = value => (high - value) / span * height;
    const ticks = count => Array.from({ length: count }, (_, i) => {
      const value = high - i / (count - 1) * span;
      return Math.abs(value) >= 10 ? Math.round(value) : Math.round(value * 10) / 10;
    });
    return { y, zero: y(0), ticks };
  }

  /* ------------------------------- icon set ------------------------------- */
  const IC = {
    home:'<path d="m12 14 4-4"/><path d="M3.34 19a10 10 0 1 1 17.32 0"/>',
    grid:'<rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/><path d="M15 2v2"/><path d="M15 20v2"/><path d="M2 15h2"/><path d="M2 9h2"/><path d="M20 15h2"/><path d="M20 9h2"/><path d="M9 2v2"/><path d="M9 20v2"/>',
    bolt:'<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
    drop:'<path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/>',
    meter:'<path d="M12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z"/><path d="m13.4 10.6 4.6-4.6"/><path d="M3.3 17A9 9 0 1 1 20.7 17"/>',
    droplet:'<path d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z"/>',
    flame:'<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
    flame:'<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
    gauge:'<path d="M12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z"/><path d="m13.4 10.6 4.6-4.6"/><path d="M3.3 17A9 9 0 1 1 20.7 17"/>',
    wind:'<path d="M17.7 7.7a2.5 2.5 0 1 1 1.8 4.3H2"/><path d="M9.6 4.6A2 2 0 1 1 11 8H2"/><path d="M12.6 19.4A2 2 0 1 0 14 16H2"/>',
    box:'<path d="M21 8 12 3 3 8v8l9 5 9-5V8Z"/><path d="M3 8l9 5 9-5"/><path d="M12 13v8"/>',
    layout:'<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18"/><path d="M9 21V9"/>',
    columns:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/><path d="M15 4v16"/>',
    bookmark:'<path d="M6 3h12v18l-6-4-6 4Z"/>',
    nohist:'<path d="M5 12h3"/><path d="M10.5 12h3"/><path d="M16 12h3"/>',
    monitor:'<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8"/><path d="M12 16v4"/>',
    settings:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    wrench:'<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
    shield:'<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/>',
    leaf:'<path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6"/>',
    search:'<circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>',
    bell:'<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
    doc:'<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v5h5"/><path d="M16 13H8M16 17H8"/>',
    chevD:'<path d="m6 9 6 6 6-6"/>',
    play:'<path d="M7 4.5v15l12-7.5z" fill="currentColor" stroke="none"/>', pause:'<rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none"/><rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none"/>',
    chevU:'<path d="m18 15-6-6-6 6"/>',
    chevR:'<path d="m9 6 6 6-6 6"/>',
    chevL:'<path d="m15 18-6-6 6-6"/>',
    chevL2:'<path d="m11 17-5-5 5-5"/><path d="m18 17-5-5 5-5"/>',
    chevR2:'<path d="m13 17 5-5-5-5"/><path d="m6 17 5-5-5-5"/>',
    check:'<path d="m4 12.5 5 5L20 6.5"/>',
    clock:'<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon:'<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
    logout:'<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
    lock:'<rect x="4" y="11" width="16" height="9" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    x:'<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    thumbUp:'<path d="M7 11v9H4a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1h3Z"/><path d="M7 11l4-7a2 2 0 0 1 2 2v4h5a2 2 0 0 1 2 2.3l-1.2 6A2 2 0 0 1 16.8 20H7"/>',
    thumbDown:'<path d="M17 13V4h3a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1h-3Z"/><path d="M17 13l-4 7a2 2 0 0 1-2-2v-4H6a2 2 0 0 1-2-2.3l1.2-6A2 2 0 0 1 7.2 4H17"/>',
    eye:'<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
    info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 8h.01"/>',
    toolbar:'<rect x="3" y="8" width="18" height="8" rx="3"/><path d="M8 12h.01"/><path d="M12 12h.01"/><path d="M16 12h.01"/>',
    warn:'<path d="M12 3 2.5 20h19L12 3Z"/><path d="M12 10v4"/><path d="M12 17.5h.01"/>',
    eyeOff:'<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/><path d="m3 3 18 18"/>',
    cursor:'<path d="m4 4 7 16 2-7 7-2L4 4Z"/>',
    tree:'<path d="M21 12h-8"/><path d="M21 6H8"/><path d="M21 18h-8"/><path d="M3 6v4c0 1.1.9 2 2 2h3"/><path d="M3 10v6c0 1.1.9 2 2 2h3"/>',
    ruler:'<path d="m3 17 14-14 4 4L7 21l-4-4Z"/><path d="m8 12 1.5 1.5"/><path d="m11 9 1.5 1.5"/><path d="m14 6 1.5 1.5"/>',
    slice:'<path d="M3 12h18"/><path d="M5 12V5h14v7"/><path d="M8 19h8"/>',
    levels:'<rect x="5" y="3" width="14" height="18" rx="1.5"/><path d="M5 8.5h14M5 13h14M5 17.5h14"/>',
    layers:'<path d="m12 2 9 4.9-9 4.9-9-4.9Z"/><path d="m3 11.9 9 4.9 9-4.9"/><path d="m3 16.9 9 4.9 9-4.9"/>',
    map:'<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 12h6v8"/><path d="M14 4v6h6"/>',
    palette:'<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18Z" fill="currentColor" stroke="none"/>',
    reset:'<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/>',
    tools:'<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
    maximize:'<path d="M4 9V5a1 1 0 0 1 1-1h4"/><path d="M15 4h4a1 1 0 0 1 1 1v4"/><path d="M20 15v4a1 1 0 0 1-1 1h-4"/><path d="M9 20H5a1 1 0 0 1-1-1v-4"/>',
    pencil:'<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    copy:'<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>',
    dots:'<circle cx="12" cy="5" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="12" cy="19" r="1"/>',
    filter:'<path d="M3 5h18l-7 8v6l-4 2v-8L3 5Z"/>',
    plus:'<path d="M12 5v14"/><path d="M5 12h14"/>',
    trash:'<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/>',
    spark:'<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z"/><path d="M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16Z"/>',
    undo:'<path d="M3 7v6h6"/><path d="M3.5 13a9 9 0 1 0 2.6-7.4L3 7"/>',
    download:'<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M4 21h16"/>',
    external:'<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
    help:'<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>' 
  };
  /* pathLength="60" normalises every primitive to the same nominal length,
     so the nav draw-on (stroke-dasharray:60) is one clean stroke per shape
     at a uniform speed — without it, short paths snap in and long paths
     render as marching dashes. */
  const PLEN = g => g.replace(/<(path|rect|circle|line|polyline|polygon|ellipse)\b/g, '<$1 pathLength="60"');
  const icon = (k, s=16, sw=1.75, meta='') =>
    `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${meta}>${PLEN(IC[k]||'')}</svg>`;
  /* E15: a directional icon by meaning; base.css mirrors data-dir start / end under RTL */
  const MEAN = { end:['chevR','end'], start:['chevL','start'], end2:['chevR2','end'], start2:['chevL2','start'],
                 down:['chevD','down'], up:['chevU','up'], timePrev:['chevL','fixed'], timeNext:['chevR','fixed'],
                 exit:['logout','end'], undo:['undo','start'], external:['external','end'], rotate:['reset','fixed'] };
  const dicon = (meaning, s=16, sw=1.75) => { const m = MEAN[meaning] || MEAN.end;
    return icon(m[0], s, sw, ` data-glyph="${m[0]}" data-dir="${m[1]}" data-mean="${meaning}"`); };

  /* -------------------------- severity glyphs ------------------------------
     Colour AND shape AND text together (spec law, values from the reference):
     critical = filled red circle, high = filled amber triangle, medium =
     filled yellow square. Acknowledged = same shape hollow with a horizontal
     bar. Panel size 13px with the reference's dark exclamation; markers are
     16px plain shapes with the 1px dark outline (spec: no glyph inside). */
  const SEV = {
    critical:{ c:'var(--sevCrit)', shape:'circ' },
    high:    { c:'var(--sevHigh)', shape:'tri' },
    medium:  { c:'var(--sevMed)',  shape:'sq' }
  };
  /* On the model these stay the bright hues. Light theme darkens --sevHigh and --sevMed for text chips. */
  const MARK = { critical:'var(--sevCrit)', high:'#F08A3C', medium:'#C4B03A' };
  /* The new alert standard's icons (Ref 1.0 WP-BASE-01A, tokens in css/base.css): a solid circle, triangle or rounded square with a white
     exclamation mark in the standard hues (High #F97316, Medium #F5B800); acknowledged keeps the shape in outline. Inline SVG, so
     it prints and needs no stylesheet. Every project, in the alarm lists and on the building markers (client, 3 Dec: it is Core, not
     behind the new UI switch). No number on it: a marker that stands for several alarms is the same icon. */
  const NEW_SEV = {
    critical: { c: '#EF3348', shape: '<circle cx="9" cy="9" r="8"', mark: '<rect x="8.1" y="4.3" width="1.8" height="6" rx=".9" fill="#fff"/><circle cx="9" cy="13" r="1.1" fill="#fff"/>' },
    high: { c: '#F97316', shape: '<path d="M9 1.8 16.8 15.8H1.2z" stroke-linejoin="round"', mark: '<rect x="8.1" y="6.6" width="1.8" height="4.6" rx=".9" fill="#fff"/><circle cx="9" cy="13.3" r="1" fill="#fff"/>' },
    medium: { c: '#F5B800', shape: '<rect x="1.5" y="1.5" width="15" height="15" rx="4"', mark: '<rect x="8.1" y="4.6" width="1.8" height="5.6" rx=".9" fill="#fff"/><circle cx="9" cy="12.9" r="1" fill="#fff"/>' }
  };
  function newSevGlyph(sev, acked, px){
    const g = NEW_SEV[sev] || NEW_SEV.medium;
    const body = acked ? `${g.shape} fill="none" stroke="${g.c}" stroke-width="1.8"/>` : `${g.shape} fill="${g.c}" stroke="${g.c}" stroke-width="${sev === 'high' ? 1.4 : 0}"/>${g.mark}`;
    return `<span class="ekGl" data-sev="${sev in NEW_SEV ? sev : 'medium'}" data-ack="${acked ? 1 : 0}" style="--gl:${px}px"><svg width="${px}" height="${px}" viewBox="0 0 18 18" aria-hidden="true">${body}</svg></span>`;
  }
  function sevGlyph(sev, acked, px=13, marker=false, count){
    if(px > 0) return newSevGlyph(sev, acked, px);   /* px 0 is the wall, sized by its own CSS */
    const s = SEV[sev] || SEV.medium, c = marker ? (MARK[sev] || MARK.medium) : s.c;
    const n = (count != null && count > 1) ? Number(count) : 0;
    const fill = acked ? 'none' : c;
    const stroke = marker ? 'rgba(0,0,0,0.5)' : c;
    const sw = marker ? 1 : 2.5;
    let shp, barY, numY;
    if(s.shape==='circ'){ shp = `<circle cx="12" cy="12" r="10" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`; barY = 12; numY = 16; }
    else if(s.shape==='tri'){ shp = `<polygon points="12,3 22.5,21 1.5,21" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"/>`; barY = 15.5; numY = 17.4; }
    else { shp = `<rect x="3.5" y="3.5" width="17" height="17" rx="2" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`; barY = 12; numY = 16; }
    const mark = (!marker && !acked && !n)
      ? (s.shape==='tri'
        ? `<path d="M12 10v4.4" stroke="#0B1020" stroke-width="2.8" stroke-linecap="round"/><path d="M12 18h.01" stroke="#0B1020" stroke-width="3" stroke-linecap="round"/>`
        : `<path d="M12 6.6v6.2" stroke="#0B1020" stroke-width="3" stroke-linecap="round"/><path d="M12 17.2h.01" stroke="#0B1020" stroke-width="3.2" stroke-linecap="round"/>`)
      : '';
    const bar = acked ? `<path d="M5.5 ${barY}h13" stroke="${c}" stroke-width="2.5" stroke-linecap="round"/>` : '';
    const num = n ? `<text x="12" y="${numY}" text-anchor="middle" font-size="${n>9?8:11}" font-weight="700" fill="#0B1020" font-family="JetBrains Mono,ui-monospace,monospace">${n}</text>` : '';
    return `<svg width="${px}" height="${px}" viewBox="0 0 24 24" aria-hidden="true">${shp}${mark}${bar}${num}</svg>`;
  }
  const sevAction = (E, sev) =>
    E.t(sev === 'critical' ? 'sevActNow' : sev === 'high' ? 'sevToday' : 'sevThisWeek');
  /* D78: every glyph and action word explains itself on hover */
  const sevName = (E, sev) => E.t(sev === 'critical' ? 'acCrit' : sev === 'high' ? 'acHigh' : 'acMed');
  const sevTipFor = (E, a) => a.ack ? E.t('sevTipAck', { s: sevName(E, a.sev) }) : sevName(E, a.sev) + ' · ' + sevAction(E, a.sev);
  const actTip = (E, sev) => E.t(sev === 'critical' ? 'actNowTip' : sev === 'high' ? 'todayTip' : 'weekTip');

  /* D119: the D105 "Show raw points" toggle is gone from the charts and the meter table (the client found it confusing); the asset panel's "Full analytics" table stays. */
  /* Smooth sparkline path (reference-style bezier through relative points). */
  /* D132: the sparkle — one glyph, one accent, one tooltip, every card and panel that can be asked about */
  const aiBtn = (E, label, cap, size, cls) => `<button class="${cls || 'wcb'} aibtn tipU" data-act="aiOpen" data-ai-label="${esc(label || '')}" data-ai-cap="${esc(cap || '')}" data-tip="${esc(E.t('ai.about'))}" aria-label="${esc(E.t('ai.about'))}">${icon('spark', size || 14)}</button>`;
  /* D132b: THE control cluster every card, tile and summary block carries, fixed at its top-right corner
     (CSS .wchrome): sparkle · expand · One glyph per action everywhere. */
  const ctl = (E, label, cap, o) => { o = o || {};   /* D132e: no drag grip — the layout is not editable at this phase */
    return `<span class="wchrome hst">${aiBtn(E, label, cap, 14, 'wcb').replace('data-act="aiOpen"', `data-act="aiOpen"${o.topic ? ` data-ai-topic="${esc(o.topic)}"` : ''}`)}<button class="wcb tipU" data-act="wmax" data-tip="${esc(E.t('mpExpand'))}" aria-label="${esc(E.t('mpExpand'))}">${icon('maximize', 14)}</button></span>`; };
  function sparkPath(vals, w=100, h=22){
    const mn = Math.min(...vals), mx = Math.max(...vals), span = (mx-mn)||1;
    const pts = vals.map((v,i) => [i/(vals.length-1)*w, 3 + (v-mn)/span*(h-6)]);
    let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
    for(let i=1;i<pts.length;i++){
      const [x0,y0]=pts[i-1],[x1,y1]=pts[i];
      d += ` C${(x0+(x1-x0)/2).toFixed(1)},${y0.toFixed(1)} ${(x0+(x1-x0)/2).toFixed(1)},${y1.toFixed(1)} ${x1.toFixed(1)},${y1.toFixed(1)}`;
    }
    return d;
  }
  /* Two series on one scale, zero at the baseline. Null hours break the line.
     A larger value sits higher. Returns one path string per continuous run. */
  function sparkPathRange(vals, mn, mx, w=100, h=22){
    const span = (mx - mn) || 1, n = Math.max(vals.length - 1, 1), segs = [];
    let cur = [];
    const flush = () => { if(cur.length >= 2) segs.push(cur); cur = []; };
    vals.forEach((v, i) => {
      if(v == null || !isFinite(+v)){ flush(); return; }
      cur.push([i / n * w, 3 + (mx - (+v)) / span * (h - 6)]);
    });
    flush();
    return segs.map(pts => {
      let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
      for(let i=1;i<pts.length;i++){
        const [x0,y0]=pts[i-1],[x1,y1]=pts[i];
        d += ` C${(x0+(x1-x0)/2).toFixed(1)},${y0.toFixed(1)} ${(x0+(x1-x0)/2).toFixed(1)},${y1.toFixed(1)} ${x1.toFixed(1)},${y1.toFixed(1)}`;
      }
      return d;
    }).join(' ');
  }

  /* ------------------------------ alarm ribbon -----------------------------
     Spec addition (D2): THE one place counts are stated, on every page,
     never filtered, never green. */
  const alarmReturned = a => !!a.normal || a.state === 'returned';
  const alarmShelved = a => !!a.shelved || a.state === 'shelved';
  function alarmTotals(alarms){
    const active = [], bySeverity = { critical:0, high:0, medium:0 };
    let acknowledged = 0;
    for(const alarm of alarms){
      if(alarmReturned(alarm) || alarmShelved(alarm)) continue;
      active.push(alarm);
      if(alarm.sev in bySeverity) bySeverity[alarm.sev]++;
      if(alarm.ack) acknowledged++;
    }
    return { active, bySeverity, acknowledged };
  }

  function ribbon(E, list, opts){
    /* D103: the same ribbon, estate-scoped when given a list — never filtered, never hidden */
    opts = opts || {};
    const alarms = list || E.data.alarms, rid = opts.id || 'alarmribbon', act = opts.act || 'dlg', actV = opts.actV || 'alerts', tip = opts.tip || E.t('ribTip');
    if (!list && E.medicalLiveUi && !E.data.alarmFeedAt) {
      return `<div id="${rid}" class="tipU" role="status"><span class="ribseg ribstale">${esc(E.t('alarmFeedUnavailable'))}</span></div>`;
    }
    const { active, bySeverity } = alarmTotals(alarms);
    const priorityKeys = { critical:'ribCritical', high:'ribHigh', medium:'ribMedium' };
    const segments = Object.entries(bySeverity).filter(([, count]) => count > 0);
    const priorityText = (sev, count) => E.t('ribPriorityCount', { n: count, severity: E.t(priorityKeys[sev]) });
    const unackedCrit = active.some(a => a.sev === 'critical' && !a.ack);
    const seg = (sev, count) => `<span class="ribseg" data-sev="${sev}" data-tip="${esc(priorityText(sev, count))}">
        <span class="${sev==='critical'&&unackedCrit?'ribflash':''}">${sevGlyph(sev,false,18)}</span>
        <span>${count}</span><span class="ribu ribw">${esc(E.t(priorityKeys[sev]))}</span></span>`;
    /* Phone chip (D55): ONE chip — the worst UNACKNOWLEDGED severity plus the
       total unacknowledged count, derived from the same canonical list; the
       full per-severity breakdown returns at 768 and above (CSS switches
       between .ribseg and .ribone). Still never filtered, never hidden. */
    const unack = active.filter(a => !a.ack);
    const worst = ['critical','high','medium'].find(s => unack.some(a => a.sev === s));
    const one = worst
      ? `<span class="ribseg ribone"><span class="${worst==='critical'?'ribflash':''}">${sevGlyph(worst,false,12)}</span>
          <span>${unack.filter(a=>a.sev===worst).length}</span><span class="ribu">${esc(E.t('rib'+worst[0].toUpperCase()+worst.slice(1)))}</span>
          <span class="ribu">·</span><span>${unack.length}</span><span class="ribu">${esc(E.t('ribUnack'))}</span></span>`
      : `<span class="ribseg ribone">${icon('check',12)} <span class="ribu">${esc(E.t('ribAllAck'))}</span></span>`;
    const whyStale = opts.note || (E.state.degraded ? E.t('pwaDegraded',{t:E.state.degradedSince||'', src:E.state.degradedSrc||''})
                   : E.t('pwaOffline',{t:E.state.offlineSince||''}));
    const staleOn = opts.note ? true : (!list && E.state.stale);
    const stale = staleOn ? `<span class="ribseg ribstale" data-tip="${esc(whyStale)}">${icon(opts.note ? 'clock' : (E.state.degraded?'tools':'clock'),18,2)}<span class="ribu">${esc(opts.note ? E.t('pfUnknownWord') : E.t('pwaStale'))}</span></span>` : '';
    const zero = `<span class="ribseg ribzero">${icon('check',18)} ${esc(E.t('ribAllNormal'))} · <span>0</span></span>`;
    const label = [E.t('alarms') + ': ' + active.length, ...segments.map(([sev, count]) => priorityText(sev, count)), staleOn ? whyStale : '']
      .filter(Boolean).join(' · ');
    return `<button id="${rid}" class="tipU" data-act="${act}" data-v="${actV}" aria-haspopup="${act === 'dlg' ? 'dialog' : 'false'}"${act === 'dlg' ? ` aria-expanded="${E.state.dlg === actV}"` : ''} data-stale="${staleOn?1:0}"${active.length ? '' : ' data-tone="ok"'} data-tip="${esc(staleOn ? whyStale : tip)}" aria-label="${esc(label)}">${stale}
      ${active.length ? segments.map(([sev, count]) => seg(sev, count)).join('') + one : zero}
    </button>`;
  }

  /* --------------------- summary panel (#ovp overlay) ----------------------
     Reference anatomy: absolute overlay on the viewer; ovglass blur mask,
     ovtint gradient, ovvs shade, title row, KPI rows. */
  function summaryShell(E, title, inner, fit, attrs){   /* fit: the Energy summary, as tall as its cards (components.css, #ovp[data-fit]) */
    const mn = E.state.ovpMin;
    return `<div id="ovp" data-min="${mn?1:0}"${fit ? ' data-fit="1"' : ''}${attrs || ''}>
      <div class="ovglass" aria-hidden="true"></div>
      <div class="ovtint" aria-hidden="true"></div>
      <div class="ovvs" aria-hidden="true"></div>
      <div class="ovrz" role="separator" aria-orientation="vertical" aria-label="${esc(E.t('mpExpand'))}"><span></span></div>
      <div class="ovc">
        <div class="ovhead">
          <span class="ovtitle">${esc(title)}</span>
          <button class="ovcollapse tipU" data-act="ovpMin" data-tip="${esc(E.t(mn?'mpExpand':'mpCollapse'))}" aria-label="${esc(E.t(mn?'mpExpand':'mpCollapse'))}">
            ${icon(mn?'chevR2':'chevL2',16)}<span>${esc(E.t(mn?'mpExpand':'mpCollapse'))}</span></button>
        </div>
        <div class="ovpad">${window.EKO_PERSONA ? window.EKO_PERSONA.line(E) : ''}${inner}</div>
      </div></div>`;
  }

  /* The model tree takes the summary panel's place while it is open. Only the body differs: React owns
     it (DashboardModelTree.tsx) and app.js moves its host into this slot after every render, so the
     tree keeps its state however often the dashboard rebuilds its markup. */
  function treeShell(E){
    return summaryShell(E, E.t('treeTitle'), '<div id="eko-tree-slot"></div>', false, ' data-tree="1"');
  }

  /* Overview executive summary: KPI rows with domain hue wash + sparkline. */
  /* D135: a summary row's value is read from metrics.* (one data layer); unmeasured = the dash */
  const sumVal = (E, r) => { const m = (E.data.metrics || {})[r.metric]; return m == null ? '--' : fmt(m, r.d == null ? 1 : r.d); };
  /* Live + Demo: a figure card says when its figures are demo (data-map.js liveCards; tag styled in components.css) */
  const SOURCED = /^(overview\.(energy|facility|water|gas|iaq|comfort)|energy\.(performance|overnight|enDev|loadFactor|hvacShare)|waste\.(chiller|filter|pf|overnight|epr|imbalance|staging|fight|totalEnergy|totalCost)|pw(CurrentCons|Mtd|PrevMonth|Carbon|Peak)|wt(Today|Avg|Tank|Autonomy|Cap|Vol|RefillFrequency|LeakStatus|LeakEvents)|kGasToday|gas(Avg7|Mtd))$/;
  const sourceTag = id => {
    const E = window.EKO;
    if (window.INJECTED_PROJECT_CONFIG?.dashboard?.mode !== 'hybrid' || !E || !SOURCED.test(id)) return '';
    const source = E.data.liveCards?.[id];
    if (source === 'live') return '';
    return ` data-srctag="${esc(E.t(source === 'mixed' ? 'srcPartDemo' : 'srcDemo'))}"`;
  };
  const kpiAttrs = id => id ? ` data-dashboard-kpi="${esc(id)}"${
    window.INJECTED_PROJECT_CONFIG?.dashboard?.hiddenKpis?.includes(id) ? ' hidden' : ''}${sourceTag(id)}` : '';

  function customizeKpis(html){
    const { kpiNames, kpiOrder } = window.INJECTED_PROJECT_CONFIG?.dashboard || {};
    if(!html.includes('data-dashboard-kpi=') || (!Object.keys(kpiNames || {}).length && !kpiOrder?.length))
      return html;
    const template = document.createElement('template');
    template.innerHTML = html;
    const positions = new Map(kpiOrder?.map((id, index) => [id, index]));
    const groups = new Map();
    for(const card of template.content.querySelectorAll('[data-dashboard-kpi]')){
      const id = card.dataset.dashboardKpi;
      const name = kpiNames?.[id];
      if(name){
        const label = card.querySelector('[data-dashboard-kpi-label], .ovklbl, .optname, .optlbl, .ewrchip, .x14tl, .esgkn');
        if(label){
          const suffix = label.dataset.dashboardKpiLabelSuffix;
          label.textContent = suffix ? name + ' · ' + suffix : name;
        }
      }
      // A group occupies the existing sibling slots. Untagged tools and charts keep their positions.
      if(!positions.size) continue;
      const parent = card.parentNode;
      if(!groups.has(parent)) groups.set(parent, []);
      groups.get(parent).push(card);
    }
    for(const cards of groups.values()){
      const rank = card => positions.get(card.dataset.dashboardKpi) ?? Infinity;
      const sorted = [...cards].sort((a,b) => rank(a) - rank(b));
      if(sorted.every((card, index) => card === cards[index])) continue;
      const slots = cards.map(card => {
        const slot = document.createComment('');
        card.replaceWith(slot);
        return slot;
      });
      sorted.forEach((card, index) => slots[index].replaceWith(card));
    }
    return template.innerHTML;
  }

  /* Dashboard Setup > Extra readings: the project's own Data Mapping keys, as a card on the page each was given. FIN readings only,
     so none in Demo; a key FIN has no value for reads "--". */
  function extraReadings(E, html){
    const setup = window.INJECTED_PROJECT_CONFIG?.dashboard;
    if(!setup?.extras?.length || setup.mode === 'demo') return html;
    const page = E.state.sub ? E.state.module + '.' + E.state.sub : E.state.module;
    const mine = setup.extras.filter(x => x.page === page);
    if(!mine.length) return html;
    const power = window.DashboardData?.power || {};
    const value = key => { const v = power[key];
      if(v == null || v === '') return '--';
      const n = typeof v === 'number' ? v : typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v.trim()) ? +v : null;
      return n == null ? esc(String(v)) : esc(n.toLocaleString('en-US', { maximumFractionDigits: 2 })) + (power.units?.[key] ? ` <small>${esc(power.units[key])}</small>` : ''); };
    const template = document.createElement('template');
    template.innerHTML = html;
    const root = template.content, at = root.querySelector('.pwarea') || root.querySelector('#ovp:not([data-tree]) .ovpad') || root.querySelector('#ovp .ovpad') || root.firstElementChild;
    if(!at) return html;
    at.insertAdjacentHTML('beforeend', `<section class="ekExtra" aria-label="${esc(E.t('extraReadings'))}"><h3>${esc(E.t('extraReadings'))}</h3><div class="ekExtraGrid">${mine.map(x =>
      `<div class="ekExtraCard" data-extra="${esc(x.key)}"><span>${esc(x.name)}</span><b dir="ltr">${value(x.key)}</b></div>`).join('')}</div></section>`);
    return template.innerHTML;
  }

  function execSummary(E){
    const enabled = window.INJECTED_PROJECT_CONFIG?.dashboard?.enabledKpis || [];
    const visible = E.data.summary.filter(r => !r.optIn || enabled.includes('overview.' + r.key));
    const rows = visible.map(r => {
      const deltaText = E.lang === 'ar' ? r.deltaAr : r.deltaEn;
      const capText   = E.lang === 'ar' ? r.capAr   : r.capEn;
      const hasSpark  = Array.isArray(r.spark) && r.spark.length >= 2 && r.spark.every(v => v != null && isFinite(+v));
      const cmp = Array.isArray(r.sparkCompare) ? r.sparkCompare : null;
      const finite = arr => (arr || []).filter(v => v != null && isFinite(+v));
      const bothN = finite(r.spark).length + (cmp ? finite(cmp).length : 0);
      let spark;
      if(cmp && r.spark.length >= 2 && bothN >= 2){
        const both = finite(r.spark).concat(finite(cmp)).map(Number);
        const mx = Math.max(0, ...both), mn = Math.min(0, ...both);
        const todayD = sparkPathRange(r.spark, mn, mx);
        const yestD = sparkPathRange(cmp, mn, mx);
        spark = `<div class="ovkspark"><svg viewBox="0 0 100 22" width="100" height="22" role="img" aria-label="${esc(E.t('kEnergyToday'))}">
             ${yestD ? `<path d="${yestD}" fill="none" stroke="${r.dom}" stroke-width="1.25" stroke-dasharray="2.5 1.5" opacity="0.45"/>` : ''}
             ${todayD ? `<path d="${todayD}" fill="none" stroke="${r.dom}" stroke-width="1.5"/>` : ''}</svg>
           ${deltaText ? `<span class="ovkdelta">${esc(deltaText)}</span>` : ''}</div>`;
      } else spark = hasSpark
        ? `<div class="ovkspark"><svg viewBox="0 0 100 22" width="100" height="22" aria-hidden="true">
             <path d="${sparkPath(r.spark)}" fill="none" stroke="${r.dom}" stroke-width="1.5"/></svg>
           ${deltaText ? `<span class="ovkdelta">${esc(deltaText)}</span>` : ''}</div>`
        : (capText
            ? `<div class="ovkcap" data-tone="${r.capTone||'t3'}">${esc(capText)}</div>`
            : '');
      const metric = (E.data.metrics || {})[r.metric];
      const nc = metric == null && r.notConfigured;
      return `<div class="ovk"${kpiAttrs('overview.' + r.key)} style="background:color-mix(in srgb, ${r.dom} 3%, transparent)">
        <div class="ovkhead"><span style="color:${r.dom}">${icon(r.icon,14,2)}</span>
          <span class="ovklbl">${esc(E.t(r.label))}</span>${ctl(E, E.t(r.label), E.lang==='ar' ? (r.capAr || r.deltaAr || '') : (r.capEn || r.deltaEn || ''))}</div>
        ${nc
          ? `<div class="ovkval"><span class="ovknc">${esc(E.t('sumNotConf'))}</span></div>`
          : `<div class="ovkval"><span class="ovknum">${esc(sumVal(E, r))}</span>${sumVal(E, r) !== '--' ? `<span class="ovkunit">${esc(r.u)}</span>` : ''}</div>`}
        ${spark}</div>`;
    }).join('');
    return summaryShell(E, E.t('ov.siteSummary'), `<div class="ovklist">${rows}</div>`);
  }

  /* Energy landing summary (ENERGY SUMMARY): perf, current, MTD, overnight
     gauge (ekoGauge, its own min/max), waste & risk list. Derived AED at
     render from basis.aedPerKwh. */
  function energySummary(E){
    const d = E.data.energyLanding, ar = E.lang==='ar';
    /* Final-mock row anatomy (D37): tone dot before the label; gauges keep
       the 124x78 dial with the readout ROW below it — value left, status
       word right — so the dial ticks never collide with the readout. */
    const gaugeRow = (id, lbl, val, mx, u, word, tone) => {
      /* Clean stat row without SVG gauge, matching Overall Health styling */
      const dotTone = (tone === 'warn' || tone === 'crit') ? 'warn' : 'ok';
      if (val == null) {
        return `<div class="ovk ovkDark"${kpiAttrs(id)}><div class="ovkhead"><span class="scdot" data-tone="${dotTone}"></span><span class="ovklbl">${esc(lbl)}</span>${ctl(E, lbl, '')}</div>
          <div class="ovkval"><span class="ovknum">--</span></div></div>`;
      }
      return `<div class="ovk ovkDark"${kpiAttrs(id)}><div class="ovkhead"><span class="scdot" data-tone="${dotTone}"></span><span class="ovklbl">${esc(lbl)}</span>${ctl(E, lbl, '')}</div>
        <div class="ovkval"><span class="ovknum">${esc(fmt(val, 1))}</span>${u ? `<span class="ovkunit">${esc(u)}</span>` : ''}</div>
        ${word ? `<div class="scrow"><span class="ovkcap msA" data-tone="${dotTone==='warn'?'warn':'pos'}">${esc(word)}</span></div>` : ''}</div>`;
    };
    const hasSpark = Array.isArray(d.perfSpark) && d.perfSpark.length >= 2;
    const mn = hasSpark ? Math.min(...d.perfSpark) : 0;
    const mx2 = hasSpark ? Math.max(...d.perfSpark) : 0;
    const span = (mx2 - mn) || 1;
    const pts = hasSpark ? d.perfSpark.map((v,i2) => `${(i2/(d.perfSpark.length-1)*90).toFixed(1)},${(18-(v-mn)/span*14).toFixed(1)}`).join(' ') : '';
    const perfDelta = ar ? d.perfDeltaAr : d.perfDeltaEn;
    const perfWord  = ar ? d.perfWordAr  : d.perfWordEn;
    /* Energy Performance, as data-map.js fills it from FIN (perfState set): the status word, the comparison and the mini line.
       Without perfState (the sample data sets) the card keeps its mini line and word. */
    const live = d.perfState != null, hasVal = d.performancePct != null;
    const perfCard = () => {
      const st = d.perfStatus, cmp = d.perfCmp;
      const note = (txt, tone) => `<span class="ovkcap msA epword" data-tone="${tone || 't3'}">${esc(txt)}</span>`;
      /* the comparison, hidden when there is none: the difference in points and in %, then which period it is against */
      const sg = v => (v > 0 ? '+' : '') + v.toFixed(1);
      const deltaTxt = cmp ? E.t('enPerfDelta', { d: sg(cmp.diff) }) + (cmp.pct != null ? ` (${sg(cmp.pct)}%)` : '') : '';
      /* the original mini line (the readings, then the current one) with the difference beside it; the status word and the period under it */
      return `<div class="ovk ovkDark"${kpiAttrs('energy.performance')}><div class="ovkhead"><span class="scdot" data-tone="${hasVal && st ? st.dot : 'mute'}"></span><span class="ovklbl">${esc(E.t('enPerf'))}</span>${ctl(E, E.t('enPerf'), '')}</div>
          <div class="ovkval"><span class="ovknum">${hasVal ? fmt(d.performancePct,1) : '--'}</span>${hasVal ? '<span class="ovkunit">%</span>' : ''}</div>
          ${hasVal && hasSpark ? `<div class="scrow"><svg viewBox="0 0 90 20" width="90" height="20" aria-hidden="true">
            <polyline points="${pts}" fill="none" stroke="var(--domEnergy)" stroke-width="1.5"/></svg>
          ${cmp ? note(deltaTxt) : ''}</div>` : ''}
          <div class="scrow epw">${hasVal ? (st ? note(ar ? st.ar : st.en, st.tone === 'ok' ? 'pos' : st.tone) : '') : note(E.t(d.perfState === 'unmapped' ? 'sumNotConf' : 'enPerfUnavail'))}
            ${hasVal && cmp ? note(E.t('enPerfVs_' + cmp.mode)) : ''}</div></div>`;
    };
    const gaugeIds = { 'HVAC SHARE OF LOAD': 'hvacShare', 'LOAD FACTOR': 'loadFactor' };
    return summaryShell(E, E.t('energySummary'), '<div class="ovklist">'
      + (live ? perfCard() : `<div class="ovk ovkDark"${kpiAttrs('energy.performance')}><div class="ovkhead"><span class="scdot" data-tone="ok"></span><span class="ovklbl">${esc(E.t('enPerf'))}</span>${ctl(E, E.t('enPerf'), '')}</div>
          <div class="ovkval"><span class="ovknum">${d.performancePct == null ? '--' : fmt(d.performancePct,1)}</span>${d.performancePct != null ? '<span class="ovkunit">%</span>' : ''}</div>
          ${hasSpark ? `<div class="scrow"><svg viewBox="0 0 90 20" width="90" height="20" aria-hidden="true">
            <polyline points="${pts}" fill="none" stroke="var(--domEnergy)" stroke-width="1.5"/></svg>
          ${perfDelta ? `<span class="ovkcap msA" data-tone="t3">${esc(perfDelta)}</span>` : ''}</div>` : ''}
          ${perfWord ? `<div class="scrow"><span class="ovkcap msA" data-tone="pos">${esc(perfWord)}</span></div>` : ''}</div>`)
      + gaugeRow('energy.overnight', E.t('enOvernight'), d.overnightDeviationPct, 100, '%', ar ? (d.overnightWordAr || '') : (d.overnightWordEn || ''), d.overnightTone || 'ok')
      + d.sumGauges.map(g2 => gaugeRow('energy.' + (g2.key || gaugeIds[g2.labelEn]), ar?g2.labelAr:g2.labelEn, g2.val, g2.max, g2.u, ar?g2.wordAr:g2.wordEn, g2.tone)).join('')
      + (function () {
          const total = d.emsTotal == null ? 0 : d.emsTotal;
          if (!total) return '';
          const active = d.emsActive == null ? 0 : d.emsActive;
          const tone = d.emsTone === 'warn' ? 'warn' : 'ok';
          const chip = ar ? d.emsChipAr : d.emsChipEn;
          const cap = total ? E.t('enEmsCap', { n: total }) : E.t('enEmsCap', { n: 0 });
          return `<div class="ovk ovkDark"${kpiAttrs('energy.meters')}><div class="ovkhead"><span class="scdot" data-tone="${tone}"></span><span class="ovklbl">${esc(E.t('enEmsMeters'))}</span>${ctl(E, E.t('enEmsMeters'), chip || cap)}</div>
            <div class="ovkval"><span class="ovknum">${active} / ${total}</span></div>
            ${chip ? `<div class="scrow"><span class="ovkcap msA" data-tone="warn">${esc(chip)}</span></div>`
                   : `<div class="scrow"><span class="ovkcap msA" data-tone="t3">${esc(cap)}</span></div>`}</div>`;
        })()
      + '</div>', true);
  }

  /* Utilities landing summary (D40, Final mock): domain-hue 5% washed rows
     with a 14px domain icon; "Active" reads positive, deltas read muted. */
  function utilitiesSummary(E){
    const m = E.data.metrics, u = E.data.utilLanding, ar = E.lang==='ar';
    const srow = key => (E.data.summary.find(r=>r.key===key)||{});
    /* Consumption rows carry the mock's 100x22 spark beside the delta —
       water a smooth curve, gas a stepped line (paths mock-verbatim).
       When value is null show '--' with no unit and no spark/delta. */
    const row = (id, hue,ic,icC,lbl,v,unit,cap,capTone,sparkPath) =>
      `<div class="ovk uvk"${kpiAttrs(id)} style="background:color-mix(in srgb, ${hue} 50%, transparent)">
        <div class="ovkhead"><span class="uvic" style="color:${icC}">${icon(ic,14)}</span><span class="ovklbl">${esc(lbl)}</span>${ctl(E, lbl, cap)}</div>
        <div class="ovkval"><span class="ovknum">${esc(v)}</span>${v !== '--' ? `<span class="ovkunit">${esc(unit)}</span>` : ''}</div>
        ${sparkPath && v !== '--'
          ? `<div class="uvspark"><svg viewBox="0 0 100 22" width="100" height="22" aria-hidden="true">
              <path d="${sparkPath}" fill="none" stroke="${icC}" stroke-width="1.5"/></svg>
            <span class="ovkcap" data-tone="${capTone||'t3'}">${esc(cap)}</span></div>`
          : (v !== '--' && cap ? `<div class="scrow"><span class="ovkcap msA" data-tone="${capTone||'t3'}">${esc(cap)}</span></div>` : '')}</div>`;
    const W='rgba(96,165,250,.05)', G='rgba(167,139,250,.05)';
    const wVal = m.waterTodayM3 == null ? '--' : fmt(m.waterTodayM3, 1);
    const gVal = m.gasTodayM3   == null ? '--' : fmt(m.gasTodayM3, 1);
    const wDelta = ar ? srow('water').deltaAr : srow('water').deltaEn;
    const gDelta = ar ? srow('gas').deltaAr   : srow('gas').deltaEn;
    const wTot = u.waterMeters == null ? 0 : u.waterMeters;
    const gTot = u.gasMeters == null ? 0 : u.gasMeters;
    const wAct = u.waterActive == null ? wTot : u.waterActive;
    const gAct = u.gasActive == null ? gTot : u.gasActive;
    const wCap = ar ? (u.waterChipAr || E.t('enEmsCap', { n: wTot })) : (u.waterChipEn || E.t('enEmsCap', { n: wTot }));
    const gCap = ar ? (u.gasChipAr || E.t('enEmsCap', { n: gTot })) : (u.gasChipEn || E.t('enEmsCap', { n: gTot }));
    const wTone = u.waterChipEn ? 'warn' : 't3';
    const gTone = u.gasChipEn ? 'warn' : 't3';
    const gasOn = E.data.hideGas !== true;
    return summaryShell(E, E.t('utilitiesOverview'), '<div class="ovklist">'
      + row('kWaterMeters', W,'meter','#60A5FA',E.t('kWaterMeters'), wAct + ' / ' + wTot, '', wCap, wTone)
      + row('kWaterConsToday', W,'droplet','#60A5FA',E.t('kWaterConsToday'), wVal, 'm\u00b3', wDelta||'', 't3', wVal !== '--' ? u.waterSparkPath : null)
      + (gasOn ? row('kGasMeters', G,'meter','#A78BFA',E.t('kGasMeters'), gAct + ' / ' + gTot, '', gCap, gTone) : '')
      + (gasOn ? row('kGasConsToday', G,'flame','#A78BFA',E.t('kGasConsToday'), gVal, 'm\u00b3', gDelta||'', 't3', gVal !== '--' ? u.gasSparkPath : null) : '')
      + '</div>');
  }

  /* Utilities module panel: ACTIVE ALARMS grouped WATER / GAS from live
     utility alarms only, then the two footer rows into the sub-pages. */
  function utilitiesPanel(E){
    const ar = E.lang==='ar';
    const sub = E.state.sub;
    const live = E.visAlarms().filter(a => {
      const d = E.utilDomain(a);
      if (!d) return false;
      return sub === 'water' || sub === 'gas' ? d === sub : true;
    });
    const wa = live.filter(a => E.utilDomain(a) === 'water');
    const ga = live.filter(a => E.utilDomain(a) === 'gas');
    const gasOn = E.data.hideGas !== true;
    const n = wa.length + (gasOn ? ga.length : 0);                     /* count derives */
    const row = (a, subName, page) => `<button class="uprow" data-act="goSub" data-mod="utilities" data-sub="${subName}" data-page="${page}">
      <span class="uadot" data-sev="${esc(a.sev)}"></span>
      <span class="col grow minw0 taS gap1">
        <span class="uploc">${esc(ar ? (a.locAr || a.locEn) : a.locEn)}</span>
        <span class="uptit">${esc(ar ? (a.plainAr || a.plainEn || a.tAr) : (a.plainEn || a.tEn || ''))}</span></span>
      <span class="uaage">${esc(a.ageH != null ? E.fmtAge(a.ageH) : E.ph(a.age))}</span></button>`;
    const foot = (lblKey, key, sub, page) => `<button class="upfoot" data-act="goSub" data-mod="utilities" data-sub="${sub}" data-page="${page}">
      <span class="upfl">${esc(E.t(lblKey))}</span>
      <span class="tMonoS cT2">${esc(E.data.landing?.[key]?.[ar ? 'headAr' : 'headEn'] || '--')}</span>${icon('chevR',12)}</button>`;
    return modShell(E, E.t('modUtilities'), '', '',
      `<div class="alcard"${kpiAttrs('widget.utilities.alarms')}><div class="alcardh"><span class="alcardt" data-dashboard-kpi-label>${esc(E.t('activeAlarms'))}</span>
        <span class="alcardm">${esc(E.t('utilPanelMeta',{n}))}</span></div>
        <div class="upgrp">${esc(E.t('utilGrpWater'))}</div>${wa.map(i=>row(i,'water','water')).join('')}
        ${gasOn ? `<div class="upgrp">${esc(E.t('utilGrpGas'))}</div>${ga.map(i=>row(i,'gas','gas')).join('')}` : ''}</div>
      <div class="upcard">${foot('subWater','water','water','water')}${gasOn ? foot('subGas','gas','gas','gas') : ''}</div>`);
  }

  /* --------------------- module panel (right, 378px) ----------------------- */
  /* D134: ONE header row — the title at the start (it truncates, with a tooltip, before any control is
     pushed), the controls grouped at the end 8px apart: AI, the caller's tools, collapse last. No subtitle:
     the title is enough. `lead` is an optional back control that belongs to the title (a sub-view's way up). */
  function modShell(E, title, lead, headExtra, inner, aiTopic, extraFirst){
    const mn = E.state.panMin;
    const ai = mn ? '' : aiBtn(E, title, '', 16, 'modai').replace('data-act="aiOpen"', `data-act="aiOpen"${aiTopic ? ` data-ai-topic="${esc(aiTopic)}"` : ''}`);
    return `<section id="modpanel" aria-label="${esc(title)}" data-min="${mn?1:0}">
      <div id="modhdr">
        ${lead||''}<div class="modtitle" data-tip="${esc(title)}" data-tipif="trunc">${esc(title)}</div>
        <div class="modtools">${extraFirst ? (headExtra||'') + ai : ai + (headExtra||'')}<button class="ovcollapse tipU" data-act="panMin" data-tip="${esc(E.t(mn?'mpExpand':'mpCollapse'))}" aria-label="${esc(E.t(mn?'mpExpand':'mpCollapse'))}">
          <span>${esc(E.t(mn?'mpExpand':'mpCollapse'))}</span>${icon(mn?'chevL2':'chevR2',16)}</button></div>
      </div>
      <div id="modcontent">${inner}</div></section>`;
  }

  /* Fire and life safety: alarms and faults from the fire records, else the site's count. */
  function fireCounts(E){
    const ev = ((E.data.security || {}).fire || {}).events;
    if(!Array.isArray(ev)) return null;
    const on = ev.filter(x => x.active !== false), a = on.filter(x => x.kind !== 'fault').length, f = on.filter(x => x.kind === 'fault').length;
    return { a, f, text: E.t(a === 1 ? 'fireCnt.a1' : 'fireCnt.an', { n: a }) + ', ' + E.t(f === 1 ? 'fireCnt.f1' : 'fireCnt.fn', { n: f }) };
  }
  const fireFoot = E => { const c = fireCounts(E); return c ? E.t('fireLS2', { c: c.text }) : E.t('fireLS', { n: E.data.lifeSafetyActive }); };

  function medicalAlarm(E, alarm){
    const text = [alarm.locEn, alarm.plainEn, alarm.techEn].filter(Boolean).join(' ');
    const fam = /medical[\s_-]+gas|med[\s_-]*gas|medgas/i.test(text) ? 'medgas'
      : ({ 'Life safety': 'fire', Security: 'sec', Electrical: 'elec', EMS: 'elec', Mechanical: 'ahu' })[alarm.sys] || alarm.fam;
    const type = [(E.data.assets || []).find(r => r.id === alarm.asset)?.typeEn, alarm.asset].join(' ');
    const life = fam === 'fire' || fam === 'medgas' || !!window.EKO_GUIDANCE?.lifeSafety(type, [alarm.plainEn, alarm.techEn].join(' '));
    return {
      id: alarm.id, asset: alarm.asset, sev: alarm.sev, fam, sys: alarm.sys, raisedAt: alarm.raisedAt, techEn: alarm.techEn, techAr: alarm.techAr,
      plainEn: alarm.plainEn, plainAr: alarm.plainAr, ack: alarm.ack && { at: alarm.ack.atMs, by: alarm.ack.who },
      normal: alarmReturned(alarm), shelved: alarmShelved(alarm) ? { until: alarm.shelved?.until ?? alarm.shelvedUntil } : null,
      canAck: E.canAcknowledgeAlarm(alarm), noShelve: life,
    };
  }

  function medicalAsset(r){
    const guid = r.bimId || window.EKO_HOST_ENGINE?.bimIdFor?.(r.id);
    return { id: r.id, tag: r.id, nameEn: r.nameEn || r.displayName || r.id, nameAr: r.nameAr,
      typeEn: r.typeEn, typeAr: r.typeAr, level: r.level, levelAr: r.levelAr, sys: r.sys, modelEl: guid ? undefined : false };
  }

  function medicalAlarmReadings(E, asset, inAlarmText){
    return (asset.points || []).flatMap(p => {
      if (!p?.navName || p.reporting === false || isFddNav(p.navName) || /warrant/i.test(p.navName)) return [];
      if (p.alarmPoint && (p.kind === 'Bool' || typeof p.bool === 'boolean')) return [];
      const raw = fcuClean(p.text) ?? fcuClean(p.currentValue);
      if (raw == null || inAlarmText(raw) || /\b(?:possible faults?|recommendations?)\s*:/i.test(raw)) return [];
      const unit = String(p.unit || '').trim();
      const number = unit && raw.endsWith(unit) ? raw.slice(0, -unit.length).trimEnd() : raw;
      const numeric = /^[+−-]?(?:\d[\d.,]*|\.\d+)$/.test(number);
      return [{ label: E.ph(p.navName), value: numeric ? E.clip2(number) : raw, unit: numeric ? unit : '', numeric }];
    });
  }

  function medicalActivity(E, r, alarms){
    const state = workOrderState(E);
    const notice = state === 'ok' ? '' : E.t(state === 'error' ? 'apWoReadFail' : state === 'pending' ? 'apWoPending' : 'apWoOff');
    const days = d => {
      const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(d || '');
      return match ? match[3] + '-' + match[1].padStart(2, '0') + '-' + match[2].padStart(2, '0') : d;
    };
    const orders = state === 'ok' ? r.workOrders || [] : [];
    const type = order => /\b(?:pm|ppm|planned|preventive)\b/i.test(order.type) ? 'pm' : 'cm';
    const status = { over: 'woOver', due: 'woDue', sched: 'woSched' };
    const next = orders.filter(o => o.dueIso && type(o) === 'pm').sort((a,b) => a.dueIso.localeCompare(b.dueIso))[0];
    return window.EKO_TABSUI.activityTab({
      lang: E.lang, cafmLinked: false, workOrderNotice: notice, historyAvailable: false,
      open: orders.map(o => ({ id: o.id, type: type(o), state: status[o.status] ? E.t(status[o.status]) : o.status, raised: days(o.created) })),
      nextPm: next ? { task: next.pmSchedule || next.description || next.id, due: next.dueIso, src: 'cafm' } : null,
      events: alarms.flatMap(alarm => {
        const started = { at: alarm.raisedAt != null ? E.clockLabel(alarm.raisedAt) : '', alarm };
        const shelved = alarm.shelved && alarm.shelved.at ? [{ at: E.clockLabel(alarm.shelved.at), text: E.t('apShelvedEv', { time: E.clockLabel(alarm.shelved.until) }) }] : [];
        if (!alarm.ack) return [started, ...shelved];
        return [started, { at: alarm.ack.time, text: E.t('ackShort', { time: alarm.ack.time, who: E.person(alarm.ack.who) }) }, ...shelved];
      }),
    });
  }

  /* WP-CORE-07A/B/C: the Alarm Center (js/ui/alarmcenter-ui.js), the project's alarms in one list, laid out as the reference */
  const WO_STATE = { pending: 'pend', pend: 'pend', assigned: 'asgn', asgn: 'asgn', inprogress: 'prog', prog: 'prog', requested: 'req', req: 'req', accepted: 'acc', acc: 'acc', open: 'open', hold: 'hold', onhold: 'hold' };
  function alarmCenterWo(E, a){
    const w = ((E.data.maintenance || {}).wos || []).filter(x => x.asset === a.asset && (x.type || 'cm') === 'cm' && !x.closedH && x.state !== 'done' && x.state !== 'closed')[0];
    if(w) return { id: w.id, status: WO_STATE[String(w.state || 'open').toLowerCase().replace(/[^a-z]/g, '')] || 'open' };
    const raised = E.state.woRaised && E.state.woRaised[a.asset];
    return raised ? { id: String(raised), status: 'open' } : (a.wo || undefined);
  }
  function alarmCenterAlarms(E){
    const now = E.nowMs ? E.nowMs() : Date.now();
    /* the alarm's raised time: the record's own, else its age (the reference's raisedMs) */
    const raisedMs = a => { const t = typeof a.raisedAt === 'number' ? a.raisedAt : Date.parse(a.raisedAt); return Number.isFinite(t) ? t : now - (+a.ageH || 0) * 36e5; };
    return E.data.alarms.map(a => ({ ...medicalAlarm(E, a), raisedAt: raisedMs(a), fam: a.fam, cond: a.cond, techEn: a.techEn, techAr: a.techAr,
      normal: alarmReturned(a) ? (a.normalAt || a.returnedAt || true) : undefined, normalAt: a.normalAt || a.returnedAt,
      shelved: alarmShelved(a) ? (a.shelved || { until: null }) : undefined, wo: alarmCenterWo(E, a) }));
  }
  function alarmCenterData(E){
    const assets = Object.fromEntries(E.data.assets.map(r => [r.id, medicalAsset(r)]));
    return { alarms: alarmCenterAlarms(E), assets, lang: E.lang, now: E.nowMs ? E.nowMs() : Date.now() };
  }
  /* the left summary: the filters and the alarm health */
  function alarmCenterSummary(E){
    const U = window.EKO_ACUI;
    return summaryShell(E, E.t('modAlarmCenter'), U && window.EKO_ALUI ? U.summary(alarmCenterData(E)) : '');
  }
  function alarmCenterPanel(E){
    const U = window.EKO_ACUI, t = U && U.WORDS[E.lang] || (U && U.WORDS.en) || {};
    if(!U || !window.EKO_ALUI) return modShell(E, E.t('modAlarmCenter'), '', '', '', 'alarms');
    const info = window.EKO_TIP && window.EKO_TIP.info ? window.EKO_TIP.info(t.info, 'k42c-panel', t.infoL) : '';
    const content = !E.data.alarmFeedAt && E.medicalLiveUi
      ? `<p class="alempty">${esc(E.t('alarmFeedUnavailable'))}</p>`
      : U.html({ ...alarmCenterData(E), canAck: E.canAcknowledgeAlarm({}) !== false });
    return modShell(E, t.panel || E.t('modAlarmCenter'), '', info, content, 'alarms');
  }

  /* Overview module panel: ALARMS card + ALARMS BY SYSTEM card. */
  function alarmModPanel(E){
    const { active: alarms } = alarmTotals(E.data.alarms);
    if (E.medicalLiveUi && window.EKO_OVUI) {
      const U = window.EKO_OVUI;
      const list = E.visAlarms().filter(a => !alarmReturned(a)).map(a => medicalAlarm(E, a));
      const assets = Object.fromEntries(E.data.assets.map(r => [r.id, medicalAsset(r)]));
      const opts = { assets, lang: E.lang, now: E.nowMs() };
      const content = E.data.alarmFeedAt
        ? U.notNormal({ ...opts, alarms: list, widgetAttrs: kpiAttrs('widget.overview.alarmsPanelT') })
          + U.bySystem({ ...opts, alarms: alarms.map(a => medicalAlarm(E, a)), widgetAttrs: kpiAttrs('widget.overview.alarmsBySys') })
        : `<p class="alempty">${esc(E.t('alarmFeedUnavailable'))}</p>`;
      return modShell(E, (U.WORDS[E.lang] || U.WORDS.en).title, '', mkEye(E), content, 'alarms', true);
    }
    /* every other project: the same Overview slots, from the project's own alarms and system families (not Medical's five systems) */
    if (window.EKO_OVUI && window.EKO_ALUI) {
      const U = window.EKO_OVUI;
      const toNew = a => ({ ...medicalAlarm(E, a), fam: a.fam });
      const assets = Object.fromEntries(E.data.assets.map(r => [r.id, medicalAsset(r)]));
      const systems = (E.data.families || []).map(f => ({ id: f.id, fams: [f.id], en: f.en, ar: f.ar || f.en }));
      const opts = { assets, lang: E.lang, now: E.nowMs() };
      const content = U.notNormal({ ...opts, alarms: E.visAlarms().map(toNew), widgetAttrs: kpiAttrs('widget.overview.alarmsPanelT') })
        + U.bySystem({ ...opts, systems, alarms: alarms.map(toNew), widgetAttrs: kpiAttrs('widget.overview.alarmsBySys') });
      return modShell(E, (U.WORDS[E.lang] || U.WORDS.en).title, '', mkEye(E), content, 'alarms', true);
    }
    const acked = alarms.filter(a=>a.ack).length;
    const byAsset = [];
    E.visAlarms().filter(a => !alarmReturned(a) && !alarmShelved(a)).forEach(a => {
      const g = byAsset.find(x => x.asset === a.asset);
      g ? g.rows.push(a) : byAsset.push({ asset: a.asset, rows: [a] });
    });
    const rowHtml = (a, grouped) => {
      const l = E.alarmLines(a);   /* D105: wording from the role; the technical line beneath for plain-wording roles */
      return `<div class="alr ${grouped?'alrind':''}" data-act="openAsset" data-asset="${esc(a.asset)}" data-tab="alarms" role="button" tabindex="0">
        <span class="alrsev" data-tip="${esc(sevTipFor(E, a))}">${sevGlyph(a.sev, !!a.ack, 13)}</span>
        <div class="alrbody">
          ${grouped?'':`<span class="alrid" ${a.ack?'data-ack="1"':''}>${esc(a.asset)}</span>`}
          <span class="alrwhat">${esc(l.main)}</span>
          ${l.sub?`<span class="alrtech">${esc(l.sub)}</span>`:''}
          ${a.ack?`<span class="alrack">${esc(E.t('ackShort',{time:a.ack.time,who:a.ack.who}))}</span>`:''}
        </div>
        <span class="alract hst">
          ${a.ack?'':`<button class="alghost" data-act="ackAlarm" data-alarm="${a.id}">${esc(E.t('acknowledge'))}</button>`}
          <button class="alprim" data-act="openAsset" data-asset="${esc(a.asset)}" data-tab="alarms">${esc(E.t('details'))}</button>
        </span>
        <span class="alrage">${esc(a.ageH != null ? E.fmtAge(a.ageH) : (a.age || ''))}</span>
        <span class="alractw" data-tip="${esc(actTip(E, a.sev))}">${esc(sevAction(E,a.sev))}</span>
      </div>`;
    };
    /* One scroll container per panel (D60): the list never scrolls inside
       its card. Long lists use progressive disclosure — the first AL_CAP
       rows, then "Show all N" (counts stay the full list, per the law). */
    const AL_CAP = 6;
    const totalRows = byAsset.reduce((n, g) => n + g.rows.length, 0);
    const showAll = !!E.state.alAll || totalRows <= AL_CAP;
    let shown = 0;
    const list = byAsset.map(g => {
      if(!showAll && shown >= AL_CAP) return '';
      const rows = showAll ? g.rows : g.rows.slice(0, AL_CAP - shown);
      shown += rows.length;
      return rows.length > 1 || g.rows.length > 1
        ? `<div class="algrp">${esc(g.asset)}</div>` + rows.map(a=>rowHtml(a,true)).join('')
        : rowHtml(rows[0], false);
    }).join('') + (totalRows > AL_CAP
      ? `<button class="almore" data-act="alAll" aria-expanded="${showAll}">${esc(showAll ? E.t('alShowLess') : E.t('alShowAll',{n:totalRows}))}</button>`
      : '');
    /* By-family grouping (D31, client direction): equipment families, not
       disciplines. Counts derive; the all-clear footer lists the quiet
       families from the declared roster. */
    const famMap = {};
    const SEVR = { critical:0, high:1, medium:2 };
    alarms.forEach(a => { const m2 = (famMap[a.fam] = famMap[a.fam] || { n:0, fdd:0, sys:0, worst:'medium' });
      m2.n++; m2[a.cat]++;
      if(SEVR[a.sev] < SEVR[m2.worst]) m2.worst = a.sev; });
    const famL = f => E.lang==='ar' ? f.ar : f.en;
    const famsIn = E.data.families.filter(f => famMap[f.id]);
    const famsClear = E.data.families.filter(f => !famMap[f.id]);
    const sysRows = famsIn.map(f => {
      const v = famMap[f.id];
      const fc = f.id === 'fire' ? fireCounts(E) : null;
      const parts = fc ? fc.text : [v.fdd?`${v.fdd} ${E.t('legFdd')}`:null, v.sys?`${v.sys} ${E.t('legSystem')}`:null].filter(Boolean).join(' · ');
      return `<button class="sysrow" data-act="fltSysGo" data-v="${esc(f.id)}" data-tip="${esc(E.t('showSysTip',{sys:famL(f)}))}">
        <span class="sysdot"></span>
        <span class="sysname">${esc(famL(f))}</span><span class="cbadge" data-sev="${v.worst}" data-tip="${esc(E.t('sysBadgeTip',{n:v.n,sys:famL(f)}))}">${v.n}</span>
        <span class="syscats" data-tip="${esc(E.t('legTip'))}">${esc(parts)}</span>${icon('chevR',12)}</button>`;
    }).join('');
    const famsClearTxt = famsClear.map(famL).join(' \u00b7 ');
    const alertBtn = mkEye(E) + `<button class="alertcentre" data-act="dlg" data-v="alerts" data-tip="${esc(E.t('alertCentreTip'))}" aria-haspopup="dialog">
      ${icon('warn',13)}<span>${esc(E.t('alertCentre'))}</span></button>`   /* D134: no count — the ribbon is the one persistent count, the ALARMS meta line the detail */;
    return modShell(E, E.t('modOverview'), '', alertBtn,
      `<div class="alcard"${kpiAttrs('widget.overview.alarmsPanelT')}>
        <div class="alcardh"><span class="alcardt" data-dashboard-kpi-label>${esc(E.t('alarmsPanelT'))}</span>
          <span class="alcardm" data-tip="${esc(E.t('alarmsMetaTip'))}">${esc(E.t('alarmsMeta',{n:alarms.length,a:acked}))}</span></div>
        <div class="allist">${list}</div>
        <div class="alfoot">${esc(fireFoot(E))}</div>
      </div>
      <div class="alcard"${kpiAttrs('widget.overview.alarmsBySys')}>
        <div class="alcardh"><span class="alcardt" data-dashboard-kpi-label>${esc(E.t('alarmsBySys'))}</span>
          <span class="alcardm taE">${esc(E.t('toLookAt',{n:alarms.length}))}</span></div>
        <div class="syslegend">
          <span>${sevGlyph('high',false,11)} ${esc(E.t('legSystem'))}</span>
          <span>${sevGlyph('critical',false,11)} ${esc(E.t('legFdd'))}</span></div>
        <div class="syslist">${sysRows}
          <div class="sysclear"><span class="sysclrdot"></span>
            <span>${esc(E.t('famAllClear',{list:famsClearTxt}))}</span></div>
        </div>
      </div>`, 'alarms');
  }

  function medicalTimeControls(E, lockedLabel){
    const { hmRange } = E.state;
    if (lockedLabel) return `<span class="tMonoS msA">${esc(lockedLabel)}</span>`;
    /* the range menu (the client's ranges, as the Energy strip's); a Custom range's two dates sit inside it, within the 31 days of
       history data-map.js fetches, and the menu closes when both are picked (A13) */
    const labels = { live: 'tlLive', h6: 'rangeH6', today: 'rangeToday', week: 'rangeWeekly', month: 'rangeMonthly', custom: 'rangeCustom' };
    const short = { live: 'tlLive', h6: 'tlR6h', today: 'rangeToday', week: 'tlRWeek', month: 'tlRMonth', custom: 'tlRCustom' };
    const sd = window.EKO_HEAT && window.EKO_HEAT.today ? window.EKO_HEAT.today() : '', first = window.EKO_HEAT && window.EKO_HEAT.earliest ? window.EKO_HEAT.earliest() : '';
    const { hmFrom = '', hmTo = '' } = E.state;
    const dateIn = (f, v) => `<label class="rpfld"><span class="tCap">${esc(E.t(f === 'from' ? 'nfFrom' : 'nfTo'))}</span><input type="date" class="dgfin" data-chg="hmDate" data-f="${f}" value="${esc(v)}"${first ? ` min="${esc(first)}"` : ''}${sd ? ` max="${esc(sd)}"` : ''}></label>`;
    const dm = v => { const q = String(v).split('-'); return q.length === 3 ? q[2] + '/' + q[1] : v; };
    const dates = hmRange === 'custom' ? `<span class="tldates" data-keep="hmdates">${dateIn('from', hmFrom)}${dateIn('to', hmTo)}${hmFrom && hmTo && hmFrom > hmTo ? `<span class="alcardm">${esc(E.t('ewBadRange'))}</span>` : ''}</span>` : '';
    const cur = labels[hmRange] ? hmRange : 'live', open = !!E.state.hmMenu;
    const lbl = cur === 'custom' && hmFrom && hmTo ? dm(hmFrom) + ' – ' + dm(hmTo) : E.t(short[cur]);
    return `<div class="ekTime row gap6" role="group" aria-label="${esc(E.t('history'))}"><span class="tlrng"><button type="button" class="tlrsel" data-act="hmMenu" aria-haspopup="menu" aria-expanded="${open}" aria-label="${esc(E.t('tlRangeA', { r: E.t(labels[cur]) }))}"><span>${esc(lbl)}</span>${icon('chevD', 12, 2)}</button>${open ? `<span class="tlmenu" role="menu" aria-label="${esc(E.t('history'))}">${Object.entries(labels).map(([value, key]) => `<button type="button" role="menuitemradio" class="tlmi" data-act="hmRange" data-v="${value}" aria-checked="${cur === value}"><span class="tlck" aria-hidden="true">${cur === value ? icon('check', 14) : ''}</span><span>${esc(E.t(key))}</span></button>`).join('')}${dates}</span>` : ''}</span></div>`;
  }


  /* Energy landing module panel: optimization cards. */
  /* the info (i) button (js/shell/tooltip.js, EKO_TIP.info): the card's explanation behind it; nothing where there is no text or no popover */
  const info = (E, text, key) => text && window.EKO_TIP && window.EKO_TIP.info ? window.EKO_TIP.info(String(text), key, E.t('k6.info')) : '';
  function energyModPanel(E){
    const d = E.data.energyLanding, b = E.data.basis, ar = E.lang==='ar';
    /* Final mock (D37): a 2x2 optimization grid — each card tinted-bordered
       by its tone, with Energy Saving / Cost Impact as paired sub-cells —
       followed by the Energy Savings section (totals + share bars).
       Top opportunities and Modules do NOT live on this panel. */
    const cur = b.currency || 'AED';
    const cell = (label, text, unit, id) => `<span class="optcell"${kpiAttrs(id)}>
      <i class="optlbl">${esc(E.t(label))}</i><b class="tMonoS">${text}<span> ${esc(unit)}</span></b></span>`;
    /* ADNOC only (project setting Sample data = ADNOC → window.EKO_ADNOC, app.js): Energy Saving. Every other project keeps the
       Energy Waste panel as it was: live Waste / Cost per card, Total Waste / Total Cost, data-map.js's sharePct bars, no period picker. */
    const saving = !!window.EKO_ADNOC;
    const kpiPrefix = saving ? 'saving.' : 'waste.';
    const optional = window.INJECTED_PROJECT_CONFIG?.dashboard?.liveEnergyWasteKpis || [];
    const kpis = d.kpis.concat(optional.map(({ key, label, labelAr, unit }) => ({
      key, labelEn: label, labelAr, unit, tone: 'ok', ...d.liveWasteReadings?.[key]
    })));
    const knownWaste = kpis.map(k => k.wasteKwh).filter(Number.isFinite);
    const totalWaste = optional.length
      ? d.wasteMappedTotalKwh ?? (knownWaste.length ? knownWaste.reduce((sum, waste) => sum + waste, 0) : null)
      : d.wasteTotalKwh;
    const costs = kpis.map(k => k.costAed ?? (k.wasteKwh != null && b.aedPerKwh != null ? k.wasteKwh * b.aedPerKwh : null));
    const knownCosts = costs.filter(Number.isFinite);
    const totalCost = d.wasteTotalAed ?? (knownCosts.length ? knownCosts.reduce((sum, cost) => sum + cost, 0) : null);
    /* ADNOC, Energy Saving (client): the period picked here drives the cards' Saving / Cost Impact and the totals, all from one
       EKO_SAVING.total() over one range of the Energy Saving history (data-map.js savingDays, Data Mapping › Historical › Energy
       Saving). Never an Energy Waste reading: a metric with no Saving history or no reading in the range is a dash. */
    const sd = d.savingDays, sv = window.EKO_SAVING;
    const per = E.state.ewPeriod || 'day', from = E.state.ewFrom || '', to = E.state.ewTo || '';
    const r = saving && sd && sv ? sv.range(per, sd.today, from, to) : null, t = r ? sv.total(sd, r) : null;
    /* the totals are kept unrounded, so these round (fmt truncates): kWh to 1 place, AED to 2; no reading is a dash */
    const num = (n, dg) => n == null || !isFinite(n) ? '--' : Number(n).toLocaleString('en-US', { minimumFractionDigits:dg, maximumFractionDigits:dg });
    const SAVE = { epr:['energy_saving_hvac','esHvac'], overnight:['energy_saving_idle','esIdle'], imbalance:['energy_saving_imbalance','esImb'], pf:['energy_saving_pf','esPf'] };
    const cards = kpis.map((k, i) => {
      const st = ar ? k.stateAr : k.stateEn, sp = saving ? SAVE[k.key] : null;
      const pt = sp && t ? t.byPoint[sp[0]] : null;
      const unit = k.liveUnit || k.unit || (k.key === 'overnight' || k.key === 'imbalance' ? '%' : '');
      const suffix = k.gaugeVal != null && unit ? (unit === '%' ? unit : ' ' + unit.trim()) : '';
      return `<article class="optcard2"${kpiAttrs(kpiPrefix + k.key)} data-tone="${k.tone}">
        <div class="optheadrow"><span class="optname">${esc(sp ? E.t(sp[1]) : ar?k.labelAr:k.labelEn)}</span>${info(E, ar ? k.tipAr : k.tipEn, 'optc' + i)}
          <span class="optval tMonoS msA">${fmt(k.gaugeVal,k.key==='pf'?2:1)}${esc(suffix)}</span></div>
        ${st ? `<span class="optstate" data-tone="${k.tone}">(${esc(st)})</span>` : ''}
        ${/* client, 3 Dec: the card's explanation behind an info (i) button beside its name, not a paragraph (the reference's K37fixB) */ ''}
        <div class="optcells">
          ${saving ? cell('esSaving', num(pt && pt.kwh, 1), 'kWh') + cell('costLbl', num(pt && pt.cost, 2), cur)
            : cell('wasteLbl', fmt(k.wasteKwh, 1), 'kWh') + cell('costLbl', fmt(costs[i], 2), cur)}
        </div></article>`;
    }).join('');
    /* Bars (client): each category's share of Total Energy Saving for the picked period = its Saving kWh / the total × 100, from the
       same unrounded EKO_SAVING.total(); never an Energy Waste reading. No total (or 0), or no Saving for the category: a dash. */
    const shareOf = new Map(kpis.map(k => {
      if (!saving) return [k, Number.isFinite(k.sharePct) ? k.sharePct : null];   /* other projects: data-map.js, unchanged */
      const v = SAVE[k.key] && t && t.kwh ? t.byPoint[SAVE[k.key][0]] : null;
      return [k, v && v.kwh != null ? v.kwh / t.kwh * 100 : null];
    }));
    const RAMP2 = ['#C2504B','#D07A3C','#D8A83C','#D8C63C'];
    const ranked = saving ? kpis.filter(k => shareOf.get(k) != null).sort((x,y) => shareOf.get(y) - shareOf.get(x))
      : kpis.filter(k => k.wasteKwh != null && isFinite(k.wasteKwh)).sort((x,y) => y.wasteKwh - x.wasteKwh);
    const rank = ranked.length ? ranked : kpis;
    const rampOf = k => RAMP2[Math.min(Math.max(rank.indexOf(k), 0), RAMP2.length-1)];
    const signedRisk = kpis.some(k => shareOf.get(k) < 0);
    const seg = (k, v) => `<button class="seg" data-on="${per===v}" data-act="ewPeriod" data-v="${v}">${esc(E.t(k))}</button>`;
    const dateIn = (f, v) => `<label class="rpfld"><span class="tCap">${esc(E.t(f === 'from' ? 'dgf.from' : 'dgf.to'))}</span><input type="date" class="dgfin" data-chg="ewDate" data-f="${f}" value="${esc(v)}"${sd ? ` max="${esc(sd.today)}"` : ''}></label>`;
    const block = (lbl, val, unit, dg, id) => `<div class="col ewbox"${kpiAttrs(id)}><i class="optlbl">${esc(E.t(lbl))}</i><span class="ewrtot tMonoS">${num(val,dg)}${val == null ? '' : ' ' + esc(unit)}</span></div>`;
    const badRange = per === 'custom' && from && to && !!sv && !sv.range('custom', '', from, to);   /* Custom needs no today */
    const picker = !saving ? '' : `<span class="row segbox ewseg">${seg('ewPer.day','day')}${seg('ewPer.week','week')}${seg('ewPer.month1','month1')}${seg('ewPer.month6','month6')}${seg('ewPer.custom','custom')}</span>
        ${per === 'custom' ? `<div class="row gap8" data-keep="ewdates">${dateIn('from', from)}${dateIn('to', to)}</div>` : ''}
        ${badRange ? `<p class="alcardm">${esc(E.t('ewBadRange'))}</p>` : ''}`;
    const totals = !saving ? `<div class="optcells">${cell('ewrTotalWaste', fmt(totalWaste, 1), 'kWh', 'waste.totalEnergy')}${cell('ewrTotalCost', fmt(totalCost, 2), cur, 'waste.totalCost')}</div>`
      : `<div class="ewtots">${block('esTotal', t && t.kwh, 'kWh', 1, 'saving.totalEnergy')}${block('esTotalCost', t && t.cost, cur, 2, 'saving.totalCost')}</div>
        ${t && t.kwh != null && t.complete < t.days ? `<span class="alcardm">${esc(E.t('ewCover', { n: t.complete, d: t.days }))}</span>` : ''}`;
    const wr = `<div class="alcard"${kpiAttrs(saving ? 'widget.energy.saving' : 'waste.risk')}><div class="alcardh"><span class="alcardt" data-dashboard-kpi-label>${esc(E.t(saving ? 'esT' : 'ewrT'))}</span></div>
      ${totals}
      <div class="ovkcap ewrbasis">${esc(E.t(saving ? 'esBasis' : 'ewrBasis'))}</div>
      ${kpis.map(k => {
        const share = shareOf.get(k);
        const width = share == null ? 0 : Math.min(100, Math.abs(share)) * (signedRisk ? 0.5 : 1);
        return `<div class="ewrrow"${kpiAttrs(kpiPrefix + k.key)}>
        <span class="ewrchip" style="background:${rampOf(k)}">${esc(ar?k.labelAr:k.labelEn)}</span>
        <span class="tMonoS msA">${share == null ? '--' : (saving ? num(share,2) : fmt(share,2)) + '%'}</span>
        <span class="ewrbar" data-signed="${signedRisk}" aria-hidden="true">${width ? `<span data-negative="${share < 0}" style="width:${width}%;background:${rampOf(k)}"></span>` : ''}</span></div>`;
      }).join('')}</div>`;
    return modShell(E, E.t('modEnergy'), '', '',
      `<div class="opthead"${kpiAttrs('widget.energy.optimization')}><span class="alcardt" data-dashboard-kpi-label>${esc(E.t('optT'))}</span>${info(E, E.t('optNote'), 'optnote')}</div>
      ${picker}<div class="optgrid"${kpiAttrs('widget.energy.optimization')}${saving ? ' data-saving="1"' : ''}>${cards}</div>${wr}`);
  }

  /* ------------------------------ POWER page ------------------------------- */
  /* A15: the page's pieces for the widget canvas (js/canvas/power-widgets.js); the page itself is unchanged */
  function powerParts(E){ return powerPage(E, true); }
  function powerPage(E, partsOnly){
    const m = E.data.metrics, p = E.data.power, b = E.data.basis, ar = E.lang==='ar';
    const hero = (id, lbl, chip, chipTone, val, unit, cap, chart, status) =>
      `<div class="pwtile"${kpiAttrs(id)}><div class="pwth"><span class="ovklbl">${esc(lbl)}</span>
          ${chip?`<span class="pwchip" data-tone="${chipTone}">${esc(chip)}</span>`:''}${ctl(E, lbl, cap)}</div>
        <div class="ovkval"><span class="ovknum">${esc(val)}</span><span class="ovkunit">${esc(unit)}</span></div>
        ${status ? `<span class="ovkcap" data-tone="${status.tone === 'ok' ? 'pos' : status.tone}">${esc(ar ? status.ar : status.en)}</span>` : ''}
        ${cap ? `<span class="ovkcap">${esc(cap)}</span>` : ''}${chart||''}</div>`;
    /* Hero mini-charts (D39 — measured from the Final mock): banded track,
       gradient value bar with an amber over-baseline overflow segment and a
       marker dot; the baseline/contracted tick carries its label above. */
    const bullet = (hc, key) => {
      if (!hc) return '';   /* no chart record (real mode: no fixture bands) */
      const split = !hc.crit && hc.value > hc.bands[0];
      const tick = hc.crit ? 100 : hc.bands[0];
      const dotC = split ? '#FFC53D' : '#4EA3E8';
      return `<div class="pwmini2"><svg>
        <defs><linearGradient id="pwg${key}" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#29A8DF"/><stop offset="100%" stop-color="#4EA3E8"/></linearGradient></defs>
        <rect x="0%" y="16" width="${hc.bands[0]}%" height="12" fill="var(--chTrack)"/>
        <rect x="${hc.bands[0]}%" y="16" width="${hc.bands[1]-hc.bands[0]}%" height="12" fill="var(--chBandWarn)"/>
        <rect x="${hc.bands[1]}%" y="16" width="${100-hc.bands[1]}%" height="12" fill="${hc.crit?'var(--chBandCrit)':'var(--chBandHot)'}"/>
        <rect x="0%" y="19" width="${(split?hc.bands[0]:hc.value)}%" height="6" rx="3" fill="url(#pwg${key})"/>
        ${split?`<rect x="${hc.bands[0]}%" y="19" width="${(hc.value-hc.bands[0]).toFixed(2)}%" height="6" fill="#FFC53D"/>`:''}
        <circle cx="${hc.value}%" cy="22" r="6" fill="${dotC}" opacity="0.3"/>
        <circle cx="${hc.value}%" cy="22" r="2.5" fill="${dotC}"/>
        <line x1="${tick}%" x2="${tick}%" y1="12" y2="31" stroke="var(--chTx)" stroke-width="1.25"/>
        <text x="${tick}%" y="9" text-anchor="${hc.crit?'end':'middle'}" font-family="JetBrains Mono,monospace" font-size="12" fill="var(--chTx)">${esc(ar?hc.noteAr:hc.noteEn)}</text></svg></div>`;
    };
    const spark = (hc) => {
      const mx = Math.max(...hc.spark)*1.15, n2 = hc.spark.length;
      const py = v => (26-v/mx*22).toFixed(1);
      const pts = hc.spark.map((v,i2)=>`${(i2/(n2-1)*100).toFixed(1)},${py(v)}`).join(' ');
      const avg = hc.spark.reduce((a2,v)=>a2+v,0)/n2;
      return `<div class="pwmini2"><svg viewBox="0 0 100 26" preserveAspectRatio="none" class="pwsp39">
        <defs><linearGradient id="pwsparkg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#4EA3E8" stop-opacity="0.35"/><stop offset="100%" stop-color="#4EA3E8" stop-opacity="0"/></linearGradient></defs>
        <polygon points="0,26 ${pts} 100,26" fill="url(#pwsparkg)"/>
        <line x1="0" x2="100" y1="${py(avg)}" y2="${py(avg)}" stroke="var(--chTx)" stroke-width="1" stroke-dasharray="3 2" vector-effect="non-scaling-stroke"/>
        <polyline points="${pts}" fill="none" stroke="#4EA3E8" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>
      <span class="pwminix tMonoS cT3"><i>${esc(ar?hc.fromAr:hc.fromEn)}</i><i>${esc(ar?hc.toAr:hc.toEn)}</i></span></div>`;
    };
    const el = E.data.energyLanding;
    const carbonKgH = el.carbonKgH;
    const peakKw = m.peakTodayKw != null ? m.peakTodayKw : (m.peakTodayMw != null ? m.peakTodayMw * 1000 : null);
    const contractedKw = p.contractedMw != null ? p.contractedMw * 1000 : null;
    const peakPct = (peakKw != null && contractedKw) ? Math.round(peakKw / contractedKw * 100) : null;
    const nd = (v, d2) => v == null ? '--' : fmt(v, d2 == null ? 1 : d2);
    const tr = E.state.pwTrendRange || 'today';
    const sumArr = a => {
      if (!a || !a.length || a.every(v => v == null)) return null;
      const s = a.reduce((n, v) => n + (Number(v) || 0), 0);
      return s === 0 && a.every(v => v == null || Number(v) === 0) ? null : s;
    };
    const colAt = (series, i) => {
      if (!series || !series.length) return null;
      const vals = series.map(z => z && z[i]);
      return sumArr(vals);
    };
    const boardIdx = E.state.pwBoard == null || E.state.pwBoard === '' ? -1 : Number(E.state.pwBoard);
    const pickedName = boardIdx >= 0 && p.zones && p.zones[boardIdx] ? p.zones[boardIdx] : '';
    const scopeSeries = (series) => (pickedName && Array.isArray(series) && boardIdx < series.length) ? [series[boardIdx]] : series;
    let heroNow = null, heroPrev = null;
    const hourlySeries = scopeSeries(p.zoneLast24);
    const todayHours = scopeSeries(p.zoneHourly);
    if (tr === 'hourly' && hourlySeries && hourlySeries[0] && hourlySeries[0].length) {
      const hi = hourlySeries[0].length - 1;
      heroNow = colAt(hourlySeries, hi);
      // The hourly chart keeps only the latest hour. The hour before it is on today's clock.
      const prevAt = todayHours && todayHours[0] && todayHours[0].length >= 2 ? todayHours[0].length - 2 : -1;
      heroPrev = prevAt >= 0 ? colAt(todayHours, prevAt) : null;
    } else if (tr === 'weekly') {
      heroNow = sumArr(scopeSeries(p.zoneWTD));
      heroPrev = sumArr(scopeSeries(p.zonePrevWeek));
    } else if (tr === 'monthly') {
      heroNow = sumArr(scopeSeries(p.zoneMTD));
      heroPrev = sumArr(scopeSeries(p.zonePrevMonth));
    } else {
      const todaySeries = scopeSeries(p.zoneHourly);
      heroNow = (todaySeries && todaySeries[0] && todaySeries[0].length)
        ? sumArr(todaySeries.map(z => (z || []).reduce((a, v) => a + (Number(v) || 0), 0)))
        : null;
      heroPrev = sumArr(scopeSeries(p.zoneYesterday));
    }
    /* Sample sites with a month-to-date and a previous month (the medical engine) use that
       page: MW peak and the two months. A live FIN site keeps today and yesterday in kWh. */
    const simPower = !!(E.sim && el.mtdKwh != null && p.prevMonthKwh != null && !p.energyFromFin);
    const limMw = p.contractedMw != null ? p.contractedMw : ((E.data.energyModel || {}).contractKw != null ? E.data.energyModel.contractKw / 1000 : null);
    const peakMw = m.peakTodayMw != null ? m.peakTodayMw : (peakKw != null ? peakKw / 1000 : null);
    const limDp = limMw != null && limMw < 1 ? 2 : 1;
    const peakPctMw = (peakMw != null && limMw) ? Math.round(peakMw / limMw * 100) : null;
    const heroDp = 1;
    const loadUnit = el.loadUnit === 'MW' ? 'MW' : 'kW';
    const loadShown = loadUnit === 'MW' ? m.loadNowMw : el.currentKw;
    const mtdUnit = el.mtdUnit === 'MWh' ? 'MWh' : 'kWh';
    const mtdShown = mtdUnit === 'MWh' ? el.mtdMwh : el.mtdKwh;
    const peakUnit = el.peakUnit === 'MW' ? 'MW' : 'kW';
    const peakDp = peakUnit === 'MW' && peakMw != null && Math.abs(peakMw) < 1 ? 3 : 1;
    const carbonLive = el.carbonKgH != null;
    const monthChart = p.heroCharts && p.heroCharts.month && Array.isArray(p.heroCharts.month.spark) && p.heroCharts.month.spark.length ? p.heroCharts.month : null;
    const simPeakChart = (simPower && p.heroCharts && p.heroCharts.peak && limMw && peakMw != null)
      ? Object.assign({}, p.heroCharts.peak, { value: peakMw / limMw * 100, noteEn: E.t('pwContractedMwCap', { v: fmt(limMw, limDp) }), noteAr: E.t('pwContractedMwCap', { v: fmt(limMw, limDp) }) })
      : null;
    const carbonT = (simPower && el.mtdKwh != null && b.co2KgPerKwh != null) ? el.mtdKwh * b.co2KgPerKwh / 1000 : null;
    /* A15: the five tiles one by one, so the widget canvas can place each (powerParts); the page joins them as before */
    const heroTiles = simPower ? [
      hero('pwCurrentCons', E.t('pwCurrentCons'), loadShown != null ? E.t('pwAboveChip') : '', loadShown != null ? 'warn' : '', nd(loadShown,1), loadShown != null ? loadUnit : '', E.t('pwBaselineKwCap',{v:fmt(el.baselineKw,1)}), el.currentKw != null && p.heroCharts && p.heroCharts.current ? bullet(p.heroCharts.current,'L') : ''),
      hero('pwMtd', E.t('pwMtd'), window.INJECTED_PROJECT_CONFIG?.dashboard?.mode === 'hybrid' && !E.data.liveCards?.pwMtd ? '' : E.t('pwLiveCap'), 'ok', nd(mtdShown, heroDp), mtdShown != null ? mtdUnit : '', E.t('capMainMeters',{time:b.asOf||''})+' · '+E.t('pwFcstEod',{v:m.todayForecastEodMwh == null ? E.t('emptyDash') : fmt(m.todayForecastEodMwh * 1000, 1)}), monthChart ? spark(monthChart) : ''),
      hero('pwPrevMonth', E.t('pwPrevMonth'), '', '', nd(p.prevMonthKwh, heroDp), 'kWh', E.t('pwPrevMonthCap')),
      hero('pwCarbon', E.t('pwCarbon'), '', '', carbonLive ? nd(el.carbonKgH,1) : nd(carbonT,1), carbonLive ? 'kg' : (carbonT != null ? 't' : ''), carbonLive ? '' : (carbonT != null ? E.t('pwCarbonMtd',{r:fmt(b.co2KgPerKwh,2)}) : '')),
      hero('pwPeak', E.t('pwPeak'), peakUnit === 'MW' && peakPctMw != null ? E.t('pwPctLimit',{p:peakPctMw}) : '', peakUnit === 'MW' && peakPctMw != null ? 'crit' : '', nd(peakUnit === 'MW' ? peakMw : peakKw, peakDp), (peakUnit === 'MW' ? peakMw : peakKw) != null ? peakUnit : '', peakUnit === 'MW' && limMw != null ? E.t('pwContractedMwCap',{v:fmt(limMw,limDp)}) : '', peakUnit === 'MW' && simPeakChart ? bullet(simPeakChart,'P') : '', p.peakStatus),
    ] : [
      hero('pwCurrentCons', E.t('pwCurrentCons'), loadShown != null ? E.t('pwAboveChip') : '', loadShown != null ? 'warn' : '', nd(loadShown,1), loadShown != null ? loadUnit : '', E.t('pwBaselineKwCap',{v:fmt(el.baselineKw,1)}), el.currentKw != null ? bullet(p.heroCharts.current,'L') : ''),
      hero('pwMtd', E.t('pwHeroNow.'+tr), '', '', nd(heroNow, 1), heroNow != null ? 'kWh' : '', (pickedName ? pickedName + ' · ' : '') + E.t('pwHeroNowCap.'+tr)),
      hero('pwPrevMonth', E.t('pwHeroPrev.'+tr), '', '', nd(heroPrev, 1), heroPrev != null ? 'kWh' : '', (pickedName ? pickedName + ' · ' : '') + E.t('pwHeroPrevCap.'+tr)),
      hero('pwCarbon', E.t('pwCarbon'), '', '', nd(carbonKgH,1), carbonKgH != null ? 'kg/h' : '', ''),
      hero('pwPeak', E.t('pwPeak'), peakPct != null ? E.t('pwPctLimit',{p:peakPct}) : '', peakPct != null ? 'crit' : '', nd(peakUnit === 'MW' ? peakMw : peakKw, peakDp), (peakUnit === 'MW' ? peakMw : peakKw) != null ? peakUnit : '', E.t('pwContractedLine',{v:fmt(contractedKw,0)}), peakKw != null ? bullet(p.heroCharts.peak,'P') : '', p.peakStatus),
    ];
    const heroRow = `<div class="pwhero">
      ${heroTiles.join('\n      ')}
    </div>`;
    const zhAll = { hourly: p.zoneLast24, today: p.zoneHourly, weekly: p.zoneWeekly, monthly: p.zoneMonthly };
    /* a board with no reading is missing (--), never 0 kWh */
    const lastVal = z => (z && z.length && z[z.length-1] != null) ? Number(z[z.length-1]) : null;
    const sumVal = z => (z||[]).some(v => v != null) ? (z||[]).reduce((a,v)=>a+(Number(v)||0),0) : null;
    const boardNames = (p.zones && p.zones.length) ? p.zones : p.boards.map(x=>x[0]);
    const boardLoads = tr === 'monthly' && p.zoneMTD ? p.zoneMTD
      : tr === 'weekly' && p.zoneWTD ? p.zoneWTD
      : tr === 'today' && zhAll.today && zhAll.today[0] && zhAll.today[0].length ? zhAll.today.map(sumVal)
      : tr === 'hourly' && zhAll.hourly && zhAll.hourly[0] && zhAll.hourly[0].length ? zhAll.hourly.map(lastVal)
      : (p.zoneLast24 && p.zoneLast24[0] && p.zoneLast24[0].length ? p.zoneLast24.map(lastVal)
        : p.boards.map(x => x[1] == null ? null : Number(x[1])));
    let boards = boardNames.map((name,i2) => [name, boardLoads[i2] == null ? null : boardLoads[i2]]);
    /* Today's sample page reads the board snapshot in kW. Other ranges stay on the metered kWh series. */
    const simKw = simPower && tr === 'today' && Array.isArray(p.boards) && p.boards.length && p.boards.every(x => Array.isArray(x));
    if (simKw) boards = p.boards.map(x => [x[0], x[1] == null ? null : Number(x[1])]);
    const totKwh = boards.reduce((a,x)=>a+(Number(x[1])||0),0);
    const magnitude = boards.reduce((a,x)=>a+Math.abs(Number(x[1])||0),0);
    const hasNegative = boards.some(x => Number(x[1]) < 0);
    const dbEmpty = boards.every(x => x[1] == null);
    const hues = p.zoneHues && p.zoneHues.length ? p.zoneHues : ['#4EA3E8','#F0A93B','#45C79A','#E48FC4','#A78BFA','#E06C75'];
    const dbWhen = E.t('pwDbWhen.'+tr);
    const dbTot = dbEmpty ? '--' : fmt(totKwh, 1);
    const C2 = 2*Math.PI*58;
    let cum = 0;
    const dsegs = boards.map((x,i2)=>{
      const f = magnitude ? Math.abs(Number(x[1])||0)/magnitude : 0;
      const s2 = { c: hues[i2] || '#94A3B8',
        dash: `${(f*C2).toFixed(2)} ${(C2-f*C2).toFixed(2)}`, off: (-cum*C2).toFixed(2) };
      const aMid = (cum + f/2)*2*Math.PI - Math.PI/2;
      s2.lx = (50 + 36*Math.cos(aMid)).toFixed(2);
      s2.ly = (50 + 36*Math.sin(aMid)).toFixed(2);
      s2.pct = Math.round(f*100);
      cum += f;
      return s2;
    });
    const shareCap = hasNegative ? E.t('pwDbShareMagnitude', { when: dbWhen, v: fmt(magnitude, 1), u: simKw ? 'kW' : 'kWh' })
      : simKw ? E.t('pwDbShareMw', { mw: fmt(totKwh / 1000, 2) }) : E.t('pwDbShareCap', { when: dbWhen, v: dbTot });
    const dbSub = simKw ? E.t('pwDbSubMw', { n: boards.length, mw: fmt(totKwh / 1000, 2) }) : E.t('pwDbSub', { n: boards.length, v: dbTot, when: dbWhen });
    const chartAttrs = id => kpiAttrs('widget.power.' + id);
    const share = `<article class="pwwidget"${chartAttrs('share')}>
      <div class="pwwh"><span class="alcardt" data-dashboard-kpi-label>${esc(E.t('pwDbShare'))}</span>
        <span class="alcardm">${esc(shareCap)}</span>${window.EKO_A.chrome(E)}</div>
      <div class="dnwrap"><svg viewBox="0 0 160 160" aria-hidden="true">
        ${dsegs.map(s2=>`<circle cx="80" cy="80" r="58" fill="none" stroke="${s2.c}" stroke-width="30" stroke-dasharray="${s2.dash}" stroke-dashoffset="${s2.off}" transform="rotate(-90 80 80)"/>`).join('')}</svg>
        ${magnitude ? dsegs.filter(s2 => s2.pct).map(s2=>`<span class="dnlbl" style="left:${s2.lx}%;top:${s2.ly}%">${s2.pct}%</span>`).join('') : ''}</div>
      <div class="dnleg">${boards.map((x,i2)=>`<span class="dnlegit"><i style="background:${hues[i2]}"></i>${esc(x[0])}</span>`).join('')}</div></article>`;
    const totalMax = Math.max(0, ...boards.map(x=>Math.abs(Number(x[1])||0)));
    const db = `<article class="pwwidget"${chartAttrs('boards')}>
      <div class="pwwh"><span class="alcardt" data-dashboard-kpi-label>${esc(E.t('pwDb'))}</span>
        <span class="alcardm">${esc(dbSub)}</span>${window.EKO_A.chrome(E)}</div>
      <div class="dblist grow">${boards.map((x,i2) =>
        `<button class="dbrow" data-act="pwBoard" data-i="${i2}" data-on="${String(E.state.pwBoard)===String(i2)}"><span class="dbid">${esc(x[0])}</span>
          <span class="dbbar"><span style="width:${totalMax?((Math.abs(Number(x[1])||0)/totalMax*100).toFixed(1)):0}%;background:${hues[i2]}"></span></span>
          <span class="dbkw">${x[1]==null?'--':(fmt(Number(x[1]), simKw ? 0 : 1)+(simKw ? ' kW' : ' kWh'))}</span>${icon('chevR',12)}</button>`).join('')}</div></article>`;
    /* no board mapped for this project: say so, never an empty donut or 0 kWh rows */
    const noBoards = (titleKey, id) => `<article class="pwwidget"${chartAttrs(id)}><div class="pwwh"><span class="alcardt" data-dashboard-kpi-label>${esc(E.t(titleKey))}</span></div><p class="alempty" data-testid="pw-boards-unset">${esc(E.t('pwDbNotConfigured'))}</p></article>`;
    let zh = (zhAll[tr] && zhAll[tr][0]) ? zhAll[tr] : [[]];
    let zhHues = hues;
    let zhNames = boardNames;
    if (boardIdx >= 0 && zh[boardIdx]) {
      zh = [zh[boardIdx]];
      zhHues = [hues[boardIdx] || '#4EA3E8'];
      zhNames = [boardNames[boardIdx]];
    }
    const hours = (zh[0] && zh[0].length) || 0;
    let stackMin = 0, stackMax = 0;
    for(let h2=0;h2<hours;h2++){
      let above = 0, below = 0;
      zh.forEach(z => {
        const value = Number(z[h2]) || 0;
        above += Math.max(0, value);
        below += Math.min(0, value);
      });
      stackMax = Math.max(stackMax, above);
      stackMin = Math.min(stackMin, below);
    }
    const trendScale = chartScale(stackMin, stackMax);
    const step = hours ? 100/hours : 100, bw = step*0.6;
    const xLabels = (p.trendX && p.trendX[tr] && p.trendX[tr].length)
      ? p.trendX[tr]
      : (tr==='weekly' || tr==='monthly'
        ? (zh[0]||[]).map((_,i2)=>String(i2+1))
        : Array.from({length:hours},(_,i2)=>(i2%2===0)?String(i2).padStart(2,'0'):''));
    const zoneName = i2 => zhNames[i2] || (ar ? (p.zonesAr[i2]||p.zones[i2]) : p.zones[i2]);
    const nv = (v, d2) => fmt(v, d2 == null ? 1 : d2);
    const chtipAttr = payload => encodeURIComponent(JSON.stringify(payload));
    const hitCell = (label, unit, rows) =>
      `<span class="chhit39" data-chtip="${chtipAttr({ t: label, u: unit, rows })}"></span>`;
    let bars = '', hits = '';
    for(let h2=0;h2<hours;h2++){
      let above = 0, below = 0;
      const rows = [];
      zh.forEach((z,zi) => {
        const val = z[h2] == null ? null : Number(z[h2]);
        if (val != null && Number.isFinite(val)) {
          const start = val < 0 ? below : above;
          const end = start + val;
          if (val < 0) below = end;
          else above = end;
          const y = trendScale.y(Math.max(start, end));
          const height = Math.abs(trendScale.y(end) - trendScale.y(start));
          bars += `<rect x="${(h2*step+step*0.2).toFixed(2)}" y="${y.toFixed(2)}" width="${bw.toFixed(2)}" height="${height.toFixed(2)}" fill="${zhHues[zi]}"${zi===zh.length-1?' rx="0.6"':''}/>`;
        }
        rows.push({ c: zhHues[zi], n: zoneName(zi), v: nv(val) });
      });
      hits += hitCell(xLabels[h2] || '', 'kWh', rows);
    }
    const grid39 = [0,25,50,75,100].map(y=>`<line x1="0" x2="100" y1="${y}" y2="${y}" stroke="var(--bd1)" stroke-width="1"${y===100?'':' stroke-dasharray="2 3"'} vector-effect="non-scaling-stroke"/>`).join('');
    const yTicks = trendScale.ticks(5);
    const seg = (k,v) => `<button class="seg" data-on="${tr===v}" data-act="pwTrendRange" data-v="${v}">${esc(E.t(k))}</button>`;
    const xAxis = n => {
      const cols = Math.max(n, xLabels.length, 1);
      const labs = Array.from({length: cols}, (_,i2) => xLabels[i2] || '');
      return `<div class="chx39" style="grid-template-columns:repeat(${cols},minmax(0,1fr))">${labs.map(t2=>`<span>${esc(t2)}</span>`).join('')}</div>`;
    };
    const todayTo = (tr==='today' && hours) ? String(Math.max(0, hours-1)).padStart(2,'0')+':00' : (b.asOf || '');
    const weekRange = p.weekRange || ((xLabels[0] || '') + (xLabels.length ? '–' + xLabels[xLabels.length - 1] : ''));
    const enCap0 = tr==='hourly' ? E.t('pwEnSubHourly')
      : tr==='weekly' ? E.t('pwEnSubWeekly',{range:weekRange})
      : tr==='monthly' ? E.t('pwEnSubMonthly',{from:xLabels[0]||'',to:xLabels[xLabels.length-1]||''})
      : E.t('pwEnSub',{t:todayTo});
    const enCap = boardIdx >= 0 && zhNames[0] ? zhNames[0] + ' · ' + enCap0 : enCap0;
    const entrend = `<article class="pwwidget pw-energy-trend"${chartAttrs('trend')}>
      <div class="pwwh"><span class="alcardt" data-dashboard-kpi-label>${esc(E.t('pwEnTrend'))}</span>
        <span class="alcardm">${esc(enCap)}</span>
        <span class="row segbox msA">${seg('rangeHourly','hourly')}${seg('rangeToday','today')}${seg('rangeWeekly','weekly')}${seg('rangeMonthly','monthly')}</span>${window.EKO_A.chrome(E)}</div>
      <div class="ch39"><div class="chy39">${yTicks.map(v=>`<span>${v}</span>`).join('')}</div>
        <div class="chcol39">
          <div class="chplot39"><svg viewBox="0 0 100 100" preserveAspectRatio="none">${grid39}${bars}<line x1="0" x2="100" y1="${trendScale.zero}" y2="${trendScale.zero}" stroke="var(--bd2)" vector-effect="non-scaling-stroke"/></svg>
            ${hours ? `<div class="chhits39">${hits}</div>` : ''}</div>
          ${xAxis(hours)}</div></div>
      <div class="pwlegend">${zhNames.map((z,i2)=>`<span><i class="zdot" style="background:${zhHues[i2]}"></i>${esc(z)}</span>`).join('')}</div></article>`;
    const { kpiOrder, hiddenKpis } = window.INJECTED_PROJECT_CONFIG?.dashboard || {};
    const layoutChanged = [kpiOrder, hiddenKpis].some(items => items?.some(id => id.startsWith('widget.power.')));
    const renderPower = peak => `<div class="pwarea" data-pg="power">
      <div class="pwheadrow">
        <div><span class="alcardt pgtitle">${esc(E.t('pwTitle'))}</span>
          <span class="alcardm"> ${esc(E.t('pwSub'))}</span></div>
        <span class="msA row gap6">
          <button class="btnG btnSm" data-act="goPage" data-page="power-model" data-sub="power">${esc(E.t('modelView'))}</button></span>
      </div>
      ${heroRow}
      <div class="pwgrid pg39" data-peak-trend="${peak ? 'shown' : 'hidden'}"${layoutChanged ? ' data-configured-widgets' : ''}>${boards.length ? share : noBoards('pwDbShare', 'share')}${entrend}${boards.length ? db : noBoards('pwDb', 'boards')}${peak}</div>
      ${mvRow(E)}
    </div>`;
    const parts = peak => ({ tiles: heroTiles, share: boards.length ? share : noBoards('pwDbShare', 'share'), entrend, db: boards.length ? db : noBoards('pwDb', 'boards'), peak,
      boards: boards.map((x, i2) => ({ name: x[0], kw: x[1], hue: hues[i2] || '#94A3B8', pct: magnitude ? Math.round(Math.abs(Number(x[1]) || 0) / magnitude * 100) : 0 })) });
    if (window.EKO_ADNOC) return partsOnly ? parts('') : renderPower('');

    const pkCap = (simPower && tr === 'today') ? E.t('pwPeakSub15')
      : tr==='hourly' ? E.t('pwPeakSubHourly')
      : tr==='weekly' ? E.t('pwPeakSubWeekly',{range:weekRange})
      : tr==='monthly' ? E.t('pwPeakSubMonthly',{from:xLabels[0]||'',to:xLabels[xLabels.length-1]||''})
      : E.t('pwPeakSub',{t:todayTo});
    const psAll = { hourly: p.peakLast24, today: p.peakSeries, weekly: p.peakWeekly, monthly: p.peakMonthly };
    const simPeakMw = simPower && tr === 'today' && !p.peakFromFin && Array.isArray(p.peakSeriesMw) && p.peakSeriesMw.length;
    const ps = simPeakMw ? p.peakSeriesMw : ((psAll[tr] && psAll[tr].length) ? psAll[tr] : []);
    const pkUnit = simPeakMw ? 'MW' : 'kW';
    const n3 = ps.length;
    const peakVals = ps.filter(v => v != null && isFinite(Number(v))).map(Number);
    const peakAvg = peakVals.length ? peakVals.reduce((a2,v)=>a2+v,0)/peakVals.length : 0;
    const livePeak = peakVals.length ? Math.max(...peakVals) : 0;
    const contract = simPeakMw ? limMw : m.contractedKw;
    const niceMax = v => {
      if(!(v > 0)) return 1;
      const mag = Math.pow(10, Math.floor(Math.log10(v)));
      const n = v / mag;
      const nice = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
      return nice * mag;
    };
    const peakMin = Math.min(0, contract ?? 0, ...peakVals);
    const peakMax = Math.max(0, contract ?? 0, livePeak);
    const peakScale = chartScale(peakMin < 0 ? -niceMax(-peakMin * 1.15) : 0, peakMax > 0 ? niceMax(peakMax * 1.15) : 0);
    const pty = peakScale.y;
    const xAt = i2 => n3 ? ((i2 + 0.5) / n3 * 100) : 0;
    const pkSegs = [];
    let pkSeg = [];
    ps.forEach((v,i2) => {
      if (v == null || !isFinite(Number(v))) { if (pkSeg.length > 1) pkSegs.push(pkSeg.join(' ')); pkSeg = []; return; }
      pkSeg.push(`${xAt(i2).toFixed(2)},${pty(Number(v)).toFixed(2)}`);
    });
    if (pkSeg.length > 1) pkSegs.push(pkSeg.join(' '));
    const pts3 = pkSegs.join(' ');
    const yC = contract != null ? pty(contract) : 0;
    const yA = pty(peakAvg);
    let pkHits = '';
    for(let i2=0;i2<n3;i2++){
      const label = xLabels[i2] || '';
      const val = ps[i2] == null || !isFinite(Number(ps[i2])) ? '--' : nv(Number(ps[i2]));
      pkHits += hitCell(label, pkUnit, [{ c: '#4EA3E8', n: E.t('pwPeak'), v: val }]);
    }
    const pTicks = peakScale.ticks(5);
    const peak = `<article class="pwwidget"${chartAttrs('peak')}>
      <div class="pwwh"><span class="alcardt" data-dashboard-kpi-label>${esc(E.t('pwPeakTrend'))}</span>
        <span class="alcardm">${esc(pkCap)}</span>${window.EKO_A.chrome(E)}</div>
      <div class="ch39"><div class="chy39">${pTicks.map(v=>`<span>${v}</span>`).join('')}</div>
        <div class="chcol39">
        <div class="chplot39">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none">
            <defs><linearGradient id="pwpkG" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#4EA3E8" stop-opacity="0.25"/><stop offset="100%" stop-color="#4EA3E8" stop-opacity="0"/></linearGradient></defs>
            ${grid39}
            ${contract != null ? `<rect x="0" y="0" width="100" height="${Math.max(0,yC).toFixed(2)}" fill="rgba(214,69,69,0.12)"/>` : ''}
            ${peakVals.length ? `<line x1="0" x2="100" y1="${yA.toFixed(2)}" y2="${yA.toFixed(2)}" stroke="var(--chTx)" stroke-width="1" stroke-dasharray="4 3" vector-effect="non-scaling-stroke"/>` : ''}
            <line x1="0" x2="100" y1="${peakScale.zero}" y2="${peakScale.zero}" stroke="var(--bd2)" vector-effect="non-scaling-stroke"/>
            ${pkSegs.map(seg => { const pts = seg.split(' '); const x0 = pts[0].split(',')[0]; const x1 = pts[pts.length-1].split(',')[0]; return `<polygon points="${x0},${peakScale.zero} ${seg} ${x1},${peakScale.zero}" fill="url(#pwpkG)"/><polyline points="${seg}" fill="none" stroke="#4EA3E8" stroke-width="2" vector-effect="non-scaling-stroke"/>`; }).join('')}
            ${ps.map((v, i2) => v != null && isFinite(Number(v)) && (i2 === 0 || ps[i2 - 1] == null) && (i2 === n3 - 1 || ps[i2 + 1] == null)
              ? `<circle cx="${xAt(i2).toFixed(2)}" cy="${pty(Number(v)).toFixed(2)}" r="1.8" fill="#4EA3E8"/>` : '').join('')}
            </svg>
          ${n3 ? `<div class="chhits39">${pkHits}</div>` : ''}
          ${contract != null ? `<span class="pkband39">${esc(simPeakMw ? E.t('pwContractedMwCap',{v:fmt(contract,limDp)}) : E.t('pwContractedLine',{v:fmt(contract,1)}))}</span>` : ''}
          ${peakVals.length ? `<span class="pkavg39" style="top:${yA.toFixed(1)}%">${esc(simPeakMw ? E.t('pwAvgLineMw',{v:fmt(peakAvg,2)}) : E.t('pwAvgLine',{v:fmt(peakAvg,1)}))}</span>` : ''}
        </div>
        ${xAxis(Math.max(n3, hours))}</div></div>
      <span class="ovkcap">${esc(E.t('pwPenalty'))}</span></article>`;
    return partsOnly ? parts(peak) : renderPower(peak);
  }
  /* D96: the M&V row declared by the layout document (powerMv widget) */
  function mvRow(E){
    const doc = window.EKO_LAYOUTS[E.state.pageId] || {};
    const w = (doc.widgets || []).find(x => x.type === 'powerMv'); if(!w) return '';
    const cards = ((w.binding || {}).cards || []).map(k => {
      if(k === 'meterStatus') return window.EKO_MT.panel(E, 'widget.power.meters');
      if(k !== 'baselineVsActual') return '';
      const id = 'widget.power.baseline';
      return E.data.power.bva ? window.EKO_BVA.card(E, id)
        : `<article class="alcard"${kpiAttrs(id)}><div class="alcardh"><span class="alcardt" data-dashboard-kpi-label>${esc(E.t('bvaTitle'))}</span></div><p class="alempty" data-testid="bva-unset">${esc(E.t('bvaNotConfigured'))}</p></article>`;
    }).join('');
    return `<div class="mvgrid" data-layout="${esc((w.binding || {}).layout || 'side')}">${cards}</div>`;
  }

  /* Consumption model sub-view panel (D39 — the mock's "Model view"): four
     metric rows with h22 bullets, the zones-today list and the waste chip. */
  function consModelPanel(E){
    const p = E.data.power, sv = p.subview, ar = E.lang === 'ar';
    if (!sv) return `<div class="cmpanel"><p class="alempty" data-testid="pw-model-unset">${esc(E.t('pwModelNotConfigured'))}</p></div>`;   /* real mode: no model for this project */
    const mrow = (lbl, val, note, svg2) =>
      `<div class="cmrow"><div class="cmhead"><span class="cmlbl">${esc(lbl)}</span>
        <span class="cmval">${val}</span><span class="cmnote">${esc(note)}</span></div>${svg2||''}</div>`;
    const bulletS = (bands, vSegs, tickPct) =>
      `<svg class="cmbullet">${bands.map(b2=>`<rect x="${b2[0]}%" y="8" width="${b2[1]-b2[0]}%" height="8" fill="${b2[2]}"/>`).join('')}
        ${vSegs.map((s2,i2)=>`<rect x="${s2[0]}%" y="10" width="${(s2[1]-s2[0]).toFixed(1)}%" height="4"${i2===0?' rx="2"':''} fill="${s2[2]}"/>`).join('')}
        <line x1="${tickPct}%" x2="${tickPct}%" y1="5" y2="19" stroke="var(--chTx)" stroke-width="1.25"/></svg>`;
    const bPct = +(sv.baselineKw/sv.scaleMaxKw*100).toFixed(1);
    const lPct = +(sv.loadNowKw/sv.scaleMaxKw*100).toFixed(1);
    const load = bulletS([[0,bPct,'var(--chTrack)'],[bPct,100,'var(--chBandWarn)']],
      [[0,bPct,'#4EA3E8'],[bPct,lPct,'#FFC53D']], bPct);
    const pPct = +(sv.peakKw/sv.limitKw*100).toFixed(1);
    const peak = bulletS([[0,80,'var(--chTrack)'],[80,95,'var(--chBandWarn)'],[95,100,'var(--chBandCrit)']],
      [[0,pPct,'#4EA3E8']], 100);
    const pfP = (v2)=>+((v2-sv.pfScale[0])/(sv.pfScale[1]-sv.pfScale[0])*100).toFixed(1);
    const pf = bulletS([[0,pfP(sv.pfTarget),'var(--chBandWarn)'],[pfP(sv.pfTarget),100,'var(--chTrack)']],
      [[0,pfP(sv.pf),'#FFC53D']], pfP(sv.pfTarget));
    const zrows = p.zones.map((z,i2)=>`<div class="cmzrow" data-act="none" role="button" tabindex="0">
        <span class="cmzdot" style="background:${p.zoneHues[i2]}"></span>
        <span class="cmzname">${esc(ar?(p.zonesAr[i2]||z):z)}</span>
        <span class="cmzval">${fmt(sv.zonesToday[i2][0])}</span>
        <span class="cmzpct">${sv.zonesToday[i2][1]}%</span></div>`).join('')
      + `<div class="cmzrow"><span class="cmzname">${esc(E.t('totalMetered'))}</span>
        <span class="cmzval">${fmt(sv.totalMwh * 1000, 0)} kWh</span><span class="cmzpct">100%</span></div>`;
    const openBtn = `<button class="btnP btnSm" data-act="goPage" data-page="power" data-sub="power">${esc(E.t('openAnalytics'))}</button>`;
    return modShell(E, E.t('subPower'), '', openBtn,
      mrow(E.t('cmLoadNow'), `${fmt(sv.loadNowKw,1)} <i class="cmunit">kW</i>`, E.t('cmBaseline',{v:sv.baselineKw}), load)
      + mrow(E.t('cmPeakToday'), `${fmt(sv.peakKw,1)} <i class="cmunit">kW</i>`, E.t('cmLimit',{v:sv.limitKw}), peak)
      + mrow(E.t('cmPf'), fmt(sv.pf,1), E.t('cmTarget',{v:sv.pfTarget}), pf)
      + mrow(E.t('cmAvoid'), `<span class="cWarn2">AED ${fmt(sv.avoidAed,1)}</span>`, `${fmt(sv.avoidKwh,1)} kWh`)
      + `<div class="cmzhead">${esc(E.t('zonesToday'))}</div>${zrows}
      <div class="cmwarn"><span class="cmwdot"></span>
        <span class="cmwtxt">${esc(E.t('wasteWarnN',{n:sv.warnN}))} \u00b7 <span class="tMonoS">AED ${fmt(sv.warnAed,1)}</span></span>
        <button class="cmwview" data-act="goPage" data-page="power" data-sub="power">${esc(E.t('viewW'))}</button></div>`);
  }

  /* ---------------------------- register table ----------------------------- */
  function registerTable(E, binding){
    const s = E.state, t = E.t.bind(E);
    let rows = E.data.assets.slice();
    const q = (s.regQ||'').toLowerCase();
    if(q) rows = rows.filter(r => r.id.toLowerCase().includes(q) || String(r.typeEn || '').toLowerCase().includes(q));
    if(s.regStF) rows = rows.filter(r => r.st === s.regStF);
    if(s.regSysF) rows = rows.filter(r => (r.alarms||[]).some(id => E.alarm(id).fam === s.regSysF));
    if(s.regSevF) rows = rows.filter(r => (r.alarms||[]).some(id => E.alarm(id).sev === s.regSevF));
    if(s.regSort){
      const dir = s.regSortDir === 'desc' ? -1 : 1;
      const ord = { alarm:0, stale:1, ok:2 };
      rows.sort((a,b2) => s.regSort==='st' ? (ord[a.st]-ord[b2.st])*dir
        : s.regSort==='wos' ? (a.wos-b2.wos)*dir
        : String(a[s.regSort]).localeCompare(String(b2[s.regSort]))*dir);
    }
    const th = (k, lbl, filt) => `<th data-act="regSort" data-k="${k}" aria-sort="${s.regSort===k?(s.regSortDir==='desc'?'descending':'ascending'):'none'}">
      ${esc(t(lbl))} <span class="sortglyph">↕</span>${filt?` <span class="sortglyph">▾</span>`:''}</th>`;
    const chipFor = r => {
      const c = { critical:0, high:0, medium:0 };
      (r.alarms || []).forEach(id => { const a = E.alarm(id); if (a && c[a.sev] != null) c[a.sev]++; });
      const chips = ['critical','high','medium'].filter(s => c[s]).map(s => `<span class="statchip" data-sev="${s}">${c[s]} ${esc(t('rib'+s[0].toUpperCase()+s.slice(1)))}</span>`).join('');
      if (chips) return `<span class="regsevs">${chips}</span>`;
      if (r.st === 'stale') return `<span class="statchip" data-sev="stale">${esc(t('chipStale',{h:r.staleH}))}</span>`;
      if (r.st === 'alarm') return `<span class="statchip" data-sev="high">${esc(t('dgv.alarm'))}</span>`;
      return `<span class="tCap">${esc(t('stNormal'))}</span>`;
    };
    const woCell = r => !r.wost ? `<span class="tCap">${esc(t('emptyDash'))}</span>`
      : `<span class="row gap6"><span class="wodot" data-st="${r.wost}"></span>${esc(t('wo'+r.wost[0].toUpperCase()+r.wost.slice(1)))}</span>`;
    const staleN = E.data.assets.filter(r=>r.st==='stale').length;
    return `<section class="regwrap" aria-label="${esc(t('regTitle'))}">
      <div class="regbar">
        <div><div class="modtitle">${esc(t('modAssets'))}</div>
          <span class="alcardt">${esc(t('regHead'))}</span>
          <span class="alcardm"> ${esc(t('regConnected',{n:rows.length,total:fmt(E.data.registerTotal,0)}))} </span>
          <button class="alcardm statlink" data-act="regStF" data-v="stale" data-on="${s.regStF==='stale'}">${esc(t('regStaleN',{n:staleN}))}</button></div>
        <input class="regsearch msA" data-act="regQ" value="${esc(s.regQ||'')}" placeholder="${esc(t('regSearchPh'))}" aria-label="${esc(t('regSearchPh'))}">
        ${s.regSysF?`<button class="chip" data-on="true" data-act="regSysClear">${esc((f=>f?(E.lang==='ar'?f.ar:f.en):s.regSysF)(E.data.families.find(x=>x.id===s.regSysF)))} ${icon('x',10)}</button>`:''}
        ${s.regSevF?`<button class="chip" data-on="true" data-act="regSevClear">${esc(t('rib'+s.regSevF[0].toUpperCase()+s.regSevF.slice(1)))} ${icon('x',10)}</button>`:''}
        <button class="btnG btnSm" data-act="none">${esc(t('viewsW'))} ${icon('chevD',11)}</button>
      </div>
      <div class="regscroll"><table class="reg">
        <thead><tr>${th('id','colAssetId')}${th('st','colStatus',true)}${th('floor','colFloor',true)}${th('wos','colWos')}<th>${esc(t('colWoStatus'))}</th><th></th></tr></thead>
        <tbody>${rows.map(r => `<tr data-act="openAsset" data-asset="${esc(r.id)}" data-tab="alarms" data-on="${s.assetSel===r.id}" tabindex="0">
          <td class="mono">${esc(r.id)}</td><td>${chipFor(r)}</td>
          <td>${esc(r.floor)}</td>
          <td class="mono" data-act="openAsset" data-asset="${esc(r.id)}" data-tab="workorder">${r.wos||t('emptyDash')}</td><td data-act="openAsset" data-asset="${esc(r.id)}" data-tab="workorder">${woCell(r)}</td>
          <td><span class="cT3">${icon('dots',13)}</span></td></tr>`).join('')}
        </tbody></table></div></section>`;
  }

  /* Brand slot (D54): the top-bar mark comes from site.brand — both colour
     marks render and the theme attribute shows one (no re-render on theme
     change); the mono mark is the print variant and the co-brand lockup's
     EKO mark. Brand names stay Latin (i18n law); only "powered by" is a
     string. */
  function brandLogo(E){
    const b = E.data.brand || {};
    const L = b.logo || {};
    const name = b.name || 'EKO';
    const img = (k, cls) => L[k] ? `<img class="${cls}" data-on="${k}" src="${esc(L[k])}" alt="" draggable="false">` : '';
    const partner = b.partner && b.partner.logo
      ? `<img class="brandpartner" src="${esc(b.partner.logo)}" alt="${esc(b.partner.name||'')}"><span class="brandby">${esc(E.t('poweredBy'))}</span>${img('mono','brandimg')}`
      : '';
    /* No file configured -> the wordmark text (white-label fallback); the
       slot itself is a fixed box, so any aspect ratio scales INSIDE it and
       the breadcrumb never moves. */
    const marks = (L.light || L.dark)
      ? img('light','brandimg') + img('dark','brandimg') + img('mono','brandimg')
      : `<span class="wordmark">${esc(name)}</span>`;
    return `<a class="brandslot" href="#" data-act="goMod" data-mod="overview" data-page="marsa-overview" aria-label="${esc(name)}" data-partner="${partner?1:0}">
      ${partner || marks}</a>`;
  }

  /* Work-order morph button (D47): ONE footprint, three states - idle
     "+ Work order", raising (spinner, disabled, width locked), raised
     ("check WO-2341" green chip that OPENS the Activity tab). The long
     confirmation sentence lives in the toast and the tooltip, never in the
     row - so the pill row and the phone footer never reflow. */
  function woBtn(E, id){
    const t = E.t.bind(E);
    const phase = (E.state.woPhase||{})[id];
    const done = E.state.woRaised[id];
    if(phase === 'raising')
      return `<button class="btnG btnSm wobtn" disabled aria-busy="true">
        <span class="wospin" aria-hidden="true"></span>${esc(t('woRaising'))}</button>`;
    if(done)
      return `<button class="btnG btnSm wobtn wodone" data-born="${E.state.woBorn===id?1:0}"
        data-act="woOpen" data-asset="${esc(id)}"
        data-tip="${esc(t('woRaised',{id:done}))} \u2014 ${esc(t('apActivityTab'))}">
        <svg class="wocheck" width="12" height="12" viewBox="0 0 24 24" fill="none"
          stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
          <path d="M20 6 9 17l-5-5"/></svg>${esc(done)}</button>`;
    return `<button class="btnG btnSm wobtn" data-act="cwo" data-asset="${esc(id)}">+ ${esc(t('apWoBtn'))}</button>`;
  }

  /* ------------------------------ asset panel ------------------------------
     Reference anatomy (D43 rulings): header = asset CODE + chip + expand +
     close; context = location · zone · plain-language type; action pills
     Locate in 3D (primary) / Work order / CAFM (Analytics is a tab, dropped
     from pills); tabs Alarms / Analytics / O&M / Warranty (+ Control only when
     the data contract, site flag and role permit). Alarms holds FDD and open
     alarms; Analytics holds analog live values and the trend graph.
     Desktop has no footer; the PHONE SHEET keeps a sticky
     footer (intentional responsive divergence, logged). */
  /* The minimum the panel needs, built from the alarms that name the asset */
  function alarmAsAsset(E, id){
    const als = (E.data.alarms || []).filter(a => a.asset === id);
    if(!als.length) return null;
    const a = als[0];
    return { id, st:'alarm', alarms: als.map(x => x.id), params: [], activity: [],
      typeEn: a.locEn ? String(a.locEn).split(' · ')[0] : '', typeAr: a.locAr ? String(a.locAr).split(' · ')[0] : '',
      level: '', levelAr: '', zone: '', zoneAr: '' };
  }
  /* Catalog comes from /api/fin/documents. Family order in that file is the match order.
     A loaded list with no family hides fixture manuals. */
  function docToken(id, code) {
    const c = String(code || '').toUpperCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    /* A number may follow the code (FCU1-01, CU2); a letter may not (CUB, ERUPT). Before it, nothing alphanumeric (SCU, FCU for CU). */
    return !!c && new RegExp('(?:^|[^A-Z0-9])' + c + '(?:[^A-Z]|$)').test(id);
  }
  function docMatch(asset, fam) {
    const id = String(asset.id || '').toUpperCase();
    const type = String(asset.typeEn || '').toLowerCase();
    const tags = (asset.tags || []).map(t => String(t).toLowerCase());
    if ((fam.tags || []).some(t => { const n = String(t).toLowerCase(); return type === n || tags.indexOf(n) !== -1; })) return true;
    if ((fam.codes || []).some(c => docToken(id, c))) return true;
    if ((fam.types || []).some(p => p && type.indexOf(String(p).toLowerCase()) !== -1)) return true;
    if ((fam.names || []).some(p => p && id.indexOf(String(p).toUpperCase()) !== -1)) return true;
    return false;
  }
  function docFileUrl(d) {
    if (!d) return '';
    const ref = d.ref ? String(d.ref) : '';
    const cfg = window.DashboardData && window.DashboardData.config;
    /* Standalone is already on the FIN host, so the record file uses that session. */
    if (cfg && cfg.directMode && ref && cfg.project) {
      const rec = ref.charAt(0) === '@' ? ref.slice(1) : ref;
      return '/api/' + encodeURIComponent(cfg.project) + '/rec/' + encodeURIComponent(rec).replace(/%3A/gi, ':') + '/file';
    }
    if (ref) return '/api/fin/file?ref=' + encodeURIComponent(ref);
    const url = String(d.url || '');
    return url.indexOf('/api/fin/file?') === 0 ? url : '';
  }
  function docRowData(d) {
    if (!d || !(d.name || d.nameAr)) return null;
    return { tEn: d.name || d.nameAr, tAr: d.nameAr || d.name, meta: 'PDF', url: docFileUrl(d) };
  }
  /* Client rule: AC documents also cover FCU and CU units, ERV documents cover ERU units. Tried only when no
     family matches directly, so a project's own FCU or ERU family still wins. */
  const DOC_ALIAS = { AC: ['FCU', 'CU'], ERV: ['ERU'] };
  function docAliasMatch(asset, fam) {
    const id = String(asset.id || '').toUpperCase();
    const type = String(asset.typeEn || '').toLowerCase();
    const tags = (asset.tags || []).map(t => String(t).toLowerCase());
    const own = [...(fam.codes || []), ...(fam.tags || [])].map(w => String(w).toUpperCase());
    return own.some(w => (DOC_ALIAS[w] || []).some(a => type === a.toLowerCase() || tags.indexOf(a.toLowerCase()) !== -1 || docToken(id, a)));
  }
  function docsFor(E, asset) {
    const families = E.data && E.data.documents;
    if (!Array.isArray(families)) return null;
    const fam = families.find(f => docMatch(asset, f)) || families.find(f => docAliasMatch(asset, f)) || null;
    if (!fam) return { om: null, warranty: null };
    return { om: docRowData(fam.om), warranty: docRowData(fam.warranty) };
  }
  /* Same name rules as readFcuPoints. A blank or Null point is left off the panel. */
  function fcuFold(name) {
    return String(name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  }
  /* Same rule as findPoint in hvacGeometry: first point whose folded navName matches. */
  function fcuFind(points, test) {
    const list = Array.isArray(points) ? points : [];
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      const name = p && (p.navName != null ? p.navName : p[0]);
      if (name != null && test(fcuFold(name))) return p;
    }
    return null;
  }
  function fcuClean(value) {
    if (value == null) return null;
    const s = String(value).trim();
    if (!s || s === '—' || s === '--' || s === 'N/A' || /^null$/i.test(s)) return null;
    return s;
  }
  function alarmWorded(E, asset) {
    const norm = s => String(s == null ? '' : s).toLowerCase().replace(/\s+/g, ' ').trim();
    const texts = ((asset && asset.alarms) || []).map(id => E.alarm(id)).filter(Boolean)
      .reduce((all, a) => all.concat(a.plainEn, a.techEn), []).map(norm).filter(Boolean);
    return value => { const s = norm(value);
      return s.length >= 16 && texts.some(x => x.indexOf(s.slice(0, 48)) !== -1 || (x.length >= 16 && s.indexOf(x.slice(0, 48)) !== -1)); };
  }
  function fcuNumber(raw) {
    const m = String(raw).replace(/,/g, '').match(/-?\d+(?:\.\d+)?/);
    if (!m) return null;
    const n = parseFloat(m[0]);
    return Number.isFinite(n) ? n : null;
  }
  /* The unit is added only if the value lacks it */
  function fcuShown(raw, unit) {
    if (!raw) return null;
    if (/[a-zA-Z°%]/.test(raw)) return raw;
    const n = fcuNumber(raw);
    if (n != null && unit && raw.indexOf(unit.trim()) === -1) {
      const text = fmt(n, 1);
      return text + unit;
    }
    return raw;
  }
  function isFddNav(name) {
    const k = fcuFold(name);
    return k.indexOf('fdd') === 0 || k.indexOf('rule') === 0;
  }
  /* FIN's unit tag; never guessed from the name */
  function analogUnit(unit) {
    const u = String(unit || '').trim();
    return u ? ' ' + u : '';
  }
  /* The air-handler family as a whole word of the id or type: "MAHU-ANC09-BF-01" is MAHU,
     never AHU, and "ILIANA ECO-ANC09-BF-01" is the kitchen-exhaust ecology unit whatever
     type FIN gives it. FCU, AHU and FAHU use the generic analog rows. */
  function airKind(asset) {
    const s = (String(asset && asset.id || '') + ' ' + String(asset && asset.typeEn || '')).toUpperCase();
    const m = s.match(/(?:^|[^A-Z])(AHU|MAHU|FAHU|ECO)(?=[^A-Z]|$)/);
    return m ? m[1] : null;
  }
  /* The first of these folded point names (matched on the end) that has a value, and its point */
  function pointMatch(points, ...names) {
    for (const n of names) {
      const p = fcuFind(points, k => k.endsWith(n));
      const v = fcuClean(p && (p.text || (p.currentValue != null ? p.currentValue : p[2])));
      if (v != null) return { point: p, value: v };
    }
    return { point: null, value: null };
  }
  function pointVal(points, ...names) {
    return pointMatch(points, ...names).value;
  }
  /* A live parameter row. A point the backend's point control lets the dashboard change opens the point editor. */
  function liveRow(E, name, shown, point) {
    const ctl = point && point.control;
    /* the Medical card controls from its Control tab (owner, 26 Nov: Control is a separate tab), so its readings are read only */
    if (!ctl || !point.id || E.medicalLiveUi) return `<div class="aprow"><dt>${esc(name)}</dt><dd>${esc(shown)}</dd></div>`;
    const tip = E.t(ctl.role === 'setpoint' ? 'pcEditSetpointTip' : 'pcEditStatusTip');
    return `<div class="aprow apctlrow"><dt>${esc(name)}</dt><dd><button type="button" class="apctlval tipU" data-act="pointEditOpen" data-pt="${esc(point.id)}" data-tip="${esc(tip)}" aria-label="${esc(tip + ': ' + name)}">`
      + `${ctl.manual ? `<span class="apctlman">${esc(E.t('pcManual'))}</span>` : ''}<span>${esc(shown)}</span>${icon('pencil', 13)}</button></dd></div>`;
  }
  function pointShown(raw) {
    return fcuShown(raw, '') || '—';
  }
  /* Same names as readMauPoints. Every row is shown, a missing point as "—",
     so the panel says which MAHU points FIN is not sending. */
  function mauPointRows(E, asset) {
    if (airKind(asset) !== 'MAHU') return '';
    const points = (asset && asset.points) || [];
    if (!points.length) return '';
    const rows = [
      ['FA_DAMPER_STS', 'fadampersts'], ['PRE_FILTER', 'prefilter'], ['BAG_FILTER', 'bagfilter'],
      ['TEMP_BEFORE_HEATPIPE', 'tempbeforeheatpipe'], ['HUM_BEFORE_HEATPIPE', 'humbeforeheatpipe'],
      ['TEMP_AFTER_HEATPIPE', 'tempafterheatpipe'], ['HUM_AFTER_HEATPIPE', 'humafterheatpipe'],
      ['COOLING_VALVE_POS', 'coolingvalvepos'], ['COOLING_VALVE_CMD', 'coolingvalvecmd'],
      ['CHW_SUP_TEMP', 'chwsuptemp'], ['CHW_RET_TEMP', 'chwrettemp'],
      ['SF_VFD_RUN_STS', 'sfvfdrunsts'], ['SF_VFD_SPD_POS', 'sfvfdspdpos'], ['SF_TRIP_ALARM', 'sftripalarm'],
      ['SA_TEMP', 'satemp'], ['SA_TEMP_SP', 'satempsp'], ['SA_HUM', 'sahum'],
      ['SA_PRESSURE', 'sapressure'], ['SA_PRESSURE_SP', 'sapressuresp'],
    ];
    return rows.map(([label, ...names]) => {
      const m = pointMatch(points, ...names);
      return liveRow(E, label, pointShown(m.value), m.point);
    }).join('');
  }
  /* The Eko Hospital's FAHU overview. Only for a project whose Hospital graphics are on (its FIN project is ekoHospital, injected by the
     Studio), and only rows whose FIN point names are VERIFIED. EKO_FAHU_OVERVIEW stays empty until the real FAHU_01 point list confirms
     them, so nothing is added and the generic rows stand, as for every other project. Entries: [label, folded point name, ...]. */
  const EKO_FAHU_OVERVIEW = [];
  function fahuOverviewRows(E, asset) {
    const cfg = window.INJECTED_PROJECT_CONFIG;
    if (!(cfg && cfg.hospitalHvac === true) || !EKO_FAHU_OVERVIEW.length || airKind(asset) !== 'FAHU') return '';
    const points = (asset && asset.points) || [];
    if (!points.length) return '';
    return EKO_FAHU_OVERVIEW.map(([label, ...names]) => {
      const m = pointMatch(points, ...names);
      return liveRow(E, label, pointShown(m.value), m.point);
    }).join('');
  }
  /* Same names as readEcoPoints, in the order of its FIN page. COMMAN_ALARM is FIN's spelling. */
  function ecoPointRows(asset) {
    if (airKind(asset) !== 'ECO') return '';
    const points = (asset && asset.points) || [];
    if (!points.length) return '';
    const val = (...names) => pointVal(points, ...names);
    const rows = [
      ['BOX_FILTER', pointShown(val('boxfilter'))],
      ['2ND_STAGE_UV_ALARM', pointShown(val('2ndstageuvalarm'))],
      ['KEF_ON_STS', pointShown(val('kefonsts'))],
      ['PRE_FILTER', pointShown(val('prefilter'))],
      ['BAG_FILTER', pointShown(val('bagfilter'))],
      ['1ST_STAGE_UV_ALARM', pointShown(val('1ststageuvalarm'))],
      ['VFD_SPEED_POS', pointShown(val('vfdspeedpos'))],
      ['KEF_HOA', pointShown(val('kefhoa'))],
      ['KEF_TRIP_STS', pointShown(val('keftripsts'))],
      ['VFD_RUN_STS', pointShown(val('vfdrunsts'))],
      ['ALL_FILTER_ALARM', pointShown(val('allfilteralarm'))],
      ['COMMAN_ALARM', pointShown(val('commanalarm', 'commonalarm'))],
    ];
    return rows.map(row => `<div class="aprow"><dt>${esc(row[0])}</dt><dd>${esc(row[1])}</dd></div>`).join('');
  }
  function analogPointRows(E, asset) {
    const listed = Array.isArray(asset && asset.analog) ? asset.analog : null;
    const rows = [];
    const push = (name, raw, unit, point) => {
      const shown = fcuShown(fcuClean(raw), analogUnit(unit));
      if (shown) rows.push([name, shown, point]);
    };
    // data-map has already removed the alarm points; row[4] is the point when it can be changed
    if (listed && listed.length) {
      listed.forEach(p => {
        if (!p || !p[0] || isFddNav(p[0])) return;
        push(p[0], p[2], p[3], p[4]);
      });
    } else {
      const fromPts = (asset && asset.points) || [];
      if (fromPts.length) {
        fromPts.forEach(p => {
          if (!p || !p.reporting) return;
          if (isFddNav(p.navName)) return;
          const folded = fcuFold(p.navName);
          if (folded.indexOf('warrant') !== -1) return;
          push(p.navName, p.text || p.currentValue, p.unit, p);
        });
      } else {
        ((asset && asset.params) || []).forEach(p => {
          if (!p || !p[0] || isFddNav(p[0])) return;
          const folded = fcuFold(p[0]);
          if (folded.indexOf('warrant') !== -1) return;
          push(p[0], p[2], p[3]);
        });
      }
    }
    if (!rows.length) return '';
    return rows.map(row => liveRow(E, row[0], row[1], row[2])).join('');
  }
  function workOrderState(E){
    const configured = window.DashboardData?.config?.workorderExpr || window.INJECTED_PROJECT_CONFIG?.fin?.workorderExpr;
    return E.data?.workOrderState || (E.medicalLiveUi ? (configured ? 'pending' : 'off') : '');
  }
  function workOrderBody(E, r) {
    const t = E.t.bind(E);
    const orders = r.workOrders || [];
    const perKey = { D: 'woPerD', W: 'woPerW', M: 'woPerM', Y: 'woPerY', H: 'woPerH' };
    const period = code => {
      const key = perKey[String(code || '').toUpperCase()];
      return key ? t(key) : (code || '');
    };
    const row = (label, value) => {
      if (value == null || value === '' || value === '--') return '';
      return `<div class="aprow"><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`;
    };
    if (!orders.length) {
      const err = (E.data && E.data.workOrderError) || '';
      const st = workOrderState(E);
      const note = err ? `${t('apWoReadFail')} ${err}` : st === 'off' ? t('apWoOff') : st === 'pending' ? t('apWoPending') : t(r.equipId ? 'apWoNoRows' : 'apWoUnlinked');
      return `<p class="alempty">${esc(t('apWoEmpty'))}</p>`
        + (r.equipId ? row(t('apWoEquip'), r.equipId) : '')
        + `<p class="apnote">${esc(note)}</p>`;
    }
    const cards = orders.map(order => {
      const st = order.status === 'over' || order.status === 'due' ? order.status : 'sched';
      const stKey = st === 'over' ? 'woOver' : st === 'due' ? 'woDue' : 'woSched';
      return `<article class="apwocard">
        <div class="apwohead">
          <span class="tMono">${esc(order.id)}</span>
          <span class="row gap6"><span class="wodot" data-st="${st}"></span>${esc(order.statusText || t(stKey))}</span>
          ${order.type ? `<span class="tCap">${esc(order.type)}</span>` : ''}
        </div>
        ${row(t('apWoDesc'), order.description)}
        ${row(t('apWoEquip'), order.equipment)}
        ${row(t('apWoTag'), order.assetTag)}
        ${row(t('apWoPos'), order.position)}
        ${row(t('apWoOrg'), order.organization)}
        ${row(t('apWoDue'), order.dueDate)}
        ${row(t('apWoPeriod'), period(order.period))}
        ${row(t('apWoPm'), order.pmSchedule)}
        ${row(t('apWoCreated'), order.created)}
        ${row(t('apWoStart'), order.startDate)}
        ${row(t('apWoEnd'), order.endDate)}
      </article>`;
    }).join('');
    return cards + `<p class="apnote">${esc(t('apWoNote'))}</p>`;
  }

  function spLegend(E, spNow, unit){
    const t = E.t.bind(E);
    if (spNow == null) return `<span class="apcmpdot" data-k="sp"></span>${esc(t('apCmpSp'))}`;
    const u = unit ? (/^[°%]/.test(unit) ? unit : ' ' + unit) : '';
    return `<span class="apcmpdot" data-k="ref"></span>${esc(t('apCmpSpNow'))} <bdi class="tMono" dir="ltr">${esc(fmt(spNow, 1) + u)}</bdi>`;
  }
  function histChart(E, r, cmp){
    const t = E.t.bind(E), loc = E.lang === 'ar' ? 'ar-AE' : 'en-GB';
    const hist = cmp.hist, n = hist.length;
    const sel = E.state.apHist && E.state.apHist.id === r.id ? E.state.apHist.i : n - 1;
    const i = Math.max(0, Math.min(n - 1, sel)), day = hist[i];
    const siteDay = window.EKO_HEAT?.today?.() || new Date(E.nowMs()).toISOString().slice(0, 10);
    const today = Date.parse(siteDay + 'T00:00:00Z');
    const dateOf = (d, o) => new Date(d.t).toLocaleDateString(loc, Object.assign({ timeZone: 'UTC' }, o));
    const dayName = d => d.t === today ? t('apHistToday') : d.t === today - 864e5 ? t('apHistYesterday') : dateOf(d, { weekday: 'short', day: 'numeric', month: 'short' });
    const hh = h => String(h).padStart(2, '0');
    const groups = [];
    for (let h = 0; h < 24; h++) groups.push({ label: h % 3 ? '' : hh(h), tip: `${dayName(day)} ${hh(h)}:00`, a: day.a ? day.a[h] : null, b: day.b ? day.b[h] : null });
    const spNow = Number.isFinite(cmp.spNow) ? cmp.spNow : null;
    const bars = window.ekoCompareBars(groups, { unit: cmp.unit, fmt: v => fmt(v, 1), actLbl: t('apCmpActual'), spLbl: t('apCmpSp'), ref: spNow, refLbl: t('apCmpSpNow'), keep: true, dense: true });
    const gaps = groups.filter(g => !(typeof g.a === 'number' && isFinite(g.a))).length;   /* hours with no reading: the bars stop there, and a note says so */
    /* the reference's Analytics chart (K37e, screen M08): the reading a solid line, the set point dashed, the alarm marked when it falls in the window */
    const line = E.coreUi && window.EKO_CMPUI && day.a;
    const nz = v => typeof v === 'number' && isFinite(v) ? v : null;
    const alarmNow = (r.alarms || []).map(x => E.alarm(x)).filter(Boolean).sort((p, q) => (p.ageH || 0) - (q.ageH || 0))[0];
    const alarmAt = alarmNow ? (Number.isFinite(Date.parse(alarmNow.raisedAt)) ? Date.parse(alarmNow.raisedAt) : E.nowMs() - (+alarmNow.ageH || 0) * 36e5) : NaN;
    const lineHtml = line ? window.EKO_CMPUI.html({ lang: E.lang, timeZone: 'UTC', alarm: alarmNow ? { sev: alarmNow.sev, raisedAt: alarmAt } : null,
      comparison: { label: { en: E.ph(cmp.actName || t('apCmpActual')), ar: E.ph(cmp.actName || t('apCmpActual')) }, unit: cmp.unit || '',
        samples: groups.map((g, h) => ({ at: new Date(day.t + h * 36e5).toISOString(), actual: nz(g.a), setpoint: nz(g.b) })) } }) : '';
    const dayAvg = d => d.aAvg != null && isFinite(d.aAvg) ? d.aAvg : d.bAvg;
    const avgs = hist.map(dayAvg).filter(v => v != null && isFinite(v));
    const lo = Math.min.apply(null, avgs), span = (Math.max.apply(null, avgs) - lo) || 1;
    const cells = hist.map((d, k) => `<i data-on="${k === i ? 1 : 0}" style="height:${dayAvg(d) == null || !isFinite(dayAvg(d)) ? 0 : (25 + (dayAvg(d) - lo) / span * 75).toFixed(1)}%"></i>`).join('');
    const step = (v, dis, lbl, ic) => `<button class="iconbtn icon26" data-act="apHistStep" data-v="${v}" aria-label="${esc(lbl)}"${dis ? ' disabled' : ''}>${icon(ic, 14)}</button>`;
    const cap = line ? `${esc(t('apHistHourly'))}${cmp.unit ? ` · ${esc(cmp.unit)}` : ''}` : `${esc(E.ph(cmp.actName || t('apCmpActual')))} · ${esc(t('apHistHourly'))}${cmp.unit ? ` · ${esc(cmp.unit)}` : ''}`;
    return `<p class="tCap">${cap}</p>
      <div class="aphhead">${step(-1, i === 0, t('apHistPrev'), 'chevL')}<span class="aphday">${esc(dayName(day))}</span>${step(1, i === n - 1, t('apHistNext'), 'chevR')}</div>
      ${line ? lineHtml : `<div class="apcmpleg"><span class="apcmpdot" data-k="act"></span>${esc(t('apCmpActual'))}${spLegend(E, spNow, cmp.unit)}</div>
      <div class="apcmpchart">${bars.html}</div>`}
      ${gaps ? `<p class="tCap">${esc(t('apCmpMiss', { n: gaps }))}</p>` : ''}
      <div class="aphnav" role="slider" tabindex="0" data-id="${esc(r.id)}" data-n="${n}" aria-label="${esc(t('apHistNav'))}" aria-valuemin="0" aria-valuemax="${n - 1}" aria-valuenow="${i}" aria-valuetext="${esc(dayName(day))}">${cells}<span class="aphwin" style="left:${(i / n * 100).toFixed(3)}%;width:${(100 / n).toFixed(3)}%"></span></div>
      <div class="aphends"><span>${esc(dateOf(hist[0], { day: 'numeric', month: 'short' }))}</span><span>${esc(dateOf(hist[n - 1], { day: 'numeric', month: 'short' }))}</span></div>`;
  }

  function woIcon(E, id){
    const t = E.t.bind(E);
    const phase = (E.state.woPhase||{})[id];
    const done = E.state.woRaised[id];
    if(phase === 'raising')
      return `<span class="iconbtn icon28 apact wobusy" role="status" aria-busy="true"
        data-tip="${esc(t('woRaising'))}" aria-label="${esc(t('woRaising'))}"><span class="wospin" aria-hidden="true"></span></span>`;
    if(done)
      return `<button class="iconbtn icon28 apact wodone tipU" data-born="${E.state.woBorn===id?1:0}"
        data-act="woOpen" data-asset="${esc(id)}"
        data-tip="${esc(t('woRaised',{id:done}) + t('cu.lblSep') + t('apActivityTab'))}" aria-label="${esc(t('woRaised',{id:done}))}">
        <svg class="wocheck" width="13" height="13" viewBox="0 0 24 24" fill="none"
          stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
          <path d="M20 6 9 17l-5-5"/></svg></button>`;
    return `<button class="iconbtn icon28 apact tipU" data-act="cwo" data-asset="${esc(id)}"
      data-tip="${esc(t('cwo'))}" aria-label="${esc(t('cwo'))}">${icon('wrench',15)}</button>`;
  }
  /* the other two header actions share one shape */
  function apAct(act, id, ic, label, disabled){
    return `<button class="iconbtn icon28 apact tipU" data-act="${act}" data-asset="${esc(id)}"
      data-tip="${esc(label)}" aria-label="${esc(label)}"${disabled ? ' disabled' : ''}>${ic === 'external' ? dicon('external',15) : icon(ic,15)}</button>`;
  }

  /* --------------------- D147: THE PANEL'S BUILDING BLOCKS ------------------
     Two blocks only, shared with the Brief:
       BOX  — an item that happens or can be acted on (an alarm, an event, a
              document, a claim): header row (kind label · time), title line, one
              short detail line, an optional value line, and an action row only
              when an action exists. Severity edge and tint ONLY for an alarm; a
              warning tint only where the data says so (a warranty ending); every
              other box is neutral. Where the box leads somewhere the WHOLE box is
              the link (a covering button); buttons inside are actions only.
       ROW  — a fact or a reading: name at the start, value at the end,
              emphasised (the existing two-column .aprow in a <dl>).
     No divider lines: spacing separates rows, boxes separate items. One quiet
     section heading style (.apsec), at most two levels. */
  const dataAttrs = o => Object.keys(o || {}).map(k => ` data-${k}="${esc(o[k])}"`).join('');
  /* D150: o.kicon (a glyph before the kind label) and o.hend (a control at the end of
     the header row: the Brief's archive button) are trusted markup from the caller */
  function pbox(o){
    const link = o.act ? ` data-act="${esc(o.act)}"${dataAttrs(o.data)}` : '';
    const head = (o.kind || o.time || o.hend) ? `<span class="pboxh"><span class="pboxk">${o.kicon || ''}${esc(o.kind || '')}</span>${o.time ? `<span class="pboxt tMonoS">${esc(o.time)}</span>` : ''}${o.hend || ''}</span>` : '';
    const inner = head + `<span class="pboxti">${esc(o.title)}</span>`
      + (o.detail ? `<span class="pboxd">${esc(o.detail)}</span>` : '')
      + (o.value ? `<span class="pboxv"><span class="pboxvn">${esc(o.value[0])}</span><b class="tMonoS">${esc(o.value[1])}</b></span>` : '');
    const acts = (o.actions || []).filter(Boolean);
    const at = `${o.sev ? ` data-sev="${esc(o.sev)}"` : ''}${o.acked ? ' data-acked="1"' : ''}${o.tone ? ` data-tone="${esc(o.tone)}"` : ''}${o.sched ? ' data-sched="1"' : ''}${o.tip ? ` data-tip="${esc(o.tip)}"` : ''}`;
    if(o.act && !acts.length && !o.hend) return `<button class="pbox pboxlink"${at}${link}>${inner}</button>`;   /* a control in the header cannot sit inside a button */
    return `<article class="pbox"${at}>${o.act ? `<button class="pboxcover"${link} aria-label="${esc(o.title)}"></button>` : ''}${inner}${acts.length
      ? `<span class="pboxa">${acts.map(a => `<button class="btnG btnSm" data-act="${esc(a.act)}"${dataAttrs(a.data)}>${esc(a.label)}</button>`).join('')}</span>` : ''}</article>`;
  }
  /* THE SPINE: past items solid, newest nearest the Now marker; scheduled items
     dashed on the far side of Now, soonest nearest it — one time axis */
  function spine(E, future, past){
    const li = (o, when) => `<li class="ptli" data-when="${when}"><span class="ptldot" aria-hidden="true"></span>${pbox(o)}</li>`;
    return `<ol class="ptl">${future.map(o => li(o, 'future')).join('')}<li class="ptlnow"><span class="ptlnowl">${esc(E.t('tlNow'))}</span></li>${past.map(o => li(o, 'past')).join('')}</ol>`;
  }
  const dateLbl = (E, s) => { const d = new Date(s); return isNaN(d) ? s : d.toLocaleDateString(E.lang === 'ar' ? 'ar-AE-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); };

  /* --------------------- E13: an engine asset's drawer tabs ---------------------
     Points: every point the engine produces, value, unit, band and a 24 h sparkline. Analytics: the engine's history, the point the
     fault shows in first. O&M: the nameplate (the model first, else "Demo nameplate", each field with its source), the next planned
     task and the service history from the work order records Activity reads, the documents (titled demo placeholders) and the spares.
     Warranty: the dates of the demo table, labelled so. */
  const E13 = (function(){
    const L2 = (E, en, ar) => E.lang === 'ar' ? (ar || en) : en;
    const day = (E, ms) => { const d = new Date(ms); return d.getDate() + ' ' + E.ph(['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][d.getMonth()]) + ' ' + d.getFullYear(); };
    const val = (E, p) => p.word ? L2(E, p.value[0], p.value[1]) : fmt(p.value, p.d) + (p.u ? ' ' + p.u : '');
    const spark = (vals, band) => { if(!vals || vals.length < 2) return ''; const W = 72, H = 18, lo = Math.min(...vals, band ? band[0] : Infinity), hi = Math.max(...vals, band ? band[1] : -Infinity), sp = hi - lo || 1;
      const y = v => (H - 1 - (v - lo) / sp * (H - 2)).toFixed(1);
      return '<svg class="apspark" viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" aria-hidden="true">' + (band ? '<rect x="0" width="' + W + '" y="' + y(Math.min(band[1], hi)) + '" height="' + Math.max(0, y(Math.max(band[0], lo)) - y(Math.min(band[1], hi))).toFixed(1) + '" class="apsparkband"/>' : '')
        + '<polyline points="' + vals.map((v, i) => (i / (vals.length - 1) * W).toFixed(1) + ',' + y(v)).join(' ') + '"/></svg>'; };
    function pointsTab(E, SA, id){
      const t = E.t.bind(E), P = SA.points(id);
      return '<p class="tCap">' + esc(t('ap13.pointsCap', { n: P.length })) + '</p><div class="appts">' + P.map(p => '<div class="appt" data-tone="' + (p.tone || '') + '" data-tip="' + esc(t('apSrcTip', { src: p.src })) + '">'
        + '<span class="aptnb"><span class="aptn">' + esc(L2(E, p.en, p.ar)) + '</span><span class="aptb tCap">' + esc(p.band ? t('ap13.band', { a: fmt(p.band[0], p.d), b: fmt(p.band[1], p.d), u: p.u }) : (p.word ? t('ap13.state') : t('ap13.noBand'))) + '</span></span>'
        + '<span class="aptv tMonoS">' + esc(val(E, p)) + '</span>' + (p.spark ? spark(p.spark, p.band) : '<span></span>') + '</div>').join('') + '</div>'
        + '<p class="tCap">' + esc(t('ap13.pointsFoot')) + '</p>';
    }
    function chart(E, h){
      const t = E.t.bind(E), W = 300, H = 92, pts = h.pts, vs = pts.map(p => p[1]), lo0 = Math.min(...vs, h.band ? h.band[0] : Infinity), hi0 = Math.max(...vs, h.band ? Math.min(h.band[1], Math.max(...vs) * 1.3 + 1) : -Infinity);
      const pad = (hi0 - lo0) * 0.08 || 1, lo = lo0 - pad, hi = hi0 + pad, x = i => (i / (pts.length - 1) * W).toFixed(1), y = v => (H - (v - lo) / (hi - lo) * H).toFixed(1);
      const band = h.band ? '<rect x="0" width="' + W + '" y="' + y(Math.min(h.band[1], hi)) + '" height="' + Math.max(0, y(Math.max(h.band[0], lo)) - y(Math.min(h.band[1], hi))) + '" class="apchband"/>' : '';
      const v0 = vs[0], v1 = vs[vs.length - 1], hrs = Math.round((pts[pts.length - 1][0] - pts[0][0]) / 36e5), span = hrs >= 48 ? t('ap13.days', { n: Math.round(hrs / 24) }) : t('ap13.hours', { n: hrs });
      const out = h.band ? vs.filter(v => v < h.band[0] || v > h.band[1]).length : 0;
      const take = t(Math.abs(v1 - v0) <= Math.abs(v0) * 0.04 + 1e-9 ? 'ap13.takeFlat' : v1 > v0 ? 'ap13.takeUp' : 'ap13.takeDown', { a: fmt(v0, h.d), b: fmt(v1, h.d), u: h.u, span }) + (out ? t('cu.lblSep') + t('ap13.outN', { n: out, m: pts.length }) : '');
      return '<section class="pcard"><h3 class="pcardt">' + esc(L2(E, h.en, h.ar)) + (h.u ? ', ' + esc(h.u) : '') + '</h3><p class="pcardk">' + esc(take) + '</p>'
        + '<div class="apchart"><span class="tMonoS cT3">' + esc(fmt(hi0, h.d)) + '</span><svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" role="img" aria-label="' + esc(L2(E, h.en, h.ar)) + '">' + band
        + '<polyline points="' + pts.map((p, i) => x(i) + ',' + y(p[1])).join(' ') + '" class="apchline"/></svg><span class="tMonoS cT3">' + esc(fmt(lo0, h.d)) + '</span></div>'
        + '<p class="pcardb">' + esc(t('ap13.chartBasis', { n: pts.length, span, src: h.src }) + (h.band ? t('cu.lblSep') + t('ap13.band', { a: fmt(h.band[0], h.d), b: fmt(h.band[1], h.d), u: h.u }) : '')) + '</p></section>';
    }
    function chartsTab(E, SA, id, als){
      const t = E.t.bind(E), C2 = SA.charts(id);
      if(!C2.length){ const P = SA.points(id); return '<p class="tCap">' + esc(t('ap13.stateOnly')) + '</p>' + '<div class="appts">' + P.map(p => '<div class="appt"><span class="aptnb"><span class="aptn">' + esc(L2(E, p.en, p.ar)) + '</span><span class="aptb tCap">' + esc(p.src) + '</span></span><span class="aptv tMonoS">' + esc(val(E, p)) + '</span><span></span></div>').join('') + '</div>'; }
      return C2.map(h => chart(E, h)).join('') + '<div class="alldisc"><button class="aplink" data-act="apFull" data-asset="' + esc(id) + '">' + esc(t('apFullLink')) + '</button></div>';
    }
    const srcChip = (E, k) => '<span class="apsrcchip" data-k="' + k + '">' + esc(E.t('e14.src.' + k)) + '</span>';   /* E14: the mock's labels */
    /* E14 (mock 5): part 'plate' is the Nameplate tab, part 'om' the O&M tab; no part, both (E13) */
    function omTab(E, SA, id, r, part){
      const t = E.t.bind(E), M = SA.model(id), P = SA.plate(id), O2 = SA.om(id), now = E.nowMs();
      const row = (name, v, k) => v == null || v === '' ? '' : '<div class="aprow"><dt><span class="aprown">' + esc(name) + '</span>' + srcChip(E, k) + '</dt><dd>' + esc(v) + '</dd></div>';
      const plate = [
        M ? row(t('apMake'), M.mfrInModel ? t('ap13.mfrWithheld') : t('ap13.mfrNone'), 'model') : '',
        M && M.ref ? row(t('ap.model'), M.ref, 'model') : '',
        M && M.tag ? row(t('ap13.tag'), M.tag, 'model') : '',
        M && M.mark ? row(t('ap13.mark'), M.mark, 'model') : '',
        M && M.dims ? row(t('ap13.void'), M.dims.join(' × ') + ' mm', 'model') : '',
        M && M.elec ? row(t('ap13.elec'), M.elec, 'model') : '',
        M && M.watt ? row(t('ap13.watt'), M.watt, 'model') : '',
        !M ? row(t('apMake'), t('ap13.noModel'), 'demo') : '',
        P.ratedKw != null ? row(t('ap13.ratedKw'), fmt(P.ratedKw, 0) + ' kW', 'demo') : '', P.ratedKva != null ? row(t('ap13.ratedKw'), fmt(P.ratedKva, 0) + ' kVA', 'demo') : '', P.ratedA != null ? row(t('ap13.ratedA'), fmt(P.ratedA, 0) + ' A', 'demo') : '',
        P.airflow != null ? row(t('ap13.airflow'), fmt(P.airflow, 1) + ' m³/s', 'demo') : '', P.coolKw != null ? row(t('ap13.coolKw'), fmt(P.coolKw, 0) + ' kW', 'demo') : '',
        P.capacityKw != null ? row(t('ap13.capacity'), fmt(P.capacityKw, 0) + ' kW', 'demo') : '', P.flow != null ? row(t('ap13.flow'), fmt(P.flow, 0) + ' m³/h', 'demo') : '',
        P.volumeL != null ? row(t('ap13.volume'), fmt(P.volumeL, 0) + ' L', 'demo') : '', P.nominalBar != null ? row(t('ap13.nominal'), fmt(P.nominalBar, 1) + ' bar', 'demo') : '',
        P.refrigerant ? row(t('ap13.refrigerant'), P.refrigerant, 'demo') : '',
        P.installed ? row(t('ap.installed'), day(E, Date.parse(P.installed + 'T08:00:00')), 'demo') : '',
        P.contractor ? row(t('ap13.contractor'), L2(E, P.contractor, t('ap13.contractorAr', { s: E.t('ap13.sys.' + (r.sys || 'ahu')) })), 'demo') : '',
        r.cafm ? row(t('apCafmRec'), r.cafm, 'cmms') : ''].join('');
      const nx = O2 && O2.next, nextTxt = nx ? (nx.id ? nx.id + t('cu.lblSep') : '') + L2(E, nx.en, nx.ar) + t('cu.lblSep') + (nx.at < now ? t('ap13.overdueD', { n: Math.round((now - nx.at) / 864e5) }) : (nx.at - now) / 36e5 < 48 ? t('tl.in', { t: E.fmtAge((nx.at - now) / 36e5) }) : day(E, nx.at)) : null;
      const hist = O2 && O2.history.length ? '<div class="pboxes">' + O2.history.map(w => pbox({ kind: t(w.type === 'pm' ? 'ap13.pm' : 'ap13.cm'), time: day(E, w.closed), title: w.id + t('cu.lblSep') + L2(E, w.en, w.ar), detail: w.late ? t('ap13.late') : t('ap13.onTime') })).join('') + '</div>' : '<p class="tCap">' + esc(t('ap13.noHist')) + '</p>';
      const docs = '<div class="pboxes">' + SA.docs(id).map(d2 => pbox({ kind: t('ap13.doc.' + d2.k), time: '', title: t('ap13.docTitle', { a: id, d: t('ap13.doc.' + d2.k) }), detail: t('ap13.docDemo'), actions: [{ act: 'none', label: t('ap.open') }] })).join('') + '</div>';
      const sp = SA.spares(id), spares = sp.length ? '<dl class="aprows">' + sp.map(s => '<div class="aprow"><dt><span class="aprown">' + esc(s.en) + '</span>' + srcChip(E, 'demo') + '</dt><dd>' + esc(t('ap13.qty', { n: s.n, u: s.u })) + '</dd></div>').join('') + '</dl>' : '<p class="tCap">' + esc(t('ap13.noSpares')) + '</p>';
      const plateHtml = '<h3 class="apsec">' + esc(t('ap13.nameplate')) + '</h3><dl class="aprows">' + plate + '</dl><p class="tCap">' + esc(t('ap13.plateFoot')) + '</p>';
      if(part === 'plate') return plateHtml;
      return (part === 'om' ? '' : plateHtml)
        + '<h3 class="apsec">' + esc(t('ap.nextPm')) + '</h3>' + (nextTxt ? '<dl class="aprows"><div class="aprow"><dt><span class="aprown">' + esc(t('ap13.nextTask')) + '</span>' + srcChip(E, nx.src === 'cmms' ? 'cmms' : 'interval') + '</dt><dd>' + esc(nextTxt) + '</dd></div></dl>'
          + (nx.src === 'interval' ? '<p class="tCap">' + esc(t('ap13.intervalNote', { n: O2.ivD })) + '</p>' : '') : '<p class="tCap">' + esc(t('ap13.noPlan')) + '</p>')
        + '<h3 class="apsec">' + esc(t('ap13.history')) + '</h3>' + hist
        + '<h3 class="apsec">' + esc(t('ap.docs')) + '</h3>' + docs
        + '<h3 class="apsec">' + esc(t('ap13.spares')) + '</h3>' + spares;
    }
    function wtyTab(E, SA, id, r){
      const t = E.t.bind(E), P = SA.plate(id), now = E.nowMs();
      if(!P.warrantyEnd) return '<p class="tCap">' + esc(t('ap13.noWtyDemo')) + '</p>';
      const end = Date.parse(P.warrantyEnd + 'T23:59:59'), days = Math.ceil((end - now) / 864e5);
      const box = days >= 0 ? pbox({ kind: t('ap.wtyStatus'), title: t('ap.wtyIn', { d: day(E, end), n: days }), tone: days <= 90 ? 'warn' : '', detail: (days <= 90 ? t('ap.wtySoon') + t('cu.lblSep') : '') + t('ap13.demoDates') })
        : pbox({ kind: t('ap.wtyStatus'), title: t('ap.wtyOut', { d: day(E, end) }), detail: t('ap13.demoDates') });
      return '<div class="pboxes">' + box + '</div><dl class="aprows">'
        + '<div class="aprow"><dt><span class="aprown">' + esc(t('ap.installed')) + '</span>' + srcChip(E, 'demo') + '</dt><dd>' + esc(day(E, Date.parse(P.installed + 'T08:00:00'))) + '</dd></div>'
        + '<div class="aprow"><dt><span class="aprown">' + esc(t('ap13.wtyEnd')) + '</span>' + srcChip(E, 'demo') + '</dt><dd>' + esc(day(E, end)) + '</dd></div>'
        + '<div class="aprow"><dt><span class="aprown">' + esc(t('ap.provider')) + '</span>' + srcChip(E, 'demo') + '</dt><dd>' + esc(L2(E, P.contractor || '', t('ap13.contractorAr', { s: E.t('ap13.sys.' + (r.sys || 'ahu')) }))) + '</dd></div>'
        + '<div class="aprow"><dt><span class="aprown">' + esc(t('ap.coverage')) + '</span>' + srcChip(E, 'demo') + '</dt><dd>' + esc(t('ap13.coverage')) + '</dd></div></dl>'
        + '<h3 class="apsec">' + esc(t('ap.claims')) + '</h3><p class="tCap">' + esc(t('ap13.noClaims')) + '</p>';
    }
    return { pointsTab, chartsTab, omTab, wtyTab };
  })();

  /* E13: an item of the model's register that is not connected: what it is, where, and how it would be connected; Locate in 3D */
  function ncPanel(E, g){
    const t = E.t.bind(E), ty = ((E.data.register || {}).types || {})[g[2]] || [g[2], g[2]], type = E.lang === 'ar' ? ty[1] : ty[0], lvl = t('lvlName', { n: g[3].slice(1) });
    const fam = ((E.data.families || []).find(f => f.id === ty[2]) || {})[E.lang === 'ar' ? 'ar' : 'en'] || ty[2] || '';
    return `<aside id="assetpanel" data-born="${E.state.born === 'asset' ? 1 : 0}" data-tab="nc" role="dialog" aria-label="${esc(g[1])}">
      <div class="draghandle"></div>
      <div class="aphead"><span class="tMono grow fw6" data-tip="${esc(g[1])}" data-tipif="trunc">${esc(g[1])}</span>
        <span class="apacts" role="group" aria-label="${esc(t('apActions'))}">${apAct('locate', g[1], 'box', t('locate3d'))}</span>
        <button class="iconbtn icon26" data-act="closeAsset" aria-label="${esc(t('close'))}">${icon('x', 12)}</button></div>
      <div class="apctx">${esc(type)} · ${esc(lvl)}</div>
      <div class="apbody"><div class="pboxes">${pbox({ kind: t('reg13.nc'), title: t('reg13.ncTitle'), detail: t('reg13.ncBody', { type, level: lvl }) })}</div>
        <dl class="aprows"><div class="aprow"><dt><span class="aprown">${esc(t('reg13.gid'))}</span></dt><dd class="tMonoS">${esc(g[0])}</dd></div>
        <div class="aprow"><dt><span class="aprown">${esc(t('reg13.sysF'))}</span></dt><dd>${esc(fam)}</dd></div></dl></div></aside>`;
  }

  /* ------------------------------ asset panel ------------------------------
     D147 — ONE STRUCTURE ACROSS EVERY TAB (replaces the D136 row-only anatomy).
     HEADER: asset code, the three actions (Locate in 3D · Create work order ·
     Open in CAFM) as 28px icons, Ask EKO, expand and close — no alarm chip:
     severity lives on the Alarms tab's badge, coloured by the worst active
     severity (neutral with none). CONTEXT: location · zone · plain-language
     type. TABS, each leading with what matters most:
       Alarms    — alarm boxes (worst severity, then oldest), each with its
                   triggering reading; then the other readings as rows
       Activity  — the asset's history on the spine, newest first; scheduled
                   items dashed past the Now marker
       Analytics — one chart per card (title, takeaway, chart, basis), the chart
                   tied to an active alarm first; Full analytics at the end
       O&M       — key facts as rows; documents as boxes; the maintenance
                   schedule as boxes, due-soon first
       Warranty  — the status box; the terms as rows; claims as boxes
       Control   — its own structure and PIN flow, on the same rules
     Nothing appears twice within a tab; an empty part says so in one line.
     Desktop has no footer; the PHONE SHEET keeps its sticky footer (D42) and
     hides the header action group, so an action is never offered twice. */
  /* E15: an engine record's source goes in the row's tooltip, the D182 row style (no chip) */
  function tipRows(E, html){
    return String(html).replace(/<div class="aprow"><dt><span class="aprown">([^<]*)<\/span><span class="apsrcchip" data-k="([a-z]+)">([^<]*)<\/span><\/dt>/g,
      (m, name, k, lbl) => '<div class="aprow" data-tip="' + esc(E.t('ap15.src', { s: lbl })) + '"><dt><span class="aprown">' + name + '</span></dt>');
  }
  /* E15: the prediction as a KPI tile at the top of Analytics: days to limit, the range, the trend to the limit, one action.
     The method and the stand-in note are in the tooltip; the tile opens the prediction page. */
  function kpi15(E, id){
    const PV = window.EKO_PROVE, t = E.t.bind(E); if(!PV) return '';
    const p = PV.predictFor(E, id).find(x => x.state === 'drift'); if(!p) return '';
    const wo = ((E.data.maintenance || {}).wos || []).filter(w => w.asset === id && !w.closedH && w.state !== 'done')[0];
    const tip = [t('ap15.fit', { d: p.lookbackD, r2: fmt(p.r2, 2) }), p.standIn ? t('pv.standIn') : ''].filter(Boolean).join(' · ');
    return `<section class="pcard ap15kpi"${kpiAttrs('asset.predictedDrift')} data-tip="${esc(tip)}">
      <button class="ap15k" data-act="e14Predict" data-v="${esc(id)}" aria-label="${esc(t('ap15.days') + ' ' + Math.round(p.days))}"><span class="ovklbl">${esc(t('ap15.days'))}</span>
        <span class="ovkval"><span class="ovknum">${esc(fmt(Math.round(p.days), 0))}</span></span><span class="ovkcap">${esc(t('ap15.range', { lo: p.daysLo, hi: p.daysHi }))}</span></button>
      <div class="ap15tr">${PV.projChart(p, 150, 56)}</div>
      ${wo ? `<button class="btnG btnSm ap15act" data-act="woOpen" data-asset="${esc(id)}">${esc(t('br14c.openWo', { wo: wo.id }))}</button>` : ''}</section>`;
  }
  /* parts: true returns { body } (the current tab's content) instead of the whole panel, for the shared card (assetPanel) to frame */
  function engineAssetPanel(E, parts){
    const id = E.state.assetSel;
    if(!id) return '';
    const r = E.data.assets.find(a => a.id === id) || (window.EKO_MT && window.EKO_MT.meterAsAsset(E, id));   /* D96: a meter row opens here too */
    if(!r){ const g = ((E.data.register || {}).rows || []).find(x => x[1] === id); return g ? ncPanel(E, g) : ''; }   /* E13: an item of the register that is not connected */
    const SEV = { critical: 3, high: 2, medium: 1 };
    const als = (r.alarms||[]).map(x=>E.alarm(x)).filter(Boolean).sort((a, b) => (SEV[b.sev] - SEV[a.sev]) || (b.ageH - a.ageH));
    const worst = als[0] || null;
    const t = E.t.bind(E), arL = E.lang === 'ar';
    const ctl = window.EKO_CTL && window.EKO_CTL.showsControl(E, r);
    let tab = E.state.apTab;
    /* E13: an asset of the building data engine: its points, charts, nameplate, record and warranty (js/sim/medical-assets.js) */
    const SA = window.EKO_SIMA && window.EKO_SIMA.of(E), eng = !!(SA && SA.has(id));
    /* E15: the D182 tabs for every asset (Alarms, Activity, Analytics, O&M, Warranty, Control); an engine asset's depth sits inside them */
    if(!['alarms','activity','analytics','om','warranty','control'].includes(tab)) tab = 'alarms';
    if(tab === 'control' && !ctl) tab = 'alarms';
    const trP = x => E.ph(x);
    const L2 = (en, ar) => arL ? (ar || en) : en;
    const cap1 = x => x[0].toUpperCase() + x.slice(1);
    /* technical detail: always for a technical role, on request for a plain one */
    const techOn = E.wording() === 'technical' || E.disclose('tech');
    /* THE row: two columns. `val` and `sub` are plain text; `valX` is markup. */
    const row = (name, val, o) => { o = o || {};
      const sub = o.sub || (o.src && techOn ? trP(o.src) : '');
      return `<div class="aprow"${o.src?` data-tip="${esc(t('apSrcTip',{ src: trP(o.src) }))}"`:''}>
        <dt><span class="aprown">${esc(name)}</span>${sub ? `<span class="apsrc">${esc(sub)}</span>` : ''}</dt>
        <dd>${o.valX || esc(val)}</dd></div>`; };
    const rows = html => `<dl class="aprows">${html}</dl>`;
    const sec = label => `<h3 class="apsec">${esc(label)}</h3>`;
    const empty = key => `<p class="apempty">${esc(t(key))}</p>`;
    const dash = v => v == null || v === '' ? t('emptyDash') : v;
    const now = Date.now(), H = 36e5;
    let body = '';

    if(tab === 'alarms'){
      /* the reading that triggered each alarm sits in its box, and only there */
      const params = r.params || [], used = new Set();
      const trig = a => { const tech = ((a.techEn || '') + ' ' + (a.plainEn || '')).toLowerCase();
        const i = params.findIndex((p, j) => !used.has(j) && tech.includes(String(p[0]).toLowerCase())); if(i >= 0) used.add(i); return i >= 0 ? params[i] : null; };
      const boxes = als.map(a => { const L = E.alarmLines(a, true), p = trig(a);
        /* the title is the plain line in every wording: the reading is the value line, and nothing is said twice */
        return pbox({ kind: t('ap.alarmKind.' + a.sev), time: E.fmtAge(a.ageH), title: L2(a.plainEn, a.plainAr) || L.main,
          detail: a.ack ? t('ackShort', { time: a.ack.time, who: E.person(a.ack.who) }) : t('apUnack'),
          value: p ? [trP(p[0]), p[2]] : [t('ap.reading'), L2(a.techEn, a.techAr)], sev: a.sev, acked: !!a.ack,
          tip: p && p[1] ? t('apSrcTip', { src: trP(p[1]) }) : '',
          actions: a.ack ? [] : [{ act: 'ackAlarm', data: { alarm: a.id }, label: t('acknowledge') }] }); }).join('');
      const rest = params.map((p, j) => used.has(j) ? '' : row(trP(p[0]), p[2], { src: p[1] })).join('');
      /* D161: what is coming for this asset — a reading projected to its alarm limit,
         or the stated reason there is no reliable trend */
      /* E15: the prediction lives on Analytics (its KPI tile) and on its own page, not here */
      const predHtml = '';
      body = (als.length ? `<div class="pboxes">${boxes}</div>` : empty('ap.noAlarms'))
        + predHtml
        + (rest ? sec(t('ap.readings')) + rows(rest) : (!params.length ? sec(t('ap.readings')) + empty('ap.noReadings') : ''))
        + (rest && E.wording() === 'plain' ? `<div class="alldisc"><button class="statlink" data-act="disclose" data-k="tech" aria-pressed="${E.disclose('tech')}">${esc(t(E.disclose('tech') ? 'hideTech' : 'discloseTech'))}</button></div>` : '');
    } else if(tab === 'activity'){
      /* D180 (A6): two sources only, the FIN alarm history and the CMMS work order history (js/activity.js) */
      body = window.EKO_ACT ? window.EKO_ACT.tab(E, r, als) : empty('ap.noActivity');
    } else if(tab === 'analytics' && eng){
      /* E15: the KPI tile (days to limit), the proved fix as in D182, the charts, then the points in the D182 row style */
      const PVa = window.EKO_PROVE, vfs = PVa ? PVa.verifiedFor(E, id) : [];
      const pts = SA.points(id).map(p => row(L2(p.en, p.ar), p.word ? L2(p.value[0], p.value[1]) : fmt(p.value, p.d) + (p.u ? ' ' + p.u : ''), { sub: p.band ? t('ap13.band', { a: fmt(p.band[0], p.d), b: fmt(p.band[1], p.d), u: p.u || '' }) : '' })).join('');
      body = kpi15(E, id)
        + (vfs.length ? sec(t('pv.proved')) + `<div class="pboxes">${vfs.map(v => PVa.provedBlock(E, v)).join('')}</div>` : '')
        + E13.chartsTab(E, SA, id, als)
        + (pts ? sec(t('ap13.points')) + rows(pts) : '');
    } else if(tab === 'om' && eng){
      /* E15: the Nameplate on top, in the D182 rows; each row's source in its tooltip */
      body = tipRows(E, E13.omTab(E, SA, id, r, 'plate')) + tipRows(E, E13.omTab(E, SA, id, r, 'om'));
    } else if(tab === 'warranty' && eng){
      body = tipRows(E, E13.wtyTab(E, SA, id, r));
    } else if(tab === 'analytics'){
      /* one chart per card: title · takeaway · chart · basis — the chart tied to an active alarm first */
      const cards = [];
      const tr7 = r.trend7 && Array.isArray(r.trend7.vals) && r.trend7.vals.length >= 2 ? r.trend7 : null;
      if(tr7){ const vals = tr7.vals, v0 = vals[0], v1 = vals[vals.length - 1], u = tr7.unit || '';
        const dp = Math.max(...vals.map(v => (String(v).split('.')[1] || '').length));
        const k = Math.abs(v1 - v0) < Math.abs(v0) * 0.05 ? 'ap.takeFlat' : v1 > v0 ? 'ap.takeUp' : 'ap.takeDown';
        const src = ((r.params || []).find(p => String(p[0]).toLowerCase() === String(tr7.point).toLowerCase()) || [])[1];
        const pt = window.ekoTrend(vals, 240, 56);
        const tied = als.some(a => ((a.techEn || '') + ' ' + (a.plainEn || '')).toLowerCase().includes(String(tr7.point).toLowerCase()));
        cards.push({ tied, html: `<section class="pcard">
          <h3 class="pcardt">${esc(trP(tr7.point))}</h3>
          <p class="pcardk">${esc(t(k, { a: fmt(v0, dp), b: fmt(v1, dp), u, n: vals.length }))}</p>
          <div class="systrend"><svg viewBox="0 0 240 56" preserveAspectRatio="none" role="img" aria-label="${esc(trP(tr7.point))}"><path d="${pt.area}" fill="var(--accT)"/><path d="${pt.line}" fill="none" stroke="var(--acc)" stroke-width="1.5"/></svg></div>
          <p class="pcardb">${esc(t('ap.chartBasis', { n: vals.length, lo: fmt(Math.min(...vals), dp), hi: fmt(Math.max(...vals), dp), u }) + (src ? t('cu.lblSep') + trP(src) : ''))}</p></section>` }); }
      cards.sort((a, b) => b.tied - a.tied);
      const reason = r.st === 'stale' ? 'ap.noChart.stale' : (r.trendKind === 'state' ? 'ap.noChart.state' : 'ap.noChart.none');
      body = (cards.length ? cards.map(c => c.html).join('') : `<p class="apempty">${esc(t(reason))}</p>`)
        + `<div class="alldisc"><button class="aplink" data-act="apFull" data-asset="${esc(id)}">${esc(t('apFullLink'))}</button></div>`;
    } else if(tab === 'om'){
      const la = E.data.lookahead || {};
      const sched = [].concat(
        (la.pm || []).filter(x => x.asset === id).map(x => ({ id: x.id, task: L2(x.taskEn, x.taskAr), at: now + x.dueH * H })),
        (r.pmPlan || []).map(x => ({ id: x.id, task: L2(x.taskEn, x.taskAr), at: new Date(x.due + 'T08:00:00').getTime() })))
        .filter(x => x.at > now).sort((a, b) => a.at - b.at);
      const whenOf = ms => (ms - now) / H < 48 ? t('tl.in', { t: E.fmtAge((ms - now) / H) }) : dateLbl(E, new Date(ms).toISOString());
      body = rows(row(t('apMake'), dash(r.make)) + row(t('ap.model'), dash(r.model)) + row(t('apSerial'), dash(r.serial))
          + row(t('ap.installed'), r.installed ? dateLbl(E, r.installed) : t('emptyDash')) + row(t('apSvc'), dash(r.svc ? trP(r.svc) : ''))
          + row(t('ap.nextPm'), sched[0] ? whenOf(sched[0].at) : t('emptyDash'))
          + row(t('apCafmRec'), '', { valX: r.cafm ? `<button class="aplink" aria-disabled="true" data-tip="${esc(t('apCafmOpen'))}">${esc(r.cafm)}</button>` : esc(t('emptyDash')) }))
        + sec(t('ap.docs'))
        + ((r.omDocs && r.omDocs.length) ? `<div class="pboxes">${r.omDocs.map(d2 => pbox({ kind: L2(d2.typeEn, d2.typeAr) || t('ap.doc'), time: d2.date ? dateLbl(E, d2.date) : '',
            title: L2(d2.tEn, d2.tAr), actions: [{ act: 'none', label: t('ap.open') }] })).join('')}</div>` : empty('ap.noDocs'))
        + sec(t('ap.schedule'))
        + (sched.length ? `<div class="pboxes">${sched.map(x => pbox({ kind: t('tl.pm', { id: x.id }), time: whenOf(x.at), title: x.task, act: 'none', tip: t('apCafmOpen') })).join('')}</div>` : empty('ap.noSchedule'));
    } else if(tab === 'warranty'){
      const end = r.wtyEnd ? new Date(r.wtyEnd + 'T23:59:59') : null;
      const days = end ? Math.ceil((end.getTime() - now) / 864e5) : null;
      const status = end
        ? (days >= 0 ? pbox({ kind: t('ap.wtyStatus'), title: t('ap.wtyIn', { d: dateLbl(E, r.wtyEnd), n: days }), tone: days <= 90 ? 'warn' : '', detail: days <= 90 ? t('ap.wtySoon') : '' })
                     : pbox({ kind: t('ap.wtyStatus'), title: t('ap.wtyOut', { d: dateLbl(E, r.wtyEnd) }) }))
        : empty('ap.noWty');
      const w = r.warrantyTerms;
      body = `<div class="pboxes">${status}</div>`
        + (w ? rows(row(t('ap.provider'), L2(w.providerEn, w.providerAr)) + row(t('ap.contract'), w.contract || t('emptyDash')) + row(t('ap.coverage'), L2(w.coverageEn, w.coverageAr) || t('emptyDash'))) : (end ? empty('ap.noTerms') : ''))
        + sec(t('ap.claims'))
        + ((r.claims && r.claims.length) ? `<div class="pboxes">${r.claims.map(c => pbox({ kind: t('ap.claim', { id: c.id }), time: c.date ? dateLbl(E, c.date) : '', title: L2(c.tEn, c.tAr), detail: t('ap.claimSt.' + c.state) })).join('')}</div>` : empty('ap.noClaims'));
    } else if(tab === 'control'){
      body = window.EKO_CTL.controlTab(E, r);
    }
    /* the Alarms tab's badge carries the severity: the worst active one, neutral with none */
    const badge = `<span class="cbadge" data-sev="${worst ? worst.sev : 'none'}">${als.length}</span>`;
    /* D180: the proved result of a fix lives on the Analytics tab (the Activity tab is the two sources only) */
    if(tab === 'analytics' && window.EKO_PROVE && !eng){ const vfs = window.EKO_PROVE.verifiedFor(E, id);
      if(vfs.length) body = sec(t('pv.proved')) + `<div class="pboxes">${vfs.map(v => window.EKO_PROVE.provedBlock(E, v)).join('')}</div>` + body; }
    if(parts) return { body };
    const tabBtn = (k, lbl, extra) => `<button class="aptab" data-on="${tab===k}" data-act="apTab" data-v="${k}">${esc(lbl)}${extra||''}</button>`;
    return `<aside id="assetpanel" data-born="${E.state.born==='asset'?1:0}" data-wide="${E.state.apWide?1:0}" data-tab="${tab}" role="dialog" aria-label="${esc(id)}">
      <div class="draghandle"></div>
      <div class="aphead">
        <span class="tMono grow fw6" data-tip="${esc(id)}" data-tipif="trunc">${esc(id)}</span>
        <span class="apacts" role="group" aria-label="${esc(t('apActions'))}">
          ${apAct('locate', id, 'box', t('locate3d'))}${woIcon(E, id)}${apAct('none', id, 'external', t('apCafmOpen'))}</span>
        <button class="iconbtn icon26 aibtn tipU" data-act="aiOpen" data-ai-label="${esc(id)}" data-ai-topic="alarms" data-ai-cap="${esc(arL?(r.levelAr||r.level):r.level)}" data-tip="${esc(t('ai.about'))}" aria-label="${esc(t('ai.about'))}">${icon('spark',16)}</button>
        <button class="iconbtn icon26" data-act="apWide" data-on="${E.state.apWide?1:0}" aria-pressed="${E.state.apWide?'true':'false'}" aria-label="${esc(t('mpExpand'))}">${icon('maximize',14)}</button>
        <button class="iconbtn icon26" data-act="closeAsset" aria-label="${esc(t('close'))}">${icon('x',12)}</button>
      </div>
      <div class="apctx" data-tip="${esc([arL?(r.levelAr||r.level):r.level, arL?(r.zoneAr||r.zone):r.zone].filter(Boolean).join(' · '))}" data-tipif="trunc">${esc([arL?(r.levelAr||r.level):r.level, arL?(r.zoneAr||r.zone):r.zone, arL?(r.typeAr||r.typeEn||''):(r.typeEn||'')].filter(Boolean).join(' · '))}</div>
      <div class="aptabs">${tabBtn('alarms', t('apAlarms'), badge)}${tabBtn('activity', t('apActivityTab'))}${tabBtn('analytics', t('apFullT'))}${tabBtn('om', t('apOmTab'))}${tabBtn('warranty', t('apWtyTab'))}${ctl?tabBtn('control', t('apControlTab')):''}</div>
      <div class="apbody">${body}</div>
      <div class="apfoot apfootmob">
        ${E.state.woRaised[id] || (E.state.woPhase||{})[id]
          ? `${woBtn(E, id)}<button class="btnG" data-act="locate" data-asset="${esc(id)}">${esc(t('locate3d'))}</button>`
          : `<button class="btnP" data-act="cwo" data-asset="${esc(id)}">${esc(t('cwo'))}</button>
             <button class="btnG" data-act="locate" data-asset="${esc(id)}">${esc(t('locate3d'))}</button>`}
        <button class="btnG apcafm" aria-disabled="true" data-tip="${esc(t('apCafmOpen'))}" aria-label="${esc(t('apCafmOpen'))}">${dicon('external',15)}</button>
      </div></aside>`;
  }

  /* FIN equipment (data-map.js keeps its points), or the equipment a FIN alarm names */
  function finAsset(E, id){
    const r = (E.data.assets || []).find(a => a.id === id);
    return r ? Array.isArray(r.points) : (E.data.alarms || []).some(a => a.asset === id && String(a.id).indexOf('fin-') === 0);
  }
  function assetPanel(E){
    const id = E.state.assetSel;
    if(!id) return '';
    /* E15: a site run by the simulation engine keeps its own card only without the new design; with it, the shared card frames the engine's content (below) */
    if(E.sim && !finAsset(E, id) && !E.coreUi) return engineAssetPanel(E);
    const r = E.data.assets.find(a => a.id === id) || (window.EKO_MT && window.EKO_MT.meterAsAsset(E, id))   /* D96: a meter row opens here too */
      || alarmAsAsset(E, id);   /* an alarm's equipment the register does not list yet */
    if(!r) return E.sim ? engineAssetPanel(E) : '';   /* an item of the register that is not connected (E13) */
    const t = E.t.bind(E), arL = E.lang === 'ar';
    const medicalCard = E.coreUi;
    const als = (r.alarms||[]).map(x=>E.alarm(x)).filter(Boolean);   /* a refresh can retire an alarm id the row still lists */
    const worst = ['critical','high','medium'].map(s => als.find(a => a.sev === s)).find(Boolean) || als[0];
    const selectedAlarm = als.find(a => a.id === E.state.apAlarmId) || worst;
    const modelState = E.engine?.modelElementState?.(id, r.bimId || selectedAlarm?.bimId);
    const modelKey = { unlinked: 'assetModelUnlinked', missing: 'assetModelMissing', checking: 'assetModelChecking' }[modelState];
    const modelNote = modelKey ? t(modelKey) : '';
    /* The floor and the type; whichever is missing leaves no stray separator */
    const ctx = [arL ? (r.levelAr || r.level) : r.level, arL ? (r.typeAr || r.typeEn) : r.typeEn].filter(Boolean).join(' \u00b7 ');
    const controlPoints = (r.points || []).filter(p => p?.id && p.control);
    const ctl = controlPoints.length > 0 || (!E.medicalLiveUi && window.EKO_CTL && window.EKO_CTL.showsControl(E, r));
    let tab = E.state.apTab;
    if(!['alarms','activity','analytics','om','warranty','workorder','control'].includes(tab)) tab = 'alarms';
    if(tab === 'control' && !ctl) tab = 'alarms';
    const trP = x => E.ph(x);
    const foldNav = n => String(n || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const wtySlot = n => { const f = foldNav(n); if (f.indexOf('warrant') === -1) return null; if (f.indexOf('start') !== -1) return 'start'; if (f.indexOf('end') !== -1) return 'end'; return null; };
    const worded = alarmWorded(E, r);
    const fddRows = (r.params || []).filter(p => isFddNav(p[0]) && !wtySlot(p[0]) && p[2] && !worded(p[2]));
    const analogRows = analogPointRows(E, r);
    /* MAHU and ECO list every FIN point they draw, a missing one as "—"; the rest use the generic analog rows */
    const typeRows = mauPointRows(E, r) || ecoPointRows(r);
    const fahuRows = fahuOverviewRows(E, r);   /* '' for every project but the Eko Hospital, and until its names are verified */
    const cmp = r.compare || null;
    const reason = r.st === 'stale' ? 'dgNoTrend.stale' : (r.trendKind === 'state' ? 'dgNoTrend.state' : 'dgNoTrend.none');
    const graphBlock = tab === 'analytics' ? (() => {
      if (cmp && Array.isArray(cmp.hist) && cmp.hist.length && typeof window.ekoCompareBars === 'function') return histChart(E, r, cmp);
      const dayGroups = cmp && Array.isArray(cmp.days) ? cmp.days.filter(d => d && (d.actual != null || d.sp != null)).map(d => ({ label: d.label, a: d.actual, b: d.sp })) : [];
      const same = (x, y) => (x || '') === (y || '');
      const pair = cmp && Array.isArray(cmp.pairs) ? cmp.pairs.find(p => same(p.actName, cmp.actName) && same(p.spName, cmp.spName)) || cmp.pairs[0] : null;
      const pairGroups = pair && (pair.actual != null || pair.sp != null) ? [{ label: t(pair.key), a: pair.actual, b: pair.sp, unit: pair.unit }] : [];
      const groups = dayGroups.length >= 2 ? dayGroups : pairGroups;
      if (!groups.length || typeof window.ekoCompareBars !== 'function') {
        const hs = cmp && cmp.histState;
        const what = hs === 'loading' ? t('apHistLoading') : hs === 'failed' ? t('apHistFailed')
          : (r.st === 'stale' || r.trendKind === 'state') ? t(reason) : t('apNoHist');
        const pt = cmp && cmp.actName && hs !== 'none' ? `${trP(cmp.actName)} · ` : '';
        return `<p class="tCap">${esc(pt + what)}</p>`;
      }
      const days = dayGroups.length >= 2;
      const cap = days
        ? `${esc(trP(cmp.actName || t('apCmpActual')))} · ${esc(t('apCmpDays'))}${cmp.unit ? ` · ${esc(cmp.unit)}` : ''}`
        : esc(t('apCmpCap'));
      const spNow = days && Number.isFinite(cmp.spNow) ? cmp.spNow : null;
      const bars = window.ekoCompareBars(groups, { unit: days ? cmp.unit : '', fmt: v => fmt(v, 1), actLbl: t('apCmpActual'), spLbl: t('apCmpSp'), ref: spNow, refLbl: t('apCmpSpNow') });
      return `<p class="tCap">${cap}</p>
        <div class="apcmpleg"><span class="apcmpdot" data-k="act"></span>${esc(t('apCmpActual'))}${spLegend(E, spNow, cmp.unit)}</div>
        <div class="apcmpchart">${bars.html}</div>`;
    })() : '';
    const pack = docsFor(E, r);
    const omDocs = pack ? (pack.om ? [pack.om] : []) : (r.omDocs || []);
    const warranty = pack ? (pack.warranty || null) : (r.warranty || null);
    const docBox = d2 => { const title = arL ? (d2.tAr || d2.tEn) : d2.tEn;
      return pbox({ kind: t('ap.doc'), title, detail: d2.meta || '', act: d2.url ? 'docOpen' : null, data: d2.url ? { url: d2.url, title } : null }); };
    const wtyPick = which => {
      if (which === 'start' && r.wtyStart) return r.wtyStart;
      if (which === 'end' && r.wtyEnd) return r.wtyEnd;
      const fromPts = (r.points || []).find(p => wtySlot(p.navName) === which);
      if (fromPts && fromPts.currentValue) return fromPts.currentValue;
      const fromParams = (r.params || []).find(p => wtySlot(p[0]) === which);
      return fromParams ? fromParams[2] : null;
    };
    const wtyFmt = v => {
      if (v == null || v === '' || v === '—' || v === '--') return null;
      const s = String(v).trim();
      if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
        const d = new Date(s);
        if (!isNaN(d.getTime())) return d.toLocaleDateString(arL ? 'ar-AE' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
      }
      return s;
    };
    const wtyYmd = v => {
      if (v == null || v === '' || v === '—' || v === '--') return null;
      const s = String(v).trim();
      const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
      if (iso) return { y: +iso[1], m: +iso[2], d: +iso[3] };
      const dt = new Date(s);
      if (isNaN(dt.getTime())) return null;
      return { y: dt.getFullYear(), m: dt.getMonth() + 1, d: dt.getDate() };
    };
    const dubaiYmd = () => {
      try {
        const tz = (window.INJECTED_PROJECT_CONFIG && window.INJECTED_PROJECT_CONFIG.site && window.INJECTED_PROJECT_CONFIG.site.timezone) || 'Asia/Dubai';   /* the open project's site */
        const parts = new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(new Date());
        const g = k => parseInt((parts.find(p => p.type === k) || {}).value, 10);
        return { y: g('year'), m: g('month'), d: g('day') };
      } catch (e) {
        const n = new Date();
        return { y: n.getFullYear(), m: n.getMonth() + 1, d: n.getDate() };
      }
    };
    const wtyStartVal = wtyFmt(wtyPick('start'));
    const wtyEndVal = wtyFmt(wtyPick('end'));
    const endYmd = wtyYmd(wtyPick('end'));
    let wtyLeftTxt = null;
    if (endYmd) {
      const today = dubaiYmd();
      const left = Math.round((Date.UTC(endYmd.y, endYmd.m - 1, endYmd.d) - Date.UTC(today.y, today.m - 1, today.d)) / 86400000);
      if (left > 0) wtyLeftTxt = t('apWtyLeft', { n: left });
      else if (left === 0) wtyLeftTxt = t('apWtyToday');
      else wtyLeftTxt = t('apWtyExpired');
    }
    /* Alarm history: one toggle per alarm, keyed by the alarm's id (never its position); its events come with the alarm */
    const histOpen = a => !!(E.state.alHistOpen && E.state.alHistOpen[a.id]);
    const histBtn = a => {
      if(!a.id) return '';
      const on = histOpen(a), lbl = esc(t(on ? 'alHistCollapse' : 'alHistExpand'));
      return `<button type="button" class="alhbtn" data-act="alHist" data-v="${esc(a.id)}" aria-expanded="${on}"${on ? ` aria-controls="alh-${esc(a.id)}"` : ''} aria-label="${lbl}" data-tip="${lbl}">${on ? '−' : '+'}</button>`;
    };
    const histWhen = ms => ms == null ? '' : new Date(ms).toLocaleString(arL ? 'ar-AE' : 'en-GB', { day:'numeric', month:'short', hour:'2-digit', minute:'2-digit' });
    const histPanel = a => {
      if(!a.id || !histOpen(a)) return '';
      const list = Array.isArray(a.hist) ? a.hist : null;   /* no list = the backend sent none; an empty list = FIN holds no other record */
      const inner = !list ? `<p class="alempty">${esc(t('alHistUnavail'))}</p>`
        : !list.length ? `<p class="alempty">${esc(t('alHistNone'))}</p>`
        : `<ul class="alhl">${list.map(h => `<li class="alhe"><div class="alhh"><span class="alhw tMonoS">${esc(histWhen(h.at))}</span><span class="statchip" data-sev="${h.sev}">${esc(t('rib'+h.sev[0].toUpperCase()+h.sev.slice(1)).toLowerCase())}</span><span class="alhs">${esc(t(h.open ? 'alHistOpen' : 'alHistCleared'))}</span></div><div class="alhm">${esc(h.msg)}</div>${h.tech ? `<div class="alreftech">${esc(h.tech)}</div>` : ''}</li>`).join('')}</ul>`;
      return `<div class="alhist" id="alh-${esc(a.id)}" role="region" aria-label="${esc(t('alHistTitle'))}">${inner}${list ? `<div class="alhnote">${esc(t('alHistScope'))}</div>` : ''}</div>`;
    };
    /* E15: the D182 drawer for every asset (Alarms, Activity, Analytics, O&M, Warranty, Control), with the FIN content in its blocks */
    const row = (name, valX) => `<div class="aprow"><dt><span class="aprown">${esc(name)}</span></dt><dd>${valX}</dd></div>`;
    const rows = html => html ? `<dl class="aprows">${html}</dl>` : '';
    const sec = label => `<h3 class="apsec">${esc(label)}</h3>`;
    const empty = key => `<p class="apempty">${esc(t(key))}</p>`;
    const recBox = (text, basis) => text ? pbox({ kind: t('apRecommended'), title: text, detail: basis ? t('apRecBasis') + ' ' + basis : '' }) : '';
    const recOf = (a, own) => recBox(a.recEn && (arL ? (a.recAr || a.recEn) : a.recEn), a.basisEn && (arL ? (a.basisAr || a.basisEn) : a.basisEn)) + recBox(own);
    let body = '';
    if(tab === 'alarms'){
      const useMedicalTab = medicalCard && window.EKO_TABSUI && window.EKO_ALUI;
      const readingRows = (r.alarmPts || []).filter(p => fcuClean(p[2]) && !worded(p[2]));
      const boxes = als.map(a => { const L = E.alarmParts(a);   /* the technical line stays visible, as before */
        if (useMedicalTab && a === selectedAlarm) {
          const rec = arL ? a.recAr || a.recEn : a.recEn;
          const detail = arL ? a.techAr || a.techEn : a.techEn;
          const message = arL ? a.plainAr || a.plainEn : a.plainEn;
          const advice = window.EKO_ALUI.finAdvice(detail, message, rec);
          const readings = medicalAlarmReadings(E, r, worded);
          const alarm = medicalAlarm(E, a);
          if (advice.title) alarm[arL ? 'plainAr' : 'plainEn'] = advice.title;
          const technical = detail?.trim() !== advice.title ? detail : null;
          const originalMessage = message?.trim() !== advice.title && message?.trim() !== technical?.trim() ? message : null;
          const guide = window.EKO_GUIDANCE
            ? window.EKO_GUIDANCE.resolve({ lang: E.lang, type: [r.typeEn, r.id].join(' '), text: [a.plainEn, a.techEn].join(' '), advice })
            : { steps: advice.steps, causes: advice.causes.map(text => ({ text, verdict: 'notKnown' })) };
          return window.EKO_TABSUI.alarmTab({
            lang: E.lang, alarms: [alarm],
            guide,
            readings: readings.length ? readings : readingRows.map(p => ({ label: trP(p[0]), value: fcuClean(p[2]) })),
            tech: { code: technical, points: [originalMessage] },
            person: who => E.person(who)
          }) + histBtn(a) + histPanel(a);
        }
        return `<div class="apalarm">${pbox({ kind: t('ap.alarmKind.' + a.sev), time: a.ageH != null ? E.fmtAge(a.ageH) : (a.age || ''),
          title: (arL ? (a.plainAr || a.plainEn) : a.plainEn) || L.main,
          detail: a.ack ? t('ackShort', { time: a.ack.time, who: E.person(a.ack.who) }) : t('apUnack'),
          value: L.sub ? [t('ap.reading'), L.sub] : null, sev: a.sev, acked: !!a.ack, hend: histBtn(a),
          actions: medicalCard
            ? (a !== selectedAlarm ? [{ act: 'cardAlarm', data: { alarm: a.id }, label: t('apSelectAlarm') }] : [])
            : (a.ack ? [] : [{ act: 'ackAlarm', data: { alarm: a.id }, label: t('acknowledge') }]) })}${recOf(a, L.rec)}${histPanel(a)}</div>`; }).join('');
      const fdd = fddRows.map(p => { const v = String(E.clip2(p[2]));
        const healthy = /^(normal|ok|false|off|0|healthy)$/i.test(v.trim()) || /[-–:]\s*normal\s*$/i.test(v);
        const rule = foldNav(p[0]), own = rule ? als.find(a => foldNav(a.state).indexOf(rule) !== -1) : null;
        return pbox({ kind: t('apFdd'), title: trP(p[0]), value: [t(v.length < 16 ? 'dgc.status' : 'ap.reading'), v], sev: healthy ? '' : (own || worst || { sev: 'critical' }).sev }); }).join('');
      const pts = useMedicalTab ? '' : readingRows.map(p => row(trP(p[0]), esc(fcuClean(p[2])))).join('');
      const wo = (r.workOrders || []).length ? sec(t('apWoTab')) + workOrderBody(E, r) : '';
      body = (als.length ? '' : empty('ap.noAlarms')) + (boxes || fdd ? `<div class="pboxes">${boxes}${fdd}</div>` : '')
        + (pts ? sec(t('ap.readings')) + rows(pts) : '') + wo;
    } else if(tab === 'activity'){
      body = medicalCard && window.EKO_TABSUI ? medicalActivity(E, r, als)
        : window.EKO_ACT ? window.EKO_ACT.tab(E, r, als, finAsset(E, id)) : empty('ap.noActivity');
    } else if(tab === 'workorder'){
      body = workOrderBody(E, r);
    } else if(tab === 'analytics'){
      const live = typeRows || (fahuRows ? fahuRows + (analogRows || '') : analogRows);
      body = `<section class="pcard"${kpiAttrs('widget.asset.history')}><h3 class="pcardt" data-dashboard-kpi-label>${esc(t('apFullT'))}</h3>${graphBlock}</section>`
        + sec(t('apLiveParams')) + (live ? rows(live) : empty('apNoLive'));
    } else if(tab === 'om' || (medicalCard && tab === 'warranty')){
      body = rows(row(t('apMake'), esc(r.make || t('emptyDash'))) + row(t('apSerial'), esc(r.serial || t('emptyDash'))) + row(t('apSvc'), esc(r.svc || t('emptyDash')))
          + row(t('apCafmRec'), r.cafm ? `<button class="aplink" aria-disabled="true" data-tip="${esc(t('apCafmOpen'))}">${esc(r.cafm)}</button>` : esc(t('emptyDash'))))
        + sec(t('ap.docs')) + (omDocs.length ? `<div class="pboxes">${omDocs.map(docBox).join('')}</div>` : empty('omEmpty'));
    }
    if(tab === 'warranty' || (medicalCard && tab === 'om')){
      const dates = (wtyStartVal ? row(t('apWtyStart'), esc(wtyStartVal)) : '') + (wtyEndVal ? row(t('apWtyEnd'), esc(wtyEndVal)) : '') + (wtyLeftTxt ? row(t('apWtyRemain'), esc(wtyLeftTxt)) : '');
      body += (medicalCard ? sec(t('apWtyTab')) : '') + rows(dates) + (warranty ? `<div class="pboxes">${docBox(warranty)}</div>` : '') + (!dates && !warranty ? empty('wtyEmpty') : '');
    }
    if(tab === 'control'){
      /* The shared controller card uses the approved points the backend returned. */
      body = controlPoints.length ? (E.coreUi && window.EKO_CTLUI
          ? window.EKO_CTLUI.html({ assetId: id, tag: id, points: controlPoints, readings: r.points, name: p => trP(p.navName), lang: E.lang })
          : rows(controlPoints.map(p => liveRow(E, trP(p.navName), p.text || p.currentValue, p)).join('')))
        : window.EKO_CTL.controlTab(E, r);
    }
    /* the simulation engine's own content (its KPI tile, charts, points, activity, nameplate, record and warranty) inside the shared card */
    const simBody = !!E.sim && !finAsset(E, id);
    if (simBody && ['analytics', 'activity', 'workorder', 'om', 'warranty'].includes(tab)) {
      const engineBody = tb => { const keep = E.state.apTab; E.state.apTab = tb; try { const p = engineAssetPanel(E, true); return p && p.body != null ? p.body : ''; } finally { E.state.apTab = keep; } };
      body = tab === 'om' || tab === 'warranty' ? engineBody('om') + engineBody('warranty') : engineBody(tab === 'workorder' ? 'activity' : tab);
    }
    if (medicalCard && window.EKO_TABSUI && ['om', 'warranty'].includes(tab) && !simBody) {
      const finId = r.finId || selectedAlarm?.sourceId;
      const metadata = window.EKO_HOST_ENGINE?.equipmentMetadata?.(id, finId, r.bimId || selectedAlarm?.bimId);
      const doc = d => d && { name: arL ? d.tAr || d.tEn : d.tEn, url: d.url };
      body = window.EKO_TABSUI.docsTab({
        lang: E.lang,
        asset: {
          tag: id, make: metadata?.make ?? fcuClean(r.make), model: metadata?.model ?? fcuClean(r.model),
          serial: metadata?.serial ?? fcuClean(r.serial), installed: metadata?.installed ?? fcuClean(r.installed),
          svc: metadata?.svc ?? fcuClean(r.svc), cafm: fcuClean(r.cafm),
          serves: window.EKO_HOST_ENGINE?.servedRooms?.(id, finId),
        },
        docs: { om: doc(omDocs[0]) }, warranty: { end: endYmd ? new Date(endYmd.y, endYmd.m - 1, endYmd.d).toISOString() : null, cert: doc(warranty) },
      });
    }
    if (tab === 'om' || (medicalCard && tab === 'warranty')) body += connectedSection(E, id);
    const back = E.state.locFocus && !E.state.locFocus.pending && !E.stacked() ? `<div class="apback"><button class="btnG btnSm" data-act="locBack">${icon('chevL',14)} ${esc(t('backToAssets'))}</button></div>` : '';
    const wide = `<button class="iconbtn icon26" data-act="apWide" data-on="${E.state.apWide?1:0}" aria-pressed="${E.state.apWide?'true':'false'}" aria-label="${esc(t('mpExpand'))}">${icon('maximize',14)}</button>`;
    const panel = `<aside id="assetpanel" data-born="${E.state.born==='asset'?1:0}" data-wide="${E.state.apWide?1:0}" data-tab="${tab}" role="dialog" aria-label="${esc(id)}"><div class="draghandle"></div>${back}`;
    if (medicalCard) {
      /* a project that is not Medical live raises its work orders through the CMMS facade (cwo); the number it returns marks them raised */
      const raisedWo = !E.medicalLiveUi && E.state.woRaised[id];
      const alarms = als.map(a => raisedWo ? { ...medicalAlarm(E, a), wo: { id: String(raisedWo), status: 'open' } } : medicalAlarm(E, a));
      const asset = medicalAsset(r);
      if(modelState) asset.modelEl = modelState === 'ready';
      if (endYmd) asset.wtyEnd = new Date(endYmd.y, endYmd.m - 1, endYmd.d, 23, 59, 59, 999).toISOString();
      const cardTab = { alarms: 'alarm', om: 'docs', warranty: 'docs', workorder: 'activity' }[tab] || tab;
      const sector = r.workOrders?.length ? [{ id: 'workorder', label: t('apWoTab') }] : [];
      return panel + window.EKO_CARDUI.frame({
        asset, alarms, alarm: alarms.find(a => a.id === selectedAlarm?.id),
        lang: E.lang, tab: cardTab, body, sector, can: { control: !!ctl, raise: !E.medicalLiveUi, shelve: ['technician', 'engineer', 'manager'].includes(E.role()) }, showPointNote: false, modelNote,
        headerActions: eqLabelsEye(E, r) + wide
      }) + '</aside>';
    }
    const orders = r.workOrders || [];
    const woOver = orders.some(o => o.status === 'over');
    const badge = `<span class="cbadge" data-sev="${worst ? worst.sev : 'none'}">${als.length}</span>`;
    const woBadge = orders.length ? `<span class="cbadge" data-sev="${woOver ? 'high' : 'none'}">${orders.length}</span>` : '';
    const tabBtn = (k, lbl, extra) => `<button class="aptab" data-on="${tab===k}" data-act="apTab" data-v="${k}">${esc(lbl)}${extra||''}</button>`;
    const mobileLocate = `<button class="btnG" data-act="locate" data-asset="${esc(id)}"${modelNote ? ' disabled' : ''}>${esc(t('locate3d'))}</button>`;
    return `${panel}
      <div class="aphead">
        <span class="tMono grow fw6" data-tip="${esc(id)}" data-tipif="trunc">${esc(id)}</span>
        <span class="apacts" role="group" aria-label="${esc(t('apActions'))}">
          ${apAct('locate', id, 'box', t('locate3d'), !!modelNote)}${woIcon(E, id)}${apAct('none', id, 'external', t('apCafmOpen'))}</span>
        ${eqLabelsEye(E, r)}
        <button class="iconbtn icon26 aibtn tipU" data-act="aiOpen" data-ai-label="${esc(id)}" data-ai-topic="alarms" data-ai-cap="${esc(arL?(r.levelAr||r.level):r.level)}" data-tip="${esc(t('ai.about'))}" aria-label="${esc(t('ai.about'))}">${icon('spark',16)}</button>
        ${wide}
        <button class="iconbtn icon26" data-act="closeAsset" aria-label="${esc(t('close'))}">${icon('x',12)}</button>
      </div>
      <div class="apctx" data-tip="${esc(ctx)}" data-tipif="trunc">${esc(ctx)}</div>
      ${modelNote ? `<div class="apctx">${esc(modelNote)}</div>` : ''}
      <div class="aptabs">${tabBtn('alarms', t('apAlarms'), badge)}${tabBtn('activity', t('apActivityTab'))}${tabBtn('analytics', t('apFullT'))}${tabBtn('om', t('apOmTab'))}${tabBtn('warranty', t('apWtyTab'))}${tabBtn('workorder', t('apWoTab'), woBadge)}${ctl?tabBtn('control', t('apControlTab')):''}</div>
      <div class="apbody">${body}</div>
      <div class="apfoot apfootmob">
        ${E.state.woRaised[id] || (E.state.woPhase||{})[id]
          ? `${woBtn(E, id)}${mobileLocate}`
          : `<button class="btnP" data-act="cwo" data-asset="${esc(id)}">${esc(t('cwo'))}</button>
             ${mobileLocate}`}
        <button class="btnG apcafm" aria-disabled="true" data-tip="${esc(t('apCafmOpen'))}" aria-label="${esc(t('apCafmOpen'))}">${dicon('external',15)}</button>
      </div></aside>`;
  }

  /* What the unit is joined to through the MEP model's ports, one row per run; Dashboard Settings › Disciplines turns it on */
  function connectedSection(E, id){
    if(window.INJECTED_PROJECT_CONFIG?.connectedEquipment !== true) return '';
    const c = window.EKO_HOST_ENGINE?.connectedEquipment?.(id);
    if(!c) return '';
    const t = (k, v) => E.t(k, v);
    const head = `<section class="ekSec apconn"><h3 class="apsec">${esc(t('conn.title'))}</h3>`;
    const note = key => `${head}<p class="tCap">${esc(t(key))}</p></section>`;
    if(c.state === 'loading') return note('conn.loading');
    if(c.state === 'noPorts') return note('conn.noPorts');
    if(c.state !== 'ready') return note('conn.none');
    if(!c.runs.length) return note('conn.empty');
    const count = (n, one, many) => t(n === 1 ? one : many, { n: fmt(n, 0) });
    const runName = r => {
      if(!r.system) return t('conn.' + r.kind);
      const type = r.system.type && !r.system.name.toLowerCase().includes(r.system.type.toLowerCase()) ? r.system.type : '';
      return type ? `${r.system.name} \u00b7 ${type}` : r.system.name;
    };
    const runs = c.runs.map(r => {
      const bits = [];
      if(r.valves) bits.push(r.kind === 'air' ? count(r.valves, 'conn.damper', 'conn.dampers') : count(r.valves, 'conn.valve', 'conn.valves'));
      if(r.ends.length) bits.push(t('conn.ends', { list: r.ends.map(e => `${fmt(e.count, 0)} \u00d7 ${e.name}`).join(', ') }));
      const units = r.units.map(u => u.asset
        ? `<button class="aplink" data-act="openAsset" data-asset="${esc(u.asset)}">${esc(u.asset)}</button>`
        : `<span class="apconnu">${esc(t('conn.notLinked', { name: u.name }))}</span>`);
      return `<div class="ekRow"><span class="ekRowL">${esc(runName(r))}</span><span class="ekRowV">${esc(count(r.count, 'conn.element', 'conn.elements'))}</span>`
        + (bits.length ? `<span class="ekRowS">${esc(bits.join(' \u00b7 '))}</span>` : '')
        + (units.length ? `<span class="ekRowS">${esc(t('conn.shared'))} ${units.join(', ')}</span>` : '') + '</div>';
    }).join('');
    const total = t(c.capped ? 'conn.capped' : 'conn.total', { n: fmt(c.total, 0) });
    const show = E.state.paint === id
      ? `<button class="btnG btnSm apconnshow" data-act="connShow" data-asset="${esc(id)}" aria-pressed="${c.shown ? 'true' : 'false'}">${esc(t(c.shown ? 'conn.hide' : 'conn.show'))}</button>`
      : `<p class="tCap">${esc(t('conn.locateFirst'))}</p>`;
    return `${head}${runs}<p class="tCap">${esc(total)}</p>${show}</section>`;
  }

  /* Equipment whose 3D graphic carries point labels: the types the viewer draws live internals for (the same words airKind
     reads, plus FCU). The eye only shows for them: it would do nothing for anything else. */
  function hasEqLabels(asset){
    const s = (String(asset && asset.id || '') + ' ' + String(asset && asset.typeEn || '')).toUpperCase();
    return /(?:^|[^A-Z])(MAHU|ECO|FCU)(?=[^A-Z]|$)/.test(s);
  }
  function eqLabelsEye(E, asset){
    if(!hasEqLabels(asset)) return '';
    const on = E.state.eqLabelsOn !== false, tp = E.t(on ? 'eqLabelsHideTip' : 'eqLabelsShowTip');
    return `<button class="iconbtn icon26 mkeye tipU" data-act="eqLabelsToggle" data-on="${on}" aria-pressed="${on}"
      data-tip="${esc(tp)}" aria-label="${esc(tp)}">${icon(on ? 'eye' : 'eyeOff', 14)}</button>`;
  }

  /* Marker visibility (D70): ONE eye control, used in the alarms panel
     header and the Alert Centre's display section. It toggles the 3D
     markers only — never the list, the counts or the ribbon. */
  function mkEye(E){
    if (E.coreUi) return window.EKO_ALUI.markersButton(E.lang);
    const on = !!E.state.markersOn, tp = E.t(on ? 'mkHideTip' : 'mkShowTip');
    return `<button class="iconbtn icon26 mkeye" data-act="mkToggle" data-on="${on}" aria-pressed="${on}"
      data-tip="${esc(tp)}" aria-label="${esc(tp)}">${icon(on ? 'eye' : 'eyeOff', 14)}</button>`;
  }

  /* E15: the tariff and emission factor a figure was worked out with, in words; null when the site has none */
  function tariffBasis(E){
    const b = (E && E.data.basis) || {};
    if(!(b.aedPerKwh > 0) || !b.tariffId) return null;
    return { rate: b.aedPerKwh, text: E.t('basisTariff', { r: fmt(b.aedPerKwh, 2), id: b.tariffId + (b.tariffToConfirm ? E.t('basisToConfirm') : ''), v: b.tariffVersion || '' }).trim() + (b.tariffStatus === 'provisional' ? E.t('basisProv') : '') };
  }
  function emissionBasis(E){
    const b = (E && E.data.basis) || {};
    if(!(b.co2KgPerKwh > 0) || !b.co2FactorId) return null;
    return { factor: b.co2KgPerKwh, text: E.t('basisEmission', { f: fmt(b.co2KgPerKwh, 2), id: b.co2FactorId + (b.co2FactorToConfirm ? E.t('basisToConfirm') : '') }) + (b.co2FactorStatus === 'provisional' ? E.t('basisProv') : '') };
  }
  const kwhBasis = (E, kwh, tb) => E.t('basisKwh', { kwh: fmt(kwh, kwh < 100 ? 2 : 0), basis: tb.text });

  return { alarmCenterWo, esc, fmt, chartScale, icon, dicon, kpiAttrs, customizeKpis, extraReadings, tariffBasis, emissionBasis, kwhBasis, pbox, spine, alarmWorded, aiBtn, ctl, sevGlyph, sevAction, sevTipFor, actTip, sparkPath, ribbon, woBtn, brandLogo, utilitiesSummary, mkEye, medicalAsset, medicalAlarm, medicalTimeControls,
           execSummary, energySummary, alarmModPanel, alarmCenterPanel, alarmCenterSummary, alarmCenterAlarms, energyModPanel, alarmTotals, alarmReturned, alarmShelved,
           powerPage, powerParts, consModelPanel, utilitiesPanel, registerTable, assetPanel, summaryShell, treeShell, modShell, docsFor };
})();
