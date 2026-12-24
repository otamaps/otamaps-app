/**
 * A 3D model as a GLB file, the only form the map loads. It is the one way to
 * draw anything below the ground: the map clamps an extrusion's height to
 * zero, and turns the camera itself, so a model never lags behind a gesture.
 */

/** Metres east, north and up. */
export type Vec3 = [east: number, north: number, up: number];

/**
 * A flat surface with three corners or more and none pointing inwards, with a
 * `#RRGGBB` colour at each. One with an `opacity` is seen through.
 */
export type ColouredFace = { corners: Vec3[]; colours: string[]; opacity?: number };

const GLTF_MAGIC = 0x46546c67;
const JSON_CHUNK = 0x4e4f534a;
const BINARY_CHUNK = 0x004e4942;
const FLOAT = 5126;
const UNSIGNED_INT = 5125;

/** glTF colours are linear light, a hex colour is not. */
function linear(hex: string): number[] {
  return [1, 3, 5].map((at) => {
    const value = parseInt(hex.slice(at, at + 2), 16) / 255;
    return value > 0.04045 ? ((value + 0.055) / 1.055) ** 2.4 : value / 12.92;
  });
}

const padded = (length: number) => Math.ceil(length / 4) * 4;

export function glbFromFaces(all: ColouredFace[]): Uint8Array {
  const solid = all.filter(({ opacity = 1 }) => opacity === 1);
  const clear = all.filter(({ opacity = 1 }) => opacity < 1);
  const faces = [...solid, ...clear];
  const count = faces.reduce((sum, { corners }) => sum + corners.length, 0);
  const positions = new Float32Array(count * 3);
  const colours = new Float32Array(count * 4);
  const indices = new Uint32Array((count - faces.length * 2) * 3);
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];

  // A floor has tens of thousands of corners in a few dozen colours.
  const known = new Map<string, ReturnType<typeof linear>>();
  const linearOf = (hex: string) => {
    const colour = known.get(hex) ?? linear(hex);
    known.set(hex, colour);
    return colour;
  };
  let first = 0;
  let written = 0;
  for (const face of faces) {
    face.corners.forEach(([east, north, up], j) => {
      const vertex = first + j;
      // glTF has its second axis up and its third towards the south.
      positions.set([east, up, -north], vertex * 3);
      for (let axis = 0; axis < 3; axis++) {
        const value = positions[vertex * 3 + axis];
        min[axis] = Math.min(min[axis], value);
        max[axis] = Math.max(max[axis], value);
      }
      colours.set([...linearOf(face.colours[j]), face.opacity ?? 1], vertex * 4);
    });
    for (let j = 2; j < face.corners.length; j++) {
      indices[written++] = first;
      indices[written++] = first + j - 1;
      indices[written++] = first + j;
    }
    first += face.corners.length;
  }

  // What is seen through is drawn after what is not, or it would hide it.
  const solidIndices = solid.reduce((sum, { corners }) => sum + (corners.length - 2) * 3, 0);
  const runs = [
    { start: 0, length: solidIndices, alphaMode: "OPAQUE" },
    { start: solidIndices, length: indices.length - solidIndices, alphaMode: "BLEND" },
  ].filter(({ length }) => length > 0);

  const parts = [positions, colours, indices];
  const starts = parts.map((_, i) =>
    parts.slice(0, i).reduce((sum, part) => sum + part.byteLength, 0),
  );
  const binaryLength = parts.reduce((sum, part) => sum + part.byteLength, 0);
  const json = JSON.stringify({
    asset: { version: "2.0" },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    meshes: [
      {
        primitives: runs.map((_, i) => ({
          attributes: { POSITION: 0, COLOR_0: 1 },
          indices: 2 + i,
          material: i,
        })),
      },
    ],
    materials: runs.map(({ alphaMode }) => ({
      alphaMode,
      doubleSided: true,
      pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: 1 },
    })),
    accessors: [
      { bufferView: 0, componentType: FLOAT, count, type: "VEC3", min, max },
      { bufferView: 1, componentType: FLOAT, count, type: "VEC4" },
      ...runs.map(({ start, length }) => ({
        bufferView: 2,
        byteOffset: start * indices.BYTES_PER_ELEMENT,
        componentType: UNSIGNED_INT,
        count: length,
        type: "SCALAR",
      })),
    ],
    bufferViews: parts.map((part, i) => ({
      buffer: 0,
      byteOffset: starts[i],
      byteLength: part.byteLength,
    })),
    buffers: [{ byteLength: binaryLength }],
  });

  const jsonLength = padded(json.length);
  const file = new Uint8Array(12 + 8 + jsonLength + 8 + binaryLength);
  const header = new DataView(file.buffer);
  const words = (at: number, ...values: number[]) =>
    values.forEach((value, i) => header.setUint32(at + i * 4, value, true));
  words(0, GLTF_MAGIC, 2, file.length, jsonLength, JSON_CHUNK);
  // The JSON is plain ASCII, padded with spaces.
  for (let i = 0; i < jsonLength; i++) file[20 + i] = i < json.length ? json.charCodeAt(i) : 32;
  words(20 + jsonLength, binaryLength, BINARY_CHUNK);
  parts.forEach((part, i) =>
    file.set(new Uint8Array(part.buffer), 28 + jsonLength + starts[i]),
  );
  return file;
}
