export const SHELL_TYPES: number[]
export function roleOf(typeId: number): 'wall' | 'glass' | 'roof' | 'frame' | null
export function createBuckets(): Record<'wall' | 'glass' | 'roof' | 'frame', ShellMesh>
export function addGeometry(
  mesh: ShellMesh,
  verts: ArrayLike<number>,
  indices: ArrayLike<number>,
  matrix: ArrayLike<number>,
): void
export function buildShell(buckets: Record<string, ShellMesh>): Promise<{ glb: Uint8Array; triangles: number }>

export interface ShellMesh {
  positions: number[]
  indices: number[]
}
