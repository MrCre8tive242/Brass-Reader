"""python art/export.py <folder made by render.py>  ->  public/horns/*.webp and lib/hornArtData.ts   (needs: pip install pillow)"""
import sys, os, json
from PIL import Image
src = sys.argv[1]; root = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); pub = os.path.join(root, 'public', 'horns')
os.makedirs(pub, exist_ok=True); data = {}
def save(im, name): im.save(os.path.join(pub, name + '.webp'), quality=88, alpha_quality=95, method=6)
for n in ('trumpet', 'mellophone', 'baritone', 'trombone', 'sousaphone', 'altoSax', 'tenorSax', 'clarinet'):
    d = json.load(open(os.path.join(src, n + '.json'))); im = Image.open(os.path.join(src, n + '.png')); s = im.width / 1320
    save(im, n); part = 'down' if 'box' in d else 'slide' if n == 'trombone' else None
    if part:
        over = Image.open(os.path.join(src, f'{n}-{part}.png'))
        if part == 'slide':
            a, b, c, e = over.getbbox(); d['box'] = [int(a / s) - 1, int(b / s) - 1, int((c - a) / s) + 3, int((e - b) / s) + 3]
        else:       # whole picture pixels for every column
            x, y, w, h = d['box']; d['box'] = [x // 2 * 2, y // 2 * 2, 6 * round(w / 6), h // 2 * 2]
        x, y, w, h = d['box']; save(over.crop([round(v * s) for v in (x, y, x + w, y + h)]), f'{n}-{part}')
    data[n] = d
with open(os.path.join(root, 'lib', 'hornArtData.ts'), 'w') as f:
    f.write('// Written by art/export.py. Places in the 1320 × 580 instrument area.\n'
            '// marks: finger-button tops (up), the six main keys, or the seven slide positions. pressed: button tops when down.\n'
            '// box: [x, y, width, height] of the second picture (the pressed buttons, or the moving slide).\n'
            'export interface HornPlaces { marks: number[][]; pressed?: number[][]; box?: number[] }\n'
            'export const HORN_PLACES: Record<string, HornPlaces> = {\n')
    for n, d in data.items(): f.write(f'  {n}: {json.dumps(d).replace(chr(34), "")},\n')
    f.write('};\n')
