/**
 * Handrails: bars that slope along a path, and the posts under them. They are
 * for the 3D models only. An extrusion is level at the top, and a slope made of
 * short ones looked like a saw.
 */

import type { Vec3 } from "./glbCore";

export type BarFace = { corners: Vec3[]; facing: Vec3 };

const UP: Vec3 = [0, 0, 1];
const DOWN: Vec3 = [0, 0, -1];

/**
 * Which way each corner of a path moves, to its left, as a line along the path
 * gets wider: halfway between the pieces that meet there.
 */
export function outwardsAlong(path: number[][], isClosed = false): number[][] {
  const normals = path.slice(1).map(([x, y], i) => {
    const [east, north] = [x - path[i][0], y - path[i][1]];
    const length = Math.hypot(east, north);
    return [-north / length, east / length];
  });
  return path.map((_, i) => {
    const before = normals[i - 1] ?? (isClosed ? normals[normals.length - 1] : normals[0]);
    const after = normals[i] ?? (isClosed ? normals[0] : normals[normals.length - 1]);
    const [x, y] = [before[0] + after[0], before[1] + after[1]];
    const share = 2 / (x * x + y * y);
    return [x * share, y * share];
  });
}

/** A bar round a path, which is its middle. */
export function barFaces(path: Vec3[], width: number, thickness: number): BarFace[] {
  const outwards = outwardsAlong(path);
  const at = (i: number, side: 1 | -1, edge: 1 | -1): Vec3 => [
    path[i][0] + (outwards[i][0] * side * width) / 2,
    path[i][1] + (outwards[i][1] * side * width) / 2,
    path[i][2] + (edge * thickness) / 2,
  ];
  const pieces = path.slice(1).flatMap(([x, y], from): BarFace[] => {
    const to = from + 1;
    const length = Math.hypot(x - path[from][0], y - path[from][1]);
    const left: Vec3 = [(path[from][1] - y) / length, (x - path[from][0]) / length, 0];
    const right: Vec3 = [-left[0], -left[1], 0];
    return [
      { facing: UP, corners: [at(from, -1, 1), at(to, -1, 1), at(to, 1, 1), at(from, 1, 1)] },
      { facing: DOWN, corners: [at(from, -1, -1), at(to, -1, -1), at(to, 1, -1), at(from, 1, -1)] },
      { facing: left, corners: [at(from, 1, -1), at(to, 1, -1), at(to, 1, 1), at(from, 1, 1)] },
      { facing: right, corners: [at(from, -1, -1), at(to, -1, -1), at(to, -1, 1), at(from, -1, 1)] },
    ];
  });
  const last = path.length - 1;
  const ends = [
    [0, 1],
    [last, last - 1],
  ].map(([end, inner]): BarFace => {
    const [east, north] = [path[end][0] - path[inner][0], path[end][1] - path[inner][1]];
    const length = Math.hypot(east, north);
    return {
      facing: [east / length, north / length, 0],
      corners: [at(end, -1, -1), at(end, 1, -1), at(end, 1, 1), at(end, -1, 1)],
    };
  });
  return [...pieces, ...ends];
}

/** An upright one. Its top is inside the bar that it carries. */
export function postFaces([x, y]: number[], base: number, top: number, width: number): BarFace[] {
  const half = width / 2;
  return [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
  ].map(([east, north]): BarFace => {
    const [middleX, middleY] = [x + east * half, y + north * half];
    const [alongX, alongY] = [-north * half, east * half];
    return {
      facing: [east, north, 0],
      corners: [
        [middleX - alongX, middleY - alongY, base],
        [middleX + alongX, middleY + alongY, base],
        [middleX + alongX, middleY + alongY, top],
        [middleX - alongX, middleY - alongY, top],
      ],
    };
  });
}

/** The part of a face over the ground (1) or under it (-1). */
export function halfOf({ corners, facing }: BarFace, side: 1 | -1): BarFace[] {
  const kept = corners.flatMap((corner, i) => {
    const next = corners[(i + 1) % corners.length];
    const [here, there] = [corner[2] * side, next[2] * side];
    const own = here >= 0 ? [corner] : [];
    if (here * there >= 0) return own;
    const share = here / (here - there);
    const crossing = [0, 1].map((axis) => corner[axis] + (next[axis] - corner[axis]) * share);
    return [...own, [crossing[0], crossing[1], 0] as Vec3];
  });
  // One that only touches the ground is no part of it.
  return kept.length > 2 && kept.some(([, , up]) => up !== 0) ? [{ corners: kept, facing }] : [];
}
