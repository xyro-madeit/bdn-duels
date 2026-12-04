# Blocky "toy" weapon models for BDN Duels, matched to the user's reference pictures (Rivals-like low-poly look):
# chunky bevelled blocks, 8-sided cylinders, flat matte colours. Run headless:
#   /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P tools/blender/toy.py -- striker longshot [--no-render]
# Writes public/models/<id>.glb (replacing the older realistic builds from guns.py) and review renders in tools/blender/review/.
# Coordinates are game viewmodel space: grip at the origin, x right, y up, barrel toward -z. Melee and tools point up +y.
import sys, os, math, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import importlib, gunkit as K
importlib.reload(K)
from gunkit import box, prism, cyl, tube, rod, group, reparent, marker

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
PI = math.pi
BV = 0.006        # soft chunky bevel on blocks
O = 8             # octagonal cylinders

def mat(name, hexcol, metal=0.05, rough=0.62, emit=None):
    return K.material(name, hexcol, metal, rough, emit=emit)

def B(name, size, c, m, bevel=BV, rot=None): return box(name, size, c, m, bevel, 2, rot=rot)
def C(name, r, length, c, m, axis='z', r2=None, segs=O, rot=None, bevel=0.003): return cyl(name, r, length, c, m, axis=axis, segs=segs, r2=r2, bevel=bevel, rot=rot)
def P(name, pts, w, m, x=0.0, bevel=BV): return prism(name, pts, w, m, x=x, bevel=bevel, seg=2)

def ring_sight(name, y, z, m, r=0.026, t=0.008):
    tube(name, r, r - t, 0.012, (0, y, z), m, axis='z', segs=O)
    B(name + '_post', (0.014, 0.05, 0.014), (0, y - r - 0.022, z), m, 0.002)

def mag_group(parts, at):
    g = group('mag', at=at); reparent(parts, g); return g

# ------------------------------------------------------------------ primaries
def striker():
    """Assault rifle: orange body with black panels, long thick black barrel, ring sights, black mag/grip/stock."""
    org, blk = mat('M_Body', '#e39b45'), mat('M_Furniture', '#23262c')
    P('receiver', [(0.13, -0.03), (0.13, 0.07), (-0.05, 0.085), (-0.30, 0.085), (-0.30, -0.03)], 0.07, org)
    for i, (z0, z1) in enumerate([(-0.04, -0.12), (-0.15, -0.22), (-0.24, -0.29)]):
        B(f'panel{i}', (0.072, 0.03, z0 - z1), (0, 0.04, (z0 + z1) / 2), blk, 0.003)
    B('lower', (0.066, 0.05, 0.3), (0, -0.045, -0.09), blk)
    C('handguard', 0.034, 0.12, (0, 0.035, -0.36), blk)
    C('barrel', 0.022, 0.36, (0, 0.035, -0.6), blk)
    C('muzzle', 0.031, 0.06, (0, 0.035, -0.79), blk)
    ring_sight('front_sight', 0.12, -0.36, blk)
    ring_sight('rear_sight', 0.13, 0.06, blk, r=0.022)
    m1 = P('mag_body', [(-0.07, -0.05), (-0.13, -0.05), (-0.15, -0.21), (-0.09, -0.22)], 0.05, blk)
    mag_group([m1], (0, -0.05, -0.1))
    P('grip', [(0.03, -0.06), (0.09, -0.06), (0.11, -0.19), (0.05, -0.19)], 0.05, blk)
    P('stock', [(0.13, 0.065), (0.32, 0.045), (0.32, -0.1), (0.13, -0.04)], 0.06, org)
    B('butt', (0.064, 0.15, 0.03), (0, -0.02, 0.33), blk)
    marker('muzzle', (0, 0.035, -0.82)); marker('left_hand', (0, -0.02, -0.36))
    return {}

def longshot():
    """Sniper: green stock and body, long black barrel with a fat muzzle, big black scope with a pale lens."""
    grn, blk = mat('M_Body', '#5c8f2f'), mat('M_Furniture', '#22252b')
    lens = mat('M_Lens', '#cfe9ff', 0.1, 0.15, emit=('#9fd0ff', 0.4))
    P('body', [(0.1, -0.03), (0.1, 0.06), (-0.3, 0.06), (-0.34, 0.0), (-0.3, -0.04)], 0.07, grn)
    P('stock', [(0.1, 0.05), (0.36, 0.035), (0.37, -0.12), (0.3, -0.12), (0.18, -0.05), (0.1, -0.05)], 0.065, grn)
    B('butt', (0.068, 0.17, 0.03), (0, -0.04, 0.38), blk)
    P('grip', [(0.03, -0.04), (0.09, -0.04), (0.11, -0.16), (0.05, -0.16)], 0.05, blk)
    C('barrel', 0.02, 0.62, (0, 0.03, -0.62), blk)
    C('muzzle', 0.03, 0.09, (0, 0.03, -0.96), blk)
    C('scope', 0.028, 0.3, (0, 0.13, -0.12), blk)
    C('scope_eye', 0.036, 0.06, (0, 0.13, 0.04), blk)
    C('scope_obj', 0.042, 0.07, (0, 0.13, -0.29), blk, r2=0.034)
    C('lens_f', 0.034, 0.008, (0, 0.13, -0.328), lens)
    for z in (-0.05, -0.2):
        B(f'mount{z}', (0.03, 0.06, 0.03), (0, 0.085, z), blk, 0.003)
    # bolt handle: its own part, pivoting on the barrel axis so it can lift up and slide back
    reparent([B('bolt_bar', (0.06, 0.016, 0.016), (0.05, 0.06, 0.02), blk, 0.003),
              C('bolt_knob', 0.016, 0.02, (0.085, 0.06, 0.02), blk, axis='x')], group('bolt', at=(0, 0.06, 0.02)))
    mag_group([B('mag_body', (0.05, 0.08, 0.08), (0, -0.07, -0.12), blk)], (0, -0.04, -0.12))
    marker('muzzle', (0, 0.03, -1.0)); marker('left_hand', (0, -0.03, -0.42))
    return {}

def permafrost():
    """Cryo SMG: pale-blue receiver, navy parts, fat octagonal muzzle, carry loop, crystal in a framed vertical mag."""
    ice, navy = mat('M_Body', '#a9cdf0'), mat('M_Furniture', '#2e4a7c')
    crys = mat('M_Crystal', '#7fe3ff', 0.1, 0.15, emit=('#4fc8ff', 1.4))
    P('receiver', [(0.1, -0.03), (0.1, 0.07), (0.02, 0.09), (-0.24, 0.09), (-0.26, 0.05), (-0.26, -0.03)], 0.08, ice)
    B('side_navy', (0.084, 0.035, 0.12), (0, 0.035, -0.06), navy, 0.004)
    for i in range(2): B(f'vent{i}', (0.086, 0.012, 0.05), (0, 0.06 - i * 0.022, 0.06), navy, 0.002)
    C('muzzle', 0.05, 0.2, (0, 0.04, -0.37), navy)
    C('muzzle_tip', 0.042, 0.05, (0, 0.04, -0.49), navy)
    C('bore', 0.022, 0.02, (0, 0.04, -0.515), mat('M_Bore', '#0f1626'))
    tube('carry_loop', 0.045, 0.03, 0.03, (0, 0.13, 0.0), navy, axis='x', segs=O)
    B('loop_base', (0.05, 0.03, 0.08), (0, 0.095, 0.0), navy, 0.004)
    # framed magazine with the crystal showing
    fr = [B('mag_top', (0.07, 0.025, 0.07), (0, -0.06, -0.13), navy), B('mag_bot', (0.08, 0.03, 0.08), (0, -0.25, -0.13), navy),
          B('mag_rail_f', (0.02, 0.18, 0.02), (0, -0.155, -0.16), navy, 0.003), B('mag_rail_b', (0.02, 0.18, 0.02), (0, -0.155, -0.10), navy, 0.003),
          C('mag_crystal', 0.026, 0.17, (0, -0.155, -0.13), crys, axis='y', segs=6)]
    mag_group(fr, (0, -0.06, -0.13))
    P('grip', [(0.03, -0.03), (0.09, -0.03), (0.11, -0.17), (0.05, -0.17)], 0.06, navy)
    P('stock', [(0.1, 0.06), (0.26, 0.06), (0.27, -0.12), (0.22, -0.12), (0.18, -0.02), (0.1, -0.02)], 0.07, navy)
    B('fg', (0.05, 0.1, 0.05), (0, -0.08, -0.22), navy)
    marker('muzzle', (0, 0.04, -0.53)); marker('left_hand', (0, -0.09, -0.22))
    return {}

def gunblade():
    """Gunblade, rifle form: a big lavender cleaver blade along a black barrel, black receiver, stock and grip."""
    lav, blk = mat('M_Blade', '#c8c4ee', 0.15, 0.45), mat('M_Body', '#23262c')
    P('blade', [(-0.08, -0.03), (-0.08, 0.1), (-0.5, 0.12), (-0.78, 0.13), (-0.72, -0.02), (-0.2, -0.05)], 0.03, lav)
    C('barrel', 0.022, 0.5, (0, 0.06, -0.33), blk)
    C('muzzle', 0.028, 0.05, (0, 0.06, -0.6), blk)
    B('front_sight', (0.014, 0.04, 0.014), (0, 0.095, -0.54), blk, 0.003)
    P('receiver', [(0.1, -0.04), (0.1, 0.08), (-0.1, 0.08), (-0.1, -0.04)], 0.07, blk)
    B('rear_sight', (0.03, 0.03, 0.03), (0, 0.1, 0.05), blk, 0.004)
    P('grip', [(0.03, -0.04), (0.09, -0.04), (0.12, -0.18), (0.06, -0.18)], 0.055, blk)
    P('stock', [(0.1, 0.07), (0.28, 0.02), (0.3, -0.11), (0.22, -0.13), (0.1, -0.04)], 0.06, blk)
    mag_group([B('mag_body', (0.045, 0.07, 0.05), (0, -0.07, -0.05), blk)], (0, -0.04, -0.05))
    marker('muzzle', (0, 0.06, -0.63)); marker('left_hand', (0, -0.02, -0.3))
    return {}

def gunblade_blade():
    """Gunblade, sword form: the same parts stood up, the cleaver blade pointing up."""
    lav, blk = mat('M_Blade', '#c8c4ee', 0.15, 0.45), mat('M_Body', '#23262c')
    # side profile (z, y): the blade rises from the hilt, flat face sideways
    P('blade', [(0.04, 0.2), (-0.09, 0.2), (-0.11, 0.62), (-0.12, 0.98), (0.03, 0.9), (0.06, 0.4)], 0.032, lav)
    C('barrel', 0.022, 0.6, (0, 0.5, 0.075), blk, axis='y')
    B('hilt', (0.07, 0.14, 0.1), (0, 0.12, 0.0), blk)
    C('grip', 0.024, 0.18, (0, -0.02, 0.0), blk, axis='y')
    B('pommel', (0.06, 0.05, 0.08), (0, -0.13, 0.01), blk)
    marker('tip', (0, 0.97, -0.08))
    return {}

# ------------------------------------------------------------------ secondaries
def sidekick():
    """Handgun: chunky dark-navy slide with three vertical cuts, fat muzzle, blocky grip and sights."""
    nv, dk = mat('M_Body', '#26304a'), mat('M_Furniture', '#1a2033')
    B('slide', (0.06, 0.07, 0.26), (0, 0.045, -0.08), nv)
    for i in range(3): B(f'cut{i}', (0.062, 0.045, 0.01), (0, 0.045, 0.0 + i * 0.022), dk, 0.001)
    B('frame', (0.056, 0.04, 0.2), (0, -0.005, -0.1), dk)
    C('muzzle', 0.026, 0.03, (0, 0.045, -0.215), dk)
    C('bore', 0.012, 0.01, (0, 0.045, -0.232), mat('M_Bore', '#0b0e16'))
    B('sight_f', (0.012, 0.014, 0.012), (0, 0.087, -0.19), dk, 0.002)
    B('sight_r', (0.036, 0.016, 0.014), (0, 0.088, 0.035), dk, 0.002)
    C('pin', 0.008, 0.064, (0, 0.0, -0.02), mat('M_Pin', '#8f98b8', 0.3, 0.4), axis='x')
    P('grip', [(0.0, -0.02), (0.07, -0.02), (0.09, -0.16), (0.02, -0.16)], 0.056, nv)
    mag_group([B('mag_body', (0.05, 0.02, 0.06), (0, -0.17, 0.055), dk)], (0, -0.16, 0.055))
    marker('muzzle', (0, 0.045, -0.24)); marker('left_hand', (-0.028, -0.07, 0.0))
    return {}

def judge():
    """Revolver: pale lavender-grey frame, octagonal cylinder, barrel with underlug, black grip."""
    st, blk = mat('M_Body', '#aab0cc', 0.25, 0.45), mat('M_Furniture', '#1c1e24')
    B('frame', (0.05, 0.08, 0.14), (0, 0.03, -0.03), st)
    g = group('cyl', at=(0, 0.04, -0.04))
    reparent([C('cylinder', 0.045, 0.08, (0, 0.04, -0.04), st)], g)
    C('barrel', 0.022, 0.2, (0, 0.06, -0.19), st)
    B('lug', (0.034, 0.03, 0.17), (0, 0.03, -0.18), st)
    C('bore', 0.012, 0.01, (0, 0.06, -0.293), mat('M_Bore', '#14161c'))
    B('sight', (0.01, 0.02, 0.02), (0, 0.085, -0.27), st, 0.002)
    B('hammer', (0.014, 0.03, 0.03), (0, 0.08, 0.04), st, 0.002)
    P('grip', [(0.01, 0.0), (0.06, 0.0), (0.1, -0.16), (0.03, -0.17)], 0.05, blk)
    marker('muzzle', (0, 0.06, -0.3)); marker('left_hand', (-0.03, -0.075, 0.03))
    return {}

def hornet():
    """Machine pistol (Uzi look): yellow body with black grip, long black mag in the grip, short barrel and rail sights."""
    yl, blk = mat('M_Body', '#f0b02e'), mat('M_Furniture', '#22252b')
    P('body', [(0.06, -0.03), (0.06, 0.06), (-0.2, 0.06), (-0.22, 0.03), (-0.22, -0.03)], 0.06, yl)
    for i in range(3): B(f'slot{i}', (0.062, 0.008, 0.04), (0, 0.035 - i * 0.016, -0.1), blk, 0.001)
    B('rail', (0.03, 0.012, 0.2), (0, 0.068, -0.08), blk, 0.002)
    B('sight_r', (0.03, 0.03, 0.02), (0, 0.085, 0.03), blk, 0.003)
    B('sight_f', (0.014, 0.03, 0.014), (0, 0.085, -0.17), blk, 0.003)
    C('barrel', 0.016, 0.06, (0, 0.025, -0.25), blk)
    B('grip', (0.055, 0.14, 0.06), (0, -0.09, 0.0), blk)
    B('fg', (0.05, 0.08, 0.05), (0, -0.07, -0.15), blk)
    mag_group([B('mag_body', (0.04, 0.16, 0.045), (0, -0.23, 0.0), blk)], (0, -0.16, 0.0))
    marker('muzzle', (0, 0.025, -0.28)); marker('left_hand', (-0.03, -0.08, -0.02))
    return {}

def signal():
    """Flare gun: bright orange, wide barrel with a dark bore, blocky frame, black grip."""
    org, blk = mat('M_Body', '#ef5a24'), mat('M_Furniture', '#1d1f24')
    C('barrel', 0.046, 0.24, (0, 0.06, -0.12), org)
    C('bore', 0.03, 0.02, (0, 0.06, -0.235), mat('M_Bore', '#3a1405'))
    B('frame', (0.06, 0.06, 0.12), (0, 0.0, -0.02), org)
    C('pin', 0.009, 0.066, (0, 0.005, -0.05), blk, axis='x')
    B('hammer', (0.016, 0.03, 0.03), (0, 0.06, 0.06), org, 0.003)
    P('grip', [(0.0, -0.02), (0.07, -0.02), (0.1, -0.17), (0.03, -0.17)], 0.05, blk)
    marker('muzzle', (0, 0.06, -0.25)); marker('left_hand', (-0.03, -0.075, 0.02))
    return {}

def energy():
    """Energy Pistols (akimbo): angular black guns with white top plates and glowing cyan rings; the second one sits to the left."""
    blk, wht = mat('M_Body', '#1e2026'), mat('M_Furniture', '#e9edf3', 0.2, 0.4)
    glow = mat('M_Glow', '#5ff2ff', 0.0, 0.3, emit=('#2ee6ff', 3.0))
    for k, x in enumerate((0.0, -0.26)):
        parts = [
            P(f'body{k}', [(0.04, -0.01), (0.06, 0.05), (-0.18, 0.06), (-0.2, 0.02), (-0.16, -0.02)], 0.055, blk, x=x),
            P(f'plate{k}', [(0.03, 0.05), (-0.17, 0.065), (-0.17, 0.08), (0.0, 0.075)], 0.06, wht, x=x),
            B(f'stripe{k}', (0.062, 0.008, 0.12), (x, 0.03, -0.08), wht, 0.002),
            tube(f'ring{k}', 0.028, 0.017, 0.012, (x + 0.03, 0.005, -0.06), glow, axis='x', segs=12),
            B(f'muzzle{k}', (0.05, 0.04, 0.03), (x, 0.03, -0.2), blk, 0.004),
            P(f'grip{k}', [(0.0, -0.01), (0.06, -0.01), (0.08, -0.15), (0.02, -0.15)], 0.05, blk, x=x),
        ]
        if k == 1:  # the left pistol is its own animated part, pivoting in the left hand (inspect / equip move it alone)
            reparent(parts, group('left_gun', at=(-0.26, -0.055, 0.03)))
    marker('muzzle', (0, 0.03, -0.22))
    marker('left_hand', (-0.26, -0.055, 0.03))
    return {}

# ------------------------------------------------------------------ melee
def katana():
    """Katana: long pale-lavender curved blade, black diamond-wrapped handle, no guard."""
    bl, blk = mat('M_Blade', '#e2def4', 0.1, 0.35), mat('M_Furniture', '#1b1c22')
    sori = lambda t: 0.06 * t * t
    n = 12
    back = [(-sori(i / n) + 0.0, 0.16 + 0.88 * i / n) for i in range(n + 1)]
    edge = [(z - 0.06, y) for z, y in back]
    tip = (back[-1][0] - 0.07, back[-1][1] + 0.05)
    P('blade', back + [tip] + edge[::-1], 0.026, bl, bevel=0.004)
    C('collar', 0.03, 0.03, (0, 0.15, -0.03), blk, axis='y')
    C('handle', 0.026, 0.3, (0, 0.0, -0.025), blk, axis='y')
    for i in range(6):
        B(f'wrap{i}', (0.058, 0.02, 0.012), (0, -0.11 + i * 0.045, -0.025), mat('M_Wrap', '#3a3d48'), 0.002, rot=(0, PI / 4, 0))
    marker('tip', (0, 1.08, -0.15))
    return {}

def scythe():
    """Scythe: long wavy wooden snath with a knob, bluish curved blade on top pointing forward."""
    wood, bl = mat('M_Furniture', '#9a6233'), mat('M_Blade', '#5d78b8', 0.15, 0.45)
    pts = [(0, -0.15, 0.0), (0.0, 0.1, 0.02), (0, 0.35, -0.01), (0, 0.6, 0.025), (0, 0.85, 0.0), (0, 1.05, 0.03)]
    for i in range(len(pts) - 1): rod(f'snath{i}', pts[i], pts[i + 1], 0.022, wood, segs=O)
    for i in range(1, len(pts) - 1): C(f'joint{i}', 0.022, 0.03, pts[i], wood, axis='y')
    C('knob', 0.03, 0.05, (0, 1.08, 0.03), wood, axis='y')
    B('collar', (0.06, 0.08, 0.07), (0, 1.02, 0.02), mat('M_Collar', '#6d7fa8', 0.2, 0.5))
    # crescent blade in the side profile (z, y), hanging forward from the top
    outer = [(-0.02 - 0.62 * math.sin(t * PI / 2), 1.04 - 0.22 * (1 - math.cos(t * PI / 2)) - 0.12 * t) for t in [i / 10 for i in range(11)]]
    inner = [(-0.02 - 0.55 * math.sin(t * PI / 2), 0.94 - 0.2 * (1 - math.cos(t * PI / 2)) - 0.12 * t) for t in [i / 10 for i in range(11)]]
    P('blade', outer + inner[::-1][:-1], 0.02, bl, bevel=0.003)
    C('grip', 0.03, 0.07, (0, 0.4, 0.06), wood, axis='z')
    marker('tip', (0, outer[-1][1], outer[-1][0]))
    return {}

def trowel():
    """Trowel: dark blue-grey kite-shaped blade on a curved steel neck, tapered orange-brown handle with a blue ring."""
    bl, neck, wood = mat('M_Blade', '#3d4a6e', 0.25, 0.45), mat('M_Steel', '#5b6b9c', 0.35, 0.4), mat('M_Furniture', '#b5642e')
    C('handle', 0.03, 0.2, (0, -0.02, 0), wood, axis='y', r2=0.022)
    C('band', 0.025, 0.012, (0, 0.06, 0), mat('M_Band', '#5d7fd0', 0.3, 0.4), axis='y')
    C('ferrule', 0.02, 0.02, (0, 0.085, 0), neck, axis='y')
    rod('neck0', (0, 0.09, 0), (0, 0.15, -0.015), 0.011, neck, segs=O)
    rod('neck1', (0, 0.15, -0.015), (0, 0.17, -0.06), 0.011, neck, segs=O)
    P('blade', [(-0.035, 0.16), (-0.11, 0.19), (-0.13, 0.27), (-0.1, 0.39), (-0.025, 0.47), (0.025, 0.35), (0.02, 0.19)], 0.018, bl, bevel=0.003)
    marker('tip', (0, 0.47, -0.025))
    return {}

# ------------------------------------------------------------------ utilities
def flash():
    """Flashbang: dark-grey octagonal can with two white bands, top cap, octagonal pull ring and a spoon lever."""
    gr, wh, dk = mat('M_Body', '#5a5d66'), mat('M_Band', '#e8e9ee'), mat('M_Furniture', '#2e3036')
    C('can', 0.04, 0.13, (0, 0.06, 0), gr, axis='y')
    for y in (0.03, 0.09): C(f'band{y}', 0.041, 0.012, (0, y, 0), wh, axis='y')
    C('cap', 0.03, 0.03, (0, 0.14, 0), dk, axis='y')
    C('base', 0.042, 0.012, (0, -0.006, 0), dk, axis='y')
    tube('pull_ring', 0.028, 0.02, 0.008, (0.0, 0.18, -0.03), dk, axis='x', segs=O)
    P('spoon', [(0.03, 0.155), (0.05, 0.15), (0.06, 0.02), (0.05, 0.0), (0.045, 0.02), (0.035, 0.145)], 0.03, dk, bevel=0.002)
    return {}

def warhorn():
    """War Horn: curved brown animal horn with gold bands, flared octagonal bell, gold mouthpiece."""
    hornm, gold = mat('M_Body', '#8b4b2a'), mat('M_Gold', '#c9a24a', 0.5, 0.35)
    pts = [(0, 0.0, 0.1), (0, 0.0, 0.02), (0, 0.015, -0.06), (0, 0.045, -0.13), (0, 0.09, -0.19)]
    rs = [0.014, 0.022, 0.032, 0.044, 0.056]
    for i in range(len(pts) - 1): rod(f'horn{i}', pts[i], pts[i + 1], (rs[i] + rs[i + 1]) / 2, hornm, segs=O)
    for i in range(1, len(pts) - 1): C(f'band{i}', rs[i] + 0.006, 0.014, pts[i], gold, rot=(-0.3 * i, 0, 0))
    C('bell', 0.07, 0.07, (0, 0.11, -0.22), hornm, r2=0.05, rot=(-0.6, 0, 0))
    C('bell_rim', 0.074, 0.016, (0, 0.125, -0.245), gold, rot=(-0.6, 0, 0))
    C('bell_hole', 0.055, 0.01, (0, 0.13, -0.255), mat('M_Inner', '#3b1f10'), rot=(-0.6, 0, 0))
    C('mouth', 0.016, 0.05, (0, 0.0, 0.12), gold)
    return {}

def medkit():
    """Medkit: rounded white case with a red band and a white cross, dark-navy side band and rivets."""
    wh, red, nv = mat('M_Body', '#f1f1f3'), mat('M_Red', '#d8332b'), mat('M_Furniture', '#232a3d')
    k = 0.8  # sized to sit in one hand
    B('case', (0.2 * k, 0.16 * k, 0.09 * k), (0, 0.05, 0), wh, 0.016)
    B('band', (0.07 * k, 0.165 * k, 0.094 * k), (0.016, 0.05, 0), red, 0.01)
    B('cross_v', (0.018, 0.056, 0.006), (0.016, 0.058, -0.039), wh, 0.002)
    B('cross_h', (0.048, 0.018, 0.006), (0.016, 0.058, -0.039), wh, 0.002)
    B('side', (0.016, 0.165 * k, 0.095 * k), (-0.08, 0.05, 0), nv, 0.006)
    for x, y in ((-0.056, 0.1), (0.064, 0.1), (-0.056, 0.0), (0.064, 0.0)):
        C(f'rivet{x}{y}', 0.006, 0.005, (x, y, -0.037), mat('M_Rivet', '#55607a', 0.3, 0.4))
    return {}

BUILD = {'striker': striker, 'longshot': longshot, 'permafrost': permafrost, 'gunblade': gunblade, 'gunblade_blade': gunblade_blade,
         'sidekick': sidekick, 'judge': judge, 'hornet': hornet, 'signal': signal, 'energy': energy,
         'katana': katana, 'scythe': scythe, 'trowel': trowel, 'flash': flash, 'warhorn': warhorn, 'medkit': medkit}

if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    ids = [a for a in argv if not a.startswith('--')] or list(BUILD)
    report = {}
    for gid in ids:
        K.reset(); K.MATS.clear(); K.root('Gun_' + gid)
        info = BUILD[gid]()
        st = K.stats()
        size = K.export(os.path.join(ROOT_DIR, 'public', 'models', gid + '.glb'))
        shots = [] if '--no-render' in argv else K.render_review(os.path.join(ROOT_DIR, 'tools', 'blender', 'review', 'toy_' + gid + '.png'))
        report[gid] = {**st, 'glb_kb': round(size / 1024), **info}
    print('@@JSON@@' + json.dumps(report))
