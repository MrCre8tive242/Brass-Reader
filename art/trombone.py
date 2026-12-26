from kit import *
FRAME = dict(center=(46.5, 0, 2.6), width=137, height=60.2, yaw=12, pitch=4)
TRAVEL = 40.0            # drawn a little shorter than a real 7th position (about 55 cm) so that it fits the frame
A = .82                  # tube radius
YS = -3.0                # the slide, on the player's right

def slide_bow(m='brass'):
    for z in (0, -9.0): 
        tube([(25.5, YS, z), (66, YS, z)], A * 1.02, m)
        lathe([(0, A * 1.0), (0, A * 1.3), (1.2, A * 1.32), (1.4, A * 1.55), (1.9, A * 1.55), (2.1, A * 1.3), (3.4, A * 1.25), (3.5, A)], (24.0, YS, z), (1, 0, 0), 'nickel')
        ferrule((65.0, YS, z), (1, 0, 0), A, 3.6, 'nickel')
    tube([(66, YS, 0), (74.5, YS, 0), (74.5, YS, -9), (66, YS, -9)], A * 1.12, m, bend=4.4)
    rod((28.6, YS, -.5), (28.6, YS, -8.5), .42, 'nickel')
    for z in (-1.1, -7.9): lathe([(-.4, .5), (-.2, .85), (.2, .85), (.4, .5)], (28.6, YS, z), (0, 0, 1), 'nickel')
    rod((73.6, YS - .3, -8.2), (71.2, YS - 1.0, -10.2), .16, m); sphere((71.0, YS - 1.05, -10.3), .45, m)
    sphere((74.9, YS, -4.5), .75, m)

def body():
    m = 'brass'
    # mouthpiece, inner slide tubes, the hand grip
    mouthpiece(-7.4, 0, YS, 1.28)
    tube([(2.6, YS, 0), (69.8, YS, 0)], A * .80, 'silver'); tube([(17, YS, -9), (69.8, YS, -9)], A * .80, 'silver')
    lathe([(0, .8), (0, 1.05), (3.2, 1.05), (3.4, 1.35), (5.2, 1.35), (5.4, 1.0)], (2.2, YS, 0), (1, 0, 0), m)
    for z in (0, -9.0): lathe([(0, A), (0, A * 1.35), (.4, A * 1.45), (4.8, A * 1.45), (5.2, A * 1.3), (5.2, A * .8)], (18.4, YS, z), (1, 0, 0), m)
    rod((20.6, YS, -.6), (20.6, YS, -8.4), .5, m)
    # the joint up to the bell section
    lathe([(0, 1.0), (0, 1.5), (2.6, 1.5), (2.7, 1.72), (3.9, 1.72), (4.0, 1.25), (5.4, 1.2)], (13.6, YS, -9), (1, 0, 0), m)
    zb, zt = 5.2, 16.6; yb = .6
    tube([(14.0, YS, -9), (11.2, YS, -9), (11.2, YS + 1.2, -4), (11.2, yb, zb), (4.0, yb, zb)], A * 1.08, m, bend=[1.4, 3, 2.2])
    for z in (zb, zt): ferrule((5.2, yb, z), (-1, 0, 0), A * 1.1, 3.4, 'nickel')
    tube([(4, yb, zb), (-13, yb, zb), (-13, yb, zt), (4, yb, zt)], A * .98, 'nickel', bend=5.6)
    tube([(-1.8, yb, zb), (-14.2, yb, zb), (-14.2, yb, zt), (-1.8, yb, zt)], A * 1.12, m, bend=5.6)
    rod((-9.4, yb, zb + .5), (-9.4, yb, zt - .5), .32, m)
    # bell and its braces
    tube([(4, yb, zt), (8.2, yb, zt)], A * 1.1, m)
    bell(8, 56, A * 1.12, 10.9, m, y=yb, z=zt, power=.70)
    for x in (7.0,):
        rod((x, yb, zb + .5), (x, yb, zt - .6), .34, m); rod((x + 2.0, yb, zb + .5), (x + 2.0, yb, zt - .6), .34, m)
        for z in (zb + 1.1, zt - 1.2): lathe([(-.3, .4), (-.1, .62), (.1, .62), (.3, .4)], (x, yb, z), (0, 0, 1), m)

LAYERS = {'body': body, 'slide': slide_bow}
def marks(): return [(28.6 + TRAVEL * (2 ** (i / 12) - 1) / (2 ** .5 - 1), YS, -9) for i in range(7)]
