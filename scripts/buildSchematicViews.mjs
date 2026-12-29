/* Builds the Data Centre schematic views (Anthony's <eko-dc-schematic>) from src/modules/datacentre/schematic-views into
   static/dashboard/modules/datacentre/schematic-views, from where the dashboard loads them. Run it after a change there:
     npm run build:schematic
   The pictures (assets/eq), the two rack models (assets/models) and the 3D model of the site (data/site.js, as received)
   are kept only in the static folder. No internet needed. */
import { build } from 'esbuild'
import fs from 'node:fs'
import path from 'node:path'
import { plain } from '../src/modules/datacentre/schematic-views/colors.mjs'

const root = path.resolve(import.meta.dirname, '..')
const from = path.join(root, 'src/modules/datacentre/schematic-views')
const to = path.join(root, 'static/dashboard/modules/datacentre/schematic-views')
const read = file => fs.readFileSync(path.join(from, file), 'utf8')
const write = (file, text) => {
  fs.mkdirSync(path.dirname(path.join(to, file)), { recursive: true })
  fs.writeFileSync(path.join(to, file), text)
}

/** component.js imports ./all.css: the five style sheets in one, each colour also in the older notation */
const styles = {
  name: 'styles',
  setup(b) {
    b.onLoad({ filter: /[\\/]all\.css$/ }, async () => {
      const contents = plain(['style', 'ui', 'faults', 'viewer', 'eko-look'].map(f => read(`src/${f}.css`)).join(''))
      const out = await build({ stdin: { contents, loader: 'css' }, minify: true, write: false })
      return { contents: out.outputFiles[0].text, loader: 'text' }
    })
    b.onResolve({ filter: /^\.\/all\.css$/ }, () => ({ path: path.join(from, 'src/all.css') }))
  },
}

/** the 3D model is a file of its own, but it shows the units and states of the drawings: it gets them from app.js, not a second copy */
const shared = {
  name: 'shared',
  setup(b) {
    b.onResolve({ filter: /\/(data|draw|color|symbols|common)\.js$/ }, () => ({ path: 'parts', namespace: 'shared' }))
    b.onLoad({ filter: /.*/, namespace: 'shared' }, () => ({ contents: 'module.exports = window.EKO_DCS_PARTS' }))
  },
}

const bundle = async (file, ...plugins) => (await build({
  entryPoints: [path.join(from, file)], bundle: true, minify: true, format: 'iife', target: 'es2021', legalComments: 'none',
  write: false, define: { INLINE: 'false' }, loader: { '.svg': 'text', '.html': 'text' }, plugins: [styles, ...plugins],
})).outputFiles[0].text

write('eko-dc-schematic.js', await bundle('src/component.js'))
write('assets/rack3d.js', await bundle('src/rack3d.js'))
write('assets/model3d.js', await bundle('src/model3d.js', shared))
write('assets/lang/ar.js', read('src/lang/ar.js'))

// The equipment network without the working notes on its source files
const network = JSON.parse(read('network/eko_dc_network.json'))
const { title, built, equipment, points } = network.meta
delete network.findings
delete network.corrections
network.meta = { title, built, equipment, points }
write('data/eko_dc_network.js', `window.EKO_DCS_NETWORK=${JSON.stringify(network)};\n`)

console.log(`schematic views: ${equipment} units, ${points} points → ${path.relative(root, to)}`)
