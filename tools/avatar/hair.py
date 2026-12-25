"""The swept side part, combed-back crown, pleated bun and loose wisps."""
import numpy as np
from mathutils import Vector
from garments import catmull, merge, sweep
from sculpt import smoothstep

CENTRE = np.array([0.0, -0.045, 1.683])
BUN = np.array([0.0, 0.020, 1.845])
PART = 0.050


def on_scalp(bvh, p, lift):
    """Projects points radially onto the head and raises them by `lift`."""
    out = np.empty_like(p)
    nor = np.empty_like(p)
    for i, q in enumerate(p):
        d = q - CENTRE
        d /= np.linalg.norm(d) + 1e-9
        hit = bvh.ray_cast(Vector(CENTRE + d * 0.6), Vector(-d))
        r = np.linalg.norm(np.array(hit[0]) - CENTRE) if hit[0] else 0.13
        out[i] = CENTRE + d * (r + (lift[i] if np.ndim(lift) else lift))
        nor[i] = d
    return out, nor


def lock(bvh, pts, width, lift, rng, n=22, thick=0.34, ends=(0.55, 0.5)):
    p = catmull(pts, n)
    t = np.linspace(0, 1, n)
    l = lift[0] + (lift[1] - lift[0]) * np.sin(np.pi * np.clip(t, 0, 1)) ** 0.8 + rng.normal(0, 0.0008)
    p, nor = on_scalp(bvh, p, l)
    w = width * (ends[0] + (1 - ends[0]) * smoothstep(0, 0.22, t)) * (1 - (1 - ends[1]) * smoothstep(0.6, 1, t))
    return sweep(p, nor, w, w * thick, sides=8, twist=np.full(n, rng.normal(0, 0.10)), uv_scale=(0.5, 5))


def build(bvh, eye_z):
    rng = np.random.default_rng(5)
    parts = []
    z0 = eye_z
    bun_base = lambda a: BUN + np.array([0.050 * np.cos(a), 0.048 * np.sin(a), -0.030])

    # Combed-back layer: from all round the hairline up to the bun.
    ring = catmull(
        [(0.0, -0.16, z0 + 0.134), (0.060, -0.140, z0 + 0.126), (0.100, -0.105, z0 + 0.090), (0.118, -0.075, z0 + 0.030),
         (0.126, -0.045, z0 + 0.012), (0.122, 0.010, z0 - 0.028), (0.090, 0.075, z0 - 0.075), (0.040, 0.105, z0 - 0.095), (0, 0.11, z0 - 0.098)], 64)
    for side in (1, -1):
        for layer, (width, lift) in enumerate(((0.0150, 0.003), (0.0125, 0.0055), (0.0075, 0.0080))):
            for i in range(0, 64, 1 + (layer == 2)):
                a = ring[i] * [side, 1, 1] + rng.normal(0, 0.002, 3)
                ang = np.arctan2(a[1] - 0.0, a[0])
                b = bun_base(ang)
                m = (a + b) / 2 + (a - CENTRE) * 0.18
                parts.append(lock(bvh, [a, a * 0.7 + m * 0.3, m, b], width * rng.uniform(0.85, 1.15), (lift - 0.003, lift + 0.004), rng))

    # The side-parted sweep that frames the forehead, brushed over the first layer.
    for side, count, reach in ((-1, 30, 1.0), (1, 20, 0.8)):
        for k in range(count):
            s = k / (count - 1)
            root = np.array([PART + side * 0.002, -0.165 + 0.085 * s, z0 + 0.112 + 0.034 * s])
            temple = np.array([side * (0.104 + 0.014 * s), -0.128 + 0.055 * s, z0 + 0.044 + 0.058 * s])
            ear = np.array([side * (0.132 + 0.002 * s), -0.055 + 0.050 * s, z0 + 0.006 + 0.052 * s])
            back = np.array([side * (0.105 - 0.02 * s), 0.055 + 0.02 * s, z0 + 0.030 + 0.075 * s])
            mid = (root + temple) / 2 + np.array([side * 0.012, -0.012, (0.016 if side < 0 else 0.006) * (1 - 0.4 * s)])
            end = np.array([side * 0.040, 0.085, z0 + 0.105 + 0.03 * s])
            parts.append(lock(bvh, [root, mid, temple, ear, back, end], 0.0128 * rng.uniform(0.85, 1.2),
                              (0.0125 + 0.002 * (1 - s), 0.0215 - 0.003 * s), rng, n=30, ends=(0.45, 0.6)))
        for k in range(16):  # fine surface strands
            s = rng.uniform(0, 1)
            root = np.array([PART + side * 0.002, -0.166 + 0.08 * s, z0 + 0.114 + 0.034 * s])
            temple = np.array([side * (0.105 + 0.014 * s), -0.126 + 0.055 * s, z0 + 0.045 + 0.058 * s])
            ear = np.array([side * 0.134, -0.052 + 0.05 * s, z0 + 0.006 + 0.052 * s])
            mid = (root + temple) / 2 + np.array([side * 0.012, -0.012, 0.018])
            back = np.array([side * 0.10, 0.06, z0 + 0.05 + 0.06 * s])
            parts.append(lock(bvh, [root, mid, temple, ear, back], 0.0030, (0.0165, 0.0255), rng, n=28, ends=(0.3, 0.2)))

    # Bun: fat pleats rising from the base and folding into the middle.
    pleats = 12
    for layer, (rad, height, w, count) in enumerate(((1.0, 1.0, 0.0265, pleats), (0.68, 1.22, 0.0215, 8))):
        for k in range(count):
            a = 2 * np.pi * (k + 0.5 * layer) / count + rng.normal(0, 0.09)
            r = rad * rng.uniform(0.90, 1.10)
            h = height * rng.uniform(0.84, 1.12)
            swirl = 0.34
            arc = [(0.72, -0.040, 0.0), (1.02, -0.012, 0.25), (1.00, 0.022, 0.55), (0.70, 0.047, 0.85), (0.28, 0.046, 1.1), (0.10, 0.022, 1.3)]
            pts = [BUN + np.array([0.073 * r * q * np.cos(a + swirl * t), 0.067 * r * q * np.sin(a + swirl * t), z * h]) for q, z, t in arc]
            p = catmull(pts, 22)
            nor = p - (BUN + [0, 0, -0.004])
            t = np.linspace(0, 1, 22)
            ww = w * (0.72 + 0.28 * np.sin(np.pi * np.clip(t * 1.05, 0, 1)))
            parts.append(sweep(p, nor, ww, ww * 0.72, sides=10, uv_scale=(1, 5)))
    for k in range(5):  # locks wound round the base
        t = np.linspace(0, 2 * np.pi, 40, endpoint=False)
        r = 0.058 + 0.004 * k
        p = BUN + np.stack([r * 1.05 * np.cos(t), r * np.sin(t), -0.034 - 0.004 * k + 0.004 * np.sin(2 * t + k)], 1)
        parts.append(sweep(p, p - BUN, 0.0085, 0.0065, sides=8, uv_scale=(1, 6), closed=True))

    # Flyaways around the bun and hairline.
    for _ in range(46):
        a = rng.uniform(0, 2 * np.pi)
        e = rng.uniform(0.1, 1.3)
        d = np.array([np.cos(a) * np.cos(e), np.sin(a) * np.cos(e), np.sin(e)])
        s = BUN + d * [0.074, 0.068, 0.052]
        tan = np.cross(d, rng.normal(0, 1, 3))
        tan /= np.linalg.norm(tan)
        L = rng.uniform(0.02, 0.045)
        p = catmull([s, s + d * 0.010 + tan * L * 0.4, s + d * 0.012 + tan * L * 0.8, s + d * 0.002 + tan * L * 1.1], 10)
        parts.append(sweep(p, np.repeat(d[None], 10, 0), 0.0006, 0.0006, sides=4))

    # Loose wisps in front of the ears.
    for side in (1, -1):
        for dx, w, L in ((0, 0.0036, 0.150), (0.004, 0.0022, 0.118), (-0.003, 0.0014, 0.170)):
            x = side * (0.1350 + dx)
            top = np.array([side * 0.129, -0.072, z0 + 0.020])
            t = np.linspace(0, 1, 7)
            pts = [top + np.array([(x - top[0]) + side * (0.011 * np.sin(5.6 * q) - 0.010 * q), -0.016 - 0.012 * np.sin(4 * q + dx * 200), -L * q]) * [min(1, q * 4), 1, 1] for q in t]
            p = catmull(pts, 26)
            tt = np.linspace(0, 1, 26)
            parts.append(sweep(p, np.repeat([[side * 0.8, -0.6, 0]], 26, 0), w * (0.5 + 0.5 * smoothstep(0, 0.2, tt)) * (1 - 0.92 * smoothstep(0.45, 1, tt)), w * 0.45, sides=6, uv_scale=(0.5, 5)))
    return merge(parts)
