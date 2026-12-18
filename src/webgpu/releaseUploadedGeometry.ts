import * as THREE from 'three'

/**
 * The WebGL renderer uploads every attribute of a geometry and then calls each buffer's
 * onUploadCallback, which fragments uses to drop the page's copy of model geometry. three's WebGPU
 * renderer never calls it, and only uploads the attributes a shader reads, so every vertex array
 * stayed in page memory (Marsa: about 650 MB more than WebGL).
 *
 * This makes the same release under WebGPU, in two places:
 * - after a buffer is uploaded;
 * - the first time a geometry is drawn, for marked buffers its shader does not read. Fragments' `id`
 *   and `color` (face id) attributes are only read by That Open's WebGPU ghost and face-capture
 *   effects, which Studio does not use. If Studio ever turns those on in WebGPU, remove this part.
 *
 * WebGPU still reads an array's type (constructor, BYTES_PER_ELEMENT) when it builds a pipeline, so
 * the copy is swapped for an empty array of the same type rather than deleted. Counts are stored on
 * the attribute, so draw sizes are unchanged. Only buffers fragments marked for release (a callback
 * of its own) are touched.
 */
const noop = [THREE.BufferAttribute.prototype.onUploadCallback, THREE.InterleavedBuffer.prototype.onUploadCallback]

function release(attribute: any): void {
  const buffer = attribute.isInterleavedBufferAttribute ? attribute.data : attribute
  const callback = buffer.onUploadCallback
  if (typeof callback !== 'function' || noop.includes(callback)) return
  const array = buffer.array
  if (array) buffer.array = new array.constructor(0)
  buffer.onUploadCallback = noop[0]
}

export function releaseUploadedGeometry(renderer: any): void {
  const utils = renderer?.backend?.attributeUtils
  if (!utils || utils.__releasesUploads) return
  utils.__releasesUploads = true

  const create = utils.createAttribute.bind(utils)
  utils.createAttribute = (attribute: any, usage: number) => {
    create(attribute, usage)
    release(attribute)
  }

  // Private to three, so check it is there: without it only the uploaded part is released
  const geometries = renderer._geometries
  if (typeof geometries?.initGeometry !== 'function') return
  const init = geometries.initGeometry.bind(geometries)
  geometries.initGeometry = (renderObject: any) => {
    init(renderObject)
    const read = new Set(renderObject.getAttributes())
    for (const attribute of Object.values(renderObject.geometry.attributes)) {
      if (!read.has(attribute)) release(attribute)
    }
  }
}
