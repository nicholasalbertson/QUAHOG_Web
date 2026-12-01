import * as THREE from "three";

// Facade UVs in whole window bays (2026-12-01). The facade atlases hold one
// window per tile, one tile per 3.2 m bay and storey. The old mapping
// projected each wall onto the world X or Z axis, so on New Bedford's angled
// streets windows came out stretched or squeezed, and walls ended in half
// windows at corners and under the roof. This maps each wall along its own
// length and fits a whole number of bays across it and storeys up it, so
// every wall starts and ends on plain brick at the corner.

export const BAY = 3.2;
const SLIVER = 1.6; // walls shorter than this get plain wall, not a squashed window

export function bays(len: number): number {
  return len < SLIVER ? 0 : Math.max(1, Math.round(len / BAY));
}
export function storeys(height: number): number {
  return Math.max(1, Math.round(height / BAY));
}

/** UVGenerator for ExtrudeGeometry (shape in [east, north], depth = height). */
export function facadeUVGenerator(height: number): THREE.ExtrudeGeometryOptions["UVGenerator"] {
  const floors = storeys(height);
  const v = (z: number) => (height > 0 ? (z / height) * floors : 0);
  return {
    generateTopUV(_g: THREE.ExtrudeGeometry, verts: number[], a: number, b: number, c: number) {
      // caps are recoloured as roof and sample plain wall downstream
      return [a, b, c].map(() => new THREE.Vector2(0.025, 0.025));
    },
    generateSideWallUV(_g: THREE.ExtrudeGeometry, verts: number[], a: number, b: number, c: number, d: number) {
      const ax = verts[a * 3], ay = verts[a * 3 + 1], az = verts[a * 3 + 2];
      const bx = verts[b * 3], by = verts[b * 3 + 1], bz = verts[b * 3 + 2];
      const cz = verts[c * 3 + 2], dz = verts[d * 3 + 2];
      const n = bays(Math.hypot(bx - ax, by - ay));
      const u1 = n === 0 ? 0.05 : n; // sliver: a thin strip of the plain-wall corner
      return [
        new THREE.Vector2(0, v(az)), new THREE.Vector2(u1, v(bz)),
        new THREE.Vector2(u1, v(cz)), new THREE.Vector2(0, v(dz)),
      ];
    },
  } as THREE.ExtrudeGeometryOptions["UVGenerator"];
}
