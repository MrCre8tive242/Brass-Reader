"""Shared parts for the instrument pictures: tubes, bells, valves, metals and a photo-studio light set (Blender's bpy).

Units are centimetres. The instrument lies along X (mouthpiece left, bell right), Z is up, the camera looks along +Y
from a little above and to the bell side, without perspective, so a slide moved along X moves in a straight line.
"""
import bpy, math, json
from mathutils import Vector, Matrix

MAT = {}
VALVES = []          # filled in by valve(): where each button's top is when up and when pressed, and the top of its casing

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MAT.clear(); VALVES.clear()

# ---------- materials ----------

def _mat(name, color, metallic=1.0, rough=0.15, coat=0.0, coat_rough=0.05, bump=0.0, spec=0.5):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Metallic'].default_value = metallic
    b.inputs['Roughness'].default_value = rough
    b.inputs['Coat Weight'].default_value = coat
    b.inputs['Coat Roughness'].default_value = coat_rough
    b.inputs['Specular IOR Level'].default_value = spec
    if bump:
        nt = m.node_tree
        n = nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 60
        bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = bump; bp.inputs['Distance'].default_value = 0.02
        nt.links.new(n.outputs['Fac'], bp.inputs['Height']); nt.links.new(bp.outputs['Normal'], b.inputs['Normal'])
    return m

def mat(name):
    if name in MAT: return MAT[name]
    MAT[name] = {
        'brass': lambda: _mat('brass', (0.96, 0.60, 0.16), rough=0.10, coat=0.6),
        'brassIn': lambda: _mat('brassIn', (0.95, 0.52, 0.12), rough=0.17, coat=0.3),
        'silver': lambda: _mat('silver', (0.90, 0.90, 0.89), rough=0.09),
        'nickel': lambda: _mat('nickel', (0.76, 0.80, 0.85), rough=0.16),
        'pearl': lambda: _mat('pearl', (0.92, 0.90, 0.86), metallic=0.0, rough=0.18, coat=1.0),
        'black': lambda: _mat('black', (0.012, 0.011, 0.012), metallic=0.0, rough=0.33, coat=0.35, coat_rough=0.12, bump=0.05),
        'hard': lambda: _mat('hard', (0.010, 0.010, 0.011), metallic=0.0, rough=0.12, coat=1.0),
        'cork': lambda: _mat('cork', (0.45, 0.27, 0.13), metallic=0.0, rough=0.85, bump=0.5),
        'felt': lambda: _mat('felt', (0.55, 0.04, 0.05), metallic=0.0, rough=0.95),
        'pad': lambda: _mat('pad', (0.52, 0.33, 0.18), metallic=0.0, rough=0.8),
        'reed': lambda: _mat('reed', (0.80, 0.62, 0.34), metallic=0.0, rough=0.6),
        'dark': lambda: _mat('dark', (0.01, 0.01, 0.012), metallic=0.0, rough=0.9),
    }[name]()
    return MAT[name]

def _finish(o, m, smooth=True):
    bpy.context.collection.objects.link(o)
    o.data.materials.append(mat(m) if isinstance(m, str) else m)
    if smooth and o.type == 'MESH':
        for p in o.data.polygons: p.use_smooth = True
    return o

# ---------- shapes ----------

def fillet(pts, r, step=6.0):
    """Round the corners of a line of points: r is one bend radius, or one per inner corner. Returns a dense line."""
    P = [Vector(p) for p in pts]
    n = len(P) - 2
    R = r if isinstance(r, (list, tuple)) else [r] * n
    out = [P[0]]
    for i in range(1, len(P) - 1):
        a, b, c = P[i - 1], P[i], P[i + 1]
        u, v = (a - b).normalized(), (c - b).normalized()
        ang = u.angle(v)
        if ang > math.pi - 1e-3 or R[i - 1] <= 0: out.append(b); continue
        t = R[i - 1] / math.tan(ang / 2)
        t = min(t, (a - b).length * 0.5 if 1 < i else (a - b).length * 0.999, (c - b).length * 0.5 if i < len(P) - 2 else (c - b).length * 0.999)
        rad = t * math.tan(ang / 2)
        cen = b + (u + v).normalized() * (rad / math.sin(ang / 2))
        s, e = b + u * t - cen, b + v * t - cen
        tot = math.pi - ang
        k = max(4, int(math.degrees(tot) / step))
        ax = s.cross(e).normalized()
        for j in range(k + 1): out.append(cen + Matrix.Rotation(tot * j / k, 3, ax) @ s)
    out.append(P[-1])
    return out

def u_turn(x0, x1, z0, z1, y0=0.0, y1=None):
    """A slide crook: from (x0,z0) out to x1 and back to (x0,z1), bent as one half circle (corners at half the height)."""
    y1 = y0 if y1 is None else y1
    return [(x0, y0, z0), (x1, y0, z0), (x1, y1, z1), (x0, y1, z1)]

def tube(pts, r, m='brass', bend=None, caps=True, res=14, fine=1.2):
    """A pipe of radius r along the points. r may be (start, end) for a tapering pipe, or a function of 0..1."""
    line = fillet(pts, bend) if bend else [Vector(p) for p in pts]
    # points close together so that long straight runs taper evenly
    dense = [line[0]]
    for a, b in zip(line, line[1:]):
        L = (b - a).length
        if L < 1e-6: continue
        k = max(1, int(L / fine))
        dense += [a.lerp(b, j / k) for j in range(1, k + 1)]
    acc = [0.0]
    for a, b in zip(dense, dense[1:]): acc.append(acc[-1] + (b - a).length)
    f = r if callable(r) else ((lambda t: r[0] + (r[1] - r[0]) * t) if isinstance(r, tuple) else (lambda t: r))
    cu = bpy.data.curves.new('tube', 'CURVE'); cu.dimensions = '3D'
    sp = cu.splines.new('POLY'); sp.points.add(len(dense) - 1)
    for p, d, s in zip(sp.points, dense, acc): p.co = (*d, 1); p.radius = f(s / acc[-1])
    sp.use_smooth = True
    cu.bevel_depth = 1.0; cu.bevel_resolution = res; cu.use_fill_caps = caps; cu.twist_mode = 'MINIMUM'
    return _finish(bpy.data.objects.new('tube', cu), m)

def lathe(profile, origin=(0, 0, 0), axis=(1, 0, 0), m='brass', seg=96, sharp=35):
    """Spin a profile of (distance along the axis, radius) round the axis."""
    ax = Vector(axis).normalized()
    rot = Vector((0, 0, 1)).rotation_difference(ax).to_matrix()
    o = Vector(origin); vs, fs = [], []
    for d, r in profile:
        for k in range(seg):
            a = 2 * math.pi * k / seg
            vs.append(o + rot @ Vector((max(r, 1e-4) * math.cos(a), max(r, 1e-4) * math.sin(a), d)))
    for i in range(len(profile) - 1):
        for k in range(seg):
            j = (k + 1) % seg
            fs.append((i * seg + k, i * seg + j, (i + 1) * seg + j, (i + 1) * seg + k))
    me = bpy.data.meshes.new('lathe'); me.from_pydata(vs, [], fs); me.update()
    ob = _finish(bpy.data.objects.new('lathe', me), m)
    me.set_sharp_from_angle(angle=math.radians(sharp))
    return ob

def rod(a, b, r, m='brass', ball=0.0):
    a, b = Vector(a), Vector(b); L = (b - a).length; c = min(r * 0.25, L * 0.2)
    o = lathe([(0, 0), (0, r - c), (c, r), (L - c, r), (L, r - c), (L, 0)], a, b - a, m, seg=40)
    if ball:
        for p in (a, b): sphere(p, ball, m)
    return o

def sphere(c, r, m='brass', scale=(1, 1, 1)):
    n = 24
    o = lathe([(-r * math.cos(math.pi * i / n), r * math.sin(math.pi * i / n)) for i in range(n + 1)], (0, 0, 0), (0, 0, 1), m, seg=48, sharp=180)
    o.scale = scale; o.location = c
    return o

def ring(x, r, w=0.5, h=0.16, at=(0, 0, 0), axis=(1, 0, 0), m='brass'):
    """A ferrule: a rounded band round a pipe of radius r, w wide, standing h proud of it, centred at `at` + x along the axis."""
    c = min(w * 0.3, h)
    return lathe([(x - w/2, r * 0.98), (x - w/2, r + h - c), (x - w/2 + c, r + h), (x + w/2 - c, r + h), (x + w/2, r + h - c), (x + w/2, r * 0.98)], at, axis, m)

def ferrule(p, d, r, L=1.6, m='brass'):
    """The sleeve where a slide leg goes in: starts at p, runs L along d, with a beaded rim at its far end."""
    d = Vector(d).normalized()
    lathe([(0, r), (0, r * 1.14), (L * 0.8, r * 1.14), (L * 0.82, r * 1.3), (L * 0.94, r * 1.34), (L, r * 1.26), (L, r)], p, d, m)

def plate(outline, y, t, m='brass', bevel=0.05):
    """A flat piece cut from an outline in the X-Z plane, t thick, at depth y."""
    cu = bpy.data.curves.new('plate', 'CURVE'); cu.dimensions = '2D'; cu.fill_mode = 'BOTH'
    sp = cu.splines.new('POLY'); sp.points.add(len(outline) - 1)
    for p, q in zip(sp.points, outline): p.co = (q[0], q[1], 0, 1)
    sp.use_cyclic_u = True; cu.extrude = t / 2; cu.bevel_depth = bevel; cu.bevel_resolution = 3
    o = _finish(bpy.data.objects.new('plate', cu), m); o.rotation_euler = (math.pi / 2, 0, 0); o.location = (0, y, 0)
    return o

def bell(x0, x1, r0, r1, m='brass', y=0.0, z=0.0, flare=0.62, power=0.72, wall=0.07, inner=None, axis=(1, 0, 0), origin=None, rim=0.17):
    """A flaring bell: a long gentle cone that opens fast near the rim (Bessel horn: r grows as distance-from-rim to a negative power)."""
    L = x1 - x0; n = 90
    # r = B / (d + d0)^power, with d the distance back from the rim; d0 set so that the ends come out right
    lo, hi = 1e-6, L * 50
    for _ in range(80):
        mid = math.sqrt(lo * hi)
        if ((L + mid) / mid) ** power > r1 / r0: lo = mid
        else: hi = mid
    d0 = math.sqrt(lo * hi); B = r1 * d0 ** power
    out = []
    for i in range(n + 1):
        d = L * (1 - i / n) ** 2.2
        out.append((L - d, B / (d + d0) ** power))
    o = origin or (x0, y, z)
    xs = out + [(L + rim * 0.6, r1 + rim * 0.1), (L + rim * 0.9, r1 - rim * 0.4), (L + rim * 0.5, r1 - rim * 1.0)]
    lathe(xs, o, axis, m, seg=160, sharp=60)
    ins = [(L + rim * 0.5, r1 - rim * 1.0)] + [(a, max(b - wall, 0.05)) for a, b in reversed(out)]
    lathe(ins, o, axis, inner or ('brassIn' if m == 'brass' else m), seg=160, sharp=60)
    ax = Vector(axis).normalized(); c = Vector(o) + ax * L
    tor = [(rim * math.cos(a) , r1 + rim * 0.0 + rim * math.sin(a)) for a in [2 * math.pi * k / 20 for k in range(21)]]
    lathe(tor, c, axis, m, seg=160, sharp=180)
    return out

def mouthpiece(x, z, y=0.0, k=1.0, m='silver'):
    """Rim at x, shank to the right. k = 1 is a trumpet mouthpiece (8.7 cm long)."""
    P = [(0.35, 0.05), (0.32, 0.45), (0.12, 0.78), (0.02, 0.95), (0.0, 1.15), (0.1, 1.31), (0.32, 1.36), (0.55, 1.33), (0.8, 1.30), (1.6, 1.24), (2.1, 1.08), (2.55, 0.78), (2.9, 0.55), (3.1, 0.52), (3.25, 0.58), (3.4, 0.58), (3.55, 0.47), (4.3, 0.42), (8.6, 0.50), (8.7, 0.48), (8.7, 0.3)]
    lathe([(a * k, b * k) for a, b in P], (x, y, z), (1, 0, 0), m, sharp=50)

def knurl(c, r, h, m, teeth=44):
    o = lathe([(0, 0), (0, r - 0.03), (0.04, r), (h - 0.04, r), (h, r - 0.03), (h, 0)], c, (0, 0, 1), m, seg=teeth * 2, sharp=20)
    for i, v in enumerate(o.data.vertices):
        if i % 2: v.co.x = c[0] + (v.co.x - c[0]) * 0.965; v.co.y = c[1] + (v.co.y - c[1]) * 0.965
    return o

STROKE = 1.7

def valve(x, y, ztop, zbot, r, down=False, body='brass', mid='nickel', button='pearl', trim=None, stroke=STROKE, stem=None):
    """One piston valve. Returns the centre of the finger button's top (up position) for the number label."""
    trim = trim or body; H = ztop - zbot
    # casing: nickel upper half, body-metal lower half, a band where they meet
    lathe([(0, r), (H * 0.52, r)], (x, y, zbot), (0, 0, 1), body)
    lathe([(0, r * 0.985), (H * 0.48, r * 0.985)], (x, y, zbot + H * 0.52), (0, 0, 1), mid)
    ring(0, r, 0.35, 0.10, (x, y, zbot + H * 0.52), (0, 0, 1), body)
    ring(0, r, 0.22, 0.07, (x, y, zbot + H * 0.30), (0, 0, 1), body)
    # caps
    knurl((x, y, ztop - 0.05), r * 1.13, 0.62, trim); lathe([(0, r * 1.05), (0.18, r * 0.95), (0.28, r * 0.55), (0.28, 0.3)], (x, y, ztop + 0.57), (0, 0, 1), trim)
    lathe([(0, r * 1.05), (-0.12, r * 1.13), (-0.7, r * 1.13), (-0.85, r * 1.0), (-0.95, r * 0.62), (-1.15, r * 0.5), (-1.2, 0)], (x, y, zbot), (0, 0, 1), trim)
    knurl((x, y, zbot - 0.62), r * 1.15, 0.4, trim)
    # stem, felt and finger button
    up = 0.0 if down else stroke
    z0 = ztop + 0.8
    if up: rod((x, y, z0 - 0.2), (x, y, z0 + up + 0.1), 0.27 * r / 1.0, 'nickel')
    zb = z0 + up
    lathe([(0, 0.3 * r), (0, 0.55 * r), (0.14, 0.55 * r), (0.14, 0.3 * r)], (x, y, zb - 0.02 if down else zb - 0.05), (0, 0, 1), 'felt')
    k = r * 0.86
    lathe([(0.1, 0.35 * r), (0.2, 0.6 * k), (0.3, k * 0.96), (0.38, k), (0.62, k), (0.72, k * 0.94), (0.70, k * 0.80), (0.64, k * 0.78)], (x, y, zb), (0, 0, 1), trim, sharp=40)
    lathe([(0.62, k * 0.80), (0.69, k * 0.72), (0.67, k * 0.4), (0.65, 0)], (x, y, zb), (0, 0, 1), button, sharp=180)
    VALVES.append(((x, y, z0 + stroke + 0.75), (x, y, z0 + 0.75), (x, y, ztop + 0.2)))
    return VALVES[-1][0]

# ---------- studio ----------

def _soft(loc, size, power, look=(0, 0, 0), color=(1, 1, 1)):
    l = bpy.data.lights.new('soft', 'AREA'); l.shape = 'RECTANGLE'; l.size, l.size_y = size; l.energy = power; l.color = color
    o = bpy.data.objects.new('soft', l); o.location = loc
    o.rotation_euler = (Vector(look) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.collection.objects.link(o); return o

def studio(center, width, height, yaw=16.0, pitch=9.0, res=(1980, 870), samples=48):
    """Camera and lights for a frame `width` cm wide."""
    sc = bpy.context.scene; c = Vector(center)
    cam = bpy.data.cameras.new('cam'); cam.type = 'ORTHO'; cam.ortho_scale = max(width, height * res[0] / res[1]) * max(1, res[1] / res[0]); cam.clip_end = 5000
    ob = bpy.data.objects.new('cam', cam); bpy.context.collection.objects.link(ob); sc.camera = ob
    a, e = math.radians(yaw), math.radians(pitch); D = width * 3
    d = Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)))
    ob.location = c + d * D; ob.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
    w = width; k = (w / 60.0) ** 2
    right = Vector((math.cos(a), math.sin(a), 0))
    _soft(c + Vector((0, -0.75 * w, 1.05 * w)), (1.7 * w, 0.42 * w), 26000 * k, c)                                  # long box above: the bright line along every tube
    _soft(c - right * 1.1 * w + Vector((0, -0.7 * w, 0.25 * w)), (0.35 * w, 1.0 * w), 9000 * k, c, (0.93, 0.96, 1))   # cool strip, mouthpiece side
    _soft(c + right * 1.15 * w + Vector((0, -0.55 * w, 0.35 * w)), (0.35 * w, 1.0 * w), 10000 * k, c, (1, 0.96, 0.90)) # warm strip, into the bell
    _soft(c + Vector((0, 0.9 * w, 0.75 * w)), (1.5 * w, 0.25 * w), 12000 * k, c, (0.85, 0.93, 1))                     # rim light from behind
    _soft(c + Vector((0, -0.6 * w, -0.9 * w)), (1.4 * w, 0.18 * w), 3500 * k, c)                                       # a low, thin fill
    # two tall strips in front: the bright lines down the valve casings
    for deg, wide, power in ((-62, .10, 5200), (58, .05, 2600)):
        t = math.radians(deg) + a; _soft(c + Vector((math.sin(t) * 1.25 * w, -math.cos(t) * 1.25 * w, .08 * w)), (wide * w, 1.1 * w), power * k, c)
    wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True
    nt = wd.node_tree; bg = nt.nodes['Background']
    g = nt.nodes.new('ShaderNodeTexGradient'); mp = nt.nodes.new('ShaderNodeMapping'); tc = nt.nodes.new('ShaderNodeTexCoord'); cr = nt.nodes.new('ShaderNodeValToRGB')
    mp.inputs['Rotation'].default_value = (0, math.radians(90), 0); mp.inputs['Location'].default_value = (0.5, 0, 0); mp.inputs['Scale'].default_value = (0.5, 0.5, 0.5)
    nt.links.new(tc.outputs['Generated'], mp.inputs['Vector']); nt.links.new(mp.outputs['Vector'], g.inputs['Vector']); nt.links.new(g.outputs['Fac'], cr.inputs['Fac']); nt.links.new(cr.outputs['Color'], bg.inputs['Color'])
    e0 = cr.color_ramp.elements; e0[0].color = (0.03, 0.025, 0.022, 1); e0[1].color = (0.55, 0.50, 0.45, 1)
    bg.inputs['Strength'].default_value = 0.75
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = samples; sc.cycles.use_denoising = True; sc.cycles.denoiser = 'OPENIMAGEDENOISE'
    sc.cycles.max_bounces = 8; sc.cycles.glossy_bounces = 6; sc.cycles.caustics_reflective = False; sc.cycles.caustics_refractive = False
    sc.render.film_transparent = True; sc.render.resolution_x, sc.render.resolution_y = res; sc.render.resolution_percentage = 100
    sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
    sc.view_settings.view_transform = 'Filmic'; sc.view_settings.look = 'High Contrast'; sc.view_settings.exposure = 0.95
    bpy.context.view_layer.update()

def px(p, frame=(1320, 580)):
    """Where a point lands in the app's 1320 x 580 instrument area."""
    from bpy_extras.object_utils import world_to_camera_view
    v = world_to_camera_view(bpy.context.scene, bpy.context.scene.camera, Vector(p))
    return [round(v.x * frame[0], 1), round((1 - v.y) * frame[1], 1)]

def render(path, scale=100, box=None, frame=(1320, 580)):
    """box = (x0, y0, x1, y1) in the app's units renders only that part (the rest stays clear)."""
    sc = bpy.context.scene;
    if box:
        r = sc.render; r.use_border = True; r.use_crop_to_border = False
        r.border_min_x, r.border_max_x = max(0, box[0] / frame[0]), min(1, box[2] / frame[0]); r.border_min_y, r.border_max_y = max(0, 1 - box[3] / frame[1]), min(1, 1 - box[1] / frame[1])
    sc.render.resolution_percentage = scale; sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
