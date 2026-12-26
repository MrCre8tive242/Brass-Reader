"""Marching mellophone and marching baritone. Laid out on a side view, in a grid where one step is about 1.4 mm."""
from kit import *

def grid(cx, cz, k):
    return lambda x, z, y=0.0: ((x - cx) * k, y, (cz - z) * k)

def hook(P, x, z, y, m):
    tube([P(x, z, y), P(x + 1, z - 9, y), P(x + 9, z - 15, y), P(x + 16, z - 10, y)], 0.24, m, bend=0.8)

def guide_rings(P, pts, r, m):
    for (x, z, y), d in pts: lathe([(-0.35, r), (-0.3, r + .13), (0.3, r + .13), (0.35, r)], P(x, z, y), d, m)

def baritone(down=(False,) * 3):
    m = 'brass'; k = 0.145; P = grid(270, 262, k)
    a = 0.80
    # leadpipe and the big front bend, on the player's right
    x, _, z = P(75, 259); mouthpiece(x, z, -3.2, 1.18)
    lathe([(0, .7), (0, .95), (.5, .98), (.7, .85), (3.6, .84), (3.7, .95), (4.1, .95), (4.2, .8)], P(134, 259, -3.2), (1, 0, 0), m)
    tube([P(140, 259, -3.2), P(349, 259, -3.2), P(349, 345, -3.0), P(170, 345, -2.8)], a, m, bend=[5.0, 5.0])
    guide_rings(P, [((300, 259, -3.2), (1, 0, 0)), ((300, 345, -2.95), (1, 0, 0))], a, m)
    # main tuning slide at the back
    ferrule(P(176, 345, -2.8), (-1, 0, 0), a, 2.2, m)
    tube([P(166, 345, -2.8), P(108, 345, -2.8), P(108, 318, -2.8), P(182, 318, -2.8)], a * .95, 'nickel', bend=1.85)
    tube([P(150, 345, -2.8), P(108, 345, -2.8), P(108, 318, -2.8), P(150, 318, -2.8)], a * 1.06, m, bend=1.85)
    ferrule(P(192, 318, -2.8), (-1, 0, 0), a, 2.0, m)
    tube([P(188, 318, -2.8), P(206, 318, -2.4), P(216, 318, 0)], a, m, bend=1.0)
    rod(P(128, 322, -2.8), P(128, 341, -2.8), .24, m)
    # valves
    R = 1.28; vx = [214, 237, 260]
    marks = [valve(P(v, 0)[0], 0, P(0, 243)[2], P(0, 338)[2], R, down[i], body=m, trim=m, stroke=1.9) for i, v in enumerate(vx)]
    for i in (0, 1):
        for q in (290, 318): rod(P(vx[i], q, 0), P(vx[i + 1], q, 0), .7, m)
        rod(P(vx[i], 262, 0), P(vx[i + 1], 262, 0), .3, m)
    # second valve crook, facing us
    for q in (312, 330): ferrule(P(237, q, -1.2), (0, -1, 0), .72, 1.3, m)
    tube([P(237, 312, -2), P(237, 312, -5.6), P(237, 330, -5.6), P(237, 330, -2)], .72, m, bend=1.25)
    # first valve crook to the back
    tube([P(214, 292, .4), P(150, 292, 1.6), P(150, 310, 1.6), P(214, 310, .4)], .74, m, bend=1.25)
    # third valve: the long crook to the front, two loops deep
    tube([P(260, 296, 0), P(330, 296, -.6), P(330, 330, -.6), P(272, 330, -.6)], .74, m, bend=2.3)
    ferrule(P(284, 296, -.2), (1, 0, 0), .74, 1.8, m); ferrule(P(284, 330, -.6), (1, 0, 0), .74, 1.8, m)
    tube([P(260, 318, 0), P(303, 318, 1.6), P(303, 330, 1.6), P(262, 330, 1.2)], .74, m, bend=.85)
    # the body: out of the valves, round the front, along the bottom, round the back, growing all the way to the bell
    b = 3.0
    tube([P(262, 300, 1.4), P(352, 300, b), P(352, 371, b), P(112, 371, b), P(112, 245, b), P(192, 245, b)], lambda t: .85 + 1.05 * t, m, bend=[4.6, 4.6, 8.4, 8.4])
    for x, q in ((250, 371), (180, 371)): ring(P(x, 0)[0], 1.35 if x == 250 else 1.5, .7, .14, (0, b, P(0, q)[2]), m=m)
    x0 = P(186, 0)[0]; x1 = P(461, 0)[0]
    bell(x0, x1, 1.88, 12.7, m, y=b, z=P(0, 249)[2], power=.78)
    ring(x0 + .3, 1.95, .8, .16, (0, b, P(0, 249)[2]), m=m)
    # braces, hook, thumb ring
    for x in (176, 306): rod(P(x, 259, -2.6), P(x, 250, 1.4), .22, m)
    for x in (200, 300): rod(P(x, 349, -2.6), P(x, 366, 2.6), .22, m)
    hook(P, 271, 254, -3.2, m)
    tube([P(188, 282, -3.0), P(186, 293, -3.0), P(196, 300, -3.0), P(205, 293, -3.0), P(203, 282, -3.0)], .26, m, bend=.7)
    return marks

def mellophone(down=(False,) * 3):
    m = 'silver'; k = 0.128; P = grid(270, 266, k); a = .64
    x, _, z = P(72, 276); mouthpiece(x, z, -3.0, 1.08)
    lathe([(0, .6), (0, .8), (.5, .84), (.7, .72), (3.4, .7), (3.5, .82), (3.9, .82), (4.0, .66)], P(130, 278, -3), (1, 0, 0), m)
    # leadpipe: past the valves, round, and back in an oval that sits in front of the valves
    tube([P(140, 278, -3.0), P(303, 278, -3.0), P(303, 365, -3.2), P(191, 365, -3.4), P(191, 311, -3.4), P(279, 311, -3.4), P(279, 332, -3.2), P(272, 338, -1)], a, m, bend=[3.6, 3.6, 3.2, 3.2, 1.2, .8])
    for x, q in ((238, 365), (262, 365), (232, 311)): ring(P(x, 0)[0], a, .5, .13, (0, -3.35, P(0, q)[2]), m=m)
    R = 1.05; vx = [231, 250, 269]
    marks = [valve(P(v, 0)[0], 0, P(0, 262)[2], P(0, 346)[2], R, down[i], body=m, mid='nickel', trim=m, stroke=1.75) for i, v in enumerate(vx)]
    for i in (0, 1):
        for q in (292, 326): rod(P(vx[i], q, 0), P(vx[i + 1], q, 0), .55, m)
        rod(P(vx[i], 274, 0), P(vx[i + 1], 274, 0), .26, m)
    # first valve slide, to the back
    tube([P(231, 324, -.4), P(149, 324, -1.4), P(149, 341, -1.4), P(231, 341, -.4)], a, m, bend=1.05)
    for q in (324, 341): ferrule(P(186, q, -1.0), (-1, 0, 0), a, 1.8, m)
    # second valve slide
    tube([P(250, 322, -1), P(250, 322, -2.6), P(250, 340, -2.6), P(250, 340, -1)], a, m, bend=1.0)
    # third valve slide
    tube([P(269, 300, .2), P(326, 300, 1.2), P(326, 318, 1.2), P(269, 318, .2)], a, m, bend=1.1)
    # main tuning slide with its S-shaped front crook
    for q in (321, 340): ferrule(P(300, q, -1.6), (1, 0, 0), a, 2.0, m)
    tube([P(269, 321, -1.0), P(300, 321, -1.6), P(377, 321, -1.6), P(377, 370, -1.6), P(333, 370, -1.6), P(333, 351, -1.6), P(355, 351, -1.6), P(355, 338, -1.6), P(269, 338, -1.0)], a, m, bend=[1, 3.0, 3.0, 1.15, 1.15, .8, .8])
    rod(P(341, 324, -1.6), P(341, 336, -1.6), .2, m); sphere(P(379, 351, -1.8), .32, m)
    # the body
    b = 2.8
    tube([P(269, 335, 1.0), P(327, 332, b), P(327, 280, b), P(176, 280, b), P(176, 318, b)][:0] or [P(300, 286, b - .3), P(326, 290, b), P(326, 373, b), P(106, 373, b), P(106, 266, b), P(176, 266, b)], lambda t: .72 + .5 * t, m, bend=[1.6, 5.0, 6.7, 6.7])
    tube([P(269, 335, .6), P(200, 335, 1.8), P(176, 335, b), P(176, 286, b), P(306, 286, b - .3)], .70, m, bend=[1, 2.4, 2.4])
    for x in (290, 262, 180): ring(P(x, 0)[0], .95, .6, .12, (0, b, P(0, 373)[2]), m=m)
    x0 = P(170, 0)[0]; x1 = P(455, 0)[0]
    bell(x0, x1, 1.22, 13.4, m, y=b, z=P(0, 266)[2], power=.80)
    ring(x0 + .3, 1.25, .8, .15, (0, b, P(0, 266)[2]), m=m)
    for x in (165, 292): rod(P(x, 278, -2.5), P(x, 268, 1.8), .2, m)
    rod(P(240, 361, -3), P(240, 372, 2), .2, m)
    hook(P, 284, 274, -3.0, m)
    return marks
