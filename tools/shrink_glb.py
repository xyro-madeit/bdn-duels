#!/usr/bin/env python3
"""Make GLB models smaller without touching their shape.

  python3 tools/shrink_glb.py public/models/knife.glb [more.glb ...]

Vertex positions are left exactly as they are. Normals are stored as bytes instead of floats
(KHR_mesh_quantization) and UVs inside 0..1 as 16-bit numbers. src/weapons/glb.js turns them
back into floats as it loads, so the game code sees what it saw before. Needs no extra packages.
"""
import json
import struct
import sys

FLOAT, BYTE, USHORT = 5126, 5120, 5123
SIZE = {5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4}
COUNT = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


def pad(b, fill=b'\0'):
    return b + fill * (-len(b) % 4)


def shrink(path):
    data = open(path, 'rb').read()
    jlen = struct.unpack_from('<I', data, 12)[0]
    g = json.loads(data[20:20 + jlen])
    bin_at = 20 + jlen
    blob = data[bin_at + 8:bin_at + 8 + struct.unpack_from('<I', data, bin_at)[0]]
    views, accs = g.get('bufferViews', []), g.get('accessors', [])

    normals, uvs, other = set(), set(), set()
    for m in g.get('meshes', []):
        for p in m['primitives']:
            for name, i in p['attributes'].items():
                (normals if name == 'NORMAL' else uvs if name.startswith('TEXCOORD') else other).add(i)
            if 'indices' in p:
                other.add(p['indices'])
            for t in p.get('targets', []):
                other.update(t.values())

    def floats(i):
        a = accs[i]
        v = views[a['bufferView']]
        n = COUNT[a['type']]
        stride = v.get('byteStride') or 4 * n
        at = v.get('byteOffset', 0) + a.get('byteOffset', 0)
        return [struct.unpack_from('<%df' % n, blob, at + k * stride) for k in range(a['count'])]

    new = {}  # accessor index -> (bytes, stride)
    for i in normals - other - uvs:
        a = accs[i]
        if a['componentType'] != FLOAT or a['type'] != 'VEC3' or 'sparse' in a:
            continue
        out = bytearray()
        for x, y, z in floats(i):
            out += struct.pack('<bbbx', *(max(-127, min(127, round(c * 127))) for c in (x, y, z)))
        new[i] = (bytes(out), 4)
        a.update(componentType=BYTE, normalized=True)
    for i in uvs - other - normals:
        a = accs[i]
        if a['componentType'] != FLOAT or a['type'] != 'VEC2' or 'sparse' in a:
            continue
        vals = floats(i)
        if any(c < 0 or c > 1 for uv in vals for c in uv):
            continue  # tiling UVs need floats
        out = bytearray()
        for u, v in vals:
            out += struct.pack('<HH', round(u * 65535), round(v * 65535))
        new[i] = (bytes(out), 4)
        a.update(componentType=USHORT, normalized=True)
        a.pop('min', None), a.pop('max', None)
    if not new:
        return None

    # rebuild the binary chunk: only the views something still points at, plus one per shrunk accessor
    keep = {a['bufferView'] for i, a in enumerate(accs) if i not in new and 'bufferView' in a}
    keep |= {im['bufferView'] for im in g.get('images', []) if 'bufferView' in im}
    out, new_views, moved = bytearray(), [], {}
    for k in sorted(keep):
        v = dict(views[k])
        at = v.get('byteOffset', 0)
        out = bytearray(pad(bytes(out)))
        v['byteOffset'] = len(out)
        out += blob[at:at + v['byteLength']]
        moved[k] = len(new_views)
        new_views.append(v)
    for i, a in enumerate(accs):
        if i in new:
            continue
        if 'bufferView' in a:
            a['bufferView'] = moved[a['bufferView']]
    for im in g.get('images', []):
        if 'bufferView' in im:
            im['bufferView'] = moved[im['bufferView']]
    for i, (chunk, stride) in sorted(new.items()):
        out = bytearray(pad(bytes(out)))
        accs[i]['bufferView'] = len(new_views)
        accs[i].pop('byteOffset', None)
        new_views.append({'buffer': 0, 'byteOffset': len(out), 'byteLength': len(chunk), 'byteStride': stride, 'target': 34962})
        out += chunk
    out = pad(bytes(out))
    g['bufferViews'] = new_views
    g['buffers'] = [{'byteLength': len(out)}]
    for key in ('extensionsUsed', 'extensionsRequired'):
        if any(accs[i]['componentType'] == BYTE for i in new) and 'KHR_mesh_quantization' not in g.setdefault(key, []):
            g[key].append('KHR_mesh_quantization')
        if not g.get(key):
            g.pop(key, None)

    j = pad(json.dumps(g, separators=(',', ':')).encode(), b' ')
    result = (struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(j) + 8 + len(out))
              + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(out), 0x004E4942) + out)
    if len(result) >= len(data):
        return None
    open(path, 'wb').write(result)
    return len(data), len(result)


if __name__ == '__main__':
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    before = after = 0
    for f in sys.argv[1:]:
        r = shrink(f)
        if r:
            before += r[0]
            after += r[1]
    if before:
        print('%.1f MB -> %.1f MB (%d%% smaller)' % (before / 1e6, after / 1e6, round(100 - 100 * after / before)))
    else:
        print('nothing to shrink')
