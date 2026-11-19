export const CUT_OUT_FACE_LIMIT = 1000
export const ELEMENT_FACE_LIMIT = 50000
const LISTED_ELEMENTS = 20

export interface HeavyCutOut {
  relationId: number
  openingId: number
  hostId: number
  hostClass: string
  hostName: string
  faces: number
}

export interface HeavyElement {
  id: number
  ifcClass: string
  name: string
  faces: number
}

export interface IfcGeometryReport {
  schema: string
  elementCount: number
  elementFaces: number
  cutOutCount: number
  cutOutFaceLimit: number
  elementFaceLimit: number
  heavyCutOuts: HeavyCutOut[]
  heavyElements: HeavyElement[]
}

export interface IfcGeometryScan {
  report: IfcGeometryReport
  /** Byte range of each IfcRelVoidsElement statement, including its line break */
  relationRanges: Map<number, [number, number]>
}

const HASH = 0x23
const QUOTE = 0x27
const SEMI = 0x3b
const OPEN = 0x28
const CLOSE = 0x29

const IGNORED = new Set([
  'IFCPOLYLOOP', 'IFCFACE', 'IFCFACEOUTERBOUND', 'IFCFACEBOUND', 'IFCCARTESIANPOINT', 'IFCDIRECTION',
  'IFCAXIS2PLACEMENT2D', 'IFCAXIS2PLACEMENT3D', 'IFCLOCALPLACEMENT', 'IFCSTYLEDITEM', 'IFCPRESENTATIONSTYLEASSIGNMENT',
  'IFCCOLOURRGB', 'IFCCARTESIANPOINTLIST2D', 'IFCCARTESIANPOINTLIST3D', 'IFCINDEXEDPOLYGONALFACE',
  'IFCINDEXEDPOLYGONALFACEWITHVOIDS', 'IFCOWNERHISTORY', 'IFCELEMENTQUANTITY', 'IFCCARTESIANTRANSFORMATIONOPERATOR3D',
  'IFCTRIMMEDCURVE', 'IFCCIRCLE', 'IFCLINE', 'IFCVECTOR',
])
const IGNORED_PREFIX = /^IFC(PROPERTY|QUANTITY|SURFACESTYLE|MATERIAL|COMPLEXPROPERTY)|^IFCREL(?!VOIDSELEMENT$)/

/** Count of faces (or profile points) is the number of references in the statement */
const COUNTED_BY_REFS = new Set(['IFCCLOSEDSHELL', 'IFCOPENSHELL', 'IFCCONNECTEDFACESET', 'IFCPOLYLINE'])

/** Faces are the sum of what the statement references */
const CONTAINERS = new Set([
  'IFCFACETEDBREP', 'IFCFACETEDBREPWITHVOIDS', 'IFCSHAPEREPRESENTATION', 'IFCPRODUCTDEFINITIONSHAPE',
  'IFCREPRESENTATIONMAP', 'IFCMAPPEDITEM', 'IFCBOOLEANRESULT', 'IFCBOOLEANCLIPPINGRESULT',
  'IFCSHELLBASEDSURFACEMODEL', 'IFCFACEBASEDSURFACEMODEL', 'IFCEXTRUDEDAREASOLID', 'IFCREVOLVEDAREASOLID',
  'IFCARBITRARYCLOSEDPROFILEDEF', 'IFCARBITRARYPROFILEDEFWITHVOIDS', 'IFCCOMPOSITECURVE', 'IFCCOMPOSITECURVESEGMENT',
])

interface Product { ifcClass: string; name: string; representation: number }

function refsIn(bytes: Uint8Array, from: number, to: number): number[] {
  const out: number[] = []
  for (let i = from; i < to; i++) {
    if (bytes[i] !== HASH) continue
    let n = 0
    let j = i + 1
    for (; j < to && bytes[j] >= 0x30 && bytes[j] <= 0x39; j++) n = n * 10 + bytes[j] - 0x30
    if (j > i + 1) out.push(n)
    i = j - 1
  }
  return out
}

function countByte(bytes: Uint8Array, from: number, to: number, byte: number): number {
  let n = 0
  for (let i = from; i < to; i++) if (bytes[i] === byte) n++
  return n
}

/** Top-level attributes of a STEP argument list (without its outer parentheses) */
export function splitAttributes(args: string): string[] {
  const out: string[] = []
  let depth = 0
  let quoted = false
  let start = 0
  for (let i = 0; i < args.length; i++) {
    const c = args[i]
    if (c === "'") quoted = !quoted
    else if (quoted) continue
    else if (c === '(') depth++
    else if (c === ')') depth--
    else if (c === ',' && depth === 0) {
      out.push(args.slice(start, i).trim())
      start = i + 1
    }
  }
  out.push(args.slice(start).trim())
  return out
}

export function decodeStepString(raw: string): string {
  if (!raw.startsWith("'")) return ''
  return raw.slice(1, -1)
    .replace(/''/g, "'")
    .replace(/\\X2\\((?:[0-9A-F]{4})+)\\X0\\/gi, (_, hex: string) =>
      String.fromCharCode(...(hex.match(/.{4}/g) ?? []).map(h => parseInt(h, 16))))
    .replace(/\\X\\([0-9A-F]{2})/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)))
}

export function scanIfcGeometry(bytes: Uint8Array): IfcGeometryScan {
  const decoder = new TextDecoder('latin1')
  const counted = new Map<number, number>()
  const containers = new Map<number, number[]>()
  const products = new Map<number, Product>()
  const voids: Array<{ relationId: number; hostId: number; openingId: number }> = []
  const relationRanges = new Map<number, [number, number]>()
  let schema = ''

  const n = bytes.length
  let start = 0
  let quoted = false
  for (let i = 0; i < n; i++) {
    const c = bytes[i]
    if (c === QUOTE) { quoted = !quoted; continue }
    if (quoted || c !== SEMI) continue

    let s = start
    let end = i + 1
    while (end < n && (bytes[end] === 0x0d || bytes[end] === 0x0a)) end++
    start = end
    while (s < i && bytes[s] <= 0x20) s++

    if (bytes[s] !== HASH) {
      if (!schema && bytes[s] === 0x46 && decoder.decode(bytes.subarray(s, s + 11)) === 'FILE_SCHEMA') {
        schema = /\('([^']*)'/.exec(decoder.decode(bytes.subarray(s, i)))?.[1] ?? ''
      }
      continue
    }

    let id = 0
    let p = s + 1
    for (; bytes[p] >= 0x30 && bytes[p] <= 0x39; p++) id = id * 10 + bytes[p] - 0x30
    while (p < i && (bytes[p] === 0x3d || bytes[p] <= 0x20)) p++
    const typeStart = p
    while (p < i && bytes[p] !== OPEN) p++
    let type = ''
    for (let k = typeStart; k < p; k++) if (bytes[k] > 0x20) type += String.fromCharCode(bytes[k])
    type = type.toUpperCase()

    let argsEnd = i - 1
    while (argsEnd > p && bytes[argsEnd] !== CLOSE) argsEnd--
    const argsStart = p + 1

    if (COUNTED_BY_REFS.has(type)) {
      counted.set(id, countByte(bytes, argsStart, argsEnd, HASH))
    } else if (type === 'IFCPOLYGONALFACESET') {
      counted.set(id, Math.max(0, countByte(bytes, argsStart, argsEnd, HASH) - 1))
    } else if (type === 'IFCTRIANGULATEDFACESET') {
      const attrs = splitAttributes(decoder.decode(bytes.subarray(argsStart, argsEnd)))
      counted.set(id, Math.max(0, (attrs[3]?.split('(').length ?? 1) - 2))
    } else if (CONTAINERS.has(type)) {
      containers.set(id, refsIn(bytes, argsStart, argsEnd))
    } else if (type === 'IFCRELVOIDSELEMENT') {
      const refs = refsIn(bytes, argsStart, argsEnd)
      if (refs.length >= 2) {
        voids.push({ relationId: id, hostId: refs[refs.length - 2], openingId: refs[refs.length - 1] })
        relationRanges.set(id, [s, end])
      }
    } else if (!IGNORED.has(type) && !IGNORED_PREFIX.test(type)) {
      const attrs = splitAttributes(decoder.decode(bytes.subarray(argsStart, argsEnd)))
      if (attrs.length >= 7 && attrs[0].startsWith("'")) {
        const representation = /^#\d+$/.test(attrs[6]) ? Number(attrs[6].slice(1)) : 0
        products.set(id, { ifcClass: type, name: decodeStepString(attrs[2]), representation })
      }
    }
  }

  const memo = new Map<number, number>()
  const facesOf = (id: number): number => {
    const known = memo.get(id) ?? counted.get(id)
    if (known !== undefined) return known
    const refs = containers.get(id)
    if (!refs) return 0
    memo.set(id, 0)
    let total = 0
    for (const r of refs) total += facesOf(r)
    memo.set(id, total)
    return total
  }

  const heavyCutOuts: HeavyCutOut[] = []
  for (const v of voids) {
    const opening = products.get(v.openingId)
    const faces = opening ? facesOf(opening.representation) : 0
    if (faces <= CUT_OUT_FACE_LIMIT) continue
    const host = products.get(v.hostId)
    heavyCutOuts.push({
      relationId: v.relationId, openingId: v.openingId, hostId: v.hostId,
      hostClass: host?.ifcClass ?? '', hostName: host?.name ?? '', faces,
    })
  }
  heavyCutOuts.sort((a, b) => b.faces - a.faces)

  let elementCount = 0
  let elementFaces = 0
  const heavyElements: HeavyElement[] = []
  for (const [id, prod] of products) {
    if (!prod.representation || prod.ifcClass === 'IFCOPENINGELEMENT') continue
    const faces = facesOf(prod.representation)
    elementCount++
    elementFaces += faces
    if (faces > ELEMENT_FACE_LIMIT) heavyElements.push({ id, ifcClass: prod.ifcClass, name: prod.name, faces })
  }
  heavyElements.sort((a, b) => b.faces - a.faces)

  return {
    report: {
      schema, elementCount, elementFaces, cutOutCount: voids.length,
      cutOutFaceLimit: CUT_OUT_FACE_LIMIT, elementFaceLimit: ELEMENT_FACE_LIMIT,
      heavyCutOuts, heavyElements: heavyElements.slice(0, LISTED_ELEMENTS),
    },
    relationRanges,
  }
}

export function removeRanges(bytes: Uint8Array, ranges: Array<[number, number]>): Uint8Array {
  const sorted = [...ranges].sort((a, b) => a[0] - b[0])
  const removed = sorted.reduce((sum, [a, b]) => sum + (b - a), 0)
  const out = new Uint8Array(bytes.length - removed)
  let from = 0
  let at = 0
  for (const [a, b] of sorted) {
    out.set(bytes.subarray(from, a), at)
    at += a - from
    from = b
  }
  out.set(bytes.subarray(from), at)
  return out
}
