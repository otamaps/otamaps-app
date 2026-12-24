/**
 * A 3D model as a GLB file, the only form the map loads. It is the one way to
 * draw anything below the ground: the map clamps an extrusion's height to
 * zero, and turns the camera itself, so a model never lags behind a gesture.
 */

/** Metres east, north and up. */
export type Vec3 = [east: number, north: number, up: number];

/**
 * A flat surface with three corners or more and none pointing inwards, with a
 * `#RRGGBB` colour at each. One with an `opacity` is seen through, by the same
 * all over or by as much as is given for each corner.
 */
export type ColouredFace = { corners: Vec3[]; colours: string[]; opacity?: number | number[] };

const GLTF_MAGIC = 0x46546c67;
const JSON_CHUNK = 0x4e4f534a;
const BINARY_CHUNK = 0x004e4942;
const FLOAT = 5126;
const UNSIGNED_INT = 5125;
/**
 * The map counts the corners of a part in 16 bits, whatever the file says. It
 * leaves out a part with more of them, without an error: floor 1 vanished when
 * it got its 65,536th corner.
 */
const MOST_CORNERS = 65_535;

/** glTF colours are linear light, a hex colour is not. */
function linear(hex: string): number[] {
  return [1, 3, 5].map((at) => {
    const value = parseInt(hex.slice(at, at + 2), 16) / 255;
    return value > 0.04045 ? ((value + 0.055) / 1.055) ** 2.4 : value / 12.92;
  });
}

const padded = (length: number) => Math.ceil(length / 4) * 4;

/** The faces in as many parts as the map needs. */
function inParts(faces: ColouredFace[]): ColouredFace[][] {
  const parts: ColouredFace[][] = [];
  let corners = MOST_CORNERS;
  for (const face of faces) {
    corners += face.corners.length;
    if (corners > MOST_CORNERS) {
      parts.push([]);
      corners = face.corners.length;
    }
    parts[parts.length - 1].push(face);
  }
  return parts;
}

type Run = {
  /** 0 for what is solid and 1 for what is seen through. */
  material: number;
  corners: { from: number; count: number; min: number[]; max: number[] };
  indices: { from: number; count: number };
};

export function glbFromFaces(all: ColouredFace[]): Uint8Array {
  // What is seen through is drawn after what is not, or it would hide it.
  const solid = inParts(all.filter(({ opacity = 1 }) => opacity === 1));
  const clear = inParts(all.filter(({ opacity = 1 }) => opacity !== 1));
  const groups = [...solid, ...clear];
  const faces = groups.flat();
  const count = faces.reduce((sum, { corners }) => sum + corners.length, 0);
  const positions = new Float32Array(count * 3);
  const colours = new Float32Array(count * 4);
  const indices = new Uint32Array((count - faces.length * 2) * 3);

  // A floor has tens of thousands of corners in a few dozen colours.
  const known = new Map<string, ReturnType<typeof linear>>();
  const linearOf = (hex: string) => {
    const colour = known.get(hex) ?? linear(hex);
    known.set(hex, colour);
    return colour;
  };
  let first = 0;
  let written = 0;
  const runs = groups.map((group, i): Run => {
    const [from, start] = [first, written];
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (const face of group) {
      face.corners.forEach(([east, north, up], j) => {
        const vertex = first + j;
        // glTF has its second axis up and its third towards the south.
        positions.set([east, up, -north], vertex * 3);
        for (let axis = 0; axis < 3; axis++) {
          const value = positions[vertex * 3 + axis];
          min[axis] = Math.min(min[axis], value);
          max[axis] = Math.max(max[axis], value);
        }
        const { opacity = 1 } = face;
        const alpha = typeof opacity === "number" ? opacity : opacity[j];
        colours.set([...linearOf(face.colours[j]), alpha], vertex * 4);
      });
      // Counted from the first corner of the part.
      for (let j = 2; j < face.corners.length; j++) {
        indices[written++] = first - from;
        indices[written++] = first - from + j - 1;
        indices[written++] = first - from + j;
      }
      first += face.corners.length;
    }
    return {
      material: i < solid.length ? 0 : 1,
      corners: { from, count: first - from, min, max },
      indices: { from: start, count: written - start },
    };
  });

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
          attributes: { POSITION: 3 * i, COLOR_0: 3 * i + 1 },
          indices: 3 * i + 2,
          material: runs[i].material,
        })),
      },
    ],
    materials: ["OPAQUE", "BLEND"].map((alphaMode) => ({
      alphaMode,
      doubleSided: true,
      pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: 1 },
    })),
    accessors: runs.flatMap(({ corners: { from, count: corners, min, max }, indices: run }) => [
      {
        bufferView: 0,
        byteOffset: from * 3 * positions.BYTES_PER_ELEMENT,
        componentType: FLOAT,
        count: corners,
        type: "VEC3",
        min,
        max,
      },
      {
        bufferView: 1,
        byteOffset: from * 4 * colours.BYTES_PER_ELEMENT,
        componentType: FLOAT,
        count: corners,
        type: "VEC4",
      },
      {
        bufferView: 2,
        byteOffset: run.from * indices.BYTES_PER_ELEMENT,
        componentType: UNSIGNED_INT,
        count: run.count,
        type: "SCALAR",
      },
    ]),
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
