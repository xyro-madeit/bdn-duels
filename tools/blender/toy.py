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

def red_dot(y, z, m, r=0.042, t=0.009, length=0.085, base=0.075):
    """Chunky red-dot sight: octagonal hood on a riser, see-through glass with a lit red dot at its centre.
    The game turns M_SightGlass into clear tinted glass and M_Dot into an unlit dot. Sight line = y."""
    tube('optic_hood', r, r - t, length, (0, y, z), m, axis='z', segs=O)
    bot, top = base, y - r + 0.004  # riser from the receiver top into the hood's wall (not its opening)
    B('optic_riser', (0.05, top - bot, 0.07), (0, (top + bot) / 2, z), m, 0.004)
    B('optic_knob', (0.016, 0.026, 0.03), (r + 0.006, y, z + 0.01), m, 0.003)
    C('optic_glass', r - t + 0.001, 0.003, (0, y, z - length * 0.3), mat('M_SightGlass', '#bfe6ff', 0.0, 0.05), segs=O, bevel=0)
    C('optic_dot', 0.0032, 0.002, (0, y, z - length * 0.3 + 0.002), mat('M_Dot', '#ff2a2a', 0.0, 0.5, emit=('#ff2020', 4.0)), segs=12, bevel=0)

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
    red_dot(0.15, -0.1, blk)
    B('front_post', (0.016, 0.03, 0.016), (0, 0.065, -0.4), blk, 0.003)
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

def sweep(name, pts, rs, m, segs=12, cap0=True, cap1=True):
    """A smooth tube swept along game-space points (x, y, z) with a radius per point (one continuous mesh, no seams)."""
    from mathutils import Vector as V3
    bm = K.bmesh.new(); rings = []
    for i, p in enumerate(pts):
        a, b = V3(pts[max(0, i - 1)]), V3(pts[min(len(pts) - 1, i + 1)])
        t = (b - a).normalized()
        side = V3((1, 0, 0)) if abs(t.x) < 0.9 else V3((0, 1, 0))
        u = t.cross(side).normalized(); v = t.cross(u).normalized()
        ring = []
        for k in range(segs):
            ang = 2 * PI * k / segs
            q = V3(p) + (u * math.cos(ang) + v * math.sin(ang)) * rs[i]
            ring.append(bm.verts.new(K.B(q.x, q.y, q.z)))
        rings.append(ring)
    for r0, r1 in zip(rings, rings[1:]):
        for k in range(segs): bm.faces.new((r0[k], r0[(k + 1) % segs], r1[(k + 1) % segs], r1[k]))
    if cap0: bm.faces.new(rings[0][::-1])
    if cap1: bm.faces.new(rings[-1])
    K.bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return K.finish(K._link(name, bm, m), 0, 2, wn=False)

def warhorn():
    """War Horn: one smooth curved ivory horn with a dark tip, bronze bands, a flared bell with a bronze rim,
    a bronze mouthpiece and a leather carry strap."""
    ivory, tipc = mat('M_Body', '#e9dcc0', 0.0, 0.55), mat('M_Tip', '#4a2e1a', 0.0, 0.6)
    bronze, leather = mat('M_Gold', '#b8873a', 0.6, 0.35), mat('M_Leather', '#6b3f22', 0.0, 0.8)
    p0, p1, p2 = (0.0, 0.0, 0.13), (0.0, -0.045, -0.07), (0.0, 0.14, -0.21)
    bez = lambda t: tuple((1 - t) ** 2 * p0[k] + 2 * (1 - t) * t * p1[k] + t * t * p2[k] for k in range(3))
    rad = lambda t: 0.012 + 0.036 * t ** 1.3 + (0.03 * ((t - 0.86) / 0.14) ** 2 if t > 0.86 else 0)  # flares at the bell
    ts = [i / 40 for i in range(41)]
    sweep('horn', [bez(t) for t in ts if t >= 0.1], [rad(t) for t in ts if t >= 0.1], ivory, segs=16)
    sweep('horn_tip', [bez(t) for t in ts if t <= 0.1], [rad(t) + 0.0006 for t in ts if t <= 0.1], tipc, segs=16)
    for t0 in (0.3, 0.55, 0.78):  # bronze bands hug the horn
        bt = [t0 + k * 0.006 for k in range(5)]
        sweep(f'band{t0}', [bez(t) for t in bt], [rad(t) + 0.005 for t in bt], bronze, segs=16)
    rt = [1.0 - k * 0.006 for k in range(4)][::-1]
    sweep('bell_rim', [bez(t) for t in rt], [rad(t) + 0.005 for t in rt], bronze, segs=16)
    e, e0 = K.Vector(bez(1.0)), K.Vector(bez(0.985))
    d = (e - e0).normalized()
    sweep('bell_hole', [tuple(e + d * 0.001), tuple(e + d * 0.003)], [rad(1.0) - 0.008] * 2, mat('M_Inner', '#2e1a0d'), segs=16)
    C('mouth', 0.017, 0.045, (0, 0.0, 0.15), bronze, segs=12)
    C('mouth_rim', 0.022, 0.01, (0, 0.0, 0.175), bronze, segs=12)
    # strap: a sagging leather loop between two band rings
    st = [i / 12 for i in range(13)]
    a, b = K.Vector(bez(0.3)), K.Vector(bez(0.78))
    sweep('strap', [tuple(a + (b - a) * t + K.Vector((0, -0.09 * math.sin(PI * t), 0))) for t in st], [0.005] * 13, leather, segs=6)
    return {}

def medkit():
    """Medkit: red hard case with rounded edges, dark lid seam and corner bumpers, a white cross on both faces,
    a black carry handle on top and two steel latches."""
    red, wh, dk = mat('M_Body', '#d23a32', 0.05, 0.5), mat('M_Cross', '#f4f4f6'), mat('M_Furniture', '#25282f')
    steel = mat('M_Steel', '#c4cad2', 0.6, 0.3)
    w, h, d, cy = 0.17, 0.13, 0.08, 0.05
    B('case', (w, h, d), (0, cy, 0), red, 0.018)
    B('seam', (w + 0.004, h + 0.004, 0.008), (0, cy, 0), dk, 0.003)
    for sx in (-1, 1):
        for sy in (-1, 1): B(f'bumper{sx}{sy}', (0.03, 0.03, d + 0.008), (sx * (w / 2 - 0.01), cy + sy * (h / 2 - 0.01), 0), dk, 0.008)
    for sz in (-1, 1):
        z = sz * (d / 2 + 0.003)
        B(f'cross_v{sz}', (0.026, 0.078, 0.008), (0, cy, z), wh, 0.003)
        B(f'cross_h{sz}', (0.078, 0.026, 0.008), (0, cy, z), wh, 0.003)
    for sx in (-1, 1):
        B(f'handle_post{sx}', (0.016, 0.03, 0.022), (sx * 0.045, cy + h / 2 + 0.012, 0), dk, 0.004)
        B(f'latch{sx}', (0.024, 0.032, 0.012), (sx * 0.05, cy + h / 2 - 0.022, -d / 2 - 0.004), steel, 0.003)
        B(f'latchb{sx}', (0.024, 0.032, 0.012), (sx * 0.05, cy + h / 2 - 0.022, d / 2 + 0.004), steel, 0.003)
    C('handle', 0.012, 0.11, (0, cy + h / 2 + 0.032, 0), dk, axis='x', segs=O)
    return {}

# ------------------------------------------------------------------ remodels (Dec 7): same chunky style as the Striker / Longshot / Gunblade
def triburst():
    """Burst rifle: red body with black lower, three black vent blocks, octagonal shroud, hex brake, red-dot sight, straight mag."""
    red, blk = mat('M_Body', '#c94b3d'), mat('M_Furniture', '#23262c')
    P('receiver', [(0.12, -0.03), (0.12, 0.075), (-0.02, 0.085), (-0.27, 0.085), (-0.29, 0.06), (-0.29, -0.03)], 0.072, red)
    for i in range(3): B(f'vent{i}', (0.075, 0.05, 0.024), (0, 0.035, -0.13 - i * 0.045), blk, 0.003)
    B('lower', (0.066, 0.05, 0.27), (0, -0.045, -0.08), blk)
    B('top_rail', (0.046, 0.016, 0.3), (0, 0.09, -0.09), blk, 0.003)
    C('shroud', 0.042, 0.17, (0, 0.03, -0.37), blk)
    C('barrel', 0.02, 0.16, (0, 0.03, -0.52), blk)
    C('brake', 0.032, 0.075, (0, 0.03, -0.63), red, segs=6)
    C('brake_bore', 0.016, 0.01, (0, 0.03, -0.668), mat('M_Bore', '#111317'), segs=6)
    red_dot(0.155, -0.09, blk, base=0.09)
    m1 = P('mag_body', [(-0.06, -0.05), (-0.125, -0.05), (-0.13, -0.21), (-0.065, -0.21)], 0.05, blk)
    m2 = B('mag_plate', (0.058, 0.02, 0.075), (0, -0.215, -0.098), red, 0.004)
    mag_group([m1, m2], (0, -0.05, -0.095))
    P('grip', [(0.03, -0.06), (0.09, -0.06), (0.115, -0.2), (0.05, -0.2)], 0.052, blk)
    P('stock', [(0.12, 0.07), (0.3, 0.055), (0.31, -0.11), (0.25, -0.12), (0.2, -0.035), (0.12, -0.035)], 0.062, red)
    B('butt', (0.066, 0.18, 0.03), (0, -0.025, 0.32), blk)
    marker('muzzle', (0, 0.03, -0.68)); marker('left_hand', (0, -0.02, -0.37))
    return {}

def wasp():
    """SMG: yellow body with black wasp stripes, black shroud, notch-and-post sights, long straight mag, foregrip, wire stock."""
    yel, blk = mat('M_Body', '#f0bd2c'), mat('M_Furniture', '#1f2126')
    P('receiver', [(0.08, -0.03), (0.08, 0.065), (-0.21, 0.065), (-0.23, 0.04), (-0.23, -0.03)], 0.07, yel)
    for i in range(3): B(f'stripe{i}', (0.073, 0.098, 0.022), (0, 0.017, -0.035 - i * 0.06), blk, 0.002)
    C('shroud', 0.034, 0.13, (0, 0.02, -0.29), blk)
    C('muzzle', 0.027, 0.045, (0, 0.02, -0.375), yel)
    C('bore', 0.012, 0.01, (0, 0.02, -0.4), mat('M_Bore', '#111317'))
    sy = 0.1  # sight line
    B('rear_base', (0.05, 0.02, 0.03), (0, 0.073, 0.05), blk, 0.003)
    for sx in (-1, 1): B(f'rear_ear{sx}', (0.014, 0.03, 0.03), (sx * 0.016, sy - 0.012, 0.05), blk, 0.002)
    B('front_base', (0.03, 0.02, 0.03), (0, 0.073, -0.19), blk, 0.003)
    B('front_post', (0.01, 0.024, 0.014), (0, sy - 0.012, -0.19), blk, 0.002)
    mag_group([B('mag_body', (0.04, 0.2, 0.052), (0, -0.125, -0.1), blk), B('mag_foot', (0.05, 0.02, 0.06), (0, -0.23, -0.1), yel, 0.004)], (0, -0.03, -0.1))
    P('grip', [(0.025, -0.03), (0.08, -0.03), (0.1, -0.16), (0.045, -0.16)], 0.05, blk)
    B('foregrip', (0.04, 0.12, 0.045), (0, -0.085, -0.25), blk)
    B('stock_top', (0.02, 0.02, 0.2), (0, 0.035, 0.17), blk, 0.003)
    B('stock_bot', (0.02, 0.02, 0.2), (0, -0.045, 0.17), blk, 0.003)
    B('butt', (0.06, 0.12, 0.026), (0, -0.005, 0.27), yel)
    marker('muzzle', (0, 0.02, -0.41)); marker('left_hand', (0, -0.11, -0.25))
    return {}

def breacher():
    """Pump shotgun: navy receiver, long black barrel over a tube, wooden pump with black ribs, wooden stock, bead sight."""
    nav, blk, wood = mat('M_Body', '#34436a'), mat('M_Furniture', '#22252b'), mat('M_Wood', '#a8652f')
    P('receiver', [(0.08, -0.035), (0.08, 0.065), (-0.2, 0.07), (-0.21, -0.035)], 0.07, nav)
    B('port', (0.072, 0.03, 0.07), (0, 0.03, -0.08), blk, 0.003)
    C('barrel', 0.026, 0.52, (0, 0.045, -0.46), blk)
    C('tube', 0.02, 0.42, (0, -0.008, -0.41), blk)
    C('muzzle', 0.031, 0.045, (0, 0.045, -0.715), nav)
    C('bore', 0.017, 0.01, (0, 0.045, -0.74), mat('M_Bore', '#111317'))
    B('rib', (0.014, 0.01, 0.48), (0, 0.075, -0.44), blk, 0.002)
    C('bead', 0.008, 0.014, (0, 0.085, -0.68), mat('M_Bead', '#f0e6c8', 0.2, 0.4), axis='y')
    pp = [C('pump_body', 0.036, 0.17, (0, -0.006, -0.42), wood)]
    for i in range(3): pp.append(C(f'pump_rib{i}', 0.0375, 0.016, (0, -0.006, -0.37 - i * 0.05), blk))
    reparent(pp, group('pump', at=(0, -0.006, -0.42)))
    P('grip', [(0.03, -0.05), (0.09, -0.05), (0.115, -0.19), (0.05, -0.19)], 0.052, wood)
    P('stock', [(0.08, 0.035), (0.33, -0.005), (0.34, -0.15), (0.26, -0.16), (0.14, -0.06), (0.08, -0.05)], 0.064, wood)
    B('butt', (0.068, 0.17, 0.03), (0, -0.075, 0.35), blk)
    marker('muzzle', (0, 0.045, -0.75)); marker('left_hand', (0, -0.03, -0.42))
    return {}

def twinfang():
    """Sawed-off double barrel: two black barrels with steel muzzles, steel receiver and hinge, wooden forend and pistol grip."""
    stl, wood, blk = mat('M_Body', '#9aa2ad', 0.3, 0.45), mat('M_Furniture', '#8a4b24'), mat('M_Dark', '#24272d')
    B('receiver', (0.084, 0.095, 0.15), (0, 0.022, -0.02), stl)
    for sx in (-1, 1):
        C(f'barrel{sx}', 0.025, 0.42, (sx * 0.025, 0.045, -0.3), blk)
        C(f'muzzle{sx}', 0.029, 0.04, (sx * 0.025, 0.045, -0.51), stl)
        C(f'bore{sx}', 0.016, 0.01, (sx * 0.025, 0.045, -0.533), mat('M_Bore', '#111317'))
        B(f'hammer{sx}', (0.014, 0.035, 0.025), (sx * 0.024, 0.08, 0.04), blk, 0.003, rot=(-0.4, 0, 0))
    B('rib', (0.018, 0.012, 0.42), (0, 0.073, -0.3), blk, 0.002)
    C('bead', 0.007, 0.012, (0, 0.084, -0.49), mat('M_Bead', '#e8c34a', 0.5, 0.3), axis='y')
    P('forend', [(-0.1, 0.022), (-0.31, 0.022), (-0.32, -0.005), (-0.1, -0.03)], 0.075, wood)
    B('hinge', (0.088, 0.035, 0.035), (0, -0.015, -0.1), stl)
    B('lever', (0.022, 0.014, 0.06), (0, 0.075, 0.03), stl, 0.003)
    B('tguard', (0.016, 0.012, 0.07), (0, -0.045, 0.0), blk, 0.003)
    P('grip', [(0.04, -0.01), (0.1, -0.01), (0.135, -0.16), (0.065, -0.17), (0.02, -0.04)], 0.058, wood)
    B('grip_cap', (0.062, 0.025, 0.07), (0, -0.17, 0.1), blk, 0.004, rot=(0.25, 0, 0))
    marker('muzzle', (0, 0.045, -0.55)); marker('left_hand', (0, -0.02, -0.25))
    return {}

def quill():
    """Crossbow: wooden stock and grip, grey body with a black rail, chunky black limbs with octagonal cams, string, red-fletched bolt, red dot."""
    wood, blk, body = mat('M_Furniture', '#9b5b2b'), mat('M_Dark', '#25282e'), mat('M_Body', '#4f5866')
    P('stock', [(0.06, 0.04), (0.3, 0.025), (0.31, -0.09), (0.24, -0.1), (0.12, -0.05), (0.06, -0.04)], 0.06, wood)
    P('grip', [(0.0, -0.03), (0.06, -0.03), (0.085, -0.16), (0.03, -0.16)], 0.05, wood)
    P('body', [(0.06, -0.03), (0.06, 0.045), (-0.41, 0.045), (-0.44, 0.02), (-0.44, -0.03)], 0.066, body)
    B('rail', (0.026, 0.01, 0.44), (0, 0.05, -0.18), blk, 0.002)
    B('riser', (0.1, 0.075, 0.075), (0, 0.02, -0.44), blk)
    B('stirrup', (0.1, 0.014, 0.07), (0, -0.03, -0.5), blk, 0.003)
    tip = []
    for sx in (-1, 1):
        B(f'limb{sx}', (0.3, 0.026, 0.05), (sx * 0.18, 0.03, -0.42), blk, rot=(0, -sx * 0.24, 0))
        B(f'limb_tip{sx}', (0.06, 0.022, 0.036), (sx * 0.34, 0.03, -0.375), blk, rot=(0, -sx * 0.74, 0))
        tx, tz = sx * 0.355, -0.36
        C(f'cam{sx}', 0.026, 0.03, (tx, 0.03, tz), body, axis='y')
        tip.append((tx, 0.05, tz))
    nock = (0, 0.056, -0.24)
    reparent([rod('string_l', tip[0], nock, 0.0035, blk), rod('string_r', tip[1], nock, 0.0035, blk)], group('string', at=(0, 0.056, -0.3)))
    steel, fl = mat('M_Steel', '#c9ced6', 0.5, 0.3), mat('M_Fletch', '#e0423a')
    bp = [C('bolt_shaft', 0.006, 0.42, (0, 0.062, -0.39), steel), C('bolt_head', 0.012, 0.04, (0, 0.062, -0.62), steel, r2=0.002),
          B('bolt_fletch_v', (0.004, 0.03, 0.06), (0, 0.072, -0.215), fl, 0.001), B('bolt_fletch_h', (0.03, 0.004, 0.06), (0, 0.062, -0.215), fl, 0.001)]
    reparent(bp, group('bolt', at=(0, 0.062, -0.36)))
    red_dot(0.13, -0.05, blk, r=0.034, t=0.008, length=0.07, base=0.05)
    marker('muzzle', (0, 0.062, -0.64)); marker('left_hand', (0, -0.03, -0.28))
    return {}

def buzzsaw():
    """Minigun: steel-blue motor block with a yellow hazard band, six black barrels in yellow clamps (spin), carry handle, olive ammo box."""
    body, blk, yel = mat('M_Body', '#5f7089'), mat('M_Furniture', '#24272d'), mat('M_Accent', '#f0b429')
    B('housing', (0.13, 0.13, 0.24), (0, 0, -0.03), body, 0.012)
    B('hazard', (0.134, 0.134, 0.045), (0, 0, 0.06), yel, 0.01)
    B('motor', (0.08, 0.08, 0.05), (0, 0, 0.11), blk, 0.01)
    sp = [C('hub', 0.055, 0.09, (0, 0, -0.19), blk)]
    for i in range(6):
        a = i * PI / 3
        sp.append(C(f'barrel{i}', 0.015, 0.5, (math.cos(a) * 0.042, math.sin(a) * 0.042, -0.45), blk))
    for k, zz in enumerate((-0.3, -0.52, -0.68)):
        sp.append(C(f'clamp{k}', 0.07, 0.03, (0, 0, zz), yel if k != 1 else body))
    reparent(sp, group('spin', at=(0, 0, -0.2)))
    for zz in (-0.16, -0.02): B(f'handle_post{zz}', (0.024, 0.08, 0.024), (0, 0.095, zz), blk, 0.003)
    C('handle', 0.018, 0.19, (0, 0.13, -0.09), blk)
    P('grip', [(0.06, -0.06), (0.1, -0.06), (0.12, -0.18), (0.07, -0.18)], 0.045, blk)
    B('grip_mount', (0.04, 0.04, 0.07), (0, -0.07, 0.07), body, 0.004)
    ammo = mat('M_Ammo', '#5b6a3e')
    mag_group([B('ammo_box', (0.11, 0.13, 0.15), (-0.14, -0.035, -0.02), ammo), B('ammo_lid', (0.116, 0.016, 0.156), (-0.14, 0.035, -0.02), blk, 0.003)], (-0.14, -0.035, -0.02))
    for i in range(4): B(f'chute{i}', (0.034, 0.03, 0.05), (-0.08 + i * 0.014, 0.0 + i * 0.008, -0.02), body, 0.003, rot=(0, 0, -0.3))
    marker('muzzle', (0, 0, -0.72)); marker('left_hand', (0, 0.13, -0.1))
    return {}

def glasscannon():
    """Glass revolver: everything is clear crystal (the game's warped-air glass) with a glowing core in a hex cylinder."""
    gl = mat('M_GlassWeapon', '#cfeeff', 0.0, 0.05)
    core = mat('M_Core', '#9ff0ff', 0.0, 0.2, emit=('#7fe8ff', 3.0))
    P('frame', [(0.065, 0.075), (0.065, 0.0), (0.03, -0.014), (0.005, -0.012), (0.005, 0.075)], 0.042, gl)
    B('frame_front', (0.042, 0.09, 0.03), (0, 0.032, -0.1), gl, 0.004)
    B('frame_top', (0.026, 0.014, 0.12), (0, 0.083, -0.045), gl, 0.003)
    B('frame_bot', (0.03, 0.016, 0.12), (0, -0.012, -0.045), gl, 0.003)
    reparent([C('cylinder', 0.046, 0.095, (0, 0.035, -0.04), gl, segs=6), B('core', (0.024, 0.024, 0.024), (0, 0.035, -0.04), core, 0.004, rot=(0.6, 0.6, 0))], group('cyl', at=(0, 0.035, -0.04)))
    C('barrel', 0.02, 0.22, (0, 0.052, -0.2), gl, segs=6)
    C('muzzle', 0.028, 0.045, (0, 0.052, -0.315), gl, segs=6)
    B('front_sight', (0.01, 0.022, 0.02), (0, 0.078, -0.29), gl, 0.003)
    for sx in (-1, 1): B(f'rear_sight{sx}', (0.01, 0.018, 0.016), (sx * 0.012, 0.082, 0.05), gl, 0.003)
    B('hammer', (0.016, 0.035, 0.022), (0, 0.085, 0.075), gl, 0.004, rot=(-0.4, 0, 0))
    B('tguard', (0.014, 0.012, 0.06), (0, -0.045, 0.0), gl, 0.003, rot=(0.15, 0, 0))
    P('grip', [(0.065, 0.004), (0.03, -0.014), (0.04, -0.07), (0.055, -0.135), (0.1, -0.135), (0.105, -0.1), (0.085, -0.03), (0.08, 0.004)], 0.048, gl)
    marker('muzzle', (0, 0.052, -0.34)); marker('left_hand', (-0.03, -0.075, 0.03))
    return {}

def axe():
    """Axe: octagonal wooden haft with a black wrapped grip and pommel, steel head (wraps paint it) with a bright edge and a back spike."""
    wood, blk = mat('M_Furniture', '#8b5a2f'), mat('M_Dark', '#24272d')
    steel, edge = mat('M_Blade', '#8c96a3', 0.35, 0.4), mat('M_Edge', '#e2e7ee', 0.5, 0.25)
    C('haft', 0.022, 0.62, (0, 0.17, 0), wood, axis='y')
    C('grip', 0.027, 0.17, (0, -0.06, 0), blk, axis='y')
    C('pommel', 0.033, 0.035, (0, -0.155, 0), blk, axis='y')
    C('cap', 0.026, 0.03, (0, 0.485, 0), blk, axis='y')
    P('head', [(0.04, 0.38), (0.04, 0.465), (-0.06, 0.475), (-0.15, 0.53), (-0.17, 0.51), (-0.17, 0.33), (-0.15, 0.31), (-0.06, 0.37)], 0.052, steel)
    P('edge', [(-0.15, 0.528), (-0.19, 0.51), (-0.19, 0.33), (-0.15, 0.312)], 0.03, edge, bevel=0.003)
    P('spike', [(0.04, 0.395), (0.12, 0.425), (0.04, 0.455)], 0.032, steel, bevel=0.003)
    marker('tip', (0, 0.48, -0.17))
    return {}

def frag():
    """Grenade: olive octagonal body with black grooves, tapered top and base, black fuse, spoon lever and a gold pull ring."""
    ol, dk, gold = mat('M_Body', '#5d6b3f'), mat('M_Furniture', '#2b2e34'), mat('M_Gold', '#d4a843', 0.5, 0.35)
    C('body', 0.046, 0.085, (0, 0.045, 0), ol, axis='y')
    C('body_top', 0.046, 0.024, (0, 0.1, 0), ol, axis='y', r2=0.028)
    C('body_bot', 0.034, 0.016, (0, -0.005, 0), ol, axis='y', r2=0.046)
    for y in (0.025, 0.065): C(f'groove{y}', 0.048, 0.008, (0, y, 0), dk, axis='y')
    C('fuse', 0.021, 0.032, (0, 0.126, 0), dk, axis='y')
    P('spoon', [(0.022, 0.14), (0.045, 0.135), (0.054, 0.03), (0.046, 0.012), (0.04, 0.03), (0.032, 0.13)], 0.024, dk, bevel=0.002)
    tube('pin_ring', 0.017, 0.011, 0.007, (0.0, 0.142, -0.028), gold, axis='x', segs=O)
    return {}

def molotov():
    """Molotov: green glass bottle half full of orange fuel, cloth rag tied at the neck, a small flame on top."""
    gl = K.material('M_Bottle', '#78a64e', 0.05, 0.1, alpha=0.45)
    liq, rag = mat('M_Liquid', '#e08a2c', 0.0, 0.3), mat('M_Rag', '#d8c6a0', 0.0, 0.95)
    flame = mat('M_Flame', '#ffb13a', 0.0, 0.5, emit=('#ff7a1a', 4.0))
    C('bottle', 0.042, 0.12, (0, 0.06, 0), gl, axis='y')
    C('fuel', 0.035, 0.07, (0, 0.038, 0), liq, axis='y')
    C('shoulder', 0.042, 0.035, (0, 0.137, 0), gl, axis='y', r2=0.018)
    C('neck', 0.017, 0.06, (0, 0.18, 0), gl, axis='y')
    C('rag_wrap', 0.022, 0.032, (0, 0.195, 0), rag, axis='y')
    B('rag_tail', (0.03, 0.08, 0.012), (0.022, 0.165, -0.018), rag, 0.003, rot=(0.25, 0, -0.35))
    B('rag_top', (0.03, 0.04, 0.03), (0, 0.225, 0), rag, 0.004, rot=(0.3, 0.4, 0))
    C('flame', 0.024, 0.06, (0, 0.27, 0), flame, axis='y', r2=0.003)
    C('flame_in', 0.013, 0.04, (0, 0.262, 0), mat('M_FlameCore', '#fff1c4', 0.0, 0.5, emit=('#ffe9a8', 6.0)), axis='y', r2=0.002)
    return {}

BUILD = {'striker': striker, 'longshot': longshot, 'permafrost': permafrost, 'gunblade': gunblade, 'gunblade_blade': gunblade_blade,
         'sidekick': sidekick, 'judge': judge, 'hornet': hornet, 'signal': signal, 'energy': energy,
         'katana': katana, 'scythe': scythe, 'trowel': trowel, 'flash': flash, 'warhorn': warhorn, 'medkit': medkit,
         'triburst': triburst, 'wasp': wasp, 'breacher': breacher, 'twinfang': twinfang, 'quill': quill, 'buzzsaw': buzzsaw,
         'glasscannon': glasscannon, 'axe': axe, 'frag': frag, 'molotov': molotov}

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
