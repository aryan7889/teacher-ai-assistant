"""Restyles the CC0 MPFB human into the teacher's proportions.

`deform` maps any point of the original head into the stylised head. Every shape
key is pushed through it as (basis + delta), so blinks and visemes stay valid.
Coordinates: metres, +X her left, -Y forward, +Z up.
"""
import numpy as np

EYE = np.array([0.0325, -0.1290, 1.6515])
R = 0.0174
EYE_SCALE = 1.54
EYE_PIVOT = np.array([0.0, -0.80 * R, 0.0])
HEAD_PIVOT = np.array([0.0, -0.035, 1.525])
HEAD_SCALE = np.array([1.44, 1.32, 1.29])


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def gauss(p, c, s):
    d = (p - np.asarray(c)) / np.asarray(s)
    return np.exp(-(d ** 2).sum(-1))


def widen(p):
    """Spread the eye band so larger eyes have room."""
    p = p.copy()
    band = np.exp(-((p[:, 2] - 1.652) / 0.035) ** 2) * smoothstep(-0.02, -0.10, p[:, 1])
    p[:, 0] *= 1 + 0.17 * band
    return p


def eye_centre(side):
    c = EYE * [side, 1, 1]
    return widen(c[None])[0]


def eyes(p):
    p = p.copy()
    for side in (1, -1):
        c = eye_centre(side)
        v = p - c
        r = np.linalg.norm(v, axis=1) + 1e-9
        front = smoothstep(0.004, -0.006, v[:, 1])
        near = smoothstep(2.1 * R, 1.25 * R, r) * front
        # Open the lids by sliding them over the eyeball, keeping their distance to it.
        d = v / r[:, None]
        up = np.where(d[:, 2] > 0, 0.80, 0.62)
        q = d.copy()
        q[:, 2] *= 1 + up * np.exp(-(d[:, 2] / 0.80) ** 2) * near
        q[:, 0] *= 1 - 0.06 * near
        q /= np.linalg.norm(q, axis=1)[:, None]
        # Lids never dip into the eyeball, even mid-blink.
        skin = front * (r > 0.80 * R)
        r2 = np.where(skin > 0, np.maximum(r, (1 + 0.05 * skin) * R), r)
        # Grow the socket around a point near the cornea, so it widens without bulging.
        k = 1 + (EYE_SCALE - 1) * np.exp(-np.maximum(r / R - 1.15, 0) ** 2 / 1.1)
        own = smoothstep(-0.014, 0.014, p[:, 0] * side)
        k = 1 + (k - 1) * own
        pivot = c + EYE_PIVOT
        p = np.where((own > 0)[:, None], pivot + (c + q * r2[:, None] - pivot) * k[:, None], p)
    return p


def features(p):
    p = p.copy()
    fwd = smoothstep(-0.03, -0.10, p[:, 1])
    # Button nose: pull it back, up and together.
    w = gauss(p, (0, -0.168, 1.620), (0.022, 0.030, 0.021))
    p += w[:, None] * (np.array([0, -0.148, 1.629]) - p) * [0.06, 0.05, 0.16]
    w = gauss(p, (0, -0.160, 1.645), (0.014, 0.02, 0.022))
    p[:, 1] += 0.0065 * w  # softer bridge
    tip = np.array([0, -0.1660, 1.6235])
    v = p - tip
    d = np.linalg.norm(v, axis=1) + 1e-9
    w = np.exp(-(d / 0.017) ** 2) * fwd * (v[:, 1] < 0.012)
    p += (w * 0.55 * (0.0150 - d) / d)[:, None] * v * [1, 1, 0.9]  # round the tip into a ball
    # Full cheeks, small chin, tapered jaw.
    for s in (1, -1):
        w = gauss(p, (s * 0.046, -0.120, 1.602), (0.028, 0.045, 0.028))
        p += w[:, None] * [s * 0.0080, -0.0060, 0.0]
    low = smoothstep(1.590, 1.535, p[:, 2]) * smoothstep(1.47, 1.52, p[:, 2])
    p[:, 0] *= 1 - 0.03 * low * fwd
    p[:, 2] += 0.0075 * low * fwd
    w = gauss(p, (0, -0.150, 1.545), (0.02, 0.025, 0.014))
    p[:, 1] -= 0.004 * w
    # Slightly wider, softer mouth.
    w = gauss(p, (0, -0.155, 1.584), (0.042, 0.035, 0.015))
    p[:, 0] *= 1 - 0.30 * w
    # Round, full lower face.
    side = smoothstep(0.012, -0.045, p[:, 1])
    p[:, 0] *= 1 + 0.19 * np.exp(-((p[:, 2] - 1.568) / 0.031) ** 2) * side
    # Rounder skull and forehead.
    top = smoothstep(1.67, 1.74, p[:, 2])
    p[:, 0] *= 1 + 0.05 * top
    return p


def scale_head(p):
    w = smoothstep(1.475, 1.560, p[:, 2])[:, None]
    q = HEAD_PIVOT + (p - HEAD_PIVOT) * HEAD_SCALE
    q[:, 2] -= 0.022  # shorter neck
    q = p + (q - p) * w
    # Slimmer, slightly longer neck.
    n = smoothstep(1.42, 1.465, p[:, 2]) * smoothstep(1.548, 1.505, p[:, 2])
    q[:, 0] *= 1 - 0.34 * n
    q[:, 1] = -0.02 + (q[:, 1] + 0.02) * (1 - 0.20 * n)
    # Tuck the chest and shoulders under the clothes.
    torso = smoothstep(0.30, 0.24, np.abs(p[:, 0]))
    low = smoothstep(1.465, 1.415, p[:, 2]) * torso
    q[:, 2] -= 0.055 * low
    q[:, :2] = [0, -0.02] + (q[:, :2] - [0, -0.02]) * (1 - 0.19 * torso * smoothstep(1.480, 1.43, p[:, 2]))[:, None]
    out = np.hypot(p[:, 0], p[:, 1] + 0.02)
    q[:, 2] -= 0.038 * smoothstep(0.050, 0.095, out) * smoothstep(1.50, 1.455, p[:, 2]) * torso
    return q


def deform(p):
    return scale_head(features(eyes(widen(np.asarray(p, float)))))


def eyeball(side):
    """Centre and radius of the stylised eyeball."""
    c = eye_centre(side)
    c = c + EYE_PIVOT * (1 - EYE_SCALE)
    return scale_head(features(c[None]))[0], R * EYE_SCALE * 1.30


def weld(points):
    """Index of the unique position behind each vertex (glTF splits vertices at UV seams)."""
    return np.unique(np.round(points, 6), axis=0, return_inverse=True)[1].ravel()


def smooth(points, faces, mask, rounds, ids):
    """Masked Laplacian smoothing that treats split vertices as one."""
    from scipy.sparse import coo_matrix, diags
    first = np.unique(ids, return_index=True)[1]
    points, mask, back = points[first], mask[first], ids
    e = np.concatenate([np.stack([ids[f], np.roll(ids[f], -1)], 1) for f in faces])
    e = np.concatenate([e, e[:, ::-1]])
    n = len(points)
    a = coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)).tocsr()
    a.data[:] = 1
    a = diags(1 / np.maximum(np.asarray(a.sum(1)).ravel(), 1)) @ a
    q = points.copy()
    for _ in range(rounds):
        q += (mask * 0.5)[:, None] * (a @ q - q)
    return q[back]
