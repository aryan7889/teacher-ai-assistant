"""Builds the teacher avatar: python3 build.py mpfb.glb out.glb [preview-dir]

Source mesh: mpfb.glb from github.com/met4citizen/TalkingHead (MakeHuman/MPFB, CC0).
Needs: pip install bpy scipy pillow
"""
import math, os, sys
import bpy, bmesh
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import garments as G, hair, paint, sculpt as S

SRC, OUT = sys.argv[1], sys.argv[2]
PREVIEW = sys.argv[3] if len(sys.argv) > 3 else None
TMP = os.path.join(os.path.dirname(os.path.abspath(OUT)), "textures")
os.makedirs(TMP, exist_ok=True)

KEEP_SHAPES = """browDownLeft browDownRight browInnerUp browOuterUpLeft browOuterUpRight cheekSquintLeft
cheekSquintRight eyeBlinkLeft eyeBlinkRight eyeLookDownLeft eyeLookDownRight eyeLookUpLeft eyeLookUpRight eyeSquintLeft
eyeSquintRight eyeWideLeft eyeWideRight jawOpen mouthLeft mouthPressLeft mouthPressRight mouthSmileLeft mouthSmileRight
viseme_CH viseme_DD viseme_E viseme_FF viseme_I viseme_O
viseme_PP viseme_RR viseme_SS viseme_TH viseme_U viseme_aa viseme_kk viseme_nn""".split()

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
D = bpy.data.objects
arm, human, suit = D["Armature"], D["Human"], D["Human.female_casualsuit01"]
suit_skin = [suit, human]


# ---------------------------------------------------------------- materials
def save_image(name, arr, data=False):
    path = os.path.join(TMP, name + ".png")
    Image.fromarray((np.clip(arr, 0, 1) * 255 + 0.5).astype(np.uint8)).save(path)
    img = bpy.data.images.load(path)
    img.name = name
    if data:
        img.colorspace_settings.name = "Non-Color"
    return img


def material(name, color=(1, 1, 1), rough=0.6, metal=0.0, image=None, normal=None, strength=1.0, alpha=1.0, double=False):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m.use_backface_culling = not double
    t = m.node_tree
    b = t.nodes["Principled BSDF"]
    lin = [((c + 0.055) / 1.055) ** 2.4 if c > 0.04 else c / 12.92 for c in color]
    b.inputs["Base Color"].default_value = (*lin, 1)
    b.inputs["Roughness"].default_value, b.inputs["Metallic"].default_value = rough, metal
    if image:
        n = t.nodes.new("ShaderNodeTexImage")
        n.image = image
        t.links.new(n.outputs["Color"], b.inputs["Base Color"])
    if normal:
        n, k = t.nodes.new("ShaderNodeTexImage"), t.nodes.new("ShaderNodeNormalMap")
        n.image, k.inputs["Strength"].default_value = normal, strength
        t.links.new(n.outputs["Color"], k.inputs["Color"])
        t.links.new(k.outputs["Normal"], b.inputs["Normal"])
    if alpha < 1:
        b.inputs["Alpha"].default_value = alpha
        m.surface_render_method = "BLENDED"
    return m


def set_material(o, *ms):
    o.data.materials.clear()
    for m in ms:
        o.data.materials.append(m)


# ---------------------------------------------------------------- head
B = G.coords(human.data.vertices)
F = [np.array(p.vertices) for p in human.data.polygons]
ids = S.weld(B)
ax = np.abs(B[:, 0])
keep = np.zeros(len(B))
for s in (1, -1):
    keep = np.maximum(keep, S.smoothstep(2.0 * S.R, 1.4 * S.R, np.linalg.norm(B - S.EYE * [s, 1, 1], axis=1)))
keep = np.maximum(keep, S.gauss(B, (0, -0.155, 1.585), (0.032, 0.04, 0.013)) > 0.35)
keep = np.maximum(keep, S.smoothstep(0.072, 0.080, ax))
keep = np.maximum(keep, 0.75 * S.gauss(B, (0, -0.168, 1.619), (0.022, 0.03, 0.016)))
keep = np.maximum(keep, (ax < 0.045) & (B[:, 1] > -0.142) & (B[:, 2] < 1.63) & (B[:, 2] > 1.56) & (B[:, 1] < -0.03))
Bs = S.smooth(B, F, (1 - keep) * S.smoothstep(1.52, 1.56, B[:, 2]) * S.smoothstep(-0.04, -0.09, B[:, 1]), 10, ids)
P0 = S.deform(Bs)
ring = np.zeros(len(B))
for s in (1, -1):
    c, r = S.eyeball(s)
    q = np.linalg.norm(P0 - c, axis=1) / r
    ring = np.maximum(ring, S.smoothstep(1.25, 1.6, q) * S.smoothstep(4.2, 3.0, q))
ring *= S.smoothstep(-0.06, -0.11, P0[:, 1]) * (1 - (np.abs(P0[:, 0]) < 0.05) * (P0[:, 2] < 1.632))
fix = S.smooth(P0, F, ring, 14, ids) - P0
base = P0 + fix

# She rests with a gentle smile and open eyes; both are baked into the neutral face.
REST = {'mouthSmileLeft': 0.34, 'mouthSmileRight': 0.34, 'eyeWideLeft': 0.5, 'eyeWideRight': 0.5}


mouth = S.gauss(B, (0, -0.155, 1.580), (0.040, 0.045, 0.026)) ** 0.5


def soften(delta):
    """Evens out expression offsets round the lips, which the narrower mouth would otherwise crease."""
    return S.smooth(delta, F, mouth, 14, ids)


def resting(keys, move):
    return {k: v * move(G.coords(keys[k].data)) for k, v in REST.items() if k in keys}


rest_pose = resting(human.data.shape_keys.key_blocks, lambda p: soften(S.deform(Bs + (p - B)) + fix - base))
neutral = base
base = base + sum(rest_pose.values())
chin = S.smoothstep(1.578, 1.566, B[:, 2]) * S.smoothstep(1.46, 1.50, B[:, 2]) * S.smoothstep(-0.02, -0.06, B[:, 1])

for o in (human, D["Human.mindfront_eyebrows_02"], D["Human.mindfront_eyelashes_02"], D["Human.teeth_base"], D["Human.tongue01"]):
    own = o is human
    raw = G.coords(o.data.vertices)
    new = base if own else S.deform(raw)
    pose = rest_pose if own else resting(o.data.shape_keys.key_blocks, lambda p: S.deform(p) - S.deform(raw))
    if not own and pose:
        new = new + sum(pose.values())
    for k in list(o.data.shape_keys.key_blocks):
        if k.name == "Basis":
            k.data.foreach_set("co", new.ravel())
            continue
        if k.name not in KEEP_SHAPES:
            o.shape_key_remove(k)
            continue
        p = G.coords(k.data)
        if own:
            delta = S.deform(Bs + (p - B)) + fix - neutral
            delta = soften(delta)
            if k.name in ("jawOpen", "viseme_aa", "viseme_O", "viseme_E", "mouthFunnel"):
                delta = S.smooth(delta, F, chin, 8, ids)
        else:
            delta = S.deform(p) - S.deform(raw)
        if k.name.startswith("eyeBlink"):  # still close fully from the wider rest
            delta = delta - pose.get(k.name.replace("Blink", "Wide"), 0)
        k.data.foreach_set("co", (new + delta).ravel())
    o.data.vertices.foreach_set("co", new.ravel())
    o.data.update()

eye_l, eye_r = S.eyeball(1)[0], S.eyeball(-1)[0]
ez = eye_l[2]
rest_bvh = BVHTree.FromPolygons([Vector(v) for v in base], [f.tolist() for f in F])

# ---- skin textures: the face island gets its own map, everything else shares one
n = len(B)
uvl = np.empty(len(human.data.loops) * 2)
human.data.uv_layers[0].data.foreach_get("uv", uvl)
vi = np.empty(len(human.data.loops), int)
human.data.loops.foreach_get("vertex_index", vi)
UV = np.zeros((n, 2))
UV[vi] = uvl.reshape(-1, 2)
T = np.array(F)
isl = UV[T].mean(1)
is_face = (isl[:, 0] > 0.638) & (isl[:, 1] > 0.142) & (isl[:, 1] < 0.825)
U0, V0, US, VS = 0.638, 0.142, 0.36, 0.684
FUV = (UV - [U0, V0]) / [US, VS]
paint.LID = S.eyeball(1)[1]

src = bpy.data.images["young_lightskinned_female_diffuse2"]
sw, sh = src.size
orig = np.empty(sw * sh * 4, np.float32)
src.pixels.foreach_get(orig)
orig = orig.reshape(sh, sw, 4)[::-1, :, :3]


def sample(uv):
    x = np.clip((uv[:, 0] * sw).astype(int), 0, sw - 1)
    y = np.clip(((1 - uv[:, 1]) * sh).astype(int), 0, sh - 1)
    return orig[y, x]


# The mouth line: where the lips part when the jaw opens.
jaw = np.linalg.norm(G.coords(human.data.shape_keys.key_blocks['jawOpen'].data) - base, axis=1)
mid = (np.abs(base[:, 0]) < 0.004) & (base[:, 1] < -0.15) & (base[:, 2] < ez - 0.055) & (base[:, 2] > ez - 0.1)
LIP_Z = 0.5 * (base[mid & (jaw < 0.012), 2].min() + base[mid & (jaw > 0.02), 2].max())
sm = np.linalg.norm(G.coords(human.data.shape_keys.key_blocks['mouthSmileLeft'].data) - base, axis=1)
corner = base[np.argsort(-sm)[:6]].mean(0)
LIP_W, LIP_END = corner[0] + 0.004, corner[2]
print('lips', LIP_Z - ez, corner - [0, 0, ez])

def lip_mask(uv, p):
    c = sample(uv)
    red = c[:, 0] - 0.5 * (c[:, 1] + c[:, 2])
    t = np.clip(np.abs(p[:, 0]) / LIP_W, 0, 1)
    line = LIP_Z + (LIP_END - LIP_Z) * t ** 2
    z = p[:, 2] - line
    upper = 0.0098 * (1 - t ** 2.2) ** 0.8 * (1 - 0.20 * np.exp(-(t / 0.13) ** 2))
    lower = 0.0132 * (1 - t ** 2.4) ** 0.8
    edge = np.where(z > 0, z / np.maximum(upper, 1e-4), -z / np.maximum(lower, 1e-4))
    return S.smoothstep(1.12, 0.86, edge) * (t < 1) * (p[:, 1] < -0.11)


def bake(tris, uv, w, h, inner):
    attrs = np.hstack([base, UV])
    img, hit = paint.rasterise(uv, tris, attrs, w, h)
    flat = img[hit]
    p, ouv = flat[:, :3], flat[:, 3:5]
    col = paint.skin(p, lip_mask(ouv, p), eye_l, eye_r)
    if inner:  # keep mouth interior and hand detail from the source
        o = sample(ouv)
        red = o[:, 0] - 0.5 * (o[:, 1] + o[:, 2])
        mouth = (red > 0.30) & (p[:, 2] > 1.5)
        lum = o.mean(1) / 0.66
        hand = p[:, 2] < 1.3
        col[hand] *= np.clip(1 + 0.45 * (lum[hand] - 1), 0.8, 1.1)[:, None]
        col[hand] = paint.mix(col[hand], paint.BLUSH, np.clip((red[hand] - 0.20) * 1.2, 0, 0.35))
        col[mouth] = paint.srgb(140, 52, 50)
    out = np.zeros((h, w, 3), np.float32)
    out[hit] = col
    out = paint.dilate(out, hit)
    out[~hit & (out.sum(2) == 0)] = paint.SKIN
    return out


pil = lambda a: (lambda i: i)(a)
face_img = save_image("face", bake(T[is_face], FUV, 1024, 2048, False))
skin_img = save_image("skin", bake(T[~is_face], UV, 1024, 1024, True))
M_face = material("Face", image=face_img, rough=0.48)
M_skin = material("Skin", image=skin_img, rough=0.52)

# split the source mesh into Head and Hands, dropping what clothes hide
elbow, wrist = np.array([0.35, -0.02, 1.21]), np.array([0.48, -0.19, 1.08])
fd = (wrist - elbow) / np.linalg.norm(wrist - elbow)
along = (np.stack([ax, B[:, 1], B[:, 2]], 1) - elbow) @ fd / np.linalg.norm(wrist - elbow)
in_head, in_hand = (B[:, 2] > 1.37) & ((B[:, 2] > 1.47) | (np.hypot(ax, B[:, 1] + 0.02) < 0.105)), (ax > 0.33) & (along > 0.45)
for li in range(len(vi)):
    f = li // 3
    if is_face[f]:
        human.data.uv_layers[0].data[li].uv = FUV[vi[li]]
set_material(human, M_face, M_skin)
human.data.polygons.foreach_set("material_index", (~is_face).astype(np.int32))
hands = human.copy()
hands.data = human.data.copy()
bpy.context.scene.collection.objects.link(hands)
hands.shape_key_clear()
for o, mask, name in ((human, in_head, "Face"), (hands, in_hand, "Hands")):
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.delete(bm, geom=[v for v, k in zip(bm.verts, mask) if not k], context="VERTS")
    bm.to_mesh(o.data)
    bm.free()
    o.name = o.data.name = name
set_material(hands, M_skin)
hands.data.polygons.foreach_set("material_index", np.zeros(len(hands.data.polygons), np.int32))

# ---- smooth the head once more, expressions included
def refine(o):
    me = o.data
    tri = np.array([p.vertices[:] for p in me.polygons])
    mi = np.array([p.material_index for p in me.polygons])
    keys = [(k.name, G.coords(k.data)) for k in me.shape_keys.key_blocks]
    lv = np.array([l.vertex_index for l in me.loops])
    uv_ = np.zeros((len(me.vertices), 2))
    raw_ = np.empty(len(lv) * 2)
    me.uv_layers[0].data.foreach_get("uv", raw_)
    uv_[lv] = raw_.reshape(-1, 2)
    gn = [g.name for g in o.vertex_groups]
    wt = np.zeros((len(uv_), len(gn)))
    for v in me.vertices:
        for g in v.groups:
            wt[v.index, g.group] = g.weight
    f_, _, lin, shapes = S.subdivide(tri, S.weld(keys[0][1]), np.hstack([uv_, wt]), *[k[1] for k in keys])
    o.shape_key_clear()
    mats = list(me.materials)
    new_ = bpy.data.meshes.new(o.name)
    new_.from_pydata(shapes[0].tolist(), [], f_.tolist())
    new_.shade_smooth()
    for m_ in mats:
        new_.materials.append(m_)
    new_.polygons.foreach_set("material_index", np.tile(mi, 4).astype(np.int32))
    lay = new_.uv_layers.new(name="UVMap")
    lay.data.foreach_set("uv", lin[f_.ravel(), :2].ravel())
    o.data = new_
    o.vertex_groups.clear()
    for gi, name_ in enumerate(gn):
        col = lin[:, 2 + gi]
        nz = np.where(col > 0.004)[0]
        if len(nz):
            g = o.vertex_groups.new(name=name_)
            for i_ in nz:
                g.add([int(i_)], float(col[i_]), "REPLACE")
    for (name_, _), q in zip(keys, shapes):
        o.shape_key_add(name=name_, from_mix=False).data.foreach_set("co", q.ravel())


refine(human)

# ---- lashes: upper lid only, thinned, near-black brown
lash = D["Human.mindfront_eyelashes_02"]
bm = bmesh.new()
bm.from_mesh(lash.data)
seen, islands = set(), []
for v in bm.verts:
    if v in seen:
        continue
    stack, isle = [v], []
    seen.add(v)
    while stack:
        a = stack.pop()
        isle.append(a)
        for e in a.link_edges:
            b = e.other_vert(a)
            if b not in seen:
                seen.add(b), stack.append(b)
    islands.append(isle)
ISLES = [[v.index for v in isle] for isle in islands]
bm.free()
# Keep an even fan of upper lashes and make each one thick, long and tapered, in every expression.
rings = np.array([sorted(isle) for isle in ISLES])
pos = G.coords(lash.data.vertices)
keep_l = []
for s_ in (1, -1):
    c, r = S.eyeball(s_)
    mean = pos[rings].mean(1)
    mine = np.where((mean[:, 0] * s_ > 0) & (mean[:, 2] > c[2] + 0.004))[0]
    ang_ = np.arctan2(mean[mine, 2] - c[2], (mean[mine, 0] - c[0]) * s_)
    for a_ in np.linspace(ang_.min() + 0.02, ang_.max() - 0.05, 19):
        keep_l.append((mine[np.argmin(np.abs(ang_ - a_))], a_, s_))
ORDER = [9, 0, 3, 6]  # first vertex of each ring, root to tip
FAT = [8.0, 8.5, 5.5, 0.6]


def lashes(q, rest):
    out = []
    for i_, a_, s_ in keep_l:
        ring_ = [q[rings[i_]][k:k + 3] for k in ORDER]
        mid_ = [x.mean(0) for x in ring_]
        root_ = mid_[0]
        c, r = S.eyeball(s_)
        out_dir = (root_ - c) / np.linalg.norm(root_ - c)
        long_ = 0.80 + 0.32 * S.smoothstep(1.9, 0.4, a_)
        for k in range(4):
            m_ = root_ + (mid_[k] - root_) * long_ + np.array([s_ * 0.22 * S.smoothstep(1.7, 0.4, a_), 0, rest * 0.16 * k]) * np.linalg.norm(mid_[k] - root_)
            m_ = m_ + out_dir * 0.0006
            out.append(m_ + (ring_[k] - ring_[k].mean(0)) * FAT[k])
    return np.vstack(out)


new_lash = bpy.data.meshes.new("Lashes")
tri_ = [(a_ + x, a_ + (x + 1) % 3, a_ + 3 + (x + 1) % 3, a_ + 3 + x) for i_ in range(len(keep_l)) for a_ in range(i_ * 12, i_ * 12 + 9, 3) for x in range(3)]
v_ = lashes(pos, True)
new_lash.from_pydata(v_.tolist(), [], tri_)
new_lash.shade_smooth()
old_keys = {k.name: G.coords(k.data) for k in lash.data.shape_keys.key_blocks}
names_ = [g.name for g in lash.vertex_groups]
lash.shape_key_clear()
lash.data = new_lash
lash.vertex_groups.clear()
lash.vertex_groups.new(name="Head").add(list(range(len(v_))), 1.0, "REPLACE")
for name_, q in old_keys.items():
    k = lash.shape_key_add(name=name_, from_mix=False)
    k.data.foreach_set("co", lashes(q, not name_.startswith('eyeBlink')).ravel())
lash.name = "Lashes"
set_material(lash, material("Lash", (0.10, 0.06, 0.05), 0.7, double=True))
D.remove(D["Human.mindfront_eyebrows_02"])
teeth, tongue = D["Human.teeth_base"], D["Human.tongue01"]
# Seat the teeth and tongue behind the smaller mouth, and keep the lower row inside the chin.
for o in (teeth, tongue):
    keys = o.data.shape_keys.key_blocks
    rest_q = G.coords(keys[0].data)
    pivot_ = np.array([0, rest_q[:, 1].mean(), rest_q[:, 2].mean()])
    seat = lambda q_: pivot_ + (q_ - pivot_) * [0.74, 0.80, 0.84] + [0, 0.0085, 0.0005]
    base_q = seat(rest_q)
    for k in keys:
        q_ = base_q if k == keys[0] else base_q + (G.coords(k.data) - rest_q) * [0.8, 0.45, 0.95]
        k.data.foreach_set("co", q_.ravel())
    o.data.vertices.foreach_set("co", base_q.ravel())
teeth.name, tongue.name = "Teeth", "Tongue"
set_material(teeth, material("Teeth", (0.90, 0.87, 0.83), 0.35))
set_material(tongue, material("Tongue", (0.80, 0.42, 0.40), 0.45))

for n_ in ("Icosphere", "Human.ponytail01", "Human.high-poly"):
    if n_ in D:
        D.remove(D[n_])


def to_head(o):
    w = o.matrix_world.copy()
    o.parent, o.parent_type, o.parent_bone = arm, "BONE", "Head"
    bpy.context.view_layer.update()
    o.matrix_world = w


# ---- eyes
M_eye = material("Eye", image=save_image("iris", paint.iris()), rough=0.06)
for name, s in (("EyeL", 1), ("EyeR", -1)):
    c, r = S.eyeball(s)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=40, ring_count=28, radius=r, rotation=(math.pi / 2, 0, 0))
    o = bpy.context.object
    bpy.ops.object.transform_apply(rotation=True)
    o.name = o.data.name = name
    for l in o.data.loops:
        v = o.data.vertices[l.vertex_index].co / r
        rad = min(math.hypot(v.x, v.z), 0.999) if v.y < 0 else 0.999
        k = rad / max(math.hypot(v.x, v.z), 1e-6)
        o.data.uv_layers[0].data[l.index].uv = (0.5 + 0.5 * v.x * k, 0.5 + 0.5 * v.z * k)
    o.data.shade_smooth()
    set_material(o, M_eye)
    o.location = c
    bpy.context.view_layer.update()
    to_head(o)

# ---- hair
v, f, u, groove = hair.build(rest_bvh, ez)
hair_c, hair_n = paint.hair()
hair_o = G.mesh_object("Hair", v, f, u)
M_hair = material("Hair", image=save_image("hair", hair_c), normal=save_image("hair_n", hair_n, True), strength=0.5, rough=0.42, double=True)
set_material(hair_o, M_hair)
to_head(hair_o)
# scalp cap so nothing shows between locks
cap_mask = (base[:, 2] > ez + 0.105 + 0.02 * np.abs(base[:, 0]) / 0.1) | ((base[:, 1] > -0.055) & (base[:, 2] > ez - 0.07 - 0.0 * base[:, 1]) & (np.hypot(base[:, 0] / 0.128, 0) < 1.0)) & ((base[:, 1] > 0.0) | (base[:, 2] > ez + 0.045))
cap_mask &= base[:, 2] > ez - 0.055
cf = [t for t in T if cap_mask[t].all()]
used = np.unique(cf)
re = {a: i for i, a in enumerate(used)}
d = base[used] - hair.CENTRE
cap = G.mesh_object("Cap", base[used] + d / np.linalg.norm(d, axis=1)[:, None] * 0.003, [[re[a] for a in t] for t in cf])
set_material(cap, material("Scalp", (0.30, 0.19, 0.13), 0.9))
to_head(cap)

# ---- glasses and earrings
def rings(parts, name, mat, parent=True):
    o = G.mesh_object(name, *G.merge(parts))
    set_material(o, mat)
    if parent:
        to_head(o)
    return o


M_frame = material("Frame", (0.30, 0.19, 0.14), 0.28, 0.85)
gr, gy, gz = 0.0470, eye_l[1] - 0.0530, ez - 0.0005
gx = 0.0545
parts, lenses = [], []
t = np.linspace(0, 2 * np.pi, 72, endpoint=False)
wrap = lambda x: gy + 1.1 * np.abs(x) ** 2  # frames curve gently round the face
for s in (1, -1):
    x = s * gx + gr * np.cos(t)
    p = np.stack([x, wrap(x), gz + gr * np.sin(t)], 1)
    parts.append(G.sweep(p, p - [s * gx, wrap(gx), gz], 0.00165, 0.00165, sides=10, closed=True))
    disc = np.vstack([[s * gx, wrap(gx) - 0.001, gz], p])
    lenses.append((disc, np.array([(0, i + 1, (i + 1) % 72 + 1, 0) for i in range(72)]), disc[:, [0, 2]]))
    hx = s * (gx + gr)
    hinge = G.catmull([(hx - s * 0.001, wrap(hx), gz + 0.010), (hx + s * 0.007, wrap(hx) + 0.002, gz + 0.012), (hx + s * 0.0125, wrap(hx) + 0.012, gz + 0.013)], 10)
    parts.append(G.sweep(hinge, np.repeat([[0, -1, 0.0]], 10, 0), 0.0026, 0.0014, sides=8))
    arm_p = G.catmull([hinge[-1], (s * 0.1325, -0.10, gz + 0.013), (s * 0.1405, -0.045, gz + 0.012), (s * 0.140, -0.005, gz + 0.004), (s * 0.135, 0.015, gz - 0.02)], 26)
    parts.append(G.sweep(arm_p, np.repeat([[s, 0, 0]], 26, 0), 0.0016, 0.0012, sides=8))
bx = gx - gr
bridge = G.catmull([(-bx - 0.0005, wrap(bx), gz + 0.006), (-bx * 0.5, wrap(0) - 0.0035, gz + 0.0125), (0, wrap(0) - 0.0045, gz + 0.0145), (bx * 0.5, wrap(0) - 0.0035, gz + 0.0125), (bx + 0.0005, wrap(bx), gz + 0.006)], 18)
parts.append(G.sweep(bridge, np.repeat([[0, -1, 0]], 18, 0), 0.0016, 0.0016, sides=10))
rings(parts, "Glasses", M_frame)
lens = G.mesh_object("Lenses", *(lambda q: (q[0], [f_[:3] for f_ in q[1]], q[2]))(G.merge(lenses)))
set_material(lens, material("Lens", (0.9, 0.96, 1.0), 0.03, alpha=0.06, double=True))
to_head(lens)

M_pearl = material("Pearl", (0.96, 0.92, 0.86), 0.18)
lobe = base[(base[:, 2] < ez - 0.038) & (np.abs(base[:, 0]) > 0.111) & (base[:, 2] > ez - 0.075) & (base[:, 1] > -0.075)]
for s, name in ((1, "PearlL"), (-1, "PearlR")):
    side = lobe[lobe[:, 0] * s > 0]
    c = side[np.argmax(side[:, 0] * s - side[:, 1] * 0.5)]
    bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=14, radius=0.0052, location=c + [s * 0.002, -0.002, 0])
    o = bpy.context.object
    o.name = name
    o.data.shade_smooth()
    set_material(o, M_pearl)
    to_head(o)

# ---------------------------------------------------------------- clothes
skinner = G.Skinner(suit_skin[:1] + [hands, human])


def loft(rows, name, seg=48):
    """Closed torso-like solid from (z, half width, front y, back y) rows."""
    rows = G.catmull(rows, 40)
    a = np.linspace(0, 2 * np.pi, seg, endpoint=False)
    e = 2 / 2.35
    cs, sn = np.sign(np.cos(a)) * np.abs(np.cos(a)) ** e, np.sign(np.sin(a)) * np.abs(np.sin(a)) ** e
    v = [np.stack([w * cs, (fy + by) / 2 + (by - fy) / 2 * sn, np.full(seg, z)], 1) for z, w, fy, by in rows]
    f = [(i * seg + k, i * seg + (k + 1) % seg, (i + 1) * seg + (k + 1) % seg, (i + 1) * seg + k) for i in range(39) for k in range(seg)]
    f += [tuple(range(seg))[::-1], tuple(39 * seg + k for k in range(seg))]
    return G.mesh_object(name, np.vstack(v), f)


def limb(pts, radii, name, n=36, seg=24):
    p = G.catmull(pts, n)
    r = G.catmull([(x, 0, 0) for x in radii], n)[:, 0]
    v, f, _ = G.sweep(p, np.repeat([[0.1, 0.7, 0.7]], n, 0), r, r, sides=seg)
    o = G.mesh_object(name, v, list(f) + [tuple(range(seg))[::-1], tuple((n - 1) * (seg + 1) + k for k in range(seg))])
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(o.data)
    bm.free()
    return o


TORSO = [(0.86, 0.176, -0.135, 0.105), (0.96, 0.168, -0.136, 0.092), (1.05, 0.143, -0.134, 0.062), (1.14, 0.138, -0.141, 0.054),
         (1.22, 0.142, -0.154, 0.060), (1.29, 0.150, -0.158, 0.076), (1.36, 0.150, -0.128, 0.084), (1.42, 0.112, -0.090, 0.076), (1.462, 0.066, -0.066, 0.056)]
flip = lambda pts, s: [(x * s, y, z) for x, y, z in pts]
SHOULDER = [(0.03, -0.004, 1.425), (0.10, -0.006, 1.415), (0.172, -0.018, 1.385)]


def neck_hole(p, rx, ry, cy=-0.040):
    q = (p[:, 0] / rx) ** 2 + ((p[:, 1] - cy) / ry) ** 2 - 1
    return np.where(p[:, 2] > 1.33, q * 0.05, 1.0)


tee = [loft(TORSO, "t")] + [limb(flip(SHOULDER + [(0.22, -0.02, 1.33)], s), (0.034, 0.040, 0.048, 0.044), "s") for s in (1, -1)]
tee = G.remesh(tee, 0.0085, "Tee", smooth=10, offset=0.004)
G.cut(tee, lambda p: neck_hole(p, 0.068, 0.070, -0.030))
G.cut(tee, lambda p: np.minimum(p[:, 2] - 0.985, 0.19 - np.abs(p[:, 0])))
G.cut(tee, lambda p: np.where(np.abs(p[:, 0]) < 0.12, 1.0, 0.03 - p[:, 1]))

# Keep the tee clear of the cardigan wherever the cardigan covers it.
q = G.coords(tee.data.vertices)
nq = np.array([v.normal[:] for v in tee.data.vertices])
under = S.smoothstep(0.070, 0.095, np.abs(q[:, 0]))
tee.data.vertices.foreach_set("co", (q - nq * (0.009 * under)[:, None]).ravel())
tee.data.update()

sleeve = SHOULDER + [(0.262, -0.020, 1.305), (0.345, -0.024, 1.212), (0.405, -0.094, 1.152), (0.452, -0.152, 1.108)]
CARDI = [(z, w + 0.006 + 0.012 * (z < 1.1), a - 0.008, b + 0.006) for z, w, a, b in TORSO]
card = [loft(CARDI, "c")] + [limb(flip(sleeve, s), (0.038, 0.047, 0.057, 0.0545, 0.0545, 0.053, 0.048), "s", n=48) for s in (1, -1)]
card = G.remesh(card, 0.0080, "Cardigan", smooth=12, offset=0.007)
# soft folds at the elbows and waist
co = G.coords(card.data.vertices)
nor = np.array([v.normal[:] for v in card.data.vertices])
fold = paint.noise(co * [1.0, 1.0, 2.2], 26, 4) - 0.5 + 0.5 * (paint.noise(co * [1, 1, 2.6], 55, 9) - 0.5)
amt = 0.0045 + 0.0060 * np.exp(-((np.linalg.norm(np.stack([np.abs(co[:, 0]), co[:, 1], co[:, 2]], 1) - elbow, axis=1)) / 0.07) ** 2)
card.data.vertices.foreach_set("co", (co + nor * (fold * amt)[:, None]).ravel())
opening = lambda z: np.interp(z, [0.90, 1.05, 1.30, 1.42, 1.47], [0.067, 0.067, 0.069, 0.084, 0.098])
G.cut(card, lambda p: neck_hole(p, 0.074, 0.076, -0.024))
G.cut(card, lambda p: np.maximum(np.abs(p[:, 0]) - opening(p[:, 2]), (p[:, 1] + 0.012)))
G.cut(card, lambda p: p[:, 2] - 0.925)
arm_t = lambda p: (np.stack([np.abs(p[:, 0]), p[:, 1], p[:, 2]], 1) - elbow) @ fd / np.linalg.norm(wrist - elbow)
G.cut(card, lambda p: np.where(np.abs(p[:, 0]) > 0.30, (0.70 - arm_t(p)) * 0.2, 1.0))

loops = G.boundary_loops(card)[:3]
bvh = BVHTree.FromObject(card, bpy.context.evaluated_depsgraph_get())


def edge_normals(p):
    return np.array([(lambda h: h[1][:] if h[0] else (0, -1, 0))(bvh.find_nearest(Vector(q))) for q in p])


bands, front = [], None
for i, (pts, _) in enumerate(loops):
    big = i == 0
    p = G.resample(pts, 460 if big else 96, 10 if big else 6)
    nr = edge_normals(p)
    for _ in range(12):
        nr = 0.5 * nr + 0.25 * (np.roll(nr, 1, 0) + np.roll(nr, -1, 0))
    if big:
        front = (p, nr)
        tan_ = np.roll(p, -1, 0) - np.roll(p, 1, 0)
        in_ = np.cross(tan_, nr)
        in_ /= np.linalg.norm(in_, axis=1)[:, None]
        fr = (p[:, 1] < -0.09) & (np.abs(p[:, 0]) > 0.02)
        in_ *= -np.sign((in_[fr, 0] * p[fr, 0]).sum())
        p = p + in_ * 0.0085 + nr * 0.0030
        front = (p, nr)
        bands.append(G.sweep(p, nr, 0.0140, 0.0056, sides=12, flat=0.55, uv_scale=(1, 14), closed=True))
    else:
        bands.append(G.sweep(p, nr, 0.021, 0.0048, sides=12, flat=0.55, uv_scale=(1, 14), closed=True))
band = G.mesh_object("Bands", *G.merge(bands))

# knit coordinates: around and along the torso or each sleeve, unwrapped per face
co = G.coords(card.data.vertices)
layer = card.data.uv_layers.new(name="UVMap") if not card.data.uv_layers else card.data.uv_layers[0]
side_up = np.cross(fd, [0, 0, 1])
for poly in card.data.polygons:
    ps = co[list(poly.vertices)]
    m = ps.mean(0)
    if abs(m[0]) > 0.19 or (abs(m[0]) > 0.165 and m[2] < 1.36 and m[2] > 1.25):
        s = np.sign(m[0])
        path = np.array(flip(sleeve, s))
        q = ps[:, None] - path[None]
        k = int(np.argmin(np.linalg.norm(m - path, axis=1)))
        k = min(max(k, 1), len(path) - 2)
        d_ = path[k + 1] - path[k - 1]
        d_ /= np.linalg.norm(d_)
        x_ = np.cross(d_, [0, 1, 0]); x_ /= np.linalg.norm(x_)
        y_ = np.cross(d_, x_)
        r_ = ps - path[k]
        ang = np.arctan2(r_ @ y_, r_ @ x_)
        base_v = np.linalg.norm(np.diff(path[: k + 1], axis=0), axis=1).sum()
        uv = np.stack([np.unwrap(ang) * 0.055, base_v + r_ @ d_], 1)
    else:
        if abs(poly.normal.z) > 0.62:
            uv = ps[:, :2]
        else:
            ang = np.unwrap(np.arctan2(ps[:, 1] + 0.04, ps[:, 0]))
            uv = np.stack([ang * 0.15, ps[:, 2]], 1)
    for li, q in zip(poly.loop_indices, uv):
        layer.data[li].uv = q * 18
card.data.shade_smooth()

hk = paint.knit()
M_knit = material("Knit", (0.810, 0.615, 0.280), 0.88, normal=save_image("knit_n", paint.normal_from_height(hk, 3.2), True), strength=0.35, double=True)
M_rib = material("Rib", (0.790, 0.590, 0.255), 0.9, normal=save_image("rib_n", paint.normal_from_height(paint.rib(), 7), True), strength=0.9)
M_tee = material("Cotton", (0.905, 0.880, 0.845), 0.85, normal=save_image("weave_n", paint.normal_from_height(paint.weave(), 1.0), True), strength=0.25, double=True)
set_material(card, M_knit), set_material(band, M_rib), set_material(tee, M_tee)
co = G.coords(tee.data.vertices)
layer = tee.data.uv_layers.new(name="UVMap") if not tee.data.uv_layers else tee.data.uv_layers[0]
for l in tee.data.loops:
    layer.data[l.index].uv = (co[l.vertex_index][0] * 9, co[l.vertex_index][2] * 9)
tee.data.shade_smooth()
# neckline binding
p = G.resample(max((l[0] for l in G.boundary_loops(tee) if l[0][:, 2].mean() > 1.33), key=len), 160, 10)
o_ = p - p.mean(0)
trim = G.mesh_object("Trim", *G.sweep(p, o_ * [1, 1, 0] + [0, 0, 0.06], 0.0062, 0.0022, sides=8, closed=True, uv_scale=(0.2, 9)))
set_material(trim, M_tee)

# buttons down her left edge
bp, bn = front
M_button = material("Button", (0.52, 0.34, 0.24), 0.35)
blist = []
for z in (1.235, 1.145, 1.055, 0.965):
    sel = np.where((bp[:, 0] > 0) & (bp[:, 1] < -0.06))[0]
    i = sel[np.argmin(np.abs(bp[sel, 2] - z))]
    c, nn = bp[i] + bn[i] * 0.0062, bn[i]
    for r, h, k in ((0.0072, 0.0016, 0), (0.0062, 0.0011, 0.0013)):
        tt = np.linspace(0, 2 * np.pi, 20, endpoint=False)
        x_ = np.cross(nn, [0, 0, 1]); x_ /= np.linalg.norm(x_)
        y_ = np.cross(nn, x_)
        rim = [c + nn * (k + a) + x_ * b * np.cos(tt)[:, None] + y_ * b * np.sin(tt)[:, None] for a, b in ((-h, r), (h, r), (h * 1.4, r * 0.72), (h * 0.7, r * 0.62), (h * 0.7, 1e-5))]
        V_ = np.vstack(rim)
        F_ = np.array([(a * 20 + j, a * 20 + (j + 1) % 20, a * 20 + 20 + (j + 1) % 20, a * 20 + 20 + j) for a in range(4) for j in range(20)])
        blist.append((V_, F_, np.zeros((len(V_), 2))))
buttons = G.mesh_object("Buttons", *G.merge(blist))
set_material(buttons, M_button)

# trousers and belt
hips = loft([(0.40, 0.165, -0.11, 0.10), (0.70, 0.172, -0.12, 0.10), (0.80, 0.178, -0.13, 0.112), (0.90, 0.172, -0.136, 0.104), (1.0, 0.156, -0.138, 0.080), (1.012, 0.150, -0.136, 0.075)], "Trousers")
set_material(hips, material("Denim", (0.24, 0.29, 0.40), 0.8))
belt_p = np.stack([0.1575 * np.sign(np.cos(t)) * np.abs(np.cos(t)) ** 0.85, -0.029 + 0.1125 * np.sign(np.sin(t)) * np.abs(np.sin(t)) ** 0.85, np.full(72, 0.998)], 1)
belt = G.mesh_object("Belt", *G.sweep(belt_p, (belt_p - [0, -0.029, 0.998]), 0.0135, 0.003, sides=8, flat=0.5, closed=True))
set_material(belt, material("Leather", (0.30, 0.17, 0.11), 0.5))
bt = np.linspace(0, 2 * np.pi, 40, endpoint=False)
sq = lambda a: np.sign(a) * np.abs(a) ** 0.5
bk = np.stack([0.020 * sq(np.cos(bt)), np.full(40, -0.1465), 0.998 + 0.0155 * sq(np.sin(bt))], 1)
buckle = G.mesh_object("Buckle", *G.sweep(bk, np.repeat([[0, -1, 0]], 40, 0), 0.0019, 0.0016, sides=8, closed=True))
set_material(buckle, material("Brass", (0.72, 0.58, 0.40), 0.3, 0.9))
D.remove(suit)
for o in (card, tee, band, trim, buttons, hips, belt, buckle):
    skinner.apply(o, arm, 10 if o in (card, tee, hips) else 2)

# ---------------------------------------------------------------- contact shading
bpy.context.view_layer.update()
dg = bpy.context.evaluated_depsgraph_get()
solid = [o for o in D if o.type == "MESH" and o.name not in ("Lenses", "Lashes")]
VV, FF, k0 = [], [], 0
for o in solid:
    mw = o.matrix_world
    VV += [mw @ v.co for v in o.data.vertices]
    FF += [[i + k0 for i in p.vertices] for p in o.data.polygons]
    k0 += len(o.data.vertices)
world = BVHTree.FromPolygons(VV, FF)
rng = np.random.default_rng(0)
dirs = rng.normal(size=(28, 3))
dirs /= np.linalg.norm(dirs, axis=1)[:, None]
for o in solid:
    if os.environ.get("FAST") and o.name != "Hair":
        continue
    if o.name in ("EyeL", "EyeR", "Teeth", "Tongue", "Glasses"):
        continue
    mw, mr = o.matrix_world, o.matrix_world.to_3x3()
    ao = np.empty(len(o.data.vertices))
    for i, v in enumerate(o.data.vertices):
        if os.environ.get('FAST'):
            ao[i] = 1
            continue
        nw = (mr @ v.normal).normalized()
        p0 = mw @ v.co + nw * 0.0025
        hit = 0.0
        for d_ in dirs:
            d_ = Vector(d_)
            c_ = d_.dot(nw)
            if c_ < 0:
                d_, c_ = -d_, -c_
            h = world.ray_cast(p0, d_, 0.11)
            if h[0]:
                hit += (1 - h[3] / 0.11) ** 0.7
        ao[i] = 1 - hit / len(dirs)
    e = np.array([ed.vertices[:] for ed in o.data.edges])
    for _ in range(3):
        acc, cnt = ao.copy(), np.ones(len(ao))
        np.add.at(acc, e[:, 0], ao[e[:, 1]]), np.add.at(acc, e[:, 1], ao[e[:, 0]]), np.add.at(cnt, e.ravel(), 1)
        ao = acc / cnt
    ao = np.clip(ao * 1.12, 0, 1) ** 1.25
    if o.name in ('Bands', 'Trim', 'Buttons', 'Belt', 'Buckle'):
        ao = 0.80 + 0.20 * ao  # half buried in the cloth they edge
    if o.name == 'Hair':
        ao = (0.62 + 0.38 * ao) * groove
    skinny = o.name in ("Face", "Hands")
    tint = np.stack([ao ** (0.55 if skinny else 0.9), ao, ao ** (1.05 if skinny else 1.05)], 1)
    tint = 0.18 + 0.82 * tint
    ca = o.data.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
    ca.data.foreach_set("color", np.hstack([tint, np.ones((len(ao), 1))]).ravel())
    for m in o.data.materials:
        nt = m.node_tree
        if "ao" in nt.nodes:
            continue
        bs = nt.nodes["Principled BSDF"]
        at = nt.nodes.new("ShaderNodeVertexColor")
        at.name, at.layer_name = "ao", "Color"
        mx = nt.nodes.new("ShaderNodeMix")
        mx.data_type, mx.blend_type = "RGBA", "MULTIPLY"
        mx.inputs[0].default_value = 1
        inp = bs.inputs["Base Color"]
        if inp.is_linked:
            nt.links.new(inp.links[0].from_socket, mx.inputs[6])
        else:
            mx.inputs[6].default_value = inp.default_value
        nt.links.new(at.outputs[0], mx.inputs[7])
        nt.links.new(mx.outputs[2], inp)

for o in D:
    if o.type == "MESH":
        print(f"{o.name:12} {len(o.data.vertices):6} verts {len(o.data.polygons):6} polys")

bpy.ops.object.select_all(action="SELECT")
bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", export_animations=False, export_morph_normal=False, export_vertex_color="ACTIVE",
                          export_all_vertex_colors=False, export_image_format="AUTO", export_yup=True, export_tangents=True, export_def_bones=False)
if PREVIEW:
    import preview
    preview.render(arm, PREVIEW)
