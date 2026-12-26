"""Clarinet and saxophones, lying down with the keys toward us."""
from kit import *

def cup(x, z, y, r, m, pearl=0.0, arm=None, pad=True):
    """A padded key cup facing us. y is the depth of its back (the tone-hole rim)."""
    if pad: lathe([(0, r * .93), (.28, r * .93)], (x, y, z), (0, -1, 0), 'pad', seg=64)
    lathe([(.2, r), (.42, r), (.56, r * .93), (.64, r * .7), (.67, r * .3), (.68, 0)], (x, y, z), (0, -1, 0), m, seg=72, sharp=50)
    lathe([(-.55, r * .90), (.05, r * .90), (.05, r * .8)], (x, y, z), (0, -1, 0), m, seg=64)
    if arm:
        tube([(x, y - .74, z), (x, y - .80, z + arm * .55), (x, y - .30, z + arm)], .17, m, bend=.4)
    if pearl: touch(x, z, y - .66, pearl, m)

def touch(x, z, y, r, m, face='pearl'):
    lathe([(0, r * .5), (.25, r * 1.12), (.42, r * 1.14), (.46, r * 1.0)], (x, y, z), (0, -1, 0), m, seg=48)
    lathe([(.40, r * 1.0), (.50, r * .92), (.47, r * .5), (.45, 0)], (x, y, z), (0, -1, 0), face, seg=48, sharp=180)
    return (x, y - .5, z)

def rail(x0, x1, y, z, m, posts, r=.20, drop=0.9):
    rod((x0, y, z), (x1, y, z), r, m)
    for p in posts:
        sphere((p, y, z), r * 1.9, m); rod((p, y, z), (p, y + drop, z), r * .9, m)
        lathe([(-.12, r * 1.5), (.12, r * 1.5)], (p - .5, y, z), (1, 0, 0), m, seg=24)

def reed_mouthpiece(at, angle, k, lig='brass', y=0.0):
    """Tip to the left; the reed on the underside. `at` is where it meets the neck or barrel."""
    obs = set(bpy.data.objects)
    L = 8.6 * k; r = 1.25 * k; seg = 72; vs = []; fs = []; n = 40
    for i in range(n + 1):
        t = i / n; x = -L + L * t
        top = r * min(1, .10 + 1.35 * t ** .85) if t < .62 else r
        bot = r * (.98 - .0 * t)
        for j in range(seg):
            a = 2 * math.pi * j / seg; c, s = math.cos(a), math.sin(a)
            w = r * min(1, .72 + 1.1 * t)
            zz = s * (top if s > 0 else bot)
            if s > 0 and t < .62: zz = -bot * .55 + (top + bot * .55) * s * min(1, .25 + 1.4 * t)
            vs.append((x, c * w, zz))
    for i in range(n):
        for j in range(seg): fs.append((i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j))
    fs += [tuple(range(seg - 1, -1, -1)), tuple(range(n * seg, (n + 1) * seg))]
    me = bpy.data.meshes.new('mp'); me.from_pydata(vs, [], fs); me.update(); kit_link(me, 'hard')
    lathe([(0, r), (0, r * 1.1), (1.6 * k, r * 1.1), (1.7 * k, r * .9), (1.7 * k, r * .6)], (-1.2 * k, 0, 0), (1, 0, 0), 'hard')
    # reed and ligature
    plate([(-L + .05, -.0), (-L * .30, -.0), (-L * .30, -.32 * k), (-L * .62, -.30 * k), (-L + .05, -.05)], 0, 1.5 * k, 'reed', .02).location = (0, 0, -r * 1.0)
    for x in (-L * .52, -L * .35): ring(x, r * 1.02, .55 * k, .12, m=lig)
    for s in (-1, 1): rod((-L * .52, s * r * .75, -r * .85), (-L * .35, s * r * .75, -r * .85), .14 * k, lig)
    for x in (-L * .52, -L * .35): rod((x, -.2, -r * 1.12), (x, -1.7 * k, -r * 1.25), .15 * k, lig); lathe([(0, .1), (0, .42 * k), (.22, .42 * k), (.22, 0)], (x, -1.5 * k, -r * 1.24), (0, -1, 0), lig, seg=32)
    e = bpy.data.objects.new('mp', None); bpy.context.collection.objects.link(e)
    for o in set(bpy.data.objects) - obs - {e}: o.parent = e
    e.rotation_euler = (0, math.radians(-angle), 0); e.location = (at[0], y, at[1])

def kit_link(me, m):
    from kit import _finish
    o = _finish(bpy.data.objects.new('m', me), m); me.set_sharp_from_angle(angle=math.radians(50)); return o

def clarinet():
    m = 'silver'; r = 1.72         # a real body is about 2.9 cm across; drawn a little stouter so that the keys read on a phone
    F = -r - .15
    reed_mouthpiece((9.2, 0), 0, 1.02, m)
    # barrel, two joints, bell
    lathe([(0, 1.3), (0, 1.75), (.5, 1.85), (3.0, 2.0), (5.4, 1.85), (5.8, 1.75), (5.8, 1.2)], (9.6, 0, 0), (1, 0, 0), 'black')
    for x in (9.9, 15.1): ring(x, 1.80, .75, .1, m=m)
    lathe([(0, 1.2), (0, r), (20.5, r), (20.5, 1.3)], (15.5, 0, 0), (1, 0, 0), 'black')
    ring(15.95, r, .7, .1, m=m); ring(35.6, r, .7, .12, m=m)
    lathe([(0, 1.3), (0, r + .05), (22.4, r + .08), (22.4, 1.3)], (36.2, 0, 0), (1, 0, 0), 'black')
    ring(36.6, r + .05, .7, .12, m=m); ring(58.0, r + .08, .9, .14, m=m)
    lathe([(0, 1.4), (0, 2.0), (.5, 2.12), (3, 2.2), (6, 2.55), (8.3, 3.2), (9.6, 3.95), (10.2, 4.35), (10.5, 4.45), (10.75, 4.4), (10.8, 4.2), (10.5, 3.9), (9.0, 2.9), (6, 2.0), (0, 1.3)], (58.7, 0, 0), (1, 0, 0), 'black', seg=128)
    ring(59.1, 2.0, .9, .13, m=m); ring(69.35, 4.42, .35, .05, m=m)
    xs = [21.4, 25.0, 28.6, 39.4, 43.0, 46.6]
    marks = []
    # tone holes with their rings (left hand: thumb-side C hole, two rings; right hand: three rings)
    for i, x in enumerate(xs):
        lathe([(0, .82), (.30, .74), (.32, .55), (-.6, .5)], (x, F + .22, 0), (0, -1, 0), 'black', seg=48)
        lathe([(0, .80), (.30, .80), (.40, .90), (.30, 1.06), (.05, 1.06), (0, .95)], (x, F - .02, 0), (0, -1, 0), m, seg=64)
        rod((x, F - .1, 1.0), (x, F + .35, 1.75), .16, m); marks.append((x, F - .35, 0))
    rail(18.6, 33.9, F + .55, 1.85, m, [18.6, 23.2, 26.9, 33.9], .19); rail(37.4, 50.0, F + .55, 1.85, m, [37.4, 41.2, 44.8, 50.0], .19)
    # throat A and G-sharp keys, register key end
    cup(18.6, .55, F, .62, m, pad=True); plate([(17.2, .1), (20.6, .35), (20.9, -.1), (20.2, -.45), (17.2, -.35)], F - .75, .16, m)
    cup(33.0, .9, F, .72, m); cup(23.2, -1.15, F + .45, .52, m); rod((23.2, F - .1, -1.1), (26.8, F + .1, -1.7), .18, m); sphere((26.9, F, -1.72), .42, m, (1.5, .6, .7))
    # the four trill keys along the side
    for i in range(4):
        z = -1.35 - .0 * i
        rod((19.6 + i * 1.0, F + 1.1, -1.75 - i * .02), (30.5 + i * 1.35, F + .9 + .05 * i, -1.78), .15, m)
        plate([(30.0 + i * 1.45, -1.35), (31.2 + i * 1.45, -1.35), (31.2 + i * 1.45, -2.75), (30.0 + i * 1.45, -2.75)], F + .7, .18, m)
    # sliver key, bridge, thumb-F cup
    plate([(26.6, 1.0), (27.9, 1.0), (28.0, .2), (27.7, -.5), (26.9, -.2)], F - .35, .14, m); cup(31.2, 1.15, F + .1, .6, m)
    plate([(34.6, 2.0), (37.2, 2.0), (37.2, 1.65), (34.6, 1.65)], F + .5, .2, m)
    cup(41.2, 1.35, F + .15, .55, m); plate([(40.7, .6), (41.7, .6), (41.6, -.55), (40.8, -.55)], F - .45, .14, m)
    # low pads, little-finger keys and their levers
    for x, rr in ((52.6, 1.12), (56.2, 1.18)): cup(x, .15, F - .02, rr, m)
    cup(49.6, .2, F, .95, m)
    rail(37.6, 57.2, F + .75, -1.75, m, [37.6, 47.6, 57.2], .17); rod((48.2, F + .5, -1.45), (56.0, F + .1, -.7), .16, m)
    for i, (a, b) in enumerate(((48.0, 49.7), (49.9, 51.6))):
        plate([(a, -1.0), (b, -1.0), (b + .1, -1.7), (a + .1, -1.7)], F - .5, .2, m); plate([(a + .3, -1.85), (b + .3, -1.85), (b + .3, -2.6), (a + .5, -2.6)], F - .35, .2, m)
    rod((36.6, F + .3, -1.25), (45.0, F + .2, -1.2), .13, m)
    return marks

def sax(tenor):
    m = 'brass'
    L = 50.0 if not tenor else 58.0          # body, from the neck joint to the bow
    r0, r1 = (1.25, 2.75) if not tenor else (1.4, 3.05)
    xb = L                                    # where the bow starts
    H = 7.9 if not tenor else 8.8             # body to bell, centre to centre
    rad = lambda x: r0 + (r1 - r0) * max(0, x) / L
    face = lambda x: -rad(x)
    # body cone, bow, and the bell coming back up
    lathe([(0, r0), (L, r1)], (0, 0, 0), (1, 0, 0), m)
    rb = r1 * 1.12
    bow = [(xb - .5, 0, 0), (xb + H * .62, 0, 0), (xb + H * .62, 0, H), (xb - 3.0, 0, H)]
    tube(bow, lambda t: r1 + (rb - r1) * t, m, bend=H * .497, caps=False, res=24)
    for x, z, r in ((xb - .3, 0, r1), (xb - 2.6, H, rb)): ring(x, r, 1.0, .2, (0, 0, z), m=m)
    Lb = 25.5 if not tenor else 29.5; R = 6.3 if not tenor else 7.7
    o = (xb - 3.0, 0, H)
    # the bell keeps opening as it climbs, leans away from the body and a little toward us, then turns out at the rim
    line = []
    for i in range(41):
        t = i / 40; line.append((o[0] - Lb * t, -4.2 * t ** 2.2, H + 1.2 * t + 4.6 * t ** 2.6))
    flare = lambda t: rb + (R * .66 - rb) * t ** 1.15 + (R * .34) * max(0, (t - .66) / .34) ** 2.7
    tube(line, flare, m, caps=False, res=40, fine=.22)
    tube(line, lambda t: flare(t) - .09, 'brassIn', caps=False, res=40, fine=.22)
    c = Vector(line[-1]); axv = (c - Vector(line[-2])).normalized()
    lathe([(.24 * math.cos(a), R + .24 * math.sin(a)) for a in [2 * math.pi * k / 16 for k in range(17)]], c, axv, m, seg=128, sharp=180)
    along = lambda t: Vector(line[int(t * 40)])
    # bell brace: a ring between bell and body
    bx = 31 if not tenor else 36
    lathe([(.22 * math.sin(a), 1.25 + .22 * math.cos(a)) for a in [2 * math.pi * k / 16 for k in range(17)]], (bx, -.6, H * .54), (0, 1, 0), m, sharp=180)
    rod((bx, -.6, rad(bx) - .3), (bx, -.6, H * .54 - 1.2), .28, m); rod((bx, -.6, H * .54 + 1.2), (bx, -.6, H * .72), .28, m)
    # neck, cork, mouthpiece
    if tenor:
        nk = [(0.6, 0, 0), (-3.2, 0, .2), (-6.0, 0, 5.6), (-11.5, 0, 6.6), (-16.4, 0, 2.6)]; bd = [2.4, 3.2, 4.2]
    else:
        nk = [(0.6, 0, 0), (-5.6, 0, .2), (-13.2, 0, 5.2)]; bd = [4.4]
    # neck bends away from the bell side, as on the real horn (the mouthpiece comes back to the player)
    nk = [(x, y, -z if not tenor else -z) for x, y, z in nk]
    tube(nk, lambda t: r0 * 1.0 - (r0 - .72) * t, m, bend=bd)
    lathe([(-1.2, r0 * 1.05), (-1.2, r0 * 1.28), (-.2, r0 * 1.30), (0, r0 * 1.42), (.5, r0 * 1.42), (.7, r0 * 1.2), (2.4, r0 * 1.16), (2.5, r0)], (0, 0, 0), (1, 0, 0), m)
    rod((-.4, -r0 * 1.2, .6), (-.4, -r0 * 1.2 - 1.5, 1.1), .2, m); sphere((-.4, -r0 * 1.2 - 1.6, 1.15), .42, m, (.5, 1, 1))
    p, q = Vector(nk[-1]), Vector(nk[-2]); d = (p - q).normalized()
    rod(p - d * .4, p + d * 2.6, .92, 'cork')
    e = p + d * 1.6; reed_mouthpiece((e.x, e.z), math.degrees(math.atan2(d.z, -d.x)) * -1, 1.0 if not tenor else 1.12, 'brass')
    # octave key along the neck
    mid = Vector(nk[1]) if not tenor else Vector(nk[2])
    side = Vector((0, -1, 0))
    k0 = Vector(nk[-1]) - d * 2.2
    tube([k0 + Vector((0, -1.3, 0)), mid + Vector((1.0, -1.9, .2)), Vector((-.2, -r0 - .8, -.6))], .17, m, bend=2.0)
    lathe([(0, .4), (.35, .4), (.45, .2), (.45, 0)], k0 + Vector((0, -.75, 0)), (0, -1, 0), m, seg=32)
    # --- key stacks on the front: cups grow with the cone
    s = L / 50.0
    up = [9.2, 12.6, 15.6, 18.8, 22.4]; low = [28.4, 32.4, 36.6, 41.2]
    for x in up: cup(x * s, .1, face(x * s) - .35, 1.22 * s + .025 * x, m, arm=-1.75 * s)
    for x in low: cup(x * s, .1, face(x * s) - .35, 1.72 * s + .01 * x, m, arm=-2.2 * s)
    z0 = -1.95 * s
    rail(5.4 * s, 25.4 * s, face(15 * s) - .5, z0 - .1, m, [5.4 * s, 11 * s, 17.2 * s, 25.4 * s], .22, 1.6)
    rail(26.4 * s, 45.0 * s, face(36 * s) - .5, z0 - .55, m, [26.4 * s, 34.4 * s, 45.0 * s], .24, 1.9)
    # long side rods behind
    for i, (a, b) in enumerate(((4, 31), (5.5, 33), (7, 35))): rail(a * s, b * s, face(20 * s) + .7 + i * .25, z0 - .7 - i * .42, m, [a * s, (a + b) / 2 * s, b * s], .17, 1.0)
    # the six main touches with their pearls
    tx = [11.0, 14.2, 18.6, 30.2, 34.4, 38.8]; marks = []
    for i, x in enumerate(tx):
        x *= s; y = face(x) - 1.15
        marks.append(touch(x, .35 if i < 3 else -.15, y, .84 * s, m))
    touch(16.3 * s, .75, face(16 * s) - 1.05, .5 * s, m); 
    # left-hand palm keys, on the bell side
    for i, x in enumerate((7.4, 10.4, 13.4)):
        x *= s; zt = rad(x)
        tube([(x, -.9, zt - .2), (x + 1.0, -1.1, zt + 1.3), (x + 3.4, -1.3, zt + 1.7 + .2 * i)], .2, m, bend=.8)
        sphere((x + 3.9, -1.3, zt + 1.72 + .2 * i), .62, m, (1.9, .55, .5))
    # left little-finger table
    x = 22.4 * s; z = rad(x) + .55
    for i, (a, b, c0, d0) in enumerate(((0, 2.0, 0, 1.2), (2.2, 3.5, 0, 1.5), (0, 2.0, 1.4, 2.5), (2.2, 3.5, 1.7, 2.7))):
        plate([(x + a, z + c0), (x + b, z + c0), (x + b, z + d0), (x + a, z + d0)], -1.5 - .1 * i, .25, m, .09)
    for i in range(3): rail(x + 1 + i, (43 + i) * s, -1.0 - .3 * i, z + .25 + .34 * i, m, [x + 1 + i, (43 + i) * s], .16, .8)
    # right side keys (three paddles)
    for i, x in enumerate((26.6, 29.4, 32.2)): plate([(x * s, z0 - 1.75), ((x + 2.3) * s, z0 - 1.75), ((x + 2.3) * s, z0 - 2.75), (x * s, z0 - 2.75)], face(28 * s) + .3, .28, m, .1)
    # low E-flat / C touches with rollers
    x = 43.2 * s; z = -2.6 * s
    for i in (0, 1): lathe([(0, 0), (0, 1.05 * s), (.22, 1.05 * s), (.3, .9 * s), (.3, 0)], (x + i * 1.9 * s, face(x) - 1.0, z - .1), (0, -1, 0), m, seg=48)
    rod((x + .55 * s, face(x) - 1.35, z - .8), (x + .55 * s, face(x) - 1.35, z + .7), .22, 'hard'); rod((x + 1.35 * s, face(x) - 1.35, z - .8), (x + 1.35 * s, face(x) - 1.35, z + .7), .22, 'hard')
    # low keys on the body and bow, bell keys with guards
    def guarded(x, z, y, r):
        cup(x, z, y, r, m)
        g = [(r * 1.18 * math.cos(a), r * 1.18 * math.sin(a)) for a in [math.pi * (.25 + 1.5 * k / 24) for k in range(25)]]
        tube([(x + a, y - 1.25, z + b) for a, b in g], .2, m)
        for a, b in (g[0], g[12], g[-1]): rod((x + a, y - 1.25, z + b), (x + a * 1.05, y + .9, z + b * 1.05), .2, m)
        lathe([(0, .0), (0, .5), (.2, .5), (.3, .3), (.3, 0)], (x, y - 1.0, z), (0, -1, 0), m, seg=32); rod((x - r * 1.18, y - 1.2, z), (x, y - 1.2, z), .16, m)
    guarded(47.0 * s, .2, face(47 * s) - .35, 1.95 * s)
    guarded(xb + H * .36, H * .30, -(r1 + .5) , 2.0 * s)
    for t in (.10, .37):
        w = along(t); guarded(w.x, w.z, w.y - flare(t) - .25, 2.2 * s)
    w = along(.64)
    rail(w.x + 1, xb + 1, -(rb + .2), H - rb - .4, m, [w.x + 1, o[0] - Lb * .2, xb + 1], .2, .9)
    # thumb hook and strap ring underneath
    lathe([(.15 * math.sin(a), .75 + .15 * math.cos(a)) for a in [2 * math.pi * k / 16 for k in range(17)]], (24 * s, .3, -rad(24 * s) - .9), (0, 1, 0), m, sharp=180)
    return marks
