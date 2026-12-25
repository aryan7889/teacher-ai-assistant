"""Renders the classroom behind the teacher: python3 classroom.py out.png [width] [samples]"""
import math, os, sys, tempfile
import bpy
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT, W, SPP = sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 640, int(sys.argv[3]) if len(sys.argv) > 3 else 24
bpy.ops.wm.read_factory_settings(use_empty=True)
sc, ops = bpy.context.scene, bpy.ops.mesh
rng = np.random.default_rng(4)
tmp = tempfile.mkdtemp()


def mat(rgb, rough=0.6, emit=0, image=None, trans=0):
    m = bpy.data.materials.new("m")
    m.use_nodes = True
    t = m.node_tree
    b = t.nodes["Principled BSDF"]
    lin = tuple(((c / 255 + 0.055) / 1.055) ** 2.4 for c in rgb) + (1,)
    b.inputs["Base Color"].default_value, b.inputs["Roughness"].default_value = lin, rough
    b.inputs["Subsurface Weight"].default_value = trans
    if image:
        n = t.nodes.new("ShaderNodeTexImage")
        n.image = bpy.data.images.load(image)
        t.links.new(n.outputs[0], b.inputs["Base Color"])
    if emit:
        b.inputs["Emission Color"].default_value, b.inputs["Emission Strength"].default_value = lin, emit
        if image:
            t.links.new(n.outputs[0], b.inputs["Emission Color"])
    return m


def put(o, m, bevel=0.0):
    o.data.materials.append(m)
    if bevel:
        b = o.modifiers.new("b", "BEVEL")
        b.width, b.segments = bevel, 3
        o.data.shade_smooth()
    return o


def box(x, y, z, sx, sy, sz, m, rot=0, bevel=0.006):
    ops.primitive_cube_add(size=1, location=(x, y, z), rotation=(0, 0, rot))
    o = bpy.context.object
    o.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return put(o, m, bevel)


def ball(x, y, z, r, m, s=(1, 1, 1)):
    ops.primitive_uv_sphere_add(radius=r, location=(x, y, z), segments=28, ring_count=18)
    o = bpy.context.object
    o.scale = s
    o.data.shade_smooth()
    return put(o, m)


def tube(x, y, z, r, h, m, r2=None):
    ops.primitive_cone_add(radius1=r, radius2=r if r2 is None else r2, depth=h, location=(x, y, z), vertices=40)
    return put(bpy.context.object, m, 0.004)


def leaves(x, y, z, n, spread, size, up=0.6, tones=((92, 148, 66), (120, 172, 82), (70, 124, 58))):
    ms = [mat(t, 0.5, trans=0.15) for t in tones]
    v = np.array([(0, 0, 0), (0.28, 0.35, 0.06), (0.22, 0.75, 0.05), (0, 1.1, -0.05), (-0.22, 0.75, 0.05), (-0.28, 0.35, 0.06), (0, 0.5, 0)])
    f = [(0, 1, 6), (1, 2, 6), (2, 3, 6), (3, 4, 6), (4, 5, 6), (5, 0, 6)]
    me = bpy.data.meshes.new("leaf")
    me.from_pydata(v.tolist(), [], f)
    for i in range(n):
        d = rng.normal(0, 1, 3) * [1, 1, up]
        o = bpy.data.objects.new("leaf", me.copy())
        o.location = np.array([x, y, z]) + d * spread * 0.5
        o.rotation_euler = (rng.uniform(-0.6, 1.0), rng.uniform(-0.6, 0.6), rng.uniform(0, 6.28))
        o.scale = [size * rng.uniform(0.7, 1.3)] * 3
        o.data.materials.append(ms[i % 3])
        sc.collection.objects.link(o)


def picture(kind, w=300, h=230):
    im = Image.new("RGB", (w, h), (250, 247, 238))
    d = ImageDraw.Draw(im)
    if kind == "house":
        d.rectangle((0, 160, w, h), fill=(128, 186, 98)); d.rectangle((0, 0, w, 160), fill=(168, 212, 236))
        d.rectangle((110, 100, 200, 180), fill=(222, 96, 76)); d.polygon([(98, 102), (155, 56), (212, 102)], fill=(178, 66, 56)); d.ellipse((24, 20, 66, 62), fill=(250, 206, 72))
        d.rectangle((144, 138, 166, 180), fill=(250, 226, 170))
    elif kind == "tree":
        d.rectangle((0, 175, w, h), fill=(140, 192, 100)); d.rectangle((140, 110, 162, 190), fill=(142, 96, 62)); d.ellipse((90, 32, 212, 140), fill=(232, 158, 66)); d.ellipse((226, 20, 268, 62), fill=(250, 206, 72))
    elif kind == "rainbow":
        for i, c in enumerate([(224, 84, 76), (240, 156, 66), (248, 210, 84), (116, 184, 104), (96, 160, 214), (146, 112, 188)]):
            d.arc((40 + i * 13, 50 + i * 13, w - 40 - i * 13, 330 - i * 13), 180, 360, fill=c, width=14)
        d.ellipse((20, 170, 100, 212), fill=(255, 255, 255)); d.ellipse((200, 170, 280, 212), fill=(255, 255, 255))
        im = Image.composite(im, Image.new("RGB", (w, h), (198, 226, 242)), Image.new("L", (w, h), 215))
    elif kind == "flowers":
        for i in range(7):
            x, y = 40 + i * 37, 90 + (i % 3) * 26
            d.line((x, y, x, 215), fill=(92, 152, 82), width=6)
            for a in range(6):
                d.ellipse((x + 15 * math.cos(a) - 9, y + 15 * math.sin(a) - 9, x + 15 * math.cos(a) + 9, y + 15 * math.sin(a) + 9), fill=[(236, 116, 128), (246, 180, 80), (146, 120, 204)][i % 3])
            d.ellipse((x - 7, y - 7, x + 7, y + 7), fill=(255, 224, 120))
    elif kind == "map":
        d.rectangle((0, 0, w, h), fill=(142, 196, 222))
        for cx, cy, rx, ry in ((70, 70, 44, 30), (92, 140, 20, 38), (160, 62, 30, 20), (165, 120, 26, 38), (225, 66, 52, 32), (252, 152, 22, 14)):
            pts = [(cx + rx * (0.8 + 0.3 * rng.random()) * math.cos(a), cy + ry * (0.8 + 0.3 * rng.random()) * math.sin(a)) for a in np.linspace(0, 6.28, 16)]
            d.polygon(pts, fill=(168, 196, 116))
    p = f"{tmp}/{kind}.png"
    im.filter(ImageFilter.GaussianBlur(1)).save(p)
    return p


def paper(kind, x, z, w, y=4.46, tilt=0.0, ratio=0.77):
    ops.primitive_plane_add(size=1, location=(x, y, z), rotation=(math.pi / 2, tilt, 0))
    o = bpy.context.object
    o.scale = (w, w * ratio, 1)
    return put(o, mat((255, 255, 255), 0.8, image=picture(kind)))


wood, pale, dark = mat((196, 140, 84), 0.45), mat((222, 176, 118), 0.5), mat((132, 86, 52), 0.5)
wall, cream, teal, white = mat((240, 218, 176), 0.9), mat((250, 240, 220), 0.7), mat((116, 164, 146), 0.8), mat((250, 248, 242), 0.45)

# room
box(0, 2, -0.02, 11, 9, 0.04, mat((200, 150, 100), 0.35), bevel=0)
for i in range(26):
    box(-4.5 + i * 0.36, 2, 0.001, 0.008, 9, 0.004, dark, bevel=0)
box(0, 4.55, 1.7, 11, 0.1, 3.6, wall, bevel=0)
box(0, 4.485, 0.50, 11, 0.04, 1.0, teal, bevel=0)
box(0, 4.47, 1.02, 11, 0.06, 0.06, white)
box(0, 2, 3.42, 11, 9, 0.05, cream, bevel=0)
box(-4.4, 2, 1.7, 0.1, 9, 3.6, wall, bevel=0)

# right wall with tall windows
RX = 2.22
for y0, y1 in ((-2.5, 1.95), (4.28, 4.6)):
    box(RX, (y0 + y1) / 2, 1.7, 0.16, y1 - y0, 3.6, wall, bevel=0)
box(RX, 3.11, 0.42, 0.16, 2.5, 0.84, wall, bevel=0)
box(RX, 3.11, 3.16, 0.16, 2.5, 0.6, wall, bevel=0)
box(RX - 0.10, 3.11, 0.86, 0.30, 2.5, 0.05, white)
for y in (1.97, 2.74, 3.50, 4.26):
    box(RX, y, 1.86, 0.09, 0.06, 2.0, white)
for z in (0.92, 1.62, 2.28, 2.86):
    box(RX, 3.11, z, 0.08, 2.4, 0.045, white)
# garden outside
sky = mat((168, 214, 246), 1, emit=2.6)
box(9.5, 6, 3, 0.1, 24, 12, sky, bevel=0)
leaves(4.6, 6.2, 2.0, 900, 1.5, 0.24, 0.8), leaves(4.0, 4.6, 0.8, 500, 1.2, 0.20, 0.5), leaves(5.6, 8.2, 2.6, 700, 1.7, 0.30, 0.8)
box(5.2, 5, 0.1, 5, 16, 0.1, mat((134, 178, 92), 0.9), bevel=0)

# chalkboard
box(-0.25, 4.45, 1.98, 2.5, 0.05, 1.35, wood)
box(-0.25, 4.425, 1.98, 2.36, 0.03, 1.21, mat((52, 78, 68), 0.75), bevel=0.002)
box(-0.25, 4.38, 1.30, 2.3, 0.12, 0.03, wood)

# drawings, map and bunting
paper("house", -2.05, 2.22, 0.52, tilt=0.04), paper("tree", -2.02, 1.66, 0.46, tilt=-0.05), paper("flowers", -2.72, 1.95, 0.50, tilt=0.03)
paper("rainbow", 1.55, 2.32, 0.60, tilt=-0.03), paper("map", 1.60, 1.68, 0.66)
flags = [mat(c, 0.7) for c in ((226, 104, 84), (246, 190, 84), (104, 176, 196), (150, 124, 190), (124, 180, 112))]
for x0, x1, z0 in ((-4.2, -0.6, 3.12), (-0.6, 3.0, 3.12)):
    for i in range(11):
        t = (i + 0.5) / 11
        x, z = x0 + (x1 - x0) * t, z0 - 0.42 * 4 * t * (1 - t)
        me = bpy.data.meshes.new("flag")
        me.from_pydata([(-0.12, 0, 0), (0.12, 0, 0), (0, -0.02, -0.27)], [], [(0, 1, 2)])
        o = bpy.data.objects.new("flag", me)
        o.location, o.rotation_euler = (x, 4.12, z), (0.1, 0.55 * (0.5 - t) * -1, rng.uniform(-0.2, 0.2))
        o.data.materials.append(flags[i % 5])
        sc.collection.objects.link(o)

# shelves with books and things
box(-1.0, 4.18, 0.93, 6.4, 0.46, 0.05, pale), box(-1.0, 4.18, 0.48, 6.4, 0.44, 0.04, pale), box(-1.0, 4.18, 0.05, 6.4, 0.44, 0.06, pale)
for i in range(8):
    box(-4.18 + i * 0.908, 4.18, 0.48, 0.045, 0.44, 0.90, pale)
books = [mat(c, 0.6) for c in ((206, 88, 72), (70, 118, 168), (238, 184, 82), (96, 152, 112), (238, 226, 204), (136, 100, 160), (222, 132, 84))]
for shelf in (0.51, 0.09):
    for i in range(7):
        x = -4.12 + i * 0.908
        while x < -4.12 + i * 0.908 + rng.uniform(0.45, 0.8):
            w, h = rng.uniform(0.03, 0.065), rng.uniform(0.24, 0.34)
            box(x + w / 2, 4.10, shelf + h / 2, w * 0.94, 0.26, h, books[rng.integers(7)], bevel=0.003)
            x += w
tube(1.62, 4.12, 0.98, 0.10, 0.04, dark), tube(1.62, 4.12, 1.03, 0.015, 0.1, dark)
ball(1.62, 4.12, 1.22, 0.165, mat((255, 255, 255), 0.4, image=picture("map")))
fur = mat((186, 134, 84), 0.95)
for dx, dz, r in ((0, 0.13, 0.12), (0, 0.32, 0.09), (-0.07, 0.40, 0.035), (0.07, 0.40, 0.035), (-0.10, 0.18, 0.045), (0.10, 0.18, 0.045), (-0.07, 0.04, 0.05), (0.07, 0.04, 0.05)):
    ball(-1.95 + dx, 4.05, 0.95 + dz, r, fur)
for x, h, c in ((-2.95, 0.22, (222, 140, 96)), (0.98, 0.18, (246, 240, 226)), (1.98, 0.16, (110, 160, 170))):
    tube(x, 4.12, 0.955 + h / 2, 0.075, h, mat(c, 0.6), 0.10)
    leaves(x, 4.12, 0.955 + h + 0.17, 130, 0.22, 0.13)
for y in (2.45, 3.12, 3.75):  # window sill plants
    tube(RX - 0.16, y, 0.98, 0.07, 0.18, mat((214, 132, 90), 0.7), 0.09)
    leaves(RX - 0.18, y, 1.22, 120, 0.20, 0.12)
for i in range(4):
    box(-1.2 + 0.02 * i, 4.08, 0.975 + i * 0.045, 0.32, 0.22, 0.04, books[i], rot=0.1 * i)

# desks and chairs, thrown out of focus
blue = mat((70, 104, 150), 0.5)
for x, y in ((-2.3, 2.5), (1.35, 2.5), (-2.9, 1.3)):
    box(x, y, 0.70, 1.1, 0.62, 0.04, pale, bevel=0.015)
    for dx in (-0.48, 0.48):
        for dy in (-0.25, 0.25):
            box(x + dx, y + dy, 0.34, 0.035, 0.035, 0.68, blue)
    box(x - 0.15, y - 0.05, 0.735, 0.30, 0.22, 0.03, books[int(rng.integers(7))], rot=0.3)
    tube(x + 0.32, y + 0.08, 0.78, 0.04, 0.12, mat((236, 120, 92), 0.5))
    for k in range(5):
        tube(x + 0.32 + rng.uniform(-0.02, 0.02), y + 0.08 + rng.uniform(-0.02, 0.02), 0.86, 0.005, 0.16, flags[k])

# light: warm sun through the windows, soft sky fill
s = bpy.data.lights.new("sun", "SUN")
s.energy, s.angle, s.color = 6.5, math.radians(2.0), (1, 0.84, 0.62)
so = bpy.data.objects.new("sun", s)
so.rotation_euler = (math.radians(38), math.radians(52), math.radians(8))
sc.collection.objects.link(so)
for loc, size, e, col, rot in (((2.05, 3.1, 1.9), 2.0, 120, (0.92, 0.96, 1), (0, math.radians(90), 0)), ((0, 0.4, 3.3), 3.6, 95, (1, 0.93, 0.82), (0, 0, 0))):
    l = bpy.data.lights.new("a", "AREA")
    l.size, l.energy, l.color = size, e, col
    o = bpy.data.objects.new("a", l)
    o.location, o.rotation_euler = loc, rot
    sc.collection.objects.link(o)
w = bpy.data.worlds.new("w")
sc.world = w
w.use_nodes = True
w.node_tree.nodes["Background"].inputs[0].default_value, w.node_tree.nodes["Background"].inputs[1].default_value = (1, 0.93, 0.82, 1), 0.35

c = bpy.data.cameras.new("c")
c.lens, c.sensor_width = 24, 36
c.dof.use_dof, c.dof.focus_distance, c.dof.aperture_fstop = True, 1.7, 0.42
cam = bpy.data.objects.new("c", c)
cam.location, cam.rotation_euler = (0, -0.2, 1.55), (math.radians(90.5), 0, 0)
sc.collection.objects.link(cam)
sc.camera = cam
sc.render.engine = "CYCLES"
sc.cycles.samples, sc.cycles.use_denoising = SPP, True
sc.render.resolution_x, sc.render.resolution_y = W, W * 10 // 16
sc.view_settings.view_transform = "AgX"
sc.view_settings.look = "AgX - Medium High Contrast"
sc.view_settings.exposure = 0.35
sc.render.filepath = os.path.abspath(OUT)
bpy.ops.render.render(write_still=True)

# Final grade: a touch cooler and richer, so her cardigan and skin stay the warmest things on screen.
img = np.asarray(Image.open(OUT).convert("RGB")).astype(float) / 255
img = img ** 1.08 * np.array([0.955, 0.985, 1.07])
grey = img.mean(2, keepdims=True)
Image.fromarray((np.clip(grey + (img - grey) * 1.08, 0, 1) * 255).astype(np.uint8)).save(os.path.splitext(OUT)[0] + ".webp", quality=84)
