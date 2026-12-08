#!/usr/bin/env python3
"""Fit an outside .glb (e.g. a model made in another chat) to the game's model conventions without re-exporting it.

  python3 tools/fit_glb.py in.glb public/models/<id>.glb \
      --rename "Far curved grip=handle_a" --rename "Near curved grip=handle_b" \
      --material "Satin steel | blue silver=M_Blade" --offset 0.0103,0.087,0.0135

--rename      node name -> name the game reads (handle_a / handle_b / tip / mag / ...; see src/weapons/glb.js)
--material    material name -> M_Blade / M_Body / M_Furniture / M_Accent, so wraps paint it
--offset      x,y,z metres: wraps the whole scene in one root node moved by this much
              (the game's origin is where the hand grips; y up, flat of a blade facing +-x)
--rotate      axis:degrees, repeatable, applied in the order given (e.g. --rotate x:34.7 --rotate y:180)
--anchor      node=x,y,z: after rotating, move the model so this node lands at x,y,z (instead of --offset),
              e.g. --anchor ring=0,-0.122,-0.016 puts a karambit's finger ring where the spins pivot;
              the left side can also be a point in the source model's coordinates: --anchor 0,-0.05,0.051=0,0,0
--empty       name=x,y,z: add a marker node (e.g. tip) at x,y,z in the fitted model's coordinates
--root-name   name of that root node (default: the output file's name)
Mesh data, textures and every other node are copied untouched.
"""
import argparse, json, math, os, struct


def read_glb(path):
    data = open(path, 'rb').read()
    magic, version, _ = struct.unpack_from('<III', data, 0)
    if magic != 0x46546C67: raise SystemExit(f'{path}: not a .glb')
    off, js, bin_ = 12, None, b''
    while off < len(data):
        ln, kind = struct.unpack_from('<II', data, off)
        chunk = data[off + 8: off + 8 + ln]
        if kind == 0x4E4F534A: js = json.loads(chunk.decode('utf-8'))
        elif kind == 0x004E4942: bin_ = chunk
        off += 8 + ln
    return js, bin_


def write_glb(path, js, bin_):
    j = json.dumps(js, separators=(',', ':')).encode('utf-8')
    j += b' ' * (-len(j) % 4)
    b = bin_ + b'\0' * (-len(bin_) % 4)
    total = 12 + 8 + len(j) + (8 + len(b) if b else 0)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, total))
        f.write(struct.pack('<II', len(j), 0x4E4F534A)); f.write(j)
        if b: f.write(struct.pack('<II', len(b), 0x004E4942)); f.write(b)


def qmul(a, b):
    ax, ay, az, aw = a; bx, by, bz, bw = b
    return [aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx,
            aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz]


def qrot(q, v):
    x, y, z, w = qmul(qmul(q, [v[0], v[1], v[2], 0.0]), [-q[0], -q[1], -q[2], q[3]])
    return [x, y, z]


def world_pos(js, idx):
    """position of node idx in scene space (nodes with TRS; matrices not supported)"""
    parent = {c: i for i, n in enumerate(js['nodes']) for c in n.get('children', [])}
    p, i = [0.0, 0.0, 0.0], idx
    while i is not None:
        n = js['nodes'][i]
        if 'matrix' in n: raise SystemExit(f'node {n.get("name")!r} uses a matrix; re-export with TRS')
        sc = n.get('scale', [1, 1, 1]); p = [p[k] * sc[k] for k in range(3)]
        p = qrot(n.get('rotation', [0, 0, 0, 1]), p)
        t = n.get('translation', [0, 0, 0]); p = [p[k] + t[k] for k in range(3)]
        i = parent.get(i)
    return p


def pairs(items):
    out = {}
    for s in items or []:
        k, _, v = s.rpartition('=')
        if not k: raise SystemExit(f'expected old=new, got {s!r}')
        out[k] = v
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('src'); ap.add_argument('dst')
    ap.add_argument('--rename', action='append'); ap.add_argument('--material', action='append')
    ap.add_argument('--offset'); ap.add_argument('--root-name')
    ap.add_argument('--rotate', action='append'); ap.add_argument('--anchor'); ap.add_argument('--empty', action='append')
    a = ap.parse_args()
    js, bin_ = read_glb(a.src)

    for old, new in pairs(a.rename).items():
        hits = [n for n in js.get('nodes', []) if n.get('name') == old]
        if not hits: raise SystemExit(f'no node named {old!r}; nodes: {[n.get("name") for n in js["nodes"]]}')
        for n in hits: n['name'] = new
    for old, new in pairs(a.material).items():
        hits = [m for m in js.get('materials', []) if m.get('name') == old]
        if not hits: raise SystemExit(f'no material named {old!r}; materials: {[m.get("name") for m in js["materials"]]}')
        for m in hits: m['name'] = new

    q = [0.0, 0.0, 0.0, 1.0]
    for r in a.rotate or []:
        ax, _, deg = r.partition(':'); h = math.radians(float(deg)) / 2
        e = {'x': [1, 0, 0], 'y': [0, 1, 0], 'z': [0, 0, 1]}[ax.lower()]
        q = qmul([e[0] * math.sin(h), e[1] * math.sin(h), e[2] * math.sin(h), math.cos(h)], q)  # later rotations apply after
    t = [float(x) for x in a.offset.split(',')] if a.offset else [0.0, 0.0, 0.0]
    if a.anchor:
        name, _, xyz = a.anchor.partition('=')
        try: src = [float(x) for x in name.split(',')]; assert len(src) == 3
        except (ValueError, AssertionError): src = None
        if src is None:
            idx = next((i for i, n in enumerate(js['nodes']) if n.get('name') == name), None)
            if idx is None: raise SystemExit(f'no node named {name!r} for --anchor')
            src = world_pos(js, idx)
        target, p = [float(x) for x in xyz.split(',')], qrot(q, src)
        t = [target[k] - p[k] for k in range(3)]
    if a.offset or a.rotate or a.anchor:
        sc = js['scenes'][js.get('scene', 0)]
        root = {'name': a.root_name or os.path.splitext(os.path.basename(a.dst))[0], 'translation': t, 'children': sc['nodes']}
        if a.rotate: root['rotation'] = q
        js['nodes'].append(root)
        sc['nodes'] = [len(js['nodes']) - 1]
        print('root translation', [round(x, 4) for x in t], 'rotation', [round(x, 4) for x in q])

    for e in a.empty or []:
        name, _, xyz = e.partition('=')
        js['nodes'].append({'name': name, 'translation': [float(x) for x in xyz.split(',')]})
        js['scenes'][js.get('scene', 0)]['nodes'].append(len(js['nodes']) - 1)

    write_glb(a.dst, js, bin_)
    print('wrote', a.dst, os.path.getsize(a.dst), 'bytes')


if __name__ == '__main__':
    main()
