import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { BAY, bays, facadeUVGenerator } from "../world/facadeUV";

function extrude(fp: [number, number][], h: number) {
  const s = new THREE.Shape();
  fp.forEach(([e, n], i) => (i === 0 ? s.moveTo(e, n) : s.lineTo(e, n)));
  const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, UVGenerator: facadeUVGenerator(h) });
  g.rotateX(-Math.PI / 2);
  g.computeVertexNormals();
  return g;
}
const rect = (w: number, d: number, deg: number): [number, number][] => {
  const r = (deg * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
  return [[0, 0], [w, 0], [w, d], [0, d]].map(([x, y]) => [x * c - y * s, x * s + y * c] as [number, number]);
};
function wallUs(g: THREE.BufferGeometry) {
  const uv = g.getAttribute("uv"), n = g.getAttribute("normal");
  const us: number[] = [], vs: number[] = [];
  for (let i = 0; i < uv.count; i++) if (Math.abs(n.getY(i)) < 0.5) { us.push(uv.getX(i)); vs.push(uv.getY(i)); }
  return { us, vs };
}

describe("facade UVs in whole bays", () => {
  it("fits whole windows across each wall and whole storeys up it", () => {
    const { us, vs } = wallUs(extrude(rect(10, 6.4, 0), 9.6));
    expect(new Set(us.map((u) => Math.round(u * 1000) / 1000))).toEqual(new Set([0, 3, 2]));
    expect(Math.max(...vs)).toBeCloseTo(3, 5);
    expect(Math.min(...vs)).toBeCloseTo(0, 5);
  });

  it("gives an angled block the same windows as a square-on one", () => {
    const flat = wallUs(extrude(rect(10, 6.4, 0), 9.6)).us.sort();
    const angled = wallUs(extrude(rect(10, 6.4, 37), 9.6)).us.sort();
    expect(angled.map((u) => Math.round(u * 1e4))).toEqual(flat.map((u) => Math.round(u * 1e4)));
  });

  it("never squeezes a window onto a sliver of wall", () => {
    expect(bays(1.2)).toBe(0);
    expect(bays(BAY * 0.6)).toBe(1);
    const { us } = wallUs(extrude([[0, 0], [8, 0], [8, 1.0], [8.0, 6], [0, 6]], 7));
    expect(Math.max(...us)).toBeLessThanOrEqual(3);
  });
});
