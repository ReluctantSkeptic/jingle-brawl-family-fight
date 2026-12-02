#!/usr/bin/env python3
"""setup_fighter.py <id> "<Name>" "<who>" "<outfit>" -> fighters/<id>/{fighter.json, ref/base_x4.png, prompts/*.txt}
base = jb-sprite-review/sprites/<id>.png (approved sprite), portrait = jb-portrait-review/final_crops/<id>.png (own photo crop)."""
import sys, os, json, subprocess
from PIL import Image
T = os.path.dirname(os.path.abspath(__file__)); R = os.path.dirname(T)
cid, name, who, outfit = sys.argv[1:5]
fd = os.path.join(R, 'fighters', cid); os.makedirs(os.path.join(fd, 'ref'), exist_ok=True)
base = f'/workspace/projects/jb-sprite-review/sprites/{cid}.png'; portrait = f'/workspace/projects/jb-portrait-review/final_crops/{cid}.png'
json.dump({'name': name, 'who': who, 'outfit': outfit, 'base': base, 'portrait': portrait}, open(os.path.join(fd, 'fighter.json'), 'w'))
a = Image.open(base).convert('RGBA'); a = a.crop(a.getbbox()); P = 4
c = Image.new('RGBA', (a.width + 2 * P, a.height + 2 * P), (0, 255, 255, 255)); c.alpha_composite(a, (P, P))
c.convert('RGB').resize((c.width * 4, c.height * 4), Image.NEAREST).save(os.path.join(fd, 'ref', 'base_x4.png'))
sys.path.insert(0, T); from moves import STRIPS
for s in STRIPS: subprocess.run([sys.executable, os.path.join(T, 'strip_prompt.py'), fd, s], check=True, stdout=subprocess.DEVNULL)
print(fd, 'ready')
