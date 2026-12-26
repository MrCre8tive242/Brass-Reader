from kit import *
import kit

VX = [21.6, 24.35, 27.1]   # valves 1, 2, 3
R = 1.02                   # casing radius
FRAME = dict(center=(25.4, 0, -1.9), width=52, height=22.8)

def build(down=(False,) * 3):
    t = 0.60                # tube radius (a real one is 11.7 mm across; a hair more reads better small)
    yl, yb, yv = -2.1, 2.1, 0.0   # leadpipe on the player's right, bell on the left, valves between
    # --- leadpipe side
    mouthpiece(0.6, 0, yl)
    lathe([(0, 0.62), (0, 0.80), (0.3, 0.84), (0.6, 0.80), (0.75, 0.70), (3.4, 0.68), (3.5, 0.78), (3.8, 0.80), (4.0, 0.72), (4.0, 0.5)], (7.6, yl, 0), (1, 0, 0), 'brass')
    tube([(11.0, yl, 0), (33.6, yl, 0)], t)
    # main tuning slide: the bow at the front, both legs in their sleeves
    zt = -6.1
    ferrule((31.0, yl, 0), (1, 0, 0), t, 2.6)
    tube([(33.0, yl, 0), (39.4, yl, 0), (39.4, yl * 0.62, zt), (33.0, yl * 0.62, zt)], t * 1.0, 'nickel', bend=2.95)
    tube([(35.3, yl, 0), (39.4, yl, 0), (39.4, yl * 0.62, zt), (35.3, yl * 0.62, zt)], t * 1.09, bend=2.95)
    ring(35.4, t * 1.09, 0.4, 0.12, (0, yl, 0)); ring(35.4, t * 1.09, 0.4, 0.12, (0, yl * 0.62, zt))
    rod((38.0, yl, -0.5), (38.0, yl * 0.62, zt + 0.5), 0.20)
    # water key on the bow
    rod((39.35, yl * 0.62 - 0.2, zt + 1.0), (37.2, yl * 0.62 - 0.9, zt - 0.9), 0.13); sphere((37.0, yl * 0.62 - 0.95, zt - 1.0), 0.32)
    ferrule((33.3, yl * 0.62, zt), (-1, 0, 0), t, 2.6)
    tube([(32.0, yl * 0.62, zt), (30.4, yl * 0.62, zt), (VX[2] + 0.3, yv, zt)], t)
    # --- valves
    top = [valve(VX[i], yv, 2.3, -9.6, R, down[i]) for i in range(3)]
    for a, b in ((0, 1), (1, 2)):
        for z, dy in ((-3.0, 0.25), (-5.6, -0.25), (0.9, 0.0)): rod((VX[a], dy, z), (VX[b], dy, z), 0.52 if z != 0.9 else 0.24)
    # --- bell: out of the first valve, back round the bow near the player, forward past the valves to the rim
    zb = -7.9
    tube([(VX[0], yv, zb), (18.8, yb * 0.55, zb), (15.6, yb, zb), (10.0, yb, zb), (10.0, yb, -0.35), (17.0, yb, -0.35)], lambda q: 0.60 + 0.20 * q, bend=[1.2, 1.2, 3.7, 3.7])
    bell(16.8, 48.2, 0.80, 6.15, y=yb, z=-0.35)
    ring(16.9, 0.80, 0.5, 0.12, (0, yb, -0.35)); ring(15.9, 0.64, 0.5, 0.12, (0, yb, zb))
    # braces bell to leadpipe
    for x in (18.4, 32.4):
        rod((x, yl + 0.4, 0), (x, yb - 0.5, -0.3), 0.18)
        for y in (yl + 0.62, yb - 0.85): lathe([(-0.15, 0.2), (0, 0.42), (0.15, 0.2)], (x, y, -0.15), (0, 1, 0))
    # --- first valve slide, toward the player, with the thumb saddle
    z1, z2 = -2.9, -5.5
    for z in (z1, z2): tube([(VX[0], 0, z), (17.6, 0, z)], t); ferrule((18.6, 0, z), (-1, 0, 0), t, 1.7)
    tube(u_turn(17.2, 13.7, z1, z2), t * 0.94, 'nickel', bend=1.28); tube(u_turn(15.8, 13.7, z1, z2), t * 1.04, bend=1.28)
    plate([(15.2, -2.4), (14.5, -0.9), (14.7, -0.85), (15.5, -2.0), (16.3, -2.0), (17.1, -0.85), (17.3, -0.9), (16.6, -2.4)], 0, 1.1)
    # --- second valve slide: a short crook straight out toward the player's right hand
    for z in (-3.2, -5.7): tube([(VX[1], -0.6, z), (VX[1], -2.2, z)], t); ferrule((VX[1], -1.1, z), (0, -1, 0), t, 1.2)
    tube([(VX[1], -2.0, -3.2), (VX[1], -4.4, -3.2), (VX[1], -4.4, -5.7), (VX[1], -2.0, -5.7)], t, bend=1.24)
    sphere((VX[1], -4.6, -4.45), 0.33)
    # --- third valve slide, forward, with the ring for the left ring finger
    z1, z2 = -3.0, -8.2
    for z in (z1, z2): tube([(VX[2], 0.3, z), (31.0, 0.9, z)], t); ferrule((29.6, 0.7, z), (1, 0.17, 0), t, 1.7)
    tube([(31.0, 0.9, z1), (36.6, 0.9, z1), (36.6, 0.9, z2), (31.0, 0.9, z2)], t * 0.94, 'nickel', bend=1.5)
    tube([(33.0, 0.9, z1), (36.6, 0.9, z1), (36.6, 0.9, z2), (33.0, 0.9, z2)], t * 1.04, bend=1.5)
    rod((34.6, 0.9, z1 - 0.5), (34.6, 0.9, z2 + 0.5), 0.18)
    lathe([(1.05 + 0.18 * math.cos(a), 0) for a in (0,)] and [(0.2 * math.sin(a), 1.12 + 0.2 * math.cos(a)) for a in [2 * math.pi * k / 16 for k in range(17)]], (32.6, 0.9, -1.35), (0, 1, 0), 'brass', sharp=180)
    # --- the little-finger hook on the leadpipe
    tube([(29.9, yl, 0.4), (29.9, yl, 1.0), (30.3, yl, 2.6), (31.6, yl, 2.9), (32.4, yl, 1.9)], 0.24, bend=0.7); ring(29.9, 0.3, 1.2, 0.05, (0, yl, 0.55))
    return top
