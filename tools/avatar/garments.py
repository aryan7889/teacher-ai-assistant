"""Cloth and hair geometry, built from fields, sweeps and voxel remeshing."""
import bpy, bmesh
import numpy as np
from mathutils import Vector
from mathutils.kdtree import KDTree


def coords(data):
    a = np.empty(len(data) * 3)
    data.foreach_get("co", a)
    return a.reshape(-1, 3)


def mesh_object(name, verts, faces, uvs=None):
    m = bpy.data.meshes.new(name)
    m.from_pydata([tuple(v) for v in verts], [], [tuple(int(i) for i in f) for f in faces])
    if uvs is not None:
        layer = m.uv_layers.new(name="UVMap")
        for loop in m.loops:
            layer.data[loop.index].uv = uvs[loop.vertex_index]
    m.shade_smooth()
    o = bpy.data.objects.new(name, m)
    bpy.context.scene.collection.objects.link(o)
    return o


def catmull(points, n):
    """Even samples along a Catmull-Rom curve through `points`."""
    p = np.asarray(points, float)
    p = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    k = len(p) - 3
    t = np.linspace(0, k - 1e-9, n)
    i = t.astype(int)
    f = (t - i)[:, None]
    a, b, c, d = p[i], p[i + 1], p[i + 2], p[i + 3]
    return 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f ** 2 + (3 * b - a - 3 * c + d) * f ** 3)


def sweep(path, normals, widths, thick, sides=8, twist=None, flat=1.0, uv_scale=(1, 1), closed=False):
    """Sweeps an ellipse along `path`; the wide axis lies across `normals`."""
    path = np.asarray(path, float)
    n = len(path)
    tan = np.roll(path, -1, 0) - np.roll(path, 1, 0) if closed else np.gradient(path, axis=0)
    tan /= np.linalg.norm(tan, axis=1)[:, None] + 1e-12
    nor = normals - (normals * tan).sum(1)[:, None] * tan
    nor /= np.linalg.norm(nor, axis=1)[:, None] + 1e-12
    side = np.cross(tan, nor)
    if twist is not None:
        c, s = np.cos(twist)[:, None], np.sin(twist)[:, None]
        side, nor = side * c + nor * s, nor * c - side * s
    a = np.linspace(0, 2 * np.pi, sides + 1)
    ca, sa = np.cos(a), np.sin(a)
    sa = np.sign(sa) * np.abs(sa) ** flat
    w, h = np.broadcast_to(widths, n), np.broadcast_to(thick, n)
    v = path[:, None] + side[:, None] * (ca[None, :, None] * w[:, None, None]) + nor[:, None] * (sa[None, :, None] * h[:, None, None])
    u = np.repeat((np.linspace(0, 1, sides + 1) * uv_scale[0])[None], n, 0)
    length = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))])
    vv = np.repeat((length * uv_scale[1])[:, None], sides + 1, 1)
    f = []
    for i in range(n if closed else n - 1):
        j = (i + 1) % n
        for k in range(sides):
            f.append((i * (sides + 1) + k, i * (sides + 1) + k + 1, j * (sides + 1) + k + 1, j * (sides + 1) + k))
    return v.reshape(-1, 3), np.array(f), np.stack([u.ravel(), vv.ravel()], 1)


def merge(parts):
    V, F, U, n = [], [], [], 0
    for v, f, u in parts:
        V.append(v), F.append(f + n), U.append(u)
        n += len(v)
    return np.vstack(V), np.vstack(F), np.vstack(U)


def remesh(objects, voxel, name, smooth=8, offset=0.0):
    """Fuses overlapping solids into one clean surface."""
    bpy.ops.object.select_all(action="DESELECT")
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    if len(objects) > 1:
        bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = name
    for kind, props in (
        ("REMESH", dict(mode="VOXEL", voxel_size=voxel)),
        ("DISPLACE", dict(strength=offset, mid_level=0)),
        ("SMOOTH", dict(factor=0.5, iterations=smooth)),
    ):
        mod = o.modifiers.new(kind, kind)
        for k, v in props.items():
            setattr(mod, k, v)
        bpy.ops.object.modifier_apply(modifier=mod.name)
    return o


def cut(o, field):
    """Removes the part of a mesh where field(x, y, z) < 0, splitting edges exactly on the boundary."""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    val = field(np.array([v.co for v in bm.verts]))
    val[np.abs(val) < 2e-4] = 2e-4
    bm.verts.ensure_lookup_table()
    value = {v: float(x) for v, x in zip(bm.verts, val)}
    new = []
    for e in list(bm.edges):
        a, b = e.verts
        if value[a] * value[b] < 0:
            _, v = bmesh.utils.edge_split(e, a, value[a] / (value[a] - value[b]))
            value[v] = 0.0
            new.append(v)
    bmesh.ops.connect_verts(bm, verts=new)
    dead = [f for f in bm.faces if sum(value[v] for v in f.verts) < 0]
    bmesh.ops.delete(bm, geom=dead, context="FACES")
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
    bm.to_mesh(o.data)
    bm.free()


def boundary_loops(o):
    bm = bmesh.new()
    bm.from_mesh(o.data)
    edges = {e for e in bm.edges if len(e.link_faces) == 1}
    loops = []
    while edges:
        e = edges.pop()
        start, v = e.verts
        loop = [start, v]
        while v is not start:
            nxt = next((x for x in v.link_edges if x in edges), None)
            if nxt is None:
                break
            edges.discard(nxt)
            v = nxt.other_vert(v)
            loop.append(v)
        loops.append((np.array([x.co for x in loop[:-1]]), np.array([x.normal for x in loop[:-1]])))
    bm.free()
    return sorted(loops, key=lambda l: -len(l[0]))


def resample(points, n, rounds=6):
    """Smooths a closed loop and spaces its points evenly."""
    p = points.copy()
    for _ in range(rounds):
        p = 0.5 * p + 0.25 * (np.roll(p, 1, 0) + np.roll(p, -1, 0))
    q = np.vstack([p, p[:1]])
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))])
    t = np.linspace(0, s[-1], n, endpoint=False)
    return np.stack([np.interp(t, s, q[:, k]) for k in range(3)], 1)


class Skinner:
    """Copies bone weights from source meshes by inverse-distance lookup."""

    def __init__(self, sources):
        self.names = sorted({g.name for o in sources for g in o.vertex_groups})
        pts, rows = [], []
        for o in sources:
            gi = [self.names.index(g.name) for g in o.vertex_groups]
            for v in o.data.vertices:
                row = np.zeros(len(self.names))
                for g in v.groups:
                    row[gi[g.group]] = g.weight
                pts.append(v.co.copy()), rows.append(row)
        self.w = np.array(rows)
        self.kd = KDTree(len(pts))
        for i, p in enumerate(pts):
            self.kd.insert(p, i)
        self.kd.balance()

    def apply(self, o, armature, rounds=6):
        n = len(o.data.vertices)
        w = np.zeros((n, len(self.names)))
        for i, v in enumerate(o.data.vertices):
            near = self.kd.find_n(v.co, 8)
            k = np.array([1 / (d + 0.004) ** 2 for _, _, d in near])
            w[i] = (self.w[[j for _, j, _ in near]] * k[:, None]).sum(0) / k.sum()
        e = np.array([ed.vertices[:] for ed in o.data.edges])
        for _ in range(rounds):
            acc, cnt = w.copy(), np.ones(n)
            np.add.at(acc, e[:, 0], w[e[:, 1]]), np.add.at(acc, e[:, 1], w[e[:, 0]])
            np.add.at(cnt, e.ravel(), 1)
            w = acc / cnt[:, None]
        top = np.argsort(-w, axis=1)[:, :4]
        o.vertex_groups.clear()
        groups = [o.vertex_groups.new(name=x) for x in self.names]
        for i in range(n):
            t = w[i, top[i]]
            t = t / max(t.sum(), 1e-9)
            for g, x in zip(top[i], t):
                if x > 0.004:
                    groups[g].add([i], float(x), "REPLACE")
        o.parent = armature
        o.modifiers.new("Armature", "ARMATURE").object = armature
