from kit import *
import kit
# left: the whole horn; right: the valves close up
VIEWS = [(0, 372, 0, dict(center=(5, 0, 25.4), width=84, height=137, yaw=16, pitch=4)),
         (352, 968, 32, dict(center=(.6, -6, -11.0), width=50, height=30, yaw=13, pitch=9))]

def build(down=(False,) * 3):
    m = 'brass'
    # --- the body: a spiral that goes one and a half times round the player, growing all the way
    pts = []; N = 150
    for i in range(N + 1):
        t = i / N; a = math.radians(-90 - 575 * t); r = 25.5 + 9.0 * min(1, t * 1.7)
        pts.append((r * math.cos(a) * .93, 3.5 - 7 * math.sin(math.pi * min(1, t * 1.25)) * .8 + 6.5 * max(0, t - .72) / .28, r * math.sin(a) * 1.04))
    grow = lambda t: 1.15 + 5.0 * t ** 1.35
    tube(pts, grow, m, res=24)
    for t in (.34, .55, .80):
        i = int(t * N); p, q = Vector(pts[i]), Vector(pts[i + 1]); ring(0, grow(t) * 1.02, 1.8, .35, p, q - p, m)
    # the neck up to the bell, and the bell facing the crowd
    e, f = Vector(pts[-1]), Vector(pts[-2]); d = (e - f).normalized()
    top = Vector((22, 17, 55)); ax = Vector((-.10, -1, .13)).normalized()
    tube([f, e + d * 9, Vector((31, 17, 44)), top - ax * 1.0 + Vector((2, 3, 0)), top + ax * 6], lambda t: 6.1 + 1.2 * t, m, bend=[9, 12, 9], res=24)
    lathe([(-1.4, 7.2), (-1.4, 7.9), (-.9, 8.3), (.9, 8.3), (1.4, 7.9), (1.4, 7.2)], top + ax * 5, ax, m)
    bell(0, 34, 7.3, 33.0, m, axis=ax, origin=top + ax * 5, power=.95, rim=.45, wall=.12)
    # --- mouthpiece, bits and leadpipe, down to the third valve
    y = -7.5; R = 1.62; vx = [-4.9, 0, 4.9]; zt, zb = -5.6, -21.0
    lathe([(0, .7), (.0, 1.75), (.15, 1.95), (.5, 2.0), (1.0, 1.9), (2.6, 1.75), (4.4, .9), (5.2, .8), (9.5, .75)], (-9.5, -13.5, 25.5), Vector((.62, .28, -.72)), 'silver')
    tube([(-5, -11.5, 20.2), (3.5, -8, 11), (15.5, y, 6.5), (15.5, y, -8.4), (vx[2], y, -8.4)], .92, m, bend=[5, 6, 2.6])
    for p, q in (((8.0, y + .3, 9.2), (2, 0, -.75)), ((15.5, y, .5), (0, 0, -1))): ring(0, .95, 1.6, .25, p, q, m)
    # --- valves
    marks = [valve(x, y, zt, zb, R, down[i], trim='nickel', stroke=2.4) for i, x in enumerate(vx)]
    for a, b in ((0, 1), (1, 2)):
        for z in (-9.6, -17.4): rod((vx[a], y, z), (vx[b], y, z), .95, m)
        rod((vx[a], y, -6.6), (vx[b], y, -6.6), .34, m)
    t = .98
    def slide(x0, x1, z0, z1, yy, pull, L=2.6):
        """A valve slide: fixed legs, nickel ferrules, a pull-out crook."""
        s = 1 if x1 > x0 else -1
        for z in (z0, z1): tube([(x0, y, z), (x0 + s * 3, yy, z), (x1 - s * 7, yy, z)], t, m, bend=2); ferrule((x1 - s * 9.4, yy, z), (s, 0, 0), t, L, 'nickel')
        tube([(x1 - s * 8, yy, z0), (x1, yy, z0), (x1, yy, z1), (x1 - s * 8, yy, z1)], t * .95, 'nickel', bend=abs(z1 - z0) * .497)
        tube([(x1 - s * 5.6, yy, z0), (x1, yy, z0), (x1, yy, z1), (x1 - s * 5.6, yy, z1)], t * 1.08, m, bend=abs(z1 - z0) * .497)
        if pull: rod((x1 - s * 3.6, yy, z0 - .6 * (1 if z0 > z1 else -1)), (x1 - s * 3.6, yy, z1 + .6 * (1 if z0 > z1 else -1)), .26, m)
    slide(vx[0], -21.0, -8.6, -13.2, y - .4, True)          # first valve
    slide(vx[0], -20.0, -15.2, -20.0, y + .6, True)         # main tuning slide
    slide(vx[2], 21.0, -11.6, -18.4, y + .2, True)          # third valve
    for z in (-11.4, -15.2): ferrule((vx[1], y - R + .1, z), (0, -1, 0), t * .95, 1.5, 'nickel')
    tube([(vx[1], y - 1, -11.4), (vx[1], y - 6.6, -11.4), (vx[1], y - 6.6, -15.2), (vx[1], y - 1, -15.2)], t * .95, m, bend=1.88)
    sphere((vx[1], y - 6.9, -13.3), .5, m)
    # back into the body, and the braces that hold the valves in the loop
    tube([(vx[0], y, -19.6), (vx[0] + 4, y + 4, -19.8), (15.5, 2.6, -19.8), (15.5, pts[0][1], pts[0][2]), pts[0]], 1.12, m, bend=[2.5, 3.2, 3.2])
    ring(0, 1.15, 2.0, .28, (1.5, pts[0][1], pts[0][2]), (1, 0, 0), 'nickel')
    for x, z in ((-9.5, -20.4), (9.8, -18.9)):
        rod((x, y + .5, z), (x * 1.15, 1.0, z - 6.6), .4, m); lathe([(-.3, .5), (0, .95), (.3, .5)], (x, y + .5, z - .4), (0, .4, -1), m)
    # thumb ring and water key
    lathe([(.24 * math.sin(a), 1.35 + .24 * math.cos(a)) for a in [2 * math.pi * k / 16 for k in range(17)]], (-8.6, y - .4, -5.6), (0, 1, 0), m, sharp=180); rod((-8.6, y - .4, -7), (-8.6, y - .4, -8), .3, m)
    rod((-20.4, y + .3, -20.4), (-17.6, y - 1.0, -21.9), .2, m); sphere((-17.4, y - 1.0, -22), .5, m)
    return marks
