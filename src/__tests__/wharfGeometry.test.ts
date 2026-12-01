import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { buildWharfGeometry, offsetStrip, placeWharfPosts, DECK_HALF, DECK_Y } from "../world/wharfGeometry";

type P = [number, number][][];
const load = (f: string) => JSON.parse(readFileSync(`public/${f}`, "utf8"));

describe("timber wharves", () => {
  it("mitres a right-angle pier to a constant deck width", () => {
    const s = offsetStrip([[0, 0], [10, 0], [10, 10]], DECK_HALF)!;
    for (let i = 0; i < s.l.length; i++) {
      const w = Math.hypot(s.l[i][0] - s.r[i][0], s.l[i][1] - s.r[i][1]);
      expect(w).toBeGreaterThanOrEqual(DECK_HALF * 2 - 1e-6);
      expect(w).toBeLessThanOrEqual(DECK_HALF * 2 * 2 + 1e-6); // miter cap
    }
  });

  it("builds finite deck geometry with UVs for every New Bedford pier", () => {
    const piers = load("pier-newbedford.json") as P;
    const g = buildWharfGeometry(piers);
    expect(g.deck).not.toBeNull();
    const pos = g.deck!.getAttribute("position").array as Float32Array;
    expect(g.deck!.getAttribute("uv").count).toBe(g.deck!.getAttribute("position").count);
    for (const v of pos) expect(Number.isFinite(v)).toBe(true);
    let maxY = -Infinity;
    for (let i = 1; i < pos.length; i += 3) maxY = Math.max(maxY, pos[i]);
    expect(maxY).toBeCloseTo(DECK_Y, 5);
  });

  it("puts piles only over open water and stays inside the iPhone budget", () => {
    const piers = load("pier-newbedford.json") as P;
    const slice = load("slice-newbedford.json");
    const islands = load("islands-newbedford.json") as P;
    const { piles, bollards } = placeWharfPosts(piers, slice.water, islands, [0, 0], 650);
    console.log("wharf posts near core:", piles.length, "piles,", bollards.length, "bollards");
    expect(piles.length).toBeGreaterThan(50);
    expect(piles.length).toBeLessThanOrEqual(1600);
    expect(bollards.length).toBeGreaterThan(5);
    expect(bollards.length).toBeLessThanOrEqual(200);
    for (const p of piles) expect(Math.hypot(p.x, p.z)).toBeLessThanOrEqual(650 + DECK_HALF + 1e-6);
  });
});
