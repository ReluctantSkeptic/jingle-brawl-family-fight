"""prompt.py <id> <name>  (name like jab_00, bp_02, kick_01, bk_03, sp_04, hit_01) -> prints generation prompt. desc from chars/<id>/desc.json {name,gender,look}"""
import sys, json, re
cid, nm = sys.argv[1], sys.argv[2]
P = json.load(open('poses.json')); d = json.load(open(f'chars/{cid}/desc.json'))
mv = {'jab':'jab','bp':'big-punch','kick':'kick','bk':'big-kick','sp':'special','hit':'hit'}[nm.split('_')[0]]
i = int(nm.split('_')[1]); pose = P['moves'][mv]['poses'][i]
g = d['gender']; sub = {'boy':{'he':'he','his':'his','him':'him'}, 'girl':{'he':'she','his':'her','him':'her'}, 'man':{'he':'he','his':'his','him':'him'}, 'woman':{'he':'she','his':'her','him':'her'}}[g]
def fix(t):
    t = re.sub(r'\bHe\b', sub['he'].capitalize(), t)
    t = re.sub(r'\bhe\b', sub['he'], t); t = re.sub(r'\bhis\b', sub['his'], t); t = re.sub(r'\bhim\b', sub['him'], t)
    return t
common = (f"Pixel-art fighting-game sprite of the exact same chibi {g} {d['name']} from the first reference image ({d['look']}), "
 "drawn in the IDENTICAL chunky pixel-art style as the references: visible square pixel blocks about 8 to 12 pixels wide, thick 1-pixel black outline, flat cel shading, limited palette, no anti-aliasing, no gradients, no blur. "
 f"{sub['he'].capitalize()} faces right (chest and face turned toward the right, like the second reference, which shows only the pose style and is a different character: do NOT copy its face, hair or clothes). "
 "Whole body visible from hair to shoes with generous margin on all sides, the head drawn the same size as in the first reference and exactly the same face, hair, skin tone and clothing colors as the first reference. "
 "Background is perfectly flat pure blue #0000FF everywhere. No text, no shadow, no motion lines, no speed lines, no sparks, no effects, no scenery, no other characters. POSE: ")
print(common + fix(pose))
