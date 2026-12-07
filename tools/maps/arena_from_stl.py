# Builds src/world/maps/arena.js from tools/maps/arena.stl (Z-up, one merged solid).
#  - render mesh: the STL's own triangles, moved to game space (Y-up, metres, floor at y = 0, centred)
#  - colliders: the solid sliced on a grid (exact on the box faces; slanted faces become ~0.08 m risers, so ramps walk like slopes)
# Run: /usr/local/bin/python3 tools/maps/arena_from_stl.py
import struct, json, os
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
STL = os.path.join(HERE, 'arena.stl')
OUT = os.path.join(HERE, '..', '..', 'src', 'world', 'maps', 'arena.js')
SCALE = 1.05           # whole map scaled up 1.05x so a player fits a floor tile with room to spare
S = 0.102 * SCALE      # metres per STL unit (floor plan): inside is ~33 x 24 m
SY = 0.75              # heights are squashed to 75%: ramps go from ~52 to ~44 degrees, blocks ~4.6 m, low walls ~0.58 m
FLOOR = 20.0           # STL height of the arena floor
CX, CY = 7.9, -26.0    # STL centre of the inner area
STEP = 0.6             # slicing step on slanted faces (STL units): fine enough that ramps walk like slopes (~0.08 m risers)
STEP_Z = 0.6
TILES_LONG = 26        # the long side of the floor holds exactly this many grid tiles (the texture unit)

data = open(STL, 'rb').read()
n = struct.unpack('<I', data[80:84])[0]
T = np.array([struct.unpack('<12f', data[84 + i * 50:84 + i * 50 + 48]) for i in range(n)])
N = T[:, 0:3]; V = T[:, 3:12].reshape(-1, 3, 3)

# ---- layout fixes applied to the model before anything is built (STL units; ~10 units = 1 m at S = 0.102)
def edit(mask, dx=0.0, dy=0.0):
    for t in V:
        for p in t:
            if mask(*p): p[0] += dx; p[1] += dy
inb = lambda v, lo, hi: lo - 0.15 <= v <= hi + 0.15
# 1) gap A, wall end -> diagonal block was 1.2 m wide: shorten the wall's end back 12 units (-> 2.4 m)
edit(lambda x, y, z: inb(x, -65, -45) and inb(y, 2, 2) and z > 19.9, dy=-12.0)
# 2) gap B, pillar -> east block was 1.4 m wide: slide that block 10 units east (-> 2.4 m)
edit(lambda x, y, z: inb(x, 58, 78) and inb(y, -46, 14) and z > 19.9, dx=+10.0)

Vextra, Vocc, Nocc = [], V, N

# ---- slice the solid into cells, then merge cells into boxes
R = lambda a: np.round(a, 2)
xs, ys, zs = (set(R(Vocc[:, :, k]).ravel()) for k in range(3))
for t in Vocc[np.abs(Nocc).max(1) < 0.99]:
    for ax, St in ((0, xs), (1, ys), (2, zs)):
        for v in np.arange(t[:, ax].min(), t[:, ax].max(), STEP_Z if ax == 2 else STEP): St.add(round(float(v), 2))
def clean(g):
    g = sorted(g); out = [g[0]]
    for v in g[1:]:
        if v - out[-1] > 0.2: out.append(v)
    return np.array(out)
gx, gy, gz = clean(xs), clean(ys), clean(zs)
cx, cy, cz = [(g[1:] + g[:-1]) / 2 for g in (gx, gy, gz)]
occ = np.zeros((len(cx), len(cy), len(cz)), bool)
A, B, C = Vocc[:, 0], Vocc[:, 1], Vocc[:, 2]
d = (B[:, 1] - A[:, 1]) * (C[:, 2] - A[:, 2]) - (C[:, 1] - A[:, 1]) * (B[:, 2] - A[:, 2])
ok = np.abs(d) > 1e-9; dd = np.where(ok, d, 1)
for j, y in enumerate(cy):
    for k, z in enumerate(cz):
        py, pz = y + 1e-3, z + 1.3e-3          # ray along +x, nudged off edges
        u = ((py - A[:, 1]) * (C[:, 2] - A[:, 2]) - (C[:, 1] - A[:, 1]) * (pz - A[:, 2])) / dd
        v = ((B[:, 1] - A[:, 1]) * (pz - A[:, 2]) - (py - A[:, 1]) * (B[:, 2] - A[:, 2])) / dd
        hit = ok & (u >= 0) & (v >= 0) & (u + v <= 1)
        xh = np.sort((A[:, 0] + u * (B[:, 0] - A[:, 0]) + v * (C[:, 0] - A[:, 0]))[hit])
        for a, b in zip(xh[0::2], xh[1::2]): occ[(cx > a) & (cx < b), j, k] = True
used = np.zeros_like(occ); boxes = []
I, J, K = occ.shape
for k in range(K):
    for j in range(J):
        for i in range(I):
            if not occ[i, j, k] or used[i, j, k]: continue
            i2 = i
            while i2 + 1 < I and occ[i2 + 1, j, k] and not used[i2 + 1, j, k]: i2 += 1
            j2 = j
            while j2 + 1 < J and occ[i:i2 + 1, j2 + 1, k].all() and not used[i:i2 + 1, j2 + 1, k].any(): j2 += 1
            k2 = k
            while k2 + 1 < K and occ[i:i2 + 1, j:j2 + 1, k2 + 1].all() and not used[i:i2 + 1, j:j2 + 1, k2 + 1].any(): k2 += 1
            used[i:i2 + 1, j:j2 + 1, k:k2 + 1] = True
            boxes.append((gx[i], gy[j], gz[k], gx[i2 + 1], gy[j2 + 1], gz[k2 + 1]))

# ---- STL (x, y, z) -> game (X, Y, Z) = (y, z, x): a cyclic swap, so triangle winding is kept
def g(x, y, z): return ((y - CY) * S, (z - FLOOR) * S * SY, (x - CX) * S)
cols = []
for (x0, y0, z0, x1, y1, z1) in boxes:
    a, b = g(x0, y0, z0), g(x1, y1, z1)
    cols.append([round(min(a[i], b[i]), 3) for i in range(3)] + [round(max(a[i], b[i]), 3) for i in range(3)])
tris = []
for t in list(V) + Vextra:
    for p in t: tris += [round(c, 3) for c in g(*p)]

# ---- spawn points: open floor, at least 1.3 m from any collider below head height
cb = np.array(cols)
def clear(X, Z, r=0.8):
    m = (cb[:, 1] < 2.0) & (cb[:, 4] > 0.05) & (cb[:, 0] < X + r) & (cb[:, 3] > X - r) & (cb[:, 2] < Z + r) & (cb[:, 5] > Z - r)
    return not m.any()
inner = cb[(cb[:, 4] > 10)]  # the tall outer walls
def pick(X, Z):
    best = None
    for dx in np.arange(-2, 2.01, 0.25):
        for dz in np.arange(-2, 2.01, 0.25):
            if clear(X + dx, Z + dz) and (best is None or dx * dx + dz * dz < best[0]): best = (dx * dx + dz * dz, X + dx, Z + dz)
    return (round(best[1], 2), round(best[2], 2)) if best else None
import math
K = S / 0.06  # spawn spots below were laid out at S = 0.06; they scale with the map
def sp(X, Z):
    p = pick(X * K, Z * K)
    return {'x': p[0], 'z': p[1], 'yaw': round(math.atan2(p[0], p[1]), 4)} if p else None  # face the centre
team = [[sp(-7.4, 0), sp(-7.4, -3.5), sp(-7.4, 3.5)], [sp(7.4, 0), sp(7.4, 3.5), sp(7.4, -3.5)]]
ffa = [s for s in (sp(-7.4, -4.5), sp(7.4, 4.5), sp(-7.4, 4.5), sp(7.4, -4.5), sp(-3.8, 0), sp(3.8, 0), sp(0, -5), sp(0, 5), sp(-2.5, 5), sp(2.5, -5)) if s]
import sys
if '--debug' in sys.argv:
    for c_ in cols:
        if c_[0] < 13.4 and c_[3] > 11.7 and c_[2] < 0.9 and c_[5] > -0.9 and c_[4] > 0.05 and c_[1] < 2: print('blocks spawn:', c_)
print('boxes', len(cols)); [print('bad spawn', i) for i, sp_ in enumerate([*team[0], *team[1], *ffa]) if not sp_]
for sp_ in [*team[0], *team[1], *ffa]: assert sp_, 'no clear spawn'

js = f"""// Arena: generated by tools/maps/arena_from_stl.py from tools/maps/arena.stl. Don't edit by hand.
// The render mesh is the model's own triangles; colliders are the solid sliced into boxes.
// Inside: {round((cb[:,3].max()-cb[:,0].min()),1)} m long overall, floor at y = 0, point-symmetric, team spawns near each end.
export const ARENA = {{
  id: 'arena',
  name: 'Arena',
  palette: {{ ground: '#7d95d0', wall: '#e8cf9c' }},
  surfaces: {{ floor: 'toon:floortile', wall: 'toon:wallpanel' }},
  env: {{ sky: ['#3d8ff0', '#8cc6f7', '#eaf5ff'], fog: 0xdcecfb, fogNear: 70, fogFar: 200, sun: 2.6 }},
  spawns: {json.dumps([team[0][0], team[1][0]])},
  teamSpawns: {json.dumps(team)},
  ffaSpawns: {json.dumps(ffa)},
  // [x0, y0, z0, x1, y1, z1]
  colliders: {json.dumps(cols, separators=(',', ':'))},
  // triangle soup, 9 numbers per triangle
  mesh: {json.dumps(tris, separators=(',', ':'))},
  blocks: [],
  gridTile: {round((cb[:,3].max()-cb[:,0].min())/TILES_LONG, 4)}, // metres per floor tile: long side = {TILES_LONG} tiles
}};
"""
open(OUT, 'w').write(js)
print('colliders', len(cols), 'tris', len(tris) // 9, 'spawns', team, ffa, 'bytes', len(js))
