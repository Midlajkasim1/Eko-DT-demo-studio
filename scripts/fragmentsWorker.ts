import type { Plugin } from 'vite'

const entry = '/@thatopen/fragments/dist/index.mjs'
const worker = '/@thatopen/fragments/dist/Worker/worker.mjs'
const workerUrl = 'new URL("./Worker/worker.mjs", import.meta.url).href'
const materialController = 'class VirtualMaterialController {'
const preservedMaterialCheck = 'if (material.preserveOriginalMaterial) {\n      return false;\n    }'

/**
 * Fragments 3.4.5 allocates a new ID for every preserved highlight, even when
 * the override is identical. These IDs are stored in a Uint16Array and aren't
 * reclaimed by resetting an item's colour. Reuse definitions for the lifetime
 * of each model. The renderer still merges each override with its base material.
 */
export function fragmentsWorkerPlugin(): Plugin {
  return {
    name: 'fragments-highlight-material-cache',
    enforce: 'pre',
    transform(code, id) {
      const [file, query] = id.split('?')
      if (file.endsWith(entry)) {
        if (!code.includes(workerUrl)) this.error('The Fragments worker entry changed. Check the highlight material cache.')
        return `import ekoFragmentsWorkerUrl from './Worker/worker.mjs?worker&url';\n${code.replace(workerUrl, 'ekoFragmentsWorkerUrl')}`
      }
      if (!file.endsWith(worker) || new URLSearchParams(query).has('url')) return
      if (!code.includes(materialController) || !code.includes(preservedMaterialCheck)) {
        this.error('The Fragments material controller changed. Check the highlight material cache.')
      }
      return code.replace(materialController, `${materialController}
  _preservedMaterialIds = new Map();`).replace(preservedMaterialCheck, `if (material.preserveOriginalMaterial) {
      const { color, _explicitProps, ...properties } = material;
      const key = JSON.stringify([
        color && [color.r, color.g, color.b],
        _explicitProps?.slice().sort(),
        Object.keys(properties).sort().map(name => [name, properties[name]])
      ]);
      const existing = this._preservedMaterialIds.get(key);
      if (existing !== undefined) {
        ids.push(existing);
        return true;
      }
      this._preservedMaterialIds.set(key, this._list.length);
      return false;
    }`)
    },
  }
}
