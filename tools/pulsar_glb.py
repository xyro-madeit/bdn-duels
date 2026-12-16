#!/usr/bin/env python3
"""Builds the Pulsar energy blaster (public/models/pulsar*.glb) from lofted, swept and turned surfaces.

  python3 tools/pulsar_glb.py            # writes the base model and every skin variant

No Blender needed: numpy makes the meshes, and a tiny glTF writer packs them. Game coordinates (metres): x right,
y up, -z is where the barrel points, and the origin is where the right hand grips (see src/weapons/models.js).
Materials: M_Body / M_Accent / M_Furniture are what wraps paint; M_Glow parts glow while held.
Nodes the game reads: 'mag' (the energy cell: the reload pulls it back and slams it home), 'muzzle', 'left_hand'.
Skins only change colours here (same shape), so they keep every animation; their orb colour lives in skins.js.
"""
import json, math, os, struct, sys
import numpy as np

OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'models')

# ---------------------------------------------------------------- mesh building
class Model:
    def __init__(self):
        self.parts = {}          # (group, material) -> list of (V, N, I)

    def add(self, group, mat, V, N, I):
        self.parts.setdefault((group, mat), []).append((np.asarray(V, np.float32), np.asarray(N, np.float32), np.asarray(I, np.uint32)))


def _norm(v):
    n = np.linalg.norm(v, axis=-1, keepdims=True); n[n < 1e-12] = 1
    return v / n


def superellipse(a, b, e, n):
    t = np.linspace(0, 2 * math.pi, n, endpoint=False)
    c, s = np.cos(t), np.sin(t)
    return np.stack([a * np.sign(c) * np.abs(c) ** (2 / e), b * np.sign(s) * np.abs(s) ** (2 / e)], 1)


def frames(path):
    """Parallel-transport frames along a polyline: tangents, sides (u) and ups (v)."""
    P = np.asarray(path, float)
    T = np.zeros_like(P)
    T[1:-1] = P[2:] - P[:-2]; T[0] = P[1] - P[0]; T[-1] = P[-1] - P[-2]
    T = _norm(T)
    ref = np.array([1.0, 0, 0]) if abs(T[0][0]) < 0.9 else np.array([0, 1.0, 0])
    u = _norm(ref - T[0] * np.dot(ref, T[0])); U = [u]
    for i in range(1, len(P)):
        u = U[-1] - T[i] * np.dot(U[-1], T[i]); u = u / np.linalg.norm(u); U.append(u)
    U = np.array(U); Vv = np.cross(T, U)
    return T, U, Vv


def skin_rings(M, group, mat, rings, centers, caps=(True, True), outward=True):
    """rings: list of (n,3) arrays with the same n. Joins neighbours into quads, smooth normals, optional flat caps."""
    R = np.array(rings); m, n = R.shape[:2]
    V = R.reshape(-1, 3); I = []
    for i in range(m - 1):
        for j in range(n):
            a, b, c, d = i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j
            I += [a, b, c, a, c, d]
    I = np.array(I).reshape(-1, 3)
    # winding: majority vote so the faces look away from their ring centres (or toward them when outward=False)
    C = np.repeat(np.asarray(centers, float), n, 0)
    fn = np.cross(V[I[:, 1]] - V[I[:, 0]], V[I[:, 2]] - V[I[:, 0]])
    side = np.einsum('ij,ij->i', fn, V[I[:, 0]] - C[I[:, 0]])
    if (np.sum(side) < 0) == outward: I = I[:, [0, 2, 1]]
    fn = np.cross(V[I[:, 1]] - V[I[:, 0]], V[I[:, 2]] - V[I[:, 0]])
    N = np.zeros_like(V)
    for k in range(3): np.add.at(N, I[:, k], fn)
    M.add(group, mat, V, _norm(N), I.reshape(-1))
    for ci, on in ((0, caps[0]), (m - 1, caps[1])):
        if not on: continue
        ring = R[ci]; c = ring.mean(0)
        nrm = _norm(np.cross(ring[1] - ring[0], ring[2] - ring[0])[None])[0]
        away = c - np.asarray(centers[1 if ci == 0 else m - 2], float)
        if np.dot(nrm, away) < 0: nrm = -nrm
        cv = np.vstack([ring, c[None]]); ci_ = n
        tri = []
        for j in range(n):
            t = [j, (j + 1) % n, ci_]
            fnj = np.cross(cv[t[1]] - cv[t[0]], cv[t[2]] - cv[t[0]])
            tri += t if np.dot(fnj, nrm) > 0 else [t[0], t[2], t[1]]
        M.add(group, mat, cv, np.repeat(nrm[None], n + 1, 0), tri)


def loft(M, group, mat, secs, n=28, caps=(True, True)):
    """secs: list of (center(x,y,z), halfwidth, halfheight, exponent). Follows the path of the centres;
    width runs along the frame's side, height along its up (for a z-run: x and y)."""
    P = [s[0] for s in secs]
    T, U, Vv = frames(P)
    rings = []
    for (c, a, b, e), u, v in zip(secs, U, Vv):
        if np.dot(v, [0, 1, 0]) < 0 and abs(np.dot(T[0], [0, 1, 0])) < 0.7: v = -v
        se = superellipse(a, b, e, n)
        rings.append(np.asarray(c, float) + se[:, :1] * u + se[:, 1:] * v)
    skin_rings(M, group, mat, rings, P, caps)


def turn(M, group, mat, prof, axis_y=0.0, x=0.0, n=40, caps=(True, True), outward=True, centers_r=None):
    """Solid of revolution about a z-parallel axis. prof: [(z, r), ...]."""
    rings, centers = [], []
    t = np.linspace(0, 2 * math.pi, n, endpoint=False)
    for z, r in prof:
        r = max(r, 1e-4)
        rings.append(np.stack([x + r * np.cos(t), axis_y + r * np.sin(t), np.full(n, z)], 1))
        centers.append((x, axis_y, z))
    skin_rings(M, group, mat, rings, centers, caps, outward)


def tube(M, group, mat, path, r, n=12, caps=(True, True)):
    """A tube swept along a path; r is a number or one radius per point."""
    P = np.asarray(path, float); T, U, Vv = frames(P)
    rs = np.broadcast_to(np.asarray(r, float), (len(P),))
    t = np.linspace(0, 2 * math.pi, n, endpoint=False)
    rings = [p + rr * (np.cos(t)[:, None] * u + np.sin(t)[:, None] * v) for p, rr, u, v in zip(P, rs, U, Vv)]
    skin_rings(M, group, mat, rings, P, caps)


def ring(M, group, mat, center, axis, R, r, n=36, m=10):
    """A closed hoop (a swept circle), e.g. a band round the barrel."""
    c = np.asarray(center, float); ax = _norm(np.asarray(axis, float)[None])[0]
    a = _norm(np.cross(ax, [0, 1, 0] if abs(ax[1]) < 0.9 else [1, 0, 0])[None])[0]; b = np.cross(ax, a)
    ts = np.linspace(0, 2 * math.pi, n + 1)
    path = [c + R * (math.cos(s) * a + math.sin(s) * b) for s in ts]
    tube(M, group, mat, path, r, m, caps=(False, False))


def blade(M, group, mat, spine, chord, thick, n=10):
    """A thin curved fin: spine points with a chord vector (direction + length of the fin's width) at each."""
    secs = []
    P = np.asarray(spine, float); T, _, _ = frames(P)
    rings = []
    for p, ch, th, t in zip(P, chord, thick, T):
        ch = np.asarray(ch, float); L = np.linalg.norm(ch); cu = ch / L
        w = _norm(np.cross(t, cu)[None])[0]
        se = superellipse(L / 2, th, 2.2, n)
        rings.append(p + cu * (L / 2) + se[:, :1] * cu + se[:, 1:] * w)
        secs.append(p + cu * (L / 2))
    skin_rings(M, group, mat, rings, secs, (True, True))


def lerp(a, b, k): return [a[i] + (b[i] - a[i]) * k for i in range(3)]


def bez(p0, p1, p2, p3, n):
    out = []
    for i in range(n):
        t = i / (n - 1); s = 1 - t
        out.append([s ** 3 * p0[k] + 3 * s * s * t * p1[k] + 3 * s * t * t * p2[k] + t ** 3 * p3[k] for k in range(3)])
    return out


# ---------------------------------------------------------------- the Pulsar
Y = 0.046            # bore axis height
MZ = -0.212          # muzzle face


def build(M):
    # --- main shell: a fat, rounded receiver that swells over the grip and necks down toward the emitter
    shell = [((0, 0.050, 0.070), 0.010, 0.012, 2.2), ((0, 0.050, 0.064), 0.022, 0.027, 2.6), ((0, 0.049, 0.050), 0.028, 0.034, 3.0),
             ((0, 0.048, 0.020), 0.031, 0.037, 3.2), ((0, 0.047, -0.020), 0.031, 0.035, 3.2), ((0, 0.046, -0.060), 0.028, 0.031, 3.0),
             ((0, 0.046, -0.095), 0.022, 0.025, 2.6), ((0, 0.046, -0.120), 0.019, 0.021, 2.4), ((0, 0.046, -0.140), 0.020, 0.022, 2.3),
             ((0, 0.046, -0.150), 0.016, 0.017, 2.2)]
    loft(M, None, 'M_Body', shell, n=36)
    # belly plate under the receiver (furniture colour), sweeping down into the grip
    belly = [((0, 0.016, 0.040), 0.024, 0.008, 3), ((0, 0.012, 0.010), 0.027, 0.010, 3), ((0, 0.013, -0.030), 0.026, 0.010, 3),
             ((0, 0.018, -0.070), 0.020, 0.008, 3), ((0, 0.024, -0.095), 0.012, 0.005, 3)]
    loft(M, None, 'M_Furniture', belly, n=28)
    # --- grip: raked back, wider at the palm swell, three soft finger ridges on the front
    gp = bez((0, 0.012, 0.012), (0, -0.030, 0.020), (0, -0.080, 0.032), (0, -0.124, 0.050), 12)
    gs = []
    for i, p in enumerate(gp):
        k = i / (len(gp) - 1)
        ridge = 0.0025 * max(0, math.sin(k * math.pi * 3.0 + 0.4)) if 0.15 < k < 0.85 else 0
        hw = 0.0175 + 0.003 * math.sin(k * math.pi)
        hd = 0.025 + 0.004 * math.sin(k * math.pi * 0.9) + ridge
        if i == len(gp) - 1: hw, hd = 0.016, 0.022
        gs.append((p, hw, hd, 2.8))
    loft(M, None, 'M_Furniture', gs, n=28)
    loft(M, None, 'M_Accent', [((0, -0.121, 0.049), 0.0185, 0.026, 3), ((0, -0.131, 0.053), 0.017, 0.024, 3), ((0, -0.134, 0.054), 0.012, 0.018, 3)], n=28)  # pommel
    # --- trigger guard (a swept loop) and a curved trigger
    tg = bez((0, 0.010, -0.052), (0, -0.030, -0.058), (0, -0.046, -0.010), (0, -0.028, 0.018), 16)
    tube(M, None, 'M_Accent', tg, 0.0042, 12)
    trig = bez((0, 0.010, -0.020), (0, -0.004, -0.028), (0, -0.018, -0.026), (0, -0.026, -0.014), 8)
    blade(M, None, 'M_Steel', trig, [(0, 0, 0.007)] * 8, [0.0032] * 8)
    # --- emitter: a flared bell with a lip, turned; a glowing lens deep inside
    turn(M, None, 'M_Accent', [(-0.140, 0.017), (-0.150, 0.020), (-0.170, 0.024), (-0.190, 0.029), (-0.203, 0.033), (-0.209, 0.034),
                               (MZ, 0.032), (MZ, 0.026), (-0.204, 0.024), (-0.190, 0.021), (-0.172, 0.018)], axis_y=Y, n=44, caps=(True, False))
    turn(M, None, 'M_Glow', [(-0.170, 0.019), (-0.176, 0.018), (-0.184, 0.012), (-0.188, 0.002)], axis_y=Y, n=32, caps=(True, False))
    # three swept fins round the emitter (top and lower corners), raking forward past the muzzle
    for ang in (90, 210, 330):
        a = math.radians(ang); d = np.array([math.cos(a), math.sin(a), 0])
        spine = []; chord = []; th = []
        for i in range(9):
            k = i / 8
            z = -0.098 - 0.125 * k
            r = 0.018 + 0.015 * k + 0.006 * math.sin(k * math.pi)
            spine.append([d[0] * r, Y + d[1] * r, z])
            chord.append((d * (0.012 + 0.009 * math.sin(k * math.pi) - 0.008 * k ** 3)).tolist())
            th.append(0.0028 * (1 - 0.5 * k))
        blade(M, None, 'M_Body' if ang == 90 else 'M_Accent', spine, chord, th)
    # two bands round the neck
    for z in (-0.104, -0.128):
        ring(M, None, 'M_Accent', (0, Y, z), (0, 0, 1), 0.0215 if z < -0.11 else 0.0245, 0.003)
    # side vents: short glowing slits along the receiver flanks
    for sx in (-1, 1):
        for i in range(3):
            z0 = -0.002 - i * 0.022
            tube(M, None, 'M_Glow', [[sx * 0.0318, 0.040, z0], [sx * 0.0318, 0.040, z0 - 0.014]], 0.0028, 10)
    # --- energy cell on top (group 'mag'): a glowing capsule in a cradle; the reload pulls it back and slams it home
    cy, cz0, cz1 = 0.094, 0.056, -0.030
    cell = [(cz0 + 0.004, 0.0005), (cz0 + 0.002, 0.008), (cz0, 0.0125), (cz0 - 0.006, 0.0145)]
    cell += [(cz0 - 0.006 - (cz0 - cz1 - 0.012) * k, 0.0145 + 0.0015 * math.sin(k * math.pi)) for k in np.linspace(0, 1, 7)[1:-1]]
    cell += [(cz1 + 0.006, 0.0145), (cz1, 0.0125), (cz1 - 0.002, 0.008), (cz1 - 0.004, 0.0005)]
    cc = (cz0 + cz1) / 2
    turn(M, 'mag', 'M_Glow', [(z - cc, r) for z, r in cell], axis_y=0, n=32)
    for z in (cz0 - 0.004, cz1 + 0.004):       # metal end collars ride with the cell
        ring(M, 'mag', 'M_Steel', (0, 0, z - cc), (0, 0, 1), 0.0148, 0.0028, n=32)
    # cradle: three hoops and two spines tying the cell to the shell
    for z in (0.040, 0.010, -0.020):
        ring(M, None, 'M_Body', (0, cy, z), (0, 0, 1), 0.0172, 0.0026, n=36)
    for sx in (-1, 1):
        tube(M, None, 'M_Body', bez((sx * 0.012, cy - 0.012, 0.052), (sx * 0.016, cy - 0.010, 0.020), (sx * 0.016, cy - 0.010, -0.010), (sx * 0.010, cy - 0.016, -0.034), 10), 0.0032, 10)
    # rear sight: a small swept horn behind the cell
    blade(M, None, 'M_Accent', bez((0, 0.078, 0.064), (0, 0.090, 0.070), (0, 0.104, 0.072), (0, 0.112, 0.068), 6), [(0, 0, -0.012)] * 6, [0.0035, 0.0034, 0.003, 0.0026, 0.0022, 0.0018])
    return {'mag': (0, cy, cc)}


# ---------------------------------------------------------------- glTF writer
def srgb_to_lin(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]


def write(path, M, mats, groups, markers):
    js = {'asset': {'version': '2.0', 'generator': 'bdn-duels tools/pulsar_glb.py'}, 'scene': 0, 'scenes': [{'nodes': [0]}],
          'nodes': [{'name': 'pulsar', 'children': []}], 'meshes': [], 'materials': [], 'accessors': [], 'bufferViews': [], 'buffers': []}
    bin_ = bytearray(); mat_ix = {}
    for name, (col, metal, rough, emit) in mats.items():
        m = {'name': name, 'pbrMetallicRoughness': {'baseColorFactor': srgb_to_lin(col) + [1], 'metallicFactor': metal, 'roughnessFactor': rough}}
        if emit: m['emissiveFactor'] = srgb_to_lin(emit)
        mat_ix[name] = len(js['materials']); js['materials'].append(m)

    def view(arr, target):
        nonlocal bin_
        while len(bin_) % 4: bin_.append(0)
        off = len(bin_); b = arr.tobytes(); bin_ += b
        js['bufferViews'].append({'buffer': 0, 'byteOffset': off, 'byteLength': len(b), 'target': target})
        return len(js['bufferViews']) - 1

    def acc(arr, kind, ctype, target, mm=False):
        a = {'bufferView': view(arr, target), 'componentType': ctype, 'count': len(arr), 'type': kind}
        if mm: a['min'] = arr.min(0).tolist(); a['max'] = arr.max(0).tolist()
        js['accessors'].append(a); return len(js['accessors']) - 1

    group_node = {None: 0}
    for g, at in groups.items():
        js['nodes'].append({'name': g, 'translation': list(at), 'children': []})
        group_node[g] = len(js['nodes']) - 1; js['nodes'][0]['children'].append(group_node[g])
    for (g, mat), plist in M.parts.items():
        Vs, Ns, Is, base = [], [], [], 0
        for V, N, I in plist: Vs.append(V); Ns.append(N); Is.append(I + base); base += len(V)
        V = np.vstack(Vs).astype(np.float32); N = np.vstack(Ns).astype(np.float32); I = np.concatenate(Is).astype(np.uint32)
        prim = {'attributes': {'POSITION': acc(V, 'VEC3', 5126, 34962, True), 'NORMAL': acc(N, 'VEC3', 5126, 34962)},
                'indices': acc(I, 'SCALAR', 5125, 34963), 'material': mat_ix[mat]}
        js['meshes'].append({'name': f'{g or "body"}_{mat}', 'primitives': [prim]})
        js['nodes'].append({'name': f'{g or "body"}_{mat}', 'mesh': len(js['meshes']) - 1})
        js['nodes'][group_node[g]]['children'].append(len(js['nodes']) - 1)
    for name, at in markers.items():
        js['nodes'].append({'name': name, 'translation': list(at)}); js['nodes'][0]['children'].append(len(js['nodes']) - 1)
    for n in js['nodes']:
        if 'children' in n and not n['children']: del n['children']
    while len(bin_) % 4: bin_.append(0)
    js['buffers'].append({'byteLength': len(bin_)})
    j = json.dumps(js, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(j) + 8 + len(bin_)))
        f.write(struct.pack('<II', len(j), 0x4E4F534A)); f.write(j)
        f.write(struct.pack('<II', len(bin_), 0x004E4942)); f.write(bin_)


# colours per variant: body, accent, furniture, steel, glow. Original designs, not copies of another game's skins.
VARIANTS = {
    'pulsar':        dict(body='#2c3a4a', accent='#c8783a', furn='#1d2128', steel='#8a9099', glow='#3dffd0'),   # slate + copper, mint glow
    'pl_solar':      dict(body='#efe9dc', accent='#d6a23a', furn='#3a2f28', steel='#c9b27a', glow='#ffae2e'),   # ivory + gold, sun-orange glow
    'pl_abyss':      dict(body='#15121c', accent='#5b2a86', furn='#0d0c12', steel='#4b4458', glow='#c06bff'),   # black + violet, purple glow
    'pl_toxic':      dict(body='#3d4a2a', accent='#e3d84a', furn='#22261b', steel='#7a7f6a', glow='#8cff3a'),   # olive + hazard yellow, acid glow
}


def main():
    os.makedirs(OUT, exist_ok=True)
    only = sys.argv[1:]
    for vid, c in VARIANTS.items():
        if only and vid not in only: continue
        M = Model(); groups = build(M)
        mats = {'M_Body': (c['body'], 0.35, 0.32, None), 'M_Accent': (c['accent'], 0.8, 0.3, None), 'M_Furniture': (c['furn'], 0.0, 0.6, None),
                'M_Steel': (c['steel'], 1.0, 0.28, None), 'M_Glow': (c['glow'], 0.0, 0.3, c['glow'])}
        path = os.path.join(OUT, vid + '.glb')
        write(path, M, mats, groups, {'muzzle': (0, Y, MZ - 0.004), 'left_hand': (-0.028, -0.07, 0.004)})
        tris = sum(len(I) // 3 for pl in M.parts.values() for _, _, I in pl)
        print(f'{path}: {tris} triangles, {os.path.getsize(path) // 1024} KB')


if __name__ == '__main__':
    main()
