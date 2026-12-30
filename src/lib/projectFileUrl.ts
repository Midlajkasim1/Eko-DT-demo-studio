declare global {
  interface Window {
    /** Set by a standalone export with several projects: the folder of the project this page shows, "projects/<id>/" */
    EKO_PROJECT_FILES?: string
  }
}

/** Where the exported viewer finds one of the project's own files */
export const projectFileUrl = (path: string) => (globalThis.window?.EKO_PROJECT_FILES ?? '') + path
