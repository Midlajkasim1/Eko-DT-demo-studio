/**
 * Keeps the compiled viewer in dist/ in step with the source. An export takes the dashboard's scripts from static/ as they are now, but the viewer itself from the last
 * `npm run build`. A viewer older than the source knows none of the pages added since: it drops them from the project's choices without an error. So the build writes down
 * what it was made from (VIEWER_BUILD_FILE), and an export from `npm run dev` compares that with the source and builds the viewer again when they differ.
 */
import { spawn } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { VIEWER_BUILD_FILE } from '../src/lib/viewerAssets.ts'

/** Everything `vite build` reads. static/ and templates/ are not here: an export reads those live (viewerAssets.ts). */
const SOURCES = ['src', 'public', 'index.html', 'viewer.html', 'vite.config.ts', 'tsconfig.json', 'tsconfig.app.json', 'package.json', 'package-lock.json']

function filesOf(root: string, name: string, out: string[]): string[] {
  const stat = fs.statSync(path.join(root, name), { throwIfNoEntry: false })
  if (stat?.isDirectory()) for (const entry of fs.readdirSync(path.join(root, name))) filesOf(root, `${name}/${entry}`, out)
  else if (stat?.isFile()) out.push(name)
  return out
}

export function viewerSourceHash(root: string): string {
  const env = fs.readdirSync(root).filter(name => /^\.env(\.|$)/.test(name))
  const hash = crypto.createHash('sha256')
  for (const name of [...SOURCES, ...env].flatMap(source => filesOf(root, source, [])).sort()) {
    const bytes = fs.readFileSync(path.join(root, name))
    hash.update(`${name}\n${bytes.length}\n`).update(bytes)
  }
  return hash.digest('hex')
}

/** Called by the build itself, with the hash taken before it read the source: a file changed during the build makes the next export build again. */
export function markViewerBuild(dist: string, hash: string): void {
  fs.writeFileSync(path.join(dist, VIEWER_BUILD_FILE), JSON.stringify({ hash, builtAt: new Date().toISOString() }))
}

function viewerIsCurrent(root: string, dist: string): boolean {
  try {
    return fs.existsSync(path.join(dist, 'viewer.html')) &&
      JSON.parse(fs.readFileSync(path.join(dist, VIEWER_BUILD_FILE), 'utf8')).hash === viewerSourceHash(root)
  } catch {
    return false   // no build yet, or one from before this check
  }
}

function build(root: string): Promise<void> {
  return new Promise((resolve, reject) => {
    // The dev server sets NODE_ENV=development for itself; inherited, it would put React's development build into the viewer.
    const child = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'build'], {
      cwd: root, env: { ...process.env, NODE_ENV: 'production' }, windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'],
    })
    let errors = ''
    child.stderr.on('data', chunk => { errors = (errors + chunk).slice(-8000) })
    child.on('error', reject)
    child.on('close', code => {
      if (code === 0) return resolve()
      console.error(`[viewer] the build failed:\n${errors}`)
      // eslint-disable-next-line no-control-regex
      const lines = errors.replace(/\x1b\[[\d;]*m/g, '').split('\n').map(line => line.trim()).filter(Boolean)
      reject(new Error((lines[lines.findIndex(line => /^error during build/i.test(line)) + 1] ?? `exit code ${code}`).slice(0, 300)))
    })
  })
}

let inFlight: Promise<void> | null = null

/** Builds the viewer again when dist/ is not from the current source. One build at a time. Throws when it cannot be built. */
export function ensureViewerBuild(root: string, dist: string): Promise<void> {
  if (inFlight) return inFlight
  if (viewerIsCurrent(root, dist)) return Promise.resolve()
  console.log('[viewer] the source changed since the last build: building the viewer for this export (about a minute)')
  const started = Date.now()
  inFlight = build(root)
    .then(() => console.log(`[viewer] built in ${Math.round((Date.now() - started) / 1000)} s`))
    .finally(() => { inFlight = null })
  return inFlight
}
