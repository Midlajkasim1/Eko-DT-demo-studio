/* Colours are written once, as oklch(lightness chroma hue / alpha), in style.css and glass.css. Browsers from before 2023 do not know oklch():
   for them the build puts the same colour in front, as #hex or rgba(). Nothing has to be kept in step by hand.
     import { plain } from './colors.mjs';  css = plain(css)
     node colors.mjs               prints every colour with its #hex, and says which ones a normal screen (sRGB) cannot show */
import fs from 'fs';
import { hex, fits, OKLCH } from './src/color.js';

/* every rule with an oklch colour is written twice: first in plain colours, then for browsers that know oklch */
export function plain(css) {
  css = css.replace(/\/\*[\s\S]*?\*\//g, ''); let out = '', i = 0;
  while (i < css.length) {
    const o = css.indexOf('{', i), semi = css.indexOf(';', i); if (o < 0) { out += css.slice(i); break; } if (semi >= 0 && semi < o && css.slice(i, semi).trim().startsWith('@')) { out += css.slice(i, semi + 1); i = semi + 1; continue; }
    let d = 1, j = o + 1; while (j < css.length && d) { if (css[j] === '{') d++; else if (css[j] === '}') d--; j++; } const head = css.slice(i, o), body = css.slice(o + 1, j - 1); i = j;
    if (/^\s*@(media|container|supports|layer)/.test(head)) { out += `${head}{${plain(body)}}`; continue; } if (!body.includes('oklch(') || /^\s*@/.test(head)) { out += `${head}{${body}}`; continue; }
    out += `${head}{${hex(body)}}\n@supports (color:oklch(0 0 0)){${head}{${parts(body).filter(x => x.includes('oklch(')).join(';')}}}\n`;
  } return out;
}
/* the declarations of a rule; a ; inside brackets or quotes does not end one */
function parts(s) { const r = []; let d = 0, q = '', a = 0; for (let k = 0; k < s.length; k++) { const c = s[k]; if (q) { if (c === q) q = ''; } else if (c === '"' || c === "'") q = c; else if (c === '(') d++; else if (c === ')') d--; else if (c === ';' && !d) { r.push(s.slice(a, k)); a = k + 1; } } r.push(s.slice(a)); return r.map(x => x.trim()).filter(Boolean); }

if (process.argv[1]?.endsWith('colors.mjs')) for (const f of ['style.css', 'glass.css']) { const p = new URL('src/' + f, import.meta.url); if (!fs.existsSync(p)) continue; console.log(f); for (const m of fs.readFileSync(p, 'utf8').matchAll(new RegExp('(--[\\w-]+)\\s*:\\s*(' + OKLCH.source + ')', 'g'))) console.log('  ' + m[1].padEnd(12), m[2].padEnd(30), hex(m[2]).padEnd(24), fits(parseFloat(m[3]) / (m[3].endsWith('%') ? 100 : 1), +m[4], +m[5]) ? '' : 'outside sRGB, shown with less chroma'); }
