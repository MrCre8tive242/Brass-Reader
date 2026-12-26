"""Draw one instrument: python art/render.py <instrument> <out folder> [percent size] [samples]   (needs: pip install bpy pillow)

Writes <instrument>.png, plus <instrument>-down.png (just the pressed finger buttons) or trombone-slide.png, and a small
.json saying where the buttons, keys or slide positions are. art/export.py then turns those into the app's files.
"""
import sys, os, json, importlib
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit
from PIL import Image, ImageFilter, ImageDraw, ImageChops
name, out = sys.argv[1], sys.argv[2]
scale = int(sys.argv[3]) if len(sys.argv) > 3 else 100
samples = int(sys.argv[4]) if len(sys.argv) > 4 else 64
mod = importlib.import_module(name)
os.makedirs(out, exist_ok=True)
S = 1.5 * scale / 100            # picture pixels per app unit
file = lambda part='': os.path.join(out, name + (part and '-' + part) + '.png')
views = getattr(mod, 'VIEWS', None) or [(0, 1320, 0, getattr(mod, 'FRAME', None))]
UP, DOWN = (False,) * 3, (True,) * 3
info = {}

def shoot(view, make, box=None):
    """One camera's picture, with the edges of a close-up faded out."""
    x, w, soft, frame = view
    kit.reset(); marks = make()
    kit.studio(**frame, res=(round(w * 1.5), 870), samples=samples)
    tmp = file('tmp'); kit.render(tmp, scale, box, (w, 580)); im = Image.open(tmp).convert('RGBA'); os.remove(tmp)
    if soft:
        f = round(soft * S); a = Image.new('L', im.size, 0)
        ImageDraw.Draw(a).rounded_rectangle((f, f, im.width - f, im.height - f), f, fill=255)
        im.putalpha(ImageChops.multiply(im.getchannel('A'), a.filter(ImageFilter.GaussianBlur(f * .42))))
    return im, marks

def sheet(parts):
    s = Image.new('RGBA', (round(1320 * S), round(580 * S)))
    for x, im in parts: s.alpha_composite(im, (round(x * S), 0))
    return s

if hasattr(mod, 'LAYERS'):
    for part, make in mod.LAYERS.items():
        shoot(views[0], make)[0].save(file('' if part == 'body' else part))
    info['marks'] = [kit.px(p) for p in mod.marks()]
else:
    parts = []
    for v in views:
        im, marks = shoot(v, lambda: mod.build(UP)); parts.append((v[0], im))
    # the last camera is the one that shows the valves or keys
    at = lambda p: (lambda q: [round(q[0] + v[0], 1), q[1]])(kit.px(p, (v[1], 580)))
    info['marks'] = [at(p) for p in marks]
    valves = [[at(p) for p in q] for q in kit.VALVES]
    sheet(parts).save(file())
    if valves:
        gap = valves[1][0][0] - valves[0][0][0]
        info['pressed'] = [q[1] for q in valves]
        # one column for each valve, from above its button to the top of its casing
        info['box'] = [round(valves[0][0][0] - gap / 2), int(min(q[0][1] for q in valves) - 14), round(gap * 3), 0]
        info['box'][3] = int(max(q[2][1] for q in valves) - info['box'][1])
        x, y, w, h = info['box']
        im, _ = shoot(v, lambda: mod.build(DOWN), (x - v[0] - 10, y - 10, x - v[0] + w + 10, y + h + 10))
        sheet([(v[0], im)]).save(file('down'))
json.dump(info, open(os.path.join(out, name + '.json'), 'w')); print(name, info)
