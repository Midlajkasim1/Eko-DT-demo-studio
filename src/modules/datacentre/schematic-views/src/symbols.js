/* Standard-style symbols, 24 x 24, drawn with the current text colour. Used by the single line diagram, lists and search. */
const c = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}"/>`, x = (X, Y, s = 1.7) => `<path d="M${X - s} ${Y - s}l${2 * s} ${2 * s}M${X + s} ${Y - s}l${-2 * s} ${2 * s}"/>`;
const P = d => `<path d="${d}"/>`, dot = (X, Y, r = 1.3) => `<circle cx="${X}" cy="${Y}" r="${r}" fill="currentColor" stroke="none"/>`;
const txt = (X, Y, s, t) => `<text x="${X}" y="${Y}" font-size="${s}" text-anchor="middle" fill="currentColor" stroke="none" font-weight="700">${t}</text>`;
export const SYM = {
  UTILITY: P('M12 2v20M7 22l5-14 5 14M6 7h12M7.5 12h9M6 7l1 3M18 7l-1 3M9 17h6'),
  RMU: P('M12 1.500v5M12 17.500v5M12 17.500L7.5 8.500M9.5 6.500h5') + P('M3.5 4v16M20.5 4v16') + dot(12, 17.5),
  TX: c(12, 8, 5.6) + c(12, 16, 5.6),
  ATS: P('M6 2v5.500M18 2v5.500M12 22v-6.500L7 8.5') + c(6, 8.8, 1.3) + c(18, 8.8, 1.3) + dot(12, 15.5, 1.5),
  GEN: c(12, 12, 9) + txt(12, 13.4, 9.5, 'G') + P('M8.5 17c1.2-1.5 2.3-1.5 3.5 0s2.3 1.5 3.5 0'),
  MDB: P('M2 6h20') + P('M6 6v12M12 6v12M18 6v12') + x(6, 12) + x(12, 12) + x(18, 12),
  SMDB: P('M3 6h18') + P('M8 6v12M16 6v12') + x(8, 12) + x(16, 12),
  DB: P('M4 6h16') + P('M8 6v11M12 6v11M16 6v11') + dot(8, 18, 1.2) + dot(12, 18, 1.2) + dot(16, 18, 1.2),
  MCC: P('M3 4.500h18M12 4.500v4') + c(12, 14.8, 6.2) + txt(12, 17.6, 7.6, 'M'),
  UPS: '<rect x="3" y="3" width="18" height="18"/>' + P('M21 3L3 21M6 7.500h5M6 10h5M13.5 16.500c1-1.7 1.9-1.7 2.7 0s1.7 1.7 2.7 0'),
  UDB: P('M3 6h18M12 1.500V6') + P('M7 6v12M17 6v12') + x(7, 12) + x(17, 12),
  PDU: '<rect x="7" y="2" width="10" height="20" rx="1.5"/>' + P('M10 6.500h4M10 10.200h4M10 13.800h4M10 17.500h4'),
  RACKC: '<rect x="6" y="2" width="12" height="20" rx="1"/>' + P('M8.5 6h7M8.5 9h7M8.5 12h7M8.5 15h7M8.5 18h7'),
  RACKA: '<rect x="6" y="2" width="12" height="20" rx="1"/>' + P('M8.5 5.500h7M8.5 8.500h7M8.5 18.500h7') + P('M12 11c1.8 2 2.2 2.8 2.2 3.600a2.2 2.2 0 0 1-4.4 0c0-.8.4-1.6 2.2-3.600z'),
  HALL: '<rect x="2" y="4" width="20" height="16" rx="1"/>' + P('M5 8h2v3H5zM9 8h2v3H9zM13 8h2v3h-2zM17 8h2v3h-2zM5 13.500h2v3H5zM9 13.500h2v3H9zM13 13.500h2v3h-2zM17 13.500h2v3h-2z'),
  CH: P('M12 2.500v19M3.8 7.200l16.4 9.600M20.2 7.200L3.8 16.8') + P('M9.5 4.200L12 6.600l2.5-2.400M9.5 19.800l2.5-2.4 2.5 2.400M3.8 10.500l3.4-.9-1-3.300M20.2 13.500l-3.4.9 1 3.300M17.8 6.300l-1 3.3 3.4.9M6.2 17.700l1-3.3-3.4-.9'),
  FCW: '<rect x="2.5" y="3" width="19" height="18" rx="1"/>' + c(7.6, 8, 2.9) + c(16.4, 8, 2.9) + c(7.6, 16, 2.9) + c(16.4, 16, 2.9),
  CDU: '<rect x="4" y="2.5" width="16" height="19" rx="1"/>' + P('M1.5 8H8l3 4-3 4H1.500M22.5 8H16l-3 4 3 4h6.5'),
  CRAH: '<rect x="3" y="3" width="18" height="18" rx="1"/>' + P('M6 7.500l2.4-2 2.4 2 2.4-2 2.4 2 2.4-2') + c(12, 14.6, 4.2) + P('M12 14.600l2.8-2M12 14.600l.2 3.500M12 14.600L9 13'),
  RTU: P('M2 20.500h20M4 20.500V9h16v11.500M4 9l2-3h12l2 3') + c(9, 14.6, 3) + P('M14.5 12.500h3M14.5 15h3M14.5 17.500h3'),
  VAV: P('M2 6h20M2 18h20M7 17L17 7') + c(12, 12, 1.7),
  FD: P('M2 6h20M2 18h20') + P('M12 7.500c2.6 2.7 3.5 3.9 3.5 5.500a3.5 3.5 0 0 1-7 0c0-1.1.6-2 1.6-2.7.1 1 .5 1.4.9 1.6.2-1.7.3-3 1-4.400z'),
  RTH: P('M10 13.300V5a2.4 2.4 0 0 1 4.8 0v8.300a4.5 4.5 0 1 1-4.8 0z') + dot(12.4, 17, 2) + P('M12.4 8.500v7.5'),
  LOOP: P('M4.5 9a8 8 0 0 1 14.5-1.500M19.5 15A8 8 0 0 1 5 16.5') + P('M19.5 3.500v4.300h-4.300M4.5 20.500v-4.300h4.3'),
  ROOMS: P('M3 21V4h18v17M9 21v-9h6v9M2 21h20') , SERVICES: P('M12 2.500l8 3v6c0 5-3.4 8.4-8 10-4.6-1.6-8-5-8-10v-6zM8.5 12l2.5 2.5 4.5-5'),
  LIGHTING: P('M9 18h6M10 21h4M12 3a6 6 0 0 1 3.5 10.900c-.6.5-.9 1.3-.9 2.100h-5.200c0-.8-.3-1.6-.9-2.100A6 6 0 0 1 12 3z')
};
SYM.UPSC = SYM.HUPS = SYM.UPS; SYM.UDBC = SYM.UDB;
export const icon = (t, cls = 'ic', s = 24) => `<svg class="${cls}" viewBox="0 0 24 24" width="${s}" height="${s}" aria-hidden="true">${SYM[t] || SYM.HALL}</svg>`;
/* the lamp says the state by shape as well as by colour */
export const LAMP = {
  run: '<circle r="6"/>', standby: '<circle r="4.8" class="o"/>', alt: '<path d="M0-7L7 0 0 7-7 0z"/>', one: '<circle r="5.2" class="o"/><path d="M0-5.200a5.2 5.2 0 0 0 0 10.400z"/>',
  battery: '<path d="M-7-4.500H5v9H-7zM6-2h2v4H6z"/><path d="M-3.5-1.800v3.600M0-1.800v3.6" class="q"/>', off: '<rect x="-5" y="-5" width="10" height="10" class="o"/><path d="M-5 5L5-5" class="o"/>',
  alarm: '<path d="M0-7.500L8 6.500H-8z"/><path d="M0-2.500v4M0 3.600v.6" class="q"/>', none: '<circle r="4.8" class="o d"/>',
  /* after a power failure: the origin; a unit without supply because of it; a unit that something on battery feeds */
  fault: '<circle r="7.4"/><path d="M-2.900-2.900l5.800 5.800M2.900-2.900l-5.800 5.800" class="q w"/>', lost: '<circle r="5.600" class="o"/><path d="M-3.900 3.900l7.800-7.800" class="o"/>', fed: '<path d="M-7-4.500H5v9H-7zM7-1.500v3" class="o"/>'
};
for (const k in LAMP) LAMP[k] = LAMP[k].replace(/(\d)\.(\d)00/g, '$1.$2');
