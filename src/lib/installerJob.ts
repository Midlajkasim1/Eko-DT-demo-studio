import { ExportCancelledError } from '@/lib/exportFile'
import type { InstallerApp, InstallerResult, InstallerStatus, InstallerStep, SavedExport } from '@/lib/installerStatus'
import type { WriteBytes } from '@/lib/zipStreamWriter'

const INSTALLER = '/__eko/installer'
const JOBS = `${INSTALLER}/jobs`
const ASK_EVERY_MS = 1000

/** Windows cannot run a Setup.exe past 4 GB; this leaves room for the viewer and the backend */
export const INSTALLER_MAX_BYTES = 3.7e9

export interface InstallerJob {
  write: WriteBytes
  /** Resolves when Setup.exe is there, or the ZIP when it could not be built */
  build: (app: InstallerApp, onStep: (step: InstallerStep) => void, signal: AbortSignal) => Promise<InstallerResult>
  /** Into the Downloads folder by the Studio's server; the browser downloads it (no folder in the answer) only when that fails */
  save: (fileName: string) => Promise<Partial<SavedExport>>
  cancel: () => Promise<void>
}

async function ask<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(JOBS + path, { cache: 'no-store', ...init }).catch(() => null)
  if (!res?.headers.get('Content-Type')?.includes('application/json')) {
    throw new Error('The Windows installer can only be built from a Studio that runs on this Windows PC. Use Export selected as ZIP.')
  }
  const body = await res.json() as T & { error?: string }
  if (!res.ok) throw new Error(body.error ?? `The installer helper answered ${res.status}.`)
  return body
}

/** Sends an export to the Studio's own server, which turns it into one Setup.exe (scripts/installerJobs.ts). */
export async function startInstallerJob(): Promise<InstallerJob> {
  const { id } = await ask<{ id: string }>('', { method: 'POST' })
  return {
    write: async bytes => { await ask(`/${id}/parts`, { method: 'POST', body: bytes as BodyInit }) },
    build: async (app, onStep, signal) => {
      await ask(`/${id}/build`, { method: 'POST', body: JSON.stringify(app) })
      for (;;) {
        if (signal.aborted) throw new ExportCancelledError()
        const status = await ask<InstallerStatus>(`/${id}`)
        if (status.state === 'ready') return status
        if (status.state === 'building') onStep(status.step)
        await new Promise(resolve => setTimeout(resolve, ASK_EVERY_MS))
      }
    },
    save: async fileName => {
      try {
        return await ask<SavedExport>(`/${id}/save`, { method: 'POST' })
      } catch (err) {
        console.warn('The export could not be saved by the Studio, so the browser downloads it.', err)
        const link = document.createElement('a')
        link.href = `${JOBS}/${id}/file`
        link.download = fileName
        link.click()
        return {}
      }
    },
    cancel: async () => { await ask(`/${id}`, { method: 'DELETE' }).catch(() => { /* already gone */ }) },
  }
}

/** Opens File Explorer on this PC with the last saved export selected. False when it is not there any more. */
export async function showSavedExport(): Promise<boolean> {
  return fetch(`${INSTALLER}/show`, { method: 'POST' }).then(res => res.ok, () => false)
}
