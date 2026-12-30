export interface InstallerApp { projectName: string; projectSeed: string; appName?: string }

/** compiling: the backend program, only when it changed; building: Setup.exe itself */
export type InstallerStep = 'compiling' | 'building'

/** The installer that was built, or the ZIP when it could not be */
export interface InstallerResult { state: 'ready'; kind: 'installer' | 'zip'; fileName: string; size: number; note?: string }

/** Where the Studio's server saved it, under the name it got there */
export interface SavedExport { fileName: string; folder: string }

export type InstallerStatus = { state: 'receiving' } | { state: 'building'; step: InstallerStep } | InstallerResult
