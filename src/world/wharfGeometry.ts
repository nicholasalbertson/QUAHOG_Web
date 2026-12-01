import * as THREE from "three";

// Pure geometry for the timber wharves (Piers.tsx). Kept free of React so the
// vitest suite can check it headlessly. Coordinates in: OSM pier centre-lines
// as [east, north] slice metres. World out: x = east, z = -north, y = up.

export const DECK_Y = 1.0; // deck top; water sits at 0.45
export const DECK_HALF = 2.6; // half width (matches the old 5.2 m ribbon)
export const FASCIA = 0.42; // depth of the side boards below the deck
export const CURB_W = 0.3; // timber curb log along each edge
export const CURB_H = 0.2;
export const TILE_M = 4; // one texture tile = 4 m x 4 m (see gen_wharf_textures.py)
export const PILE_SPACING = 3;
export const BOLLARD_SPACING = 14;

export type Post = { x: number; z: number; rot: number };

type V2 = [number, number];

/** Left/right offset points along a polyline with mitred joints (miter capped
 * at 2x so a hairpin in OSM data can't throw a spike across the harbour). */
export function offsetStrip(path: V2[], half: number): { l: V2[]; r: V2[]; dist: number[] } | null {
  const pts: V2[] = [];
  for (const [e, n] of path) {
    const p: V2 = [e, -n];
    const last = pts[pts.length - 1];
    if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > 1e-3) pts.push(p);
  }
  if (pts.length < 2) return null;
  const segN: V2[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const dx = pts[i + 1][0] - pts[i][0], dz = pts[i + 1][1] - pts[i][1];
    const len = Math.hypot(dx, dz);
    segN.push([-dz / len, dx / len]);
  }
  const l: V2[] = [], r: V2[] = [], dist: number[] = [];
  let acc = 0;
  for (let i = 0; i < pts.length; i++) {
    if (i > 0) acc += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    dist.push(acc);
    const a = segN[Math.max(0, i - 1)], b = segN[Math.min(segN.length - 1, i)];
    let mx = a[0] + b[0], mz = a[1] + b[1];
    const ml = Math.hypot(mx, mz) || 1;
    mx /= ml; mz /= ml;
    const cos = Math.max(0.5, mx * b[0] + mz * b[1]);
    const k = half / cos;
    l.push([pts[i][0] + mx * k, pts[i][1] + mz * k]);
    r.push([pts[i][0] - mx * k, pts[i][1] - mz * k]);
  }
  return { l, r, dist };
}

class Builder {
  pos: number[] = []; uv: number[] = []; idx: number[] = []; v = 0;
  quad(a: number[], b: number[], c: number[], d: number[], ua: V2, ub: V2, uc: V2, ud: V2) {
    this.pos.push(...a, ...b, ...c, ...d);
    this.uv.push(...ua, ...ub, ...uc, ...ud);
    this.idx.push(this.v, this.v + 1, this.v + 2, this.v, this.v + 2, this.v + 3);
    this.v += 4;
  }
  build(): THREE.BufferGeometry | null {
    if (!this.pos.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.idx);
    g.computeVertexNormals();
    return g;
  }
}

/** Deck (top surface + both fascia faces) and curb logs for every pier path. */
export function buildWharfGeometry(paths: V2[][]): { deck: THREE.BufferGeometry | null; curb: THREE.BufferGeometry | null } {
  const deck = new Builder();
  const curb = new Builder();
  const w = (DECK_HALF * 2) / TILE_M;
  const y0 = DECK_Y, y1 = DECK_Y - FASCIA;
  for (const path of paths) {
    const s = offsetStrip(path, DECK_HALF);
    const c = offsetStrip(path, DECK_HALF - CURB_W);
    if (!s || !c) continue;
    for (let i = 0; i < s.l.length - 1; i++) {
      const va = s.dist[i] / TILE_M, vb = s.dist[i + 1] / TILE_M;
      const L0 = s.l[i], L1 = s.l[i + 1], R0 = s.r[i], R1 = s.r[i + 1];
      // top: boards run across (u), the wharf runs along v
      deck.quad([L0[0], y0, L0[1]], [L1[0], y0, L1[1]], [R1[0], y0, R1[1]], [R0[0], y0, R0[1]],
        [0, va], [0, vb], [w, vb], [w, va]);
      // fascia boards, outward-facing on both sides
      const f = FASCIA / TILE_M;
      deck.quad([L0[0], y1, L0[1]], [L1[0], y1, L1[1]], [L1[0], y0, L1[1]], [L0[0], y0, L0[1]],
        [0, va], [0, vb], [f, vb], [f, va]);
      deck.quad([R1[0], y1, R1[1]], [R0[0], y1, R0[1]], [R0[0], y0, R0[1]], [R1[0], y0, R1[1]],
        [0, vb], [0, va], [f, va], [f, vb]);
      // curb logs on both edges: top + inner face (outer face continues the fascia)
      const yc = y0 + CURB_H;
      for (const [o0, o1, i0, i1] of [[L0, L1, c.l[i], c.l[i + 1]], [R1, R0, c.r[i + 1], c.r[i]]] as V2[][]) {
        curb.quad([o0[0], yc, o0[1]], [o1[0], yc, o1[1]], [i1[0], yc, i1[1]], [i0[0], yc, i0[1]],
          [0, va], [0, vb], [0.08, vb], [0.08, va]);
        curb.quad([i0[0], y0, i0[1]], [i0[0], yc, i0[1]], [i1[0], yc, i1[1]], [i1[0], y0, i1[1]],
          [0, va], [0.05, va], [0.05, vb], [0, vb]);
        curb.quad([o1[0], y0, o1[1]], [o1[0], yc, o1[1]], [o0[0], yc, o0[1]], [o0[0], y0, o0[1]],
          [0, vb], [0.05, vb], [0.05, va], [0, va]);
      }
    }
  }
  return { deck: deck.build(), curb: curb.build() };
}

export function inRing(e: number, n: number, ring: V2[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], ni = ring[i][1], xj = ring[j][0], nj = ring[j][1];
    if ((ni > n) !== (nj > n) && e < ((xj - xi) * (n - ni)) / (nj - ni) + xi) inside = !inside;
  }
  return inside;
}

type Ring = { ring: V2[]; minE: number; maxE: number; minN: number; maxN: number };
function boxed(rings: V2[][]): Ring[] {
  return rings.filter((r) => r.length > 2).map((ring) => {
    let minE = Infinity, maxE = -Infinity, minN = Infinity, maxN = -Infinity;
    for (const [e, n] of ring) { minE = Math.min(minE, e); maxE = Math.max(maxE, e); minN = Math.min(minN, n); maxN = Math.max(maxN, n); }
    return { ring, minE, maxE, minN, maxN };
  });
}
function hit(rs: Ring[], e: number, n: number): boolean {
  for (const r of rs) if (e >= r.minE && e <= r.maxE && n >= r.minN && n <= r.maxN && inRing(e, n, r.ring)) return true;
  return false;
}

/** Piles along both edges (and a centre row) where the deck is over open
 * water, plus mooring bollards on the deck edges. Only near the play centre. */
export function placeWharfPosts(
  paths: V2[][],
  water: V2[][],
  islands: V2[][],
  center: [number, number],
  radius: number,
  caps = { piles: 1600, bollards: 200 },
): { piles: Post[]; bollards: Post[] } {
  const piles: Post[] = [], bollards: Post[] = [];
  const W = boxed(water), I = boxed(islands);
  const overWater = (x: number, z: number) => (W.length === 0 ? true : hit(W, x, -z) && !hit(I, x, -z));
  for (const path of paths) {
    const s = offsetStrip(path, DECK_HALF - 0.2);
    if (!s) continue;
    for (let i = 0; i < s.l.length - 1; i++) {
      const segLen = s.dist[i + 1] - s.dist[i];
      if (segLen < 1e-3) continue;
      const midX = (s.l[i][0] + s.r[i + 1][0]) / 2, midZ = (s.l[i][1] + s.r[i + 1][1]) / 2;
      if (Math.hypot(midX - center[0], midZ - center[1]) > radius + segLen) continue;
      const rot = Math.atan2(s.l[i + 1][0] - s.l[i][0], s.l[i + 1][1] - s.l[i][1]);
      for (let d = (s.dist[i] % PILE_SPACING === 0 ? 0 : PILE_SPACING - (s.dist[i] % PILE_SPACING)); d < segLen; d += PILE_SPACING) {
        const t = d / segLen;
        const along = s.dist[i] + d;
        const L: V2 = [s.l[i][0] + (s.l[i + 1][0] - s.l[i][0]) * t, s.l[i][1] + (s.l[i + 1][1] - s.l[i][1]) * t];
        const R: V2 = [s.r[i][0] + (s.r[i + 1][0] - s.r[i][0]) * t, s.r[i][1] + (s.r[i + 1][1] - s.r[i][1]) * t];
        if (Math.hypot((L[0] + R[0]) / 2 - center[0], (L[1] + R[1]) / 2 - center[1]) > radius) continue;
        const pts: V2[] = [L, R];
        if (Math.round(along / PILE_SPACING) % 2 === 0) pts.push([(L[0] + R[0]) / 2, (L[1] + R[1]) / 2]);
        for (const p of pts) if (overWater(p[0], p[1])) piles.push({ x: p[0], z: p[1], rot });
        const bi = Math.round(along / BOLLARD_SPACING * 2);
        if (Math.abs(along - (bi * BOLLARD_SPACING) / 2) < PILE_SPACING / 2) {
          const side = bi % 2 === 0 ? L : R; // alternate edges
          const inward = bi % 2 === 0 ? R : L;
          const k = 0.35 / (DECK_HALF * 2);
          bollards.push({ x: side[0] + (inward[0] - side[0]) * k, z: side[1] + (inward[1] - side[1]) * k, rot });
        }
      }
    }
  }
  // Over budget: keep the ones nearest the play centre, not whichever pier
  // happens to come first in the OSM file.
  const near = (a: Post, b: Post) =>
    Math.hypot(a.x - center[0], a.z - center[1]) - Math.hypot(b.x - center[0], b.z - center[1]);
  return {
    piles: piles.length > caps.piles ? piles.sort(near).slice(0, caps.piles) : piles,
    bollards: bollards.length > caps.bollards ? bollards.sort(near).slice(0, caps.bollards) : bollards,
  };
}

/** Cast-iron mooring bollard: a lathe profile (base flange, waist, mushroom cap). */
export function bollardGeometry(): THREE.BufferGeometry {
  const prof = [
    [0, 0], [0.22, 0], [0.22, 0.05], [0.15, 0.08], [0.13, 0.32], [0.17, 0.4], [0.2, 0.46], [0.19, 0.5], [0, 0.52],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  return new THREE.LatheGeometry(prof, 12);
}
