import { sha256Hex } from '@/lib/checksums'
import { CHECKSUMS_FILE } from '@/lib/lightDistribution'

export interface ArchiveFileOptions { compression?: 'STORE'; base64?: boolean; unixPermissions?: number }

/** What an export writes into: JSZip in memory, or ZipStreamWriter straight to disk */
export interface ArchiveWriter {
  file(name: string): unknown
  file(name: string, data: string | ArrayBuffer | Uint8Array, options?: ArchiveFileOptions): unknown
}

export type WriteBytes = (bytes: Uint8Array) => Promise<void>

const MAX_32 = 0xffffffff
const MAX_16 = 0xffff
// The browser reopens the file for every write
const WRITE_SIZE = 8 * 1024 * 1024
const ALREADY_COMPRESSED = /\.(webp|png|jpe?g|mp4|woff2?|frag|glb)$/i

const CRC_TABLES = (() => {
  const t = new Uint32Array(8 * 256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1
    t[n] = c
  }
  for (let n = 0; n < 256; n++) {
    for (let k = 1; k < 8; k++) {
      const c = t[(k - 1) * 256 + n]
      t[k * 256 + n] = (c >>> 8) ^ t[c & 255]
    }
  }
  return t
})()

export function crc32(d: Uint8Array): number {
  const t = CRC_TABLES
  let c = 0xffffffff
  let i = 0
  for (const end = d.length - 7; i < end; i += 8) {
    c ^= d[i] | (d[i + 1] << 8) | (d[i + 2] << 16) | (d[i + 3] << 24)
    c = t[1792 + (c & 255)] ^ t[1536 + ((c >>> 8) & 255)] ^ t[1280 + ((c >>> 16) & 255)] ^ t[1024 + (c >>> 24)]
      ^ t[768 + d[i + 4]] ^ t[512 + d[i + 5]] ^ t[256 + d[i + 6]] ^ t[d[i + 7]]
  }
  for (; i < d.length; i++) c = (c >>> 8) ^ t[(c ^ d[i]) & 255]
  return (c ^ 0xffffffff) >>> 0
}

function bytesOf(data: string | ArrayBuffer | Uint8Array, base64?: boolean): Uint8Array {
  if (typeof data !== 'string') return data instanceof Uint8Array ? data : new Uint8Array(data)
  if (!base64) return new TextEncoder().encode(data)
  const binary = atob(data)
  const out = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i)
  return out
}

async function deflate(bytes: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new CompressionStream('deflate-raw'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

function dosDateTime(d: Date): [time: number, date: number] {
  return [
    (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1),
    (Math.max(0, d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(),
  ]
}

interface Entry { name: Uint8Array; crc: number; packed: number; size: number; method: number; offset: number; mode: number }

/** A ZIP written one file at a time, in ZIP64 where the archive passes 4 GB. One file stays under 4 GB. */
export class ZipStreamWriter implements ArchiveWriter {
  size = 0
  private readonly write: WriteBytes
  private readonly entries: Entry[] = []
  private readonly sums = new Map<string, string>()
  private readonly stamp = dosDateTime(new Date())
  private last: Promise<unknown> = Promise.resolve()
  private readonly waiting = new Uint8Array(WRITE_SIZE)
  private held = 0

  constructor(write: WriteBytes) {
    this.write = write
  }

  file(name: string): unknown
  file(name: string, data: string | ArrayBuffer | Uint8Array, options?: ArchiveFileOptions): Promise<void>
  file(name: string, data?: string | ArrayBuffer | Uint8Array, options: ArchiveFileOptions = {}): unknown {
    if (data === undefined) return this.sums.get(name) ?? null
    const added = this.last.then(() => this.add(name, bytesOf(data, options.base64), options))
    this.last = added
    return added
  }

  private async put(bytes: Uint8Array) {
    this.size += bytes.length
    if (this.held + bytes.length > WRITE_SIZE) await this.flush()
    if (bytes.length >= WRITE_SIZE) return this.write(bytes)
    this.waiting.set(bytes, this.held)
    this.held += bytes.length
  }

  private async flush() {
    if (!this.held) return
    const bytes = this.waiting.slice(0, this.held)
    this.held = 0
    await this.write(bytes)
  }

  private async add(name: string, bytes: Uint8Array, options: ArchiveFileOptions) {
    if (this.sums.has(name)) throw new Error(`${name} was added to the export twice.`)
    if (bytes.length >= MAX_32) throw new Error(`${name} is too large for the export.`)
    this.sums.set(name, await sha256Hex(bytes))

    const small = options.compression === 'STORE' || ALREADY_COMPRESSED.test(name) ? null : await deflate(bytes)
    const body = small && small.length < bytes.length ? small : bytes
    const entry: Entry = {
      name: new TextEncoder().encode(name),
      crc: crc32(bytes),
      packed: body.length,
      size: bytes.length,
      method: body === bytes ? 0 : 8,
      offset: this.size,
      mode: 0o100000 | (options.unixPermissions ?? 0o644),
    }
    this.entries.push(entry)

    const head = new DataView(new ArrayBuffer(30))
    head.setUint32(0, 0x04034b50, true)
    this.common(head, 4, entry)
    await this.put(new Uint8Array(head.buffer))
    await this.put(entry.name)
    if (body.length) await this.put(body)
  }

  /** The 24 bytes a file's own header and its line in the central directory share */
  private common(view: DataView, at: number, e: Entry, version = 20) {
    view.setUint16(at, version, true)
    view.setUint16(at + 2, 0x0800, true)
    view.setUint16(at + 4, e.method, true)
    view.setUint16(at + 6, this.stamp[0], true)
    view.setUint16(at + 8, this.stamp[1], true)
    view.setUint32(at + 10, e.crc, true)
    view.setUint32(at + 14, e.packed, true)
    view.setUint32(at + 18, e.size, true)
    view.setUint16(at + 22, e.name.length, true)
  }

  private directoryLine(e: Entry): Uint8Array {
    const far = e.offset >= MAX_32
    const line = new Uint8Array(46 + e.name.length + (far ? 12 : 0))
    const view = new DataView(line.buffer)
    view.setUint32(0, 0x02014b50, true)
    view.setUint16(4, (3 << 8) | 45, true)
    this.common(view, 6, e, far ? 45 : 20)
    view.setUint16(30, far ? 12 : 0, true)
    view.setUint32(38, (e.mode << 16) >>> 0, true)
    view.setUint32(42, far ? MAX_32 : e.offset, true)
    line.set(e.name, 46)
    if (far) {
      const at = 46 + e.name.length
      view.setUint16(at, 1, true)
      view.setUint16(at + 2, 8, true)
      view.setBigUint64(at + 4, BigInt(e.offset), true)
    }
    return line
  }

  /** Writes SHA256SUMS.txt over every file, then the directory that makes the archive readable. */
  async finish(): Promise<void> {
    await this.last
    const sums = [...this.sums].sort(([a], [b]) => (a < b ? -1 : 1)).map(([name, sum]) => `${sum}  ${name}\n`)
    await this.add(CHECKSUMS_FILE, new TextEncoder().encode(sums.join('')), {})

    const start = this.size
    for (const entry of this.entries) await this.put(this.directoryLine(entry))
    const length = this.size - start
    const count = this.entries.length

    if (start >= MAX_32 || length >= MAX_32 || count >= MAX_16) {
      const record = new DataView(new ArrayBuffer(56 + 20))
      record.setUint32(0, 0x06064b50, true)
      record.setBigUint64(4, 44n, true)
      record.setUint16(12, (3 << 8) | 45, true)
      record.setUint16(14, 45, true)
      record.setBigUint64(24, BigInt(count), true)
      record.setBigUint64(32, BigInt(count), true)
      record.setBigUint64(40, BigInt(length), true)
      record.setBigUint64(48, BigInt(start), true)
      record.setUint32(56, 0x07064b50, true)
      record.setBigUint64(64, BigInt(this.size), true)
      record.setUint32(72, 1, true)
      await this.put(new Uint8Array(record.buffer))
    }
    const end = new DataView(new ArrayBuffer(22))
    end.setUint32(0, 0x06054b50, true)
    end.setUint16(8, Math.min(count, MAX_16), true)
    end.setUint16(10, Math.min(count, MAX_16), true)
    end.setUint32(12, Math.min(length, MAX_32), true)
    end.setUint32(16, Math.min(start, MAX_32), true)
    await this.put(new Uint8Array(end.buffer))
    await this.flush()
  }
}
