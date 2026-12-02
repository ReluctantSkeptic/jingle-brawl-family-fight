"""Move plan for Jingle Brawl duel sheets (version 2 format, same rows/frame counts/timing as the shipped fighters).
Every strip starts with the GUARD pose as a scale/ground anchor (dropped from output unless used)."""
GUARD = ("fighting guard stance: body turned three-quarters toward the right, knees slightly bent, feet apart, "
         "both fists raised up near the chin, elbows tucked, confident focused face")
# strips: name -> list of pose texts (guard is prepended automatically)
STRIPS = {
 'idle':  ["guard stance breathing in: same guard stance, shoulders a tiny bit higher", "guard stance breathing out: same guard stance, knees a tiny bit more bent, shoulders slightly lower"],
 'run1':  ["running to the right, contact pose: right leg forward heel touching down, left leg back, arms swinging opposite, body leaning forward",
           "running to the right, down pose: right foot flat under the body, knee bent, left leg bending forward, arms crossing the body"],
 'run2':  ["running to the right, passing pose: left knee driving forward and up, right leg pushing off behind, arms swinging, body leaning forward",
           "running to the right, airborne pose: both feet briefly off the ground, legs split front and back, arms pumping"],
 'jump1': ["jump anticipation: deep crouch, knees very bent, arms swung back", "jump lift-off: springing upward, legs extending, both arms swinging up"],
 'jump2': ["jump peak: high in the air, knees tucked up, arms raised, happy face", "jump descent: falling, legs reaching down, arms out for balance"],
 'wave':  ["friendly wave: standing, right hand raised high open palm, big smile", "friendly wave: same, raised hand tilted the other way"],
 'fail1': ["defeated: shoulders slumped, head hanging down, arms dangling, sad face", "defeated: sitting down on the ground, knees up, head in hands"],
 'lp1':   ["JAB extending: the right arm halfway out, fist at chest height pointing right, left fist guarding the chin, torso rotating forward",
           "JAB full extension: the right arm straight out horizontally to the right at shoulder height with a clear closed fist, left fist at the chin, feet planted wide"],
 'lp2':   ["JAB impact hold: right arm still fully straight out to the right at shoulder height, whole body leaning forward over a bent front knee",
           "JAB retract: right arm bent halfway back, fist returning to the chest, leaning back toward the guard", ],
 'hp1':   ["BIG PUNCH wind-up: deep crouch, body twisted back away from the right, right fist pulled back beside the hip",
           "BIG PUNCH coil: leaning back on the rear leg, right fist cocked far behind at shoulder height, left hand pointing right"],
 'hp2':   ["BIG PUNCH lunge: long stride to the right, right fist swinging forward at chest height, elbow bent",
           "BIG PUNCH full power: huge lunge, deeply bent front knee, body leaning far right, right arm fully straight out to the right at chest height with a big fist"],
 'hp3':   ["BIG PUNCH follow-through: maximum forward lean to the right, right arm still fully extended, rear heel lifted, eyes shut, mouth open yelling",
           "BIG PUNCH recover: standing back up, right fist lowered, other hand on the hip, small proud smile"],
 'lk1':   ["KICK knee lift: right knee raised high in front of the hip, lower leg hanging, standing on the left leg, fists guarding",
           "KICK extending: right leg half extended toward the right with the shin angled up, standing on the left leg"],
 'lk2':   ["KICK full: right leg fully straight, horizontal out to the right at hip height, shoe pointing right, balanced on the left leg, torso leaning back",
           "KICK retract: right knee pulled back up bent in front of the hip, standing on the left leg"],
 'hk1':   ["BIG KICK crouch: deep low crouch, arms swinging back, preparing to jump",
           "BIG KICK chamber: leaning back, right knee pulled up very high toward the chest, arms out for balance"],
 'hk2':   ["BIG KICK lift: hopping off the ground with both feet lifted, right leg starting to swing up diagonally to the right",
           "BIG KICK rising: in the air, body tilted back, right leg swinging up diagonally to the right at 45 degrees"],
 'hk3':   ["BIG KICK full high kick: in the air, right leg fully straight stretched up-right at head height, left leg tucked, arms spread, shouting",
           "BIG KICK apex: same high kick held, upper body leaning back more, eyes shut tight, mouth open yelling"],
 'hk4':   ["BIG KICK coming down: right leg lowering bent at the knee, left leg reaching down to the ground, arms out",
           "BIG KICK landing: low crouch with both feet planted, knees bent, arms out for balance"],
 'hit1':  ["HIT impact: head snapped back, eyes squeezed shut, grimace, body recoiling to the left with arms flung out",
           "HIT knockback: leaning far back to the left, arms flailing, mouth open, feet sliding"],
 'hit2':  ["HIT stagger: hunched forward off balance, wobbly knees, one hand on the cheek, dizzy squint",
           "HIT recover: back in guard stance, fists up, determined frown"],
}
G = ('guard', 0)
# duel rows: list of (strip, index) where index 0 = guard in that strip, 1.. = poses
ROWS = {
 'idle': [('idle',0),('idle',1),('idle',2),('idle',2),('idle',1),('idle',0)],
 'run':  [('run1',1),('run1',2),('run2',1),('run2',2),('run1',1),('run1',2),('run2',1),('run2',2)],
 'jump': [('jump1',1),('jump1',2),('jump2',1),('jump2',2),('jump1',1)],
 'wave': [('wave',1),('wave',2),('wave',1),('wave',2)],
 'fail': [('fail1',1),('fail1',1),('fail1',2),('fail1',2),('fail1',2),('fail1',2),('fail1',2),('fail1',2)],
 'lp':   [('idle',0),('lp1',1),('lp1',2),('lp2',1),('lp2',2),('idle',0)],
 'hp':   [('idle',0),('hp1',1),('hp1',2),('hp2',1),('hp2',2),('hp3',1),('hp3',2),('idle',0)],
 'lk':   [('idle',0),('lk1',1),('lk1',2),('lk2',1),('lk2',2),('idle',0),('idle',0)],
 'hk':   [('idle',0),('hk1',1),('hk1',2),('hk2',1),('hk2',2),('hk3',1),('hk3',2),('hk4',1),('hk4',2)],
 # sp = generic placeholder (Yuriy 6:06 PM: standard set only, custom specials later): reuse the big punch
 'sp':   [('idle',0),('hp1',2),('hp2',1),('hp2',2),('hp3',1),('idle',0)],
 'hit':  [('hit1',1),('hit1',2),('hit2',1),('hit2',2)],
}
STRIKE = {'lp': [2, 3], 'hp': [3, 4], 'lk': [3, 3], 'hk': [4, 5], 'sp': [2, 3]}
MS = {'idle': None, 'run': None, 'jump': None, 'wave': None, 'fail': None, 'lp': [25,25,40,40,80,80],
      'hp': [47,47,46,35,65,74,73,73], 'lk': [20,20,20,100,54,53,53], 'hk': [40,40,40,40,60,60,87,86,87],
      'sp': [130,110,90,160,160,110], 'hit': None}
