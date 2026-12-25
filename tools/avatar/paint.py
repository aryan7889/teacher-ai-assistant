"""Procedural textures. Skin is painted by 3D position, so no hand-made UV work is needed."""
import numpy as np
from sculpt import gauss, smoothstep


def srgb(*rgb):
    return np.array(rgb, float) / 255


def noise(p, scale, seed=0):
    """Cheap smooth 3D value noise in 0..1."""
    q = p * scale + seed * 17.13
    i = np.floor(q).astype(np.int64)
    f = q - i
    f = f * f * (3 - 2 * f)
    out = 0
    for c in range(8):
        o = np.array([c & 1, c >> 1 & 1, c >> 2 & 1])
        k = i + o
        h = (k[:, 0] * 73856093 ^ k[:, 1] * 19349663 ^ k[:, 2] * 83492791 ^ seed * 2654435) & 0xFFFFFF
        h = (h * 1103515245 + 12345 & 0x7FFFFFFF) / 0x7FFFFFFF
        out = out + h * np.prod(np.where(o, f, 1 - f), axis=1)
    return out


def rasterise(uv, tris, attrs, w, h):
    """Interpolates per-vertex attributes over UV triangles. Returns (h, w, k) and a coverage mask."""
    out = np.zeros((h, w, attrs.shape[1]), np.float32)
    hit = np.zeros((h, w), bool)
    P = np.stack([uv[:, 0] * w - 0.5, (1 - uv[:, 1]) * h - 0.5], 1)
    for t in tris:
        a, b, c = P[t]
        x0, y0 = np.floor(np.minimum(np.minimum(a, b), c) - 1).astype(int)
        x1, y1 = np.ceil(np.maximum(np.maximum(a, b), c) + 1).astype(int)
        x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, w - 1), min(y1, h - 1)
        den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if x1 < x0 or y1 < y0 or abs(den) < 1e-9:
            continue
        gx, gy = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
        l0 = ((b[1] - c[1]) * (gx - c[0]) + (c[0] - b[0]) * (gy - c[1])) / den
        l1 = ((c[1] - a[1]) * (gx - c[0]) + (a[0] - c[0]) * (gy - c[1])) / den
        l2 = 1 - l0 - l1
        e = -0.02
        m = (l0 >= e) & (l1 >= e) & (l2 >= e)
        yy, xx = gy[m], gx[m]
        out[yy, xx] = l0[m, None] * attrs[t[0]] + l1[m, None] * attrs[t[1]] + l2[m, None] * attrs[t[2]]
        hit[yy, xx] = True
    return out, hit


def dilate(img, hit, rounds=12):
    """Bleeds colour past UV borders so mipmaps show no seams."""
    img, hit = img.copy(), hit.copy()
    for _ in range(rounds):
        acc, n = np.zeros_like(img), np.zeros(hit.shape, np.float32)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            s = np.roll(hit, (dy, dx), (0, 1))
            acc += np.roll(img, (dy, dx), (0, 1)) * s[..., None]
            n += s
        new = ~hit & (n > 0)
        img[new] = acc[new] / n[new][:, None]
        hit |= new
    return img


LID = 0.0300  # eyeball radius, set by build.py
SKIN = srgb(236, 187, 160)
BLUSH = srgb(226, 104, 88)
LIP = srgb(213, 118, 108)
BROW = srgb(62, 37, 25)


def mix(a, b, t):
    return a + (b - a) * np.asarray(t)[..., None]


def skin(p, lip, eye_l, eye_r):
    """Colour for points `p` on the finished head and body; `lip` is a 0..1 lip mask."""
    c = np.repeat(SKIN[None], len(p), 0)
    c = c * (0.985 + 0.03 * noise(p, 60, 1))[:, None]
    ex, ey, ez = eye_l
    front = smoothstep(-0.05, -0.12, p[:, 1])
    ax = np.abs(p[:, 0])
    q = np.stack([ax, p[:, 1], p[:, 2]], 1)
    cheek = np.exp(-(((ax - 0.071) / 0.037) ** 2 + ((p[:, 2] - (ez - 0.056)) / 0.025) ** 2)) * front
    nose = np.exp(-((ax / 0.026) ** 2 + ((p[:, 2] - (ez - 0.047)) / 0.018) ** 2)) * smoothstep(-0.165, -0.19, p[:, 1])
    c = mix(c, BLUSH, 0.62 * cheek)
    c = mix(c, BLUSH, 0.58 * nose)
    ears = smoothstep(0.121, 0.134, ax) * (np.abs(p[:, 2] - ez + 0.03) < 0.07) * smoothstep(-0.09, -0.06, p[:, 1])
    c = mix(c, BLUSH, 0.60 * ears)
    chin = np.exp(-((ax / 0.03) ** 2 + ((p[:, 2] - (ez - 0.126)) / 0.016) ** 2)) * front
    c = mix(c, BLUSH, 0.12 * chin)
    # Warm lids and a soft shadow in the socket.
    lid = np.exp(-(((ax - ex) / 0.036) ** 2 + ((p[:, 2] - ez - 0.020) / 0.020) ** 2)) * front
    c = mix(c, srgb(196, 118, 92), 0.15 * lid)
    # A dark line along the upper lashes and a faint one below.
    for eye in (eye_l, eye_r):
        v = p - eye
        r = np.linalg.norm(v, axis=1) / LID
        edge = smoothstep(1.12, 1.055, r) * (v[:, 1] < 0)
        up = smoothstep(0.000, 0.006, v[:, 2])
        c = mix(c, srgb(52, 28, 22), edge * (0.92 * up + 0.22 * (1 - up)))
    # Freckles across the nose and cheeks.
    rng = np.random.default_rng(7)
    for _ in range(44):
        x, z, r = rng.normal(0, 0.043), ez - 0.040 + rng.normal(0, 0.012), rng.uniform(0.0005, 0.0010)
        d = np.hypot(p[:, 0] - x, p[:, 2] - z)
        c = mix(c, srgb(178, 104, 74), 0.34 * smoothstep(r * 1.5, r * 0.5, d) * front * (d < 0.01))
    c = mix(c, LIP * (0.95 + 0.1 * noise(p * [1, 0.2, 0.15], 900, 3))[:, None], np.clip(lip, 0, 1) * 0.88)
    # Brows: soft tapered shapes with fine strokes.
    t = (ax - 0.021) / 0.074
    centre = ez + 0.0575 + 0.0060 * np.sin(np.clip(t, 0, 1) * 2.9) - 0.0165 * np.clip(t, 0, 1) ** 1.7
    half = 0.0088 * smoothstep(-0.05, 0.10, t) * (1 - 0.72 * smoothstep(0.40, 1.0, t))
    d = np.abs(p[:, 2] - centre) / np.maximum(half, 1e-4)
    strokes = noise(np.stack([ax * 260 + p[:, 2] * -420, p[:, 2] * 130, 0 * ax], 1), 1.0, 5)
    brow = smoothstep(1.15, 0.55, d + 0.32 * (strokes - 0.5)) * smoothstep(-0.04, 0.05, t) * smoothstep(1.03, 0.94, t) * front
    c = mix(c, BROW * (0.9 + 0.35 * strokes)[:, None], 0.93 * brow)
    return np.clip(c, 0, 1)


def iris(size=512):
    """Front view of the eyeball: warm hazel iris, large pupil, dark limbal ring."""
    y, x = np.mgrid[0:size, 0:size]
    x, y = (x + 0.5) / size * 2 - 1, 1 - (y + 0.5) / size * 2
    r, a = np.hypot(x, y), np.arctan2(y, x)
    R = 0.545
    t = r / R
    rng = np.random.default_rng(3)
    fibre = sum(rng.uniform(0.4, 1) * np.sin(a * k + rng.uniform(0, 6)) for k in (23, 37, 51, 67, 89)) / 5
    white = np.repeat(np.repeat(srgb(246, 243, 240)[None, None], size, 0), size, 1)
    white = mix(white, srgb(226, 186, 176), 0.55 * smoothstep(0.80, 1.0, r))
    deep, light = srgb(74, 56, 26), srgb(186, 160, 84)
    body = mix(np.broadcast_to(deep, white.shape), light, np.clip(smoothstep(0.55, 0.92, t) * (0.90 - 0.42 * y / R) + 0.22 * fibre, 0, 1))
    body = mix(body, srgb(30, 16, 10), smoothstep(0.84, 0.99, t))
    body = mix(body, srgb(10, 6, 6), smoothstep(0.67, 0.60, t))
    out = mix(white, body, smoothstep(1.03, 0.97, t))
    out = out * (1 - 0.42 * smoothstep(0.12, 0.62, y))[..., None]  # shade from the upper lid
    # Window light caught in the cornea.
    out = mix(out, np.ones(3), smoothstep(0.100, 0.075, np.hypot(x - 0.165, (y - 0.195) * 0.9)))
    out = mix(out, np.ones(3), 0.55 * smoothstep(0.050, 0.030, np.hypot(x + 0.17, y + 0.20)))
    return np.clip(out, 0, 1)


def hair(w=512, h=1024):
    """Strand albedo and tangent-space normal; U runs across a lock, V along it."""
    rng = np.random.default_rng(11)
    u = np.arange(w) / w
    prof = np.zeros((h, w))
    v = np.arange(h)[:, None] / h
    for k in range(110):
        f, ph, amp = rng.integers(4, 90), rng.uniform(0, 6.28), rng.uniform(0.3, 1)
        prof += amp * np.sin(2 * np.pi * (u[None] * f) + ph + 0.8 * np.sin(2 * np.pi * v * rng.integers(1, 3) + ph))
    prof /= np.abs(prof).max()
    base = mix(np.broadcast_to(srgb(70, 44, 31), (h, w, 3)), srgb(156, 109, 77), np.clip(0.5 + 0.75 * prof, 0, 1))
    dx = np.roll(prof, -1, 1) - np.roll(prof, 1, 1)
    n = np.dstack([-dx * 1.5, np.zeros_like(dx), np.ones_like(dx)])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    return base, n * 0.5 + 0.5


def normal_from_height(z, strength):
    dx = (np.roll(z, -1, 1) - np.roll(z, 1, 1)) * strength
    dy = (np.roll(z, -1, 0) - np.roll(z, 1, 0)) * strength
    n = np.dstack([-dx, dy, np.ones_like(z)])
    return n / np.linalg.norm(n, axis=2, keepdims=True) * 0.5 + 0.5


def knit(size=256, cells=8):
    """Stockinette: columns of little Vs. Tiles in both directions."""
    y, x = np.mgrid[0:size, 0:size] / size * cells
    fx, side = x % 1, np.where(x % 1 < 0.5, 1, -1)
    lx = (fx * 2) % 1
    s = (y + side * (np.where(side > 0, lx, 1 - lx) - 0.5) * 0.9) % 1
    z = np.sin(np.pi * lx) ** 0.6 * (0.45 + 0.55 * np.sin(np.pi * s) ** 0.7)
    return z


def rib(size=256, ribs=8):
    y, x = np.mgrid[0:size, 0:size] / size
    return np.abs(np.sin(np.pi * y * ribs)) ** 0.7 * (0.93 + 0.07 * np.sin(2 * np.pi * x * 24))


def weave(size=256):
    y, x = np.mgrid[0:size, 0:size] / size * 2 * np.pi
    return 0.5 + 0.25 * np.sin(x * 40) * np.cos(y * 8) + 0.25 * np.sin(y * 40)
