"""mk_manifest.py <id> [gen_dir] : manifest for make_attack_rows.py from the 29-image frame plan (see FRAME_PLAN).
Reused frames (guard / windup / release hold) are repeated files, not new generations."""
import sys, json, copy
cid = sys.argv[1]; gdir = sys.argv[2] if len(sys.argv) > 2 else f'gen/{cid}'
tpl = json.load(open('round4/manifest.json'))
FRAME_PLAN = {
 'jab':       ['jab_00', 'jab_01', 'jab_02', 'jab_03', 'jab_04', 'jab_00'],
 'big-punch': ['bp_00', 'bp_00', 'bp_02', 'bp_03', 'bp_04', 'bp_05'],
 'kick':      ['jab_00', 'kick_01', 'kick_02', 'kick_03', 'kick_04', 'jab_00'],
 'big-kick':  ['bk_00', 'bk_01', 'bk_02', 'bk_03', 'bk_04', 'bk_05', 'bk_06', 'bk_00'],
 'special':   ['sp_00', 'sp_01', 'sp_02', 'sp_02', 'sp_04', 'sp_05'],
 'hit':       ['hit_00', 'hit_01', 'hit_02', 'jab_00'],
}
import os
if os.environ.get('SP_PLACEHOLDER'): FRAME_PLAN['special']=['bp_00','bp_02','bp_03','bp_04','bp_05','bp_05']
ch = json.load(open(f'chars/{cid}/char.json'))
m = {'palette': f'chars/{cid}/palette.json', 'ref_standing': ['special', 5], 'pitch_priors': tpl['pitch_priors'],
     'hair_rgb': ch['hair_rgb'], 'anchor_mask': 'hair', 'norm_power': 0.5, 'moves': {}}
for mv, names in FRAME_PLAN.items():
    frames = copy.deepcopy(tpl['moves'][mv]['frames'])
    for i, f in enumerate(frames): f['file'] = f'{gdir}/{names[i]}.jpg'
    m['moves'][mv] = {'frames': frames}
    for k in ('shift',):
        if k in tpl['moves'][mv]: m['moves'][mv][k] = tpl['moves'][mv][k]
if len(sys.argv) > 3: m['hair_rgb'] = json.loads(sys.argv[3])
out = f'chars/{cid}/round1'; import os; os.makedirs(out, exist_ok=True)
json.dump(m, open(f'{out}/manifest.json', 'w'), indent=1); print(out)
