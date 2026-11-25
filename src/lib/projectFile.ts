/** Reading a project folder's project.json and saying why it failed. Read only: nothing here creates or writes a file. */

export type ProjectFileRead<T> =
  | { meta: T }
  | { problem: 'missing' | 'invalid' | 'unreadable'; errorName: string }

const STALE_STATE = 'state cached in an interface object'

/* missing: the folder or project.json is gone (NotFoundError, TypeMismatchError);
   invalid: the file is there but is not a JSON object; unreadable: anything else (NotReadableError, SecurityError, …) */
export async function readProjectJson<T = Record<string, unknown>>(dir: FileSystemDirectoryHandle, retries = 2, timeoutMs = 20_000): Promise<ProjectFileRead<T>> {
  let text: string
  try {
    let timer: ReturnType<typeof setTimeout>
    try {
      text = await Promise.race([
        (async () => {
          const fh = await dir.getFileHandle('project.json')
          return (await fh.getFile()).text()
        })(),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(Object.assign(new Error('The project file did not respond.'), { name: 'TimeoutError' })), timeoutMs)
        }),
      ])
    } finally {
      clearTimeout(timer!)
    }
  } catch (err) {
    const e = err as { name?: string; message?: string }
    // Chrome reports a file changed on disk since it was looked up this way; writes already retry it (projectDb.writeJson)
    if (retries > 0 && String(e?.message ?? '').includes(STALE_STATE)) {
      await new Promise(r => setTimeout(r, 250))
      return readProjectJson<T>(dir, retries - 1, timeoutMs)
    }
    const name = e?.name || 'Error'
    return { problem: name === 'NotFoundError' || name === 'TypeMismatchError' ? 'missing' : 'unreadable', errorName: name }
  }
  try {
    const meta = JSON.parse(text)
    if (!meta || typeof meta !== 'object' || Array.isArray(meta)) return { problem: 'invalid', errorName: 'NotAnObject' }
    return { meta: meta as T }
  } catch (err) {
    return { problem: 'invalid', errorName: (err as { name?: string })?.name || 'SyntaxError' }
  }
}
