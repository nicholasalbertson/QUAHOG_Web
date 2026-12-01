#!/usr/bin/env python3
"""Generate the production wharf textures (original, procedural, no third-party art).

Writes tileable 512x512 PNGs to public/quahog-assets/production-wharf/:
  deck-albedo / deck-normal / deck-roughness   weathered harbour decking
  piling-albedo / piling-normal / piling-roughness   creosote timber pile

Deck tile = 4 m along the wharf x 4 m across it. Boards run ACROSS the wharf
(u axis), 20 boards per tile (0.2 m each) with dark caulk gaps between them.
Run: python3 scripts/gen_wharf_textures.py  (needs numpy + Pillow)
"""
import os
import numpy as np
from PIL import Image

S = 512
OUT = os.path.join(os.path.dirname(__file__), "..", "public", "quahog-assets", "production-wharf")
rng = np.random.default_rng(1847)  # fixed seed: stable output across runs


def tile_noise(octaves=5, base=4, seed=0):
    """Tileable value noise in [0,1] built from upsampled periodic grids."""
    r = np.random.default_rng(seed)
    acc = np.zeros((S, S))
    amp, tot = 1.0, 0.0
    for o in range(octaves):
        n = base * (2 ** o)
        g = np.pad(r.random((n, n)), 2, mode="wrap")  # wrap-pad so the tile seams match
        big = int(round(S * (n + 4) / n))
        img = Image.fromarray((g * 255).astype(np.uint8)).resize((big, big), Image.BICUBIC)
        off = (big - S) // 2
        a = np.asarray(img, dtype=float)[off:off + S, off:off + S] / 255
        acc += amp * a
        tot += amp
        amp *= 0.5
    acc /= tot
    return (acc - acc.min()) / (np.ptp(acc) + 1e-9)


def streaks(cells, seed, vertical=False):
    """Tileable long-grain streaks: independent rows, smooth along their length."""
    r = np.random.default_rng(seed)
    g = np.pad(r.random((S, cells)), ((0, 0), (2, 2)), mode="wrap")
    big = int(round(S * (cells + 4) / cells))
    img = Image.fromarray((g * 255).astype(np.uint8)).resize((big, S), Image.BICUBIC)
    off = (big - S) // 2
    a = np.asarray(img, dtype=float)[:, off:off + S] / 255
    # soften row-to-row so a streak is a few pixels thick
    a = (a + np.roll(a, 1, 0) + np.roll(a, -1, 0) + np.roll(a, 2, 0)) / 4
    a = (a - a.min()) / (np.ptp(a) + 1e-9)
    return a.T if vertical else a


def normal_from_height(h, strength):
    dx = np.roll(h, -1, axis=1) - np.roll(h, 1, axis=1)
    dy = np.roll(h, -1, axis=0) - np.roll(h, 1, axis=0)
    nx, ny, nz = -dx * strength, -dy * strength, np.ones_like(h)
    ln = np.sqrt(nx * nx + ny * ny + nz * nz)
    n = np.stack([nx / ln, ny / ln, nz / ln], axis=-1)
    return ((n * 0.5 + 0.5) * 255).astype(np.uint8)


def save(name, arr):
    Image.fromarray(arr).save(os.path.join(OUT, name + ".png"), optimize=True)


def deck():
    boards = 20
    y = np.arange(S)[:, None] * boards / S
    board = np.floor(y).astype(int) % boards
    fy = y - np.floor(y)  # 0..1 within board
    x = np.arange(S)[None, :] / S

    # per-board tone, length offset of butt joints, warp
    tone = rng.uniform(0.78, 1.08, boards)
    joint = rng.uniform(0, 1, boards)
    has_joint = rng.random(boards) < 0.45
    grain_n = tile_noise(3, 32, 11)
    streak = tile_noise(4, 16, 12)
    blotch = tile_noise(4, 2, 13)

    # long grain streaks: stretch noise along u
    grain = 0.7 * streaks(6, 15) + 0.3 * grain_n

    base = np.array([0.46, 0.42, 0.36])  # salt-bleached grey-brown
    warm = np.array([0.42, 0.33, 0.24])
    t = tone[board]
    col = base[None, None, :] * (1 - 0.35 * blotch[..., None]) + warm[None, None, :] * 0.35 * blotch[..., None]
    col = col * t[..., None] * (0.72 + 0.5 * grain[..., None]) * (0.92 + 0.12 * streak[..., None])

    # gaps between boards and end joints
    gap = (fy < 0.07) | (fy > 0.95)
    jx = np.abs(((x - joint[board]) + 0.5) % 1.0 - 0.5)
    endj = has_joint[board] & (jx < 0.004)
    dark = gap | endj
    col[dark] = np.array([0.07, 0.06, 0.05])

    # two nail rows per board at each joist (joists every 0.5 m = 8 per tile)
    jo = np.abs(((x * 8) + 0.5) % 1.0 - 0.5) < 0.012
    nails = jo & ((np.abs(fy - 0.3) < 0.05) | (np.abs(fy - 0.7) < 0.05))
    col[nails] = col[nails] * 0.45 + np.array([0.18, 0.11, 0.07]) * 0.55  # rust bleed

    # salt / gull-white stains
    salt = (tile_noise(5, 8, 14) > 0.86)
    col[salt] = col[salt] * 0.84 + 0.16 * np.array([0.82, 0.8, 0.76])

    albedo = (np.clip(col, 0, 1) * 255).astype(np.uint8)

    height = 0.6 + 0.25 * grain - 0.15 * (np.abs(fy - 0.5) * 2) ** 4
    height[dark] = 0.0
    normal = normal_from_height(height, 3.5)

    rough = 0.86 + 0.1 * grain - 0.25 * salt
    rough[dark] = 0.6  # damp in the gaps
    r8 = (np.clip(rough, 0, 1) * 255).astype(np.uint8)
    rough_img = np.stack([r8, r8, r8], axis=-1)

    save("deck-albedo", albedo)
    save("deck-normal", normal)
    save("deck-roughness", rough_img)


def piling():
    # u wraps around the pile, v runs up it. Vertical checks + barnacle band low.
    x = np.arange(S)[None, :] / S
    v = np.arange(S)[:, None] / S  # 0 = top of the tile
    fib = 0.75 * streaks(5, 21, vertical=True) + 0.25 * tile_noise(3, 16, 24)
    checks = tile_noise(3, 32, 22) > 0.83
    col = np.array([0.24, 0.19, 0.14])[None, None, :] * (0.75 + 0.45 * fib[..., None])
    col = np.broadcast_to(col, (S, S, 3)).copy()
    col[checks] *= 0.45
    # lower third: green-black weed and white barnacle speckle (tide zone)
    tide = np.clip((v - 0.62) / 0.12, 0, 1)
    weed = np.array([0.08, 0.11, 0.07])
    col = col * (1 - tide[..., None] * 0.85) + weed * tide[..., None] * 0.85
    barn = (tile_noise(2, 64, 23) > 0.86) & (v > 0.55) & (v < 0.8)
    col[barn] = np.array([0.62, 0.6, 0.55])
    albedo = (np.clip(col, 0, 1) * 255).astype(np.uint8)
    height = 0.5 + 0.3 * fib
    height[checks] = 0.1
    height[barn] = 0.95
    normal = normal_from_height(height, 4.0)
    rough = np.broadcast_to(0.9 - 0.35 * tide, (S, S)) - 0.1 * fib
    r8 = (np.clip(rough, 0, 1) * 255).astype(np.uint8)
    save("piling-albedo", albedo)
    save("piling-normal", normal)
    save("piling-roughness", np.stack([r8, r8, r8], axis=-1))


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    deck()
    piling()
    print("wrote", sorted(os.listdir(OUT)))
