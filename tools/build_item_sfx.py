# Sounds for the Dec 3 items (War Horn, Medkit heal, Energy Pistols, Trowel bricks).
# Bank layers come from earshot renders in tools/sfx_src (heal_shimmer, brick_thud, brick_knock);
# the horn and the energy shot are synthesized here. Run: /usr/local/bin/python3 tools/build_item_sfx.py
import os, subprocess
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC, OUT, WAV = (os.path.join(ROOT, *p) for p in (('tools', 'sfx_src'), ('public', 'sfx'), ('tools', 'sfx_mix')))
SR = 48000
rng = np.random.default_rng(11)

def load(name):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', os.path.join(SRC, name + '.wav'), '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout
    x = np.frombuffer(raw, dtype=np.float32).astype(np.float64)
    return x / max(1e-9, np.abs(x).max())

def band(x, lo, hi):
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR)
    return np.fft.irfft(X * (1 / (1 + (lo / np.maximum(f, 1)) ** 4) / (1 + (f / hi) ** 4)), len(x))

def env(n, a, r, sustain_end=None):
    t = np.arange(n) / SR; e = np.minimum(1, t / max(a, 1e-4))
    rel = n / SR - r if sustain_end is None else sustain_end
    return e * np.clip(1 - (t - rel) / r, 0, 1) ** 1.5

def fade(x, f=0.08):
    k = int(f * SR); x = x.copy(); x[-k:] *= np.linspace(1, 0, k) ** 2; return x

def norm(x, db=-1.0):
    return x / max(1e-9, np.abs(x).max()) * 10 ** (db / 20)

def place(total, *layers):  # (array, start_s, gain_db)
    y = np.zeros(int(total * SR))
    for a, t0, g in layers:
        i = int(t0 * SR); n = min(len(a), len(y) - i); y[i:i + n] += a[:n] * 10 ** (g / 20)
    return y

def brass(f0, dur, bright=1.0, vib=5.0):
    """A lip-reed brass note: harmonic series shaped by a bell resonance (~1.1 kHz hump), brightness that
    grows with loudness, a scoop up into the pitch at the start, gentle vibrato and a little breath."""
    n = int(dur * SR); t = np.arange(n) / SR
    e = env(n, 0.14, 0.4)
    scoop = 2 ** (-1.5 / 12 * np.exp(-t / 0.05))                       # starts ~1.5 st flat, settles
    f = f0 * scoop * (1 + 0.006 * np.sin(2 * np.pi * vib * t) * np.clip((t - 0.3) / 0.4, 0, 1))
    ph = 2 * np.pi * np.cumsum(f) / SR
    y = np.zeros(n)
    for k in range(1, 30):
        fk = k * f0
        if fk > 9000: break
        bell = np.exp(-((np.log2(fk / 1100)) ** 2) / 1.1)             # brass formant
        roll = np.exp(-(k - 1) / (1.5 + 7 * bright * e ** 1.5))        # louder = brassier
        y += (0.35 + bell) * roll * np.sin(k * ph) / np.sqrt(k)
    y *= e
    breath = band(rng.standard_normal(n), 900, 4000) * e * 0.02
    return y + breath

def horn():
    # a two-note war-horn call (rising a fourth) with an octave-down layer for weight and a hall tail
    a = brass(196, 0.7); b = brass(261.6, 1.4, 1.2)
    lo = brass(98, 2.0, 0.7) * 0.3
    y = place(2.6, (a, 0, 0), (b, 0.6, 0), (lo, 0.05, -6))
    m = int(0.9 * SR)
    ir = band(rng.standard_normal(m), 200, 5000) * np.exp(-np.arange(m) / SR / 0.25)
    wet = np.convolve(y, ir)[:len(y)]
    return fade(norm(y + norm(wet, -12)), 0.3)

def energy():
    # short sci-fi zap: a fast downward sine/square sweep with a bright click on top
    n = int(0.11 * SR); t = np.arange(n) / SR
    f = 2600 * np.exp(-t / 0.035) + 520
    ph = 2 * np.pi * np.cumsum(f) / SR
    y = (np.sin(ph) + 0.25 * np.sin(2 * ph)) * np.exp(-t / 0.04)
    click = band(rng.standard_normal(n), 3000, 12000) * np.exp(-t / 0.004) * 0.6
    y = y + click; y[:24] *= np.linspace(0, 1, 24)
    return fade(norm(y), 0.03)

def heal():
    x = load('heal_shimmer')
    return fade(norm(band(x, 300, 14000)), 0.3)

def brick_build():
    # a block set down: low thud + a hard knock, twice (the wall goes up in rows)
    th, kn = load('brick_thud'), load('brick_knock')
    return fade(norm(place(0.45, (th, 0, 0), (kn * 0.8, 0.0, -2), (kn, 0.09, -5), (th, 0.09, -7))), 0.05)

def brick_break():
    # crumbling block: knock + gritty debris noise bursts
    kn = load('brick_knock'); n = int(0.4 * SR); t = np.arange(n) / SR
    grit = np.zeros(n)
    for i in range(14):
        t0 = 0.01 + rng.random() * 0.25; k = int(t0 * SR); m = int(0.03 * SR)
        seg = band(rng.standard_normal(m), 900, 7000) * np.exp(-np.arange(m) / SR / 0.008) * (0.4 + rng.random() * 0.6) * np.exp(-t0 / 0.15)
        grit[k:k + m] += seg[:max(0, min(m, n - k))]
    y = place(0.4, (kn, 0, 0), (load('brick_thud'), 0, -6)) + norm(grit) * 0.7
    return fade(norm(y), 0.06)

SOUNDS = {'horn': horn, 'heal': heal, 'gun_energy': energy, 'brick_build': brick_build, 'brick_break': brick_break}

if __name__ == '__main__':
    os.makedirs(WAV, exist_ok=True)
    for name, fn in SOUNDS.items():
        y = fn().astype(np.float32)
        wav = os.path.join(WAV, name + '.wav')
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', wav], input=y.tobytes(), check=True)
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav, '-ac', '1', '-b:a', '96k', os.path.join(OUT, name + '.mp3')], check=True)
        print(name, f'{len(y) / SR:.2f}s')
