"""Quick Cycles stills for judging the sculpt."""
import math, bpy


def render(arm, folder, res=(520, 640)):
    D, sc = bpy.data.objects, bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.samples, sc.cycles.use_denoising = 24, True
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.view_settings.view_transform = "Standard"
    w = bpy.data.worlds.new("w")
    sc.world = w
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (0.80, 0.86, 1, 1)
    w.node_tree.nodes["Background"].inputs[1].default_value = 0.75
    for loc, rot, e, col in (((0.9, -1.3, 2.3), (55, 0, 35), 26, (1, 0.93, 0.84)), ((-0.9, 0.9, 2.3), (-50, 0, 40), 26, (1, 0.9, 0.75))):
        l = bpy.data.lights.new("k", "AREA")
        l.energy, l.size, l.color = e, 0.8, col
        o = D.new("k", l)
        o.location, o.rotation_euler = loc, [math.radians(a) for a in rot]
        sc.collection.objects.link(o)
    c = bpy.data.cameras.new("c")
    c.lens = 85
    cam = D.new("c", c)
    sc.collection.objects.link(cam)
    sc.camera = cam

    def shot(i, loc, rz=0, **keys):
        for o in D:
            if o.type == "MESH" and o.data.shape_keys:
                for k in o.data.shape_keys.key_blocks[1:]:
                    k.value = keys.get(k.name, 0)
        cam.location, cam.rotation_euler = loc, (math.pi / 2, 0, math.radians(rz))
        sc.render.filepath = f"{folder}/x{i}.png"
        bpy.ops.render.render(write_still=True)

    smile = dict(mouthSmileLeft=0.2, mouthSmileRight=0.2)
    shot(0, (0, -1.35, 1.70), **smile)
    shot(1, (0.85, -1.05, 1.70), 39, jawOpen=0.35, **smile)
    shot(2, (0, -3.0, 1.42), **smile)
    shot(3, (0, -1.35, 1.70), eyeBlinkLeft=1, eyeBlinkRight=1, viseme_O=1)
