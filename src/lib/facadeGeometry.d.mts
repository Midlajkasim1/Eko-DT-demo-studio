export const SHELL_TYPES: number[]
export function roleOf(typeId: number, alpha?: number): 'wall' | 'glass' | 'roof' | 'frame' | null
export function createBuckets(): Record<'wall' | 'glass' | 'roof' | 'frame', ShellMesh>
export function addGeometry(
  mesh: ShellMesh,
  verts: ArrayLike<number>,
  indices: ArrayLike<number>,
  matrix: ArrayLike<number>,
  owner?: number,
  rgb?: ArrayLike<number> | null,
): void
export interface BuiltShell {
  glb: Uint8Array
  triangles: number
  /** metres: width, height, depth */
  size: [number, number, number]
}
export function buildShell(buckets: Record<string, ShellMesh>): Promise<BuiltShell>
export function buildModelShell(buckets: Record<string, ShellMesh>): Promise<BuiltShell>
export function groundShadow(
  parts: { positions: ArrayLike<number>; indices: ArrayLike<number> }[],
  sun: ArrayLike<number>,
): { minX: number; minZ: number; step: number; width: number; height: number; alpha: Uint8Array } | null

export interface ShellMesh {
  role: 'wall' | 'glass' | 'roof' | 'frame'
  positions: number[]
  tints: number[]
  indices: number[]
  owners: number[]
}
