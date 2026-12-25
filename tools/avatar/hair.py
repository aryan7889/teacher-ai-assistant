"""Sculpted hair: broad swept volumes with clumps and grooves, a scalloped bun, loose locks."""
import numpy as np
from mathutils import Vector
from scipy.ndimage import gaussian_filter
from garments import catmull, merge, sweep
from sculpt import smoothstep

SHADE = []  # groove darkness per vertex, in the same order as the merged parts
CENTRE = np.array([0.0, -0.045, 1.683])
BUN = np.array([0.0, 0.012, 1.838])
PART = 0.044


def radius(bvh, d):
    """Distance from the head centre to the scalp along each direction."""
    flat = d.reshape(-1, 3)
    r = np.empty(len(flat))
    for i, q in enumerate(flat):
        hit = bvh.ray_cast(Vector(CENTRE + q * 0.6), Vector(-q))
        r[i] = np.linalg.norm(np.array(hit[0]) - CENTRE) if hit[0] else 0.13
    return r.reshape(d.shape[:-1])


def lobes(x, seed, softness=2.0):
    """Rounded ridges with sharp valleys, uneven in width. One ridge per unit of `x`."""
    k = np.random.default_rng(seed)
    x = x + 0.22 * np.sin(x * 2.1 + k.uniform(0, 6)) + 0.12 * np.sin(x * 5.3 + k.uniform(0, 6))
    return 1 - np.abs(2 * (x % 1) - 1) ** softness


def grid_faces(a, b, wrap=False):
    i, j = np.meshgrid(np.arange(a if wrap else a - 1), np.arange(b - 1), indexing="ij")
    i, j = i.ravel(), j.ravel()
    k = (i + 1) % a if wrap else i + 1
    return np.stack([i * b + j, k * b + j, k * b + j + 1, i * b + j + 1], 1)


def sheet(bvh, guides, ns, nt, lift, grooves, uv, blur=2.0, flip=False):
    """A solid-looking layer of hair following `guides` (front to back), hugging the scalp at `lift`."""
    along = np.array([catmull(g, nt) for g in guides])
    p = np.stack([catmull(along[:, j], ns) for j in range(nt)], 1)
    d = p - CENTRE
    d /= np.linalg.norm(d, axis=2, keepdims=True)
    s, t = np.meshgrid(np.linspace(0, 1, ns), np.linspace(0, 1, nt), indexing="ij")
    r = gaussian_filter(radius(bvh, d), blur, mode="nearest")
    r = r + lift(s, t)
    shade = np.ones_like(s)
    for count, depth, drift, seed in grooves:
        l = lobes(s * count + drift * np.sin(t * 3.0 + seed) + drift * t, seed)
        r += depth * (l - 0.6) * smoothstep(0.0, 0.10, t)
        shade *= 1 - min(0.62, depth * 170) * (1 - l) ** 1.6
    SHADE.append((shade * (0.55 + 0.45 * smoothstep(0, 0.10, t))).ravel())
    v = CENTRE + d * r[..., None]
    f = grid_faces(ns, nt)
    if flip:
        f = f[:, ::-1]
    return v.reshape(-1, 3), f, np.stack([s.ravel() * uv[0], t.ravel() * uv[1]], 1)


def strand(points, w, n=16, normal=(0, -1, 0), thick=0.6, sides=5):
    p = catmull(points, n)
    t = np.linspace(0, 1, n)
    return sweep(p, np.repeat([normal], n, 0), w * (0.35 + 0.65 * smoothstep(0, 0.2, t)) * (1 - 0.9 * smoothstep(0.55, 1, t)), w * thick, sides=sides, uv_scale=(0.06, 5))


def build(bvh, eye_z):
    rng = np.random.default_rng(5)
    SHADE.clear()
    z = eye_z
    parts = []

    # Hair combed back from the whole hairline up into the bun, in fine pleats.
    half = [(0.0, -0.150, z + 0.128), (0.060, -0.138, z + 0.120), (0.100, -0.105, z + 0.088), (0.122, -0.070, z + 0.040), (0.130, -0.030, z + 0.006),
            (0.122, 0.020, z - 0.036), (0.088, 0.078, z - 0.078), (0.040, 0.106, z - 0.096), (0.0, 0.112, z - 0.100)]
    ring = np.array(half + [(-x, y, h) for x, y, h in half[-2::-1]])
    guides = []
    for a in ring:
        ang = np.arctan2(a[1] - 0.012, a[0])
        b = BUN + [0.066 * np.cos(ang), 0.060 * np.sin(ang), -0.020]
        guides.append([a, a * 0.6 + b * 0.4 + (a - CENTRE) * 0.10, a * 0.25 + b * 0.75 + (a - CENTRE) * 0.08, b])
    parts.append(sheet(bvh, guides, 420, 34, lambda s, t: -0.003 + 0.0135 * smoothstep(0, 0.12, t) + 0.004 * t, ((52, 0.0034, 0.0, 3), (13, 0.0030, 0.0, 8)), (9, 1.4), flip=True))

    # The side-parted sweep: one deep curve over the brow to the viewer's left, a shorter one to the right.
    for side, full in ((-1, 1.0), (1, 0.8)):
        guides = []
        for s in np.linspace(0, 1, 6):
            root = np.array([PART, -0.165 + 0.110 * s, z + 0.094 + 0.062 * s])
            temple = np.array([side * (0.098 + 0.018 * s), -0.140 + 0.081 * s, z + (0.034 if side < 0 else 0.040) + 0.070 * s])
            ear = np.array([side * (0.136 - 0.004 * s), -0.062 + 0.064 * s, z + 0.000 + 0.066 * s])
            back = np.array([side * (0.112 - 0.018 * s), 0.040 + 0.02 * s, z + 0.012 + 0.080 * s])
            mid = (root * 0.55 + temple * 0.45) + np.array([side * 0.010, -0.014, (0.017 if side < 0 else 0.008) * (1 - 0.5 * s)])
            end = np.array([side * 0.052, 0.092, z + 0.070 + 0.05 * s])
            guides.append([root, mid, temple, ear, back, end])

        def lift(s, t, full=full):
            roll = np.sqrt(np.clip(1 - (1 - np.clip(s / 0.13, 0, 1)) ** 2, 0, 1)) * np.sqrt(np.clip(1 - (1 - np.clip((1 - s) / 0.10, 0, 1)) ** 2, 0, 1))
            body = 0.012 + 0.017 * full * np.sin(np.pi * np.clip(t * 1.05, 0, 1)) ** 0.8 * (1 - 0.45 * s)
            start = smoothstep(-0.05, 0.10, t)
            return -0.006 + (body * start + 0.007) * roll * (1 - 0.8 * smoothstep(0.86, 1, t))

        parts.append(sheet(bvh, guides, 170, 84, lift, ((4, 0.0050, 0.55, 2 if side < 0 else 6), (13, 0.0022, 0.7, 4), (37, 0.0008, 0.5, 9)), (3.2, 2.4), blur=(3, 3), flip=side < 0))
        # Loose strands riding on top break up the smooth silhouette.
        for _ in range(26):
            s = rng.uniform(0.02, 0.95)
            g = [np.array([np.interp(s, np.linspace(0, 1, 6), [q[k][c] for q in guides]) for c in range(3)]) + rng.normal(0, 0.0025, 3) for k in range(5)]
            p = catmull(g, 34)
            d = p - CENTRE
            d /= np.linalg.norm(d, axis=1)[:, None]
            t = np.linspace(0, 1, 34)
            r = radius(bvh, d) + lift(np.full(34, s), t * 0.86) + rng.uniform(0.0015, 0.0038)
            r = gaussian_filter(r, 2)
            parts.append(sweep(CENTRE + d * r[:, None], d, 0.0011 * np.sin(np.pi * np.clip(t, 0.03, 0.97)) ** 0.5, 0.0006, sides=5, uv_scale=(0.05, 5)))

    # Bun: fat twisted lobes, widest near the base, scalloped along the top, folding into the middle.
    na, nb = 300, 44
    a, t = np.meshgrid(np.arange(na) / na, np.linspace(0, 1, nb), indexing="ij")
    prof = catmull([(0.62, -0.046, 0), (0.98, -0.030, 0), (1.07, 0.000, 0), (0.98, 0.030, 0), (0.72, 0.053, 0), (0.40, 0.056, 0), (0.12, 0.034, 0)], nb)
    ang = 2 * np.pi * a + 0.55 * t
    warp = a * 9 + 0.20 * np.sin(2 * np.pi * a * 2 + 1)
    ridge = 1 - np.abs(2 * (warp % 1) - 1) ** 2.4
    size = np.random.default_rng(12).uniform(0.86, 1.14, 9)[np.floor(warp).astype(int) % 9]
    fine = lobes(warp * 4.0 + 0.8 * t, 21) - 0.5
    puff = np.sin(np.pi * np.clip(t * 1.02, 0, 1)) ** 0.6
    q = prof[None, :, 0] * (0.90 + 0.20 * ridge * size * puff + 0.018 * fine)
    h = prof[None, :, 1] * (0.90 + 0.05 * size) + 0.020 * (ridge * size - 0.55) * smoothstep(0.35, 0.75, t) * smoothstep(1.05, 0.8, t)
    v = BUN + np.stack([0.082 * q * np.cos(ang), 0.074 * q * np.sin(ang), h], -1)
    SHADE.append(((0.30 + 0.70 * ridge ** 0.7) * (0.75 + 0.25 * lobes(warp * 4.0 + 0.8 * t, 21)) * (0.6 + 0.4 * smoothstep(0, 0.2, t)) * (1 - 0.6 * smoothstep(0.75, 1, t))).ravel())
    parts.append((v.reshape(-1, 3), grid_faces(na, nb, True), np.stack([(warp * 0.5).ravel(), t.ravel() * 1.6], 1)))
    for k in range(3):  # hair wound round the base
        w = np.linspace(0, 2 * np.pi, 48, endpoint=False)
        r = 0.064 + 0.0055 * k
        p = BUN + np.stack([r * 1.04 * np.cos(w), r * 0.96 * np.sin(w), -0.034 - 0.005 * k + 0.003 * np.sin(3 * w + k)], 1)
        parts.append(sweep(p, p - BUN, 0.0085, 0.0070, sides=8, uv_scale=(0.3, 5), closed=True))

    # Fine flyaways that catch the light round the edges.
    for _ in range(90):
        th, e = rng.uniform(0, 2 * np.pi), rng.uniform(0.0, 1.35)
        d = np.array([np.cos(th) * np.cos(e), np.sin(th) * np.cos(e), np.sin(e)])
        s = BUN + d * [0.084, 0.076, 0.058]
        tan = np.cross(d, rng.normal(0, 1, 3))
        tan /= np.linalg.norm(tan)
        L = rng.uniform(0.018, 0.045)
        parts.append(strand([s, s + d * 0.007 + tan * L * 0.4, s + d * 0.008 + tan * L * 0.8, s + d * 0.001 + tan * L * 1.1], 0.00038, 9, d, 1, 3))
    for _ in range(80):
        side = rng.choice([1, -1])
        s = np.array([side * rng.uniform(0.02, 0.135), rng.uniform(-0.12, 0.02), 0])
        d = np.array([s[0], s[1] + 0.045, rng.uniform(0.02, 0.14)])
        d /= np.linalg.norm(d)
        o = CENTRE + d * (radius(bvh, d[None])[0] + 0.020)
        tan = np.array([side * 0.6, 0.7, -0.5]) + rng.normal(0, 0.35, 3)
        tan -= d * tan.dot(d)
        tan /= np.linalg.norm(tan)
        L = rng.uniform(0.02, 0.05)
        parts.append(strand([o, o + d * 0.006 + tan * L * 0.4, o + d * 0.007 + tan * L * 0.8, o - d * 0.002 + tan * L * 1.2], 0.00036, 9, d, 1, 3))

    # A loose S-shaped lock in front of each ear.
    for side in (1, -1):
        for off, w, L, ph in ((0.0, 0.0044, 0.165, 0.0), (0.0022, 0.0028, 0.150, 0.25), (-0.0020, 0.0014, 0.178, -0.25)):
            t = np.linspace(0, 1, 8)
            wave = -0.0115 * np.sin(6.0 * t + ph) * t ** 0.7
            x = side * (0.1235 + off + 0.0125 * np.sin(np.pi * 0.5 * np.clip(t * 1.6, 0, 1)) + wave)
            y = -0.090 - 0.016 * np.sin(2.6 * t) - off
            p = catmull(np.stack([x, y, z + 0.034 - L * t], 1), 34)
            tt = np.linspace(0, 1, 34)
            ww = w * (0.45 + 0.55 * smoothstep(0, 0.25, tt)) * (1 - 0.93 * smoothstep(0.5, 1, tt))
            parts.append(sweep(p, np.repeat([[side * 0.55, -0.83, 0]], 34, 0), ww, ww * 0.42, sides=10, uv_scale=(0.35, 5)))
    # Solid locks and strands have no grooves of their own.
    shade, big = [], iter(SHADE)
    for v, _, _ in parts:
        sheetlike = len(v) in (420 * 34, 170 * 84, na * nb)
        shade.append(next(big) if sheetlike else np.ones(len(v)))
    return (*merge(parts), np.concatenate(shade))
