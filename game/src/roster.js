// One config per person. Family labels, art refs, and specials are easy to
// change later (hobbies will replace placeholder specials when Yuriy sends them).

export const FAMILIES = {
  stasyuk: { id: "stasyuk", name: "Stasyuk Family", short: "Stasyuk" },
  kibitskiy: { id: "kibitskiy", name: "Kibitskiy Family", short: "Kibitskiy" },
};
export const FAMILY_IDS = /** @type {const} */ (["stasyuk", "kibitskiy"]);

const FULL = "full";
const PORTRAIT = "portrait";
const PLACEHOLDER = "placeholder";

// Projectile specials (Dec 5, FGDF-22): data only; game.js spawnProjectile() runs any of them. A fighter that uses one
// has a dedicated sp row in its duel sheet (index.json sp_rows) and a projectile strip (index.json fx, polish/forge/pipeline_chibi/projectile.py).
// Timing: startup = the special wind-up (untouchable, rooted), released on the sp row's strike frame; recover = locked after the
// release (punishable). One live projectile per fighter.
// Rush specials (Dec 5, FGDF-23): the fighter himself travels in a loop of the sp row (strike.sp at spinFps) until he connects once
// (dmg), then a burst of the cfg colours, push-back and a locked recovery with the landing frame(s). 8-frame sp row: 0-2 startup.
// THE JUMP RULE (FGDF-25, t141u) drives all of them: speed, travel and the jump-only dodge are shared (game.js SPECIAL_RULE), so
// there is no per-special speed. y / hover: height above the floor (kept low so a normal jump clears it).
export const RUSHES = {
  venik: { dmg: 16, startup: 0.5, recover: 0.45, kb: 700, up: 420, stun: 0.6, hover: 26, spinFps: 14, bursts: 4, pushBack: 260, maxT: 6,
    burst: ["#2f7d2a", "#5cae38", "#9bd155", "#7a5430"], pop: "НАПАРИЛСЯ!", popColor: "#cfe8ff", steam: true },
  // Em (FGDF-26): a cute ballerina twirl, a giant hand mixer in one hand and a big rolling pin in the other; flour and little cookies tumble off her
  pan: { dmg: 16, startup: 0.5, recover: 0.5, kb: 700, up: 460, stun: 0.6, hover: 18, spinFps: 13, bursts: 4, pushBack: 240, maxT: 6,
    burst: ["#ffffff", "#f6efe2", "#ffc8e6", "#ffd23f", "#c9cdd6"], pop: "FRESH BAKED!", popColor: "#ff7ae0", trail: "cookie" },
  // Esty (FGDF-27): in cute pink scrubs, a glam slide with an extra-ginormous cartoon syringe out in front; sparkle burst, then a one-knee landing and stand-up
  // (sp row: 3-5 the slide loop, 6 the knee, 7 standing up)
  syringe: { dmg: 16, startup: 0.5, recover: 0.6, kb: 700, up: 440, stun: 0.6, hover: 0, spinFps: 12, bursts: 4, pushBack: 200, maxT: 6, hitY: 80,
    burst: ["#ffffff", "#ff9ad5", "#ffd23f", "#c8f0ff"], pop: "FILLER UP!", popColor: "#ff9ad5", trail: "sparkle" },
  // Ally B (FGDF-37): Esty's glam slide, but with a giant real-estate FOR SALE yard sign (post + hanging board) held out in front; SOLD!
  // (sp row: 3-5 the slide loop, 6 the one-knee landing with the sign planted, 7 standing up)
  forsale: { dmg: 16, startup: 0.5, recover: 0.6, kb: 700, up: 440, stun: 0.6, hover: 0, spinFps: 12, bursts: 4, pushBack: 200, maxT: 6, hitY: 80,
    burst: ["#ffffff", "#e8203a", "#ffd23f", "#ff9ad5"], pop: "SOLD!", popColor: "#e8203a", trail: "sparkle" },
  // Phoebe (FGDF-40): super cute gymnast cartwheels (no prop), twinkling gold/pink sparkles falling off her; a curtsy wind-up, a V-arms finish
  cartwheel: { dmg: 16, startup: 0.5, recover: 0.5, kb: 700, up: 440, stun: 0.6, hover: 0, spinFps: 11, bursts: 4, pushBack: 220, maxT: 6, hitY: 100,
    burst: ["#ffb3d9", "#ff7ac0", "#ffffff", "#ffe066", "#d9b8ff"], pop: "PERFECT 10!", popColor: "#ff7ae0", trail: "twinkle" },
  // Mars (FGDF-28): grows a lightning-bolt tail and spins in an electric hurricane kick; lightning burst at the contact
  thunder: { dmg: 16, startup: 0.5, recover: 0.45, kb: 760, up: 460, stun: 0.6, hover: 22, spinFps: 15, bursts: 4, pushBack: 250, maxT: 6,
    burst: ["#fff7a0", "#ffd23f", "#ffffff", "#8fe3ff"], pop: "ZAP!", popColor: "#ffd23f", trail: "zap" },
  // Mars (FGDF-55): a FIRE BREAKDANCE combo (sp2 row: 0 guard, 1 crouch | 2-3 windmill, 4 flare, 5 headspin | 6-7 flaming kicks). He spins low along the floor at the shared
  // speed trailing fire (floor flames, ember sparks, flame rings), carries the rival to the wall with a burning, bouncing tumble (code-only), and finishes with flaming kicks.
  breakdance: { row: "sp2", castSeq: [0, 1, 1], loop: [2, 3, 2, 3, 2, 3, 4, 4, 5, 5, 5, 5], loopFps: 12, landSeq: [6, 7, 7, 6, 7, 0], fire: true, kick: true, fireTumble: true,
    dmg: 16, startup: 0.55, recover: 0.9, kb: 850, up: 760, stun: 0.8, hover: 0, spinFps: 12, bursts: 4, pushBack: 240, maxT: 6, hitY: 80,
    burst: ["#ff3d1a", "#ff8a1f", "#ffd23f", "#fff2a8"], pop: "BREAK IT DOWN!", popColor: "#ff6a1f" },
  // Esther (FGDF-30): a track-star speed-run tackle. A ~1 s cartoon feet-spin wind-up in one spot (sp 1-2 = the leg-blur wheel, with
  // dust and smoke puffs), then a sprint across with huge exaggerated strides (sp 3-6) and speed lines, tackling the rival along; 7 = skid stop
  sprint: { dmg: 16, startup: 1.0, recover: 0.5, kb: 820, up: 520, stun: 0.7, hover: 0, spinFps: 16, stride: true, bursts: 4, pushBack: 150, maxT: 6, hitY: 110,
    wind: [1, 2], windFps: 16, windDust: true, burst: ["#ffffff", "#d9d2c5", "#ff5a4e", "#b9ff3a"], pop: "PERSONAL BEST!", popColor: "#ff5a4e", trail: "speed" },
};

// Faya (FGDF-31): a leafy vine shoots out low (the jump rule: a jumper is missed), wraps the first grounded rival, reels them back to
// her, she boinks them on the top of the head (slapstick, squash + stars) and they skid back ~4 fighter widths. The one special that
// PULLS instead of carrying through (t149u). dmg = total (the wrap tick + the boink).
export const VINES = {
  grab: { sheet: "fx/faya_vine", dmg: 16, tick: 4, startup: 0.5, recover: 0.5, y: 52, half: 60, reelSpeed: 900, bonkAt: 0.24, fling: 432, flingSpeed: 1500, stun: 0.9, fps: 10, castFrames: 3, grabPop: "MINE!", pop: null,   /* t195u: one callout (MINE!) */ popColor: "#4f9a2a",
    tail: 48, anchors: { 3: [95, -46], 4: [95, -76], 5: [31, -151], 6: [22, -111] } },   // FGDF-31: the stem runs from the vine tip in her hands (cell px from the pivot, per sp frame) to the head strip end
  // Grandpa St (FGDF-38): Faya's yank with a giant dynamic microphone thrown on its cord; the cable runs from his hand the whole time
  // (cord: black cable, no leaves; tail = the cable end of the strip in cell px; inHand: in the bonk and the skid the mic is the one drawn
  // in his own sp row, so the thrown one is hidden; sp row: 0-2 wind-up, 3 lash, 4 reel, 5-6 the bonk, 7 a crooner bow)
  mic: { sheet: "fx/grandpast_mic", dmg: 16, tick: 4, startup: 0.5, recover: 0.6, y: 60, half: 60, reelSpeed: 900, bonkAt: 0.24, fling: 432, flingSpeed: 1500, stun: 0.9, fps: 8, castFrames: 3,
    cord: true, tail: 50, inHand: true, hand: [80, 74], grabPop: "CHECK 1-2!", pop: null,   /* t195u: one callout (CHECK 1-2!) */ popColor: "#ffd23f", bits: ["#2b2b33", "#c9cdd6", "#ffd23f", "#ffffff"] },
};

// Inna (FGDF-33): a yoga mat pushed along the floor UNROLLS toward the rival (the rolling front is the hit, the jump rule), carries them
// to the wall, rolling the rival in a full 360 so they finish upright, then rolls back up to her and vanishes; she holds a tree pose.
export const MATS = {
  yoga: { sheet: "fx/inna_mat", dmg: 16, kb: 760, up: 640, stun: 0.9, startup: 0.6, recover: 0.5, spawnX: 80, y: 36, r: 44, fps: 14, rest: 0.3, backSpeed: 1100, flip: 1.1,
    colors: ["#170018", "#822398", "#c372dc"], boom: ["#c372dc", "#822398", "#ffffff", "#7fe0d0"], pop: "NAMASTE!", popColor: "#9a62e0" },
  // treadmill (Liliya, FGDF-54): she slams a treadmill down; its belt shoots out low across the floor like a conveyor (the travelling hitbox, the
  // shared rule), she jogs in place on the deck, a speed readout climbs 6.0 / 9.0 / 12.0!, the carried rival scrambles along and is flung into a 360.
  treadmill: { belt: true, jog: 12, slamAt: 0.8, dmg: 16, kb: 900, up: 760, stun: 0.9, startup: 1.2, recover: 0.3, spawnX: 108, y: 36, r: 44, rest: 0.4, backSpeed: 1100,
    boom: ["#7dff6a", "#ffffff", "#8fd8ff", "#ff7ac8"], pop: "CARDIO!", popColor: "#7dff6a", speeds: ["6.0", "9.0", "12.0!"] },
};

export const PROJECTILES = {
  // cork (Paul, FGDF-53): a huge camo blunderbuss goes KA-BLAMMO!, the recoil sits Paul on his butt (his cap flies off) and a beach-ball-sized
  // rubber cork bounces low along the floor; the carried rival does the shared 360 flip. The callout is the blast.
  // FGDF-53 (t191u): the cork is replaced by a mean cartoon bullet (cork.bullet) that flies straight and low; its boxing glove springs out of the nose and the PUNCH is the hit + KA-BLAMMO!.
  cork: { sheet: "fx/paul_cork", dmg: 16, kb: 900, up: 760, stun: 0.9, startup: 1.5, recover: 1.5, spawnX: 120, y: 44, r: 44, hitY: 70, fps: 1, roll: { turns: 1, hop: 16 },
    pop: "KA-BLAMMO!", popColor: "#ff8a1f",
    cork: { bullet: { h: 84, back: -68, nose: 36, reach: 98, glove: 46, near: 260 }, muzzleX: 95, muzzleY: 165, drop: 110, g: 2600, amp: 8, per: 0.5, slide: 170, slideT: 0.4, shake: 11, boom: ["#ff8a1f", "#ffd23f", "#8a8a92", "#ffffff"] } },
  // machine gun (Paul, t192u): same rule as the bullet above; sp2 row = Paul with the giant machine gun; the bullet is cute and happy and a muscly arm uppercuts.
  // t194u: the cute bullet + the muscly uppercut arm are pixel-art frames (fx/paul_bullet); machinegunVec below is the older canvas-vector bullet (inactive fallback).
  machinegun: { sheet: "fx/paul_bullet", row: "sp2", castSeq: [0, 1, 2, 3], landSeq: [4, 5, 6, 7], dmg: 16, kb: 900, up: 760, stun: 0.9, startup: 1.5, recover: 1.5, spawnX: 150, y: 44, r: 44, hitY: 70, fps: 1, roll: { turns: 1, hop: 16 },
    pop: "KA-BLAMMO!", popColor: "#ff8a1f",
    cork: { bullet: { sprite: true, h: 84, back: -68, nose: 36, reach: 98, glove: 46, near: 260 }, muzzleX: 150, muzzleY: 118, drop: 110, g: 2600, amp: 8, per: 0.5, slide: 170, slideT: 0.4, shake: 11, boom: ["#ff8a1f", "#ffd23f", "#8a8a92", "#ffffff"] } },
  machinegunVec: { sheet: "fx/paul_cork", row: "sp2", castSeq: [0, 1, 2, 3], landSeq: [4, 5, 6, 7], dmg: 16, kb: 900, up: 760, stun: 0.9, startup: 1.5, recover: 1.5, spawnX: 150, y: 44, r: 44, hitY: 70, fps: 1, roll: { turns: 1, hop: 16 },
    pop: "KA-BLAMMO!", popColor: "#ff8a1f",
    cork: { bullet: { cute: true, uppercut: true, h: 84, back: -68, nose: 36, reach: 98, glove: 46, near: 260 }, muzzleX: 150, muzzleY: 118, drop: 110, g: 2600, amp: 8, per: 0.5, slide: 170, slideT: 0.4, shake: 11, boom: ["#ff8a1f", "#ffd23f", "#8a8a92", "#ffffff"] } },
  // log (Matt): a ground roller; knocks the rival down (big launch) and breaks away
  log: { sheet: "fx/matt_log", dmg: 16, kb: 950, up: 820, stun: 0.9, startup: 0.5, recover: 0.54, spawnX: 80, y: 36, r: 56, fps: 14, breakAway: true, roll: { turns: 2, hop: 28 }, pop: "TIMBER!", popColor: "#6b3f1f" },
  // t195u: the five placeholder fighters get real sprite specials (Luna pixel strips, 2x grid): each rolls low at the shared 500 px/s
  // (jump rule), carries the first grounded rival to the wall, 16 dmg, ONE themed callout. The old code-drawn carriers stay as SPECIAL_VARIANTS.<id>.legacy.
  ornament: { sheet: "fx/allas_ornament", dmg: 16, kb: 760, up: 620, stun: 0.8, startup: 0.5, recover: 0.6, spawnX: 90, y: 58, r: 48, fps: 8, roll: { turns: 1, hop: 30 },
    boom: ["#e8203a", "#ffd23f", "#ffffff", "#7fd3ff"], pop: "JINGLE!", popColor: "#ffd23f" },
  chestnut: { sheet: "fx/harper_chestnut", dmg: 16, kb: 760, up: 620, stun: 0.8, startup: 0.5, recover: 0.6, spawnX: 90, y: 70, r: 48, fps: 10,
    boom: ["#ff6a1f", "#ffcf33", "#5a2a12", "#ffffff"], pop: "HOT HOT HOT!", popColor: "#ff6a1f" },
  snowball: { sheet: "fx/nora_snowball", dmg: 16, kb: 760, up: 620, stun: 0.8, startup: 0.5, recover: 0.6, spawnX: 90, y: 57, r: 50, fps: 8, roll: { turns: 1, hop: 24 },
    boom: ["#ffffff", "#cfe8ff", "#9fd0ff"], pop: "SNOWED IN!", popColor: "#cfe8ff" },
  coal: { sheet: "fx/shiloh_coal", dmg: 16, kb: 760, up: 620, stun: 0.8, startup: 0.6, recover: 0.6, spawnX: 90, y: 49, r: 50, fps: 8, slam: { h: 220, t: 0.18 },
    boom: ["#24222b", "#55525e", "#ff6a1f", "#ffcf33"], pop: "LUMP OF COAL!", popColor: "#ff6a1f" },
  cocoa: { sheet: "fx/remi_cocoa", dmg: 16, kb: 760, up: 620, stun: 0.8, startup: 0.5, recover: 0.6, spawnX: 90, y: 63, r: 50, fps: 8,
    boom: ["#6b3a1f", "#f6e6d0", "#ffffff"], pop: "EXTRA WHIP!", popColor: "#f6e6d0" },
  // t197u (Aura, the newborn Stasyuk sister): Diaper Blowout. A loaded diaper rolls low at the shared 500 px/s (jump it) and carries the rival to the wall;
  // 22 dmg (hella strong), BLOWOUT! once, a green pixel stink cloud (fx/aura_stink) bursts on contact and at the wall, and the rival is STINKY for
  // stink.t s after the stun: left/right reversed (a CPU victim stumbles about at random), pixel stink lines over the head (game.js stink()).
  diaper: { sheet: "fx/aura_diaper", dmg: 22, kb: 760, up: 620, stun: 0.6, startup: 0.5, recover: 0.6, spawnX: 90, y: 62, r: 50, fps: 8, roll: { turns: 1, hop: 24 },
    boom: ["#8fdc2a", "#4f9a1c", "#f6efe2", "#c8a03a"], pop: "BLOWOUT!", popColor: "#9be22d", stink: { t: 2, cloud: "fx/aura_stink" } },
  // volleyball (Gracie, FGDF-32): spiked down from a small jump, slams the floor (squash + dust) and rolls like Matt's log; bounces away on the last hit
  volleyball: { sheet: "fx/gracy_volleyball", dmg: 16, kb: 900, up: 760, stun: 0.8, startup: 0.6, recover: 0.54, spawnX: 90, y: 40, r: 50, fps: 14, breakAway: true,
    slam: { h: 190, t: 0.16 }, roll: { turns: 2.5, hop: 42 }, boom: ["#ffffff", "#ffd23f", "#3a7bd5", "#ff5a4e"], pop: "SPIKE!", popColor: "#ff5a4e" },
  // paint (Abby, FGDF-34): a head-sized paint bubble flicked off a giant paintbrush swung like a bat; flies low, SPLAT on the contact, carries
  // the rival to the wall dripping, and they stay covered in paint for paint.t s after the last hit
  paint: { sheet: "fx/abby_bubble", dmg: 16, kb: 700, up: 520, stun: 0.8, startup: 0.5, recover: 0.6, spawnX: 100, y: 60, r: 42, fps: 10,
    paint: { t: 1.0, colors: ["#fb34ad", "#42b0fd", "#fee40a", "#fda801"] }, hitPop: "SPLAT!", popColor: "#fb34ad" },
  // golf (Slavic, FGDF-35): teed off with a golf club; the ball rolls along the floor GROWING from a golf ball (grow.from) to log size over
  // grow.t s (y / r are the full size), then bowls the rival to the wall like Matt's log; a jump clears it even at full size (the jump rule)
  golf: { sheet: "fx/slavic_golf", dmg: 16, kb: 950, up: 820, stun: 0.9, startup: 0.7, recover: 0.6, spawnX: 90, y: 34, r: 56, fps: 14, breakAway: true,
    grow: { from: 0.22, t: 1.2 }, roll: { turns: 3, hop: 22 }, boom: ["#ffffff", "#d9dde6", "#e8364a", "#9aa3b0"], pop: "FORE!", popColor: "#2f9e44" },
  // buddy (Ares, FGDF-36): a little orange BLOCK BUDDY (an original blocky critter with a fuse) built in front of him in three steps during
  // the wind-up (build.steps = the visible share of its height, from the feet up; feet/top = its rows in the strip), then it waddles low at
  // the shared speed, grabs the first grounded rival and pushes them to the wall hissing, fuse flashing (strip frames 4-7), and KA-BOOM
  buddy: { sheet: "fx/ares_buddy", dmg: 16, kb: 900, up: 780, stun: 0.9, startup: 0.75, recover: 0.6, spawnX: 110, y: 48, r: 46, fps: 12, walkN: 4, fuseN: 4,
    build: { steps: [0.35, 0.56, 1], feet: 95, top: 8 }, explode: true, boom: ["#ff8a1f", "#ffd23f", "#ffffff", "#c8431a", "#5a5a5a"], hitPop: "KA-BOOM!", popColor: "#ff8a1f" },
  // borscht (Grandma St, FGDF-43): a SUMMON: a person-sized pot of borscht rises out of the floor at the far wall on the rival's side
  // (summon.inset from the wall), tips and spills (strip frames 0-3 over summon.tip s from summon.rise); the borscht then rolls LOW back as a bubbling lava wave
  // across the floor at the shared speed (the jump rule), catches the first grounded rival and sweeps them along to the wall behind her,
  // "burning" them red (burn.t s) with steam; SERVED BORSCHT! on the last hit. The pot sinks back into the floor when the soup is spent.
  borscht: { sheet: "fx/grandmast_borscht", dmg: 16, kb: 760, up: 560, stun: 0.8, startup: 0.6, recover: 0.6, spawnX: 0, y: 0, r: 40, fps: 10,
    summon: { sheet: "fx/grandmast_pot", inset: 250, mouth: 110, k: 1.35, rise: 0.35, tip: 0.4, pour: 2, sink: 0.4 }, burn: { t: 1.0, color: "#e8203a" },
    boom: ["#e8203a", "#a3122a", "#ffffff", "#ff8a1f", "#5fae2e"], pop: "SERVED BORSCHT!", popColor: "#e8203a", hitY: 44 },
  // chord (Grandma KB, FGDF-45): she sits on a stool in a spotlight and strums; a rainbow music-note / sound-ring wave rolls LOW along the
  // floor at the shared speed (jump rule), catches the first grounded rival and carries them to the wall: 3 pulses (the equalizer bars bounce
  // under them, hearts + notes pop) while they do a code-only wiggle dance, then the last strum snaps a string (BOING) and they tumble.
  chord: { sheet: "fx/grandmakb_chord", dmg: 16, kb: 760, up: 560, stun: 0.9, startup: 1.0, recover: 0.9, spawnX: 90, y: 53, r: 40, fps: 10, hitY: 70,
    chord: { pulses: 3 }, pop: "HALLELUJAH!", popColor: "#ffd23f" },
  // delivery (Grandpa KB, FGDF-46): he whistles a car-hauler in (it backs in behind him, amber hazards and BEEPs, ramp drops, startup s) and points: ONE cartoon car rolls
  // off the ramp low at the shared speed (jump rule), catches the first grounded rival and carries them to the far wall (honks), 16 dmg, ПОЕХАЛИ! once; the truck pulls away
  // in smoke. deliver: slot = car centre to the truck's rear, back = how far behind the truck starts, rampT = ramp drop window (s), ramp/deck = ramp length / deck height (px).
  delivery: { sheet: "fx/grandpa_car", dmg: 16, kb: 760, up: 560, stun: 0.9, startup: 1.2, recover: 0.8, spawnX: -100, y: 0, r: 60, fps: 12, hitY: 70,
    deliver: { sheet: "fx/grandpa_truck", slot: 130, back: 760, arrive: 0.8, rampT: [0.7, 1.1], leave: 2.1, leaveSpeed: 900, accel: 1400, stack: 470, stackY: 250, deck: 56, ramp: 110 },
    roll: { turns: 1.5, hop: 48 }, pop: "ПОЕХАЛИ!", popColor: "#ff9f1c" },
  // prompt (Yuriy, FGDF-47): he sits and types (code rain behind the fighters, on his side), a chat bubble types out the prompt (prompt.text, from prompt.at over
  // prompt.dur s), then three C-A-T letter blocks roll out low at the shared speed (jump rule), catch the first grounded rival and carry them to the far wall,
  // 16 dmg with full juice, SUPERINTELLIGENCE ACHIEVED! once. prompt.back/front = how far the rain reaches behind / ahead of him; lead/gap = block spacing; hop = hop height.
  prompt: { sheet: "fx/yuriy_blocks", dmg: 16, kb: 760, up: 560, stun: 0.9, startup: 1.7, recover: 0.8, spawnX: 60, y: 0, r: 50, fps: 8, hitY: 70,
    prompt: { text: "GPT, how me spell cat", at: 0.6, dur: 0.9, size: 46, linger: 3, back: 320, front: 160, lead: 30, gap: 80, hop: 14, boom: ["#27ff6b", "#d6ffe0", "#ffffff", "#e8364a", "#ffd23f"] },
    roll: { turns: 1.5, hop: 34 }, pop: "SUPER\nINTELLIGENCE\nACHIEVED!", popUp: 400, popX: 960, popColor: "#39ff6a" },   // FGDF-47: three stacked lines, above the fighters
  // hedgehog (Bella, FGDF-48): she poofs into a chubby, funny hedgehog (poof at poof.at of the wind-up), curls into a spiky ball and rolls LOW at the shared speed
  // (jump rule, carry-through to the wall, 16 dmg); on the catch little spikes stick in the rival's bottom (spiky.t s, a code-only hop / wiggle) and she poofs back
  // (poof.back of the recovery). SPIKY HUG! once. sp row: 0 guard, 1 spin, 2 poof, 3 hedgehog, 4 curling | 5 dust, 6 poof, 7 hug.
  hedgehog: { sheet: "fx/bella_hedgehog", dmg: 16, kb: 760, up: 560, stun: 0.9, startup: 1.2, recover: 0.9, spawnX: 70, y: 0, r: 46, fps: 14, hitY: 70,
    ride: true, roll: { turns: 2, hop: 26 }, spiky: { t: 1.0 }, poof: { at: 0.45, back: 0.3, colors: ["#ffffff", "#ffc7ec", "#ff7ae0", "#ffd23f"] }, pop: "SPIKY HUG!", popColor: "#ff7ae0" },
  // capybara (Elizabeth, FGDF-49): she summons a giant, deadpan, LOW and squat capybara in a poof, jumps on its back and rides it like a rodeo cowboy on a wild bull
  // (bucking, one hand up, hat waving): the capybara charges LOW at the shared speed (jump rule, the hit is the capybara's 70 px, carry-through to the wall, 16 dmg),
  // YEEHAW! once; at the wall the pair poofs off and she poofs back at the end of the recovery. sp row: 0 guard, 1 summon, 2 poof, 3 leap, 4 astride | 5 dust, 6 poof, 7 hat tip.
  capybara: { sheet: "fx/elizabeth_capybara", dmg: 16, kb: 760, up: 560, stun: 0.9, startup: 1.3, recover: 0.9, spawnX: -20, y: 0, r: 60, fps: 10, hitY: 70,
    ride: true, roll: { turns: 2, hop: 36 }, poofOff: true, poof: { at: 0.4, back: 0.3, colors: ["#ffffff", "#f2e6c8", "#e8c48a", "#ffd23f"] }, pop: "YEEHAW!", popColor: "#ffd23f" },
  // lego (Ares, FGDF-56): he speed-builds a toy-brick tower in front of him (bricks snap in, sparkles, a brick counter) until it reaches the top of the screen, it wobbles,
  // topples toward the rival and crashes; the crash sends a LOW wave of bouncing bricks along the floor (the shared rule). sp2 row: 0 guard, 1 scoop, 2-4 building | 5 shove | 6 flinch, 7 proud.
  lego: { row: "sp2", castSeq: [1, 2, 3, 4, 2, 3, 4, 2, 3, 4, 2, 3, 4, 2, 3, 4, 2, 3, 4, 2, 3, 4], castFps: 9, landSeq: [6, 6, 7, 7], dmg: 16, kb: 900, up: 780, stun: 0.9, startup: 2.0, recover: 1.0, spawnX: 49, y: 40, r: 44, hitY: 60, fps: 1,
    roll: { turns: 1, hop: 14 }, pop: "BRICKSLIDE!", popColor: "#ffd23f",
    tower: { rows: 28, rowH: 22, w: 58, build: 1.65, wobble: 0.75, jumpAt: 0.2, topple: 0.5, debris: 36, colors: ["#e8352b", "#f7c928", "#2f6fd6", "#2fa94e", "#f2f2f2"] },
    wave: { bricks: 12, amp: 34 }, boom: ["#e8352b", "#f7c928", "#2f6fd6", "#2fa94e", "#f2f2f2"] },
  // laptop (Roman): skims at knee/waist height
  laptop: { sheet: "fx/roman_laptop", dmg: 16, kb: 640, up: 380, stun: 0.6, startup: 0.5, recover: 0.54, spawnX: 70, y: 62, r: 48, fps: 12, pop: "FORCE QUIT!", popColor: "#42b0fd" },
};

// FGDF-55/56: Mars and Ares each have a NEW special; the previous ones stay in the code as inactive fallbacks (set SPECIAL_VARIANT.mars = "thunder" / .ares = "buddy" to bring them back).
export const SPECIAL_VARIANT = { mars: "breakdance", ares: "lego", paul: "machinegun", alla_s: "sprite", harper: "sprite", nora: "sprite", shiloh: "sprite", remi: "sprite" };   // t195u placeholders: "sprite" | "legacy" (the old code-drawn carrier)   // paul: "machinegun" (sprite bullet) | "machinegunVec" (vector bullet) | "blunderbuss" (old gun + angry bullet)
export const SPECIAL_VARIANTS = {
  // t195u: the five placeholder fighters (sprite = new Luna pixel strip; legacy = the old code-drawn LEGACY carrier in game.js)
  alla_s: { sprite: { special: "Ornament Orbit", desc: "A giant shiny glass ornament rolls low across the yard, twinkling, and bowls over the first rival it reaches. JINGLE! Jump it!", specialFx: "projectile", projectile: PROJECTILES.ornament },
    legacy: { special: "Ornament Orbit", desc: "A swarm of shiny ornaments orbits out and bonks everyone in reach.", specialFx: "present", projectile: null } },
  harper: { sprite: { special: "Roasted Chestnut Barrage", desc: "Lobs a giant flaming chestnut straight off an open fire; it tumbles low across the yard. Hot hot hot! Jump it!", specialFx: "projectile", projectile: PROJECTILES.chestnut },
    legacy: { special: "Roasted Chestnut Barrage", desc: "Lobs a fan of flaming chestnuts straight off an open fire. Hot hot hot!", specialFx: undefined, projectile: null } },
  nora: { sprite: { special: "Snow Fort Snowball Storm", desc: "Packs a giant snowball in one second flat and rolls it low across the yard; whoever it catches gets rolled up in it. Jump it!", specialFx: "projectile", projectile: PROJECTILES.snowball },
    legacy: { special: "Snow Fort Snowball Storm", desc: "Builds a snow fort in one second flat and buries the other team in a snowball storm.", specialFx: undefined, projectile: null } },
  shiloh: { sprite: { special: "Naughty Coal Eclipse", desc: "A moon-sized lump of glowing coal drops out of the sky in front of her and tumbles low across the yard at the naughtiest rival. Jump it!", specialFx: "projectile", projectile: PROJECTILES.coal },
    legacy: { special: "Naughty Coal Eclipse", desc: "The sky goes dark and a moon-sized lump of coal drops on the naughtiest rival.", specialFx: undefined, projectile: null } },
  remi: { sprite: { special: "Hot Cocoa Cannon", desc: "Blasts a wave of hot cocoa with a giant whipped-cream marshmallow surfing on top, low across the yard. Extra whipped cream! Jump it!", specialFx: "projectile", projectile: PROJECTILES.cocoa },
    legacy: { special: "Hot Cocoa Cannon", desc: "A giant mug blasts a stream of hot cocoa and rapid-fire marshmallows. Extra whipped cream.", specialFx: undefined, projectile: null } },
  mars: {
    breakdance: { special: "Fire Breakdance", desc: "Breaks into a fire breakdance: windmills, flares and a headspin across the yard, trailing flames, embers and rings of fire, then flaming kicks. Rivals get carried away in a burning, bouncing tumble. Jump it!", specialFx: "rush", rush: RUSHES.breakdance },
    thunder: { special: "Thunder Tail Tornado", desc: "Sprouts a zigzag lightning tail and spins across the yard in a crackling hurricane kick. ZAP!", specialFx: "rush", rush: RUSHES.thunder },
  },
  ares: {
    lego: { special: "Brick Tower Topple", desc: "Speed-builds a toy-brick tower to the top of the screen, then shoves it over: it crashes into a low wave of bouncing bricks that sweeps rivals away. Jump it!", specialFx: "projectile", projectile: PROJECTILES.lego },
    buddy: { special: "Block Buddy Boom", desc: "Stacks three blocks into a grinning Block Buddy with a fuse on its head. It waddles across the yard, grabs a rival, hisses... and goes KA-BOOM!", specialFx: "projectile", projectile: PROJECTILES.buddy },
  },
  // FGDF-53 (t192u): Paul: a giant modern machine gun (sp2 row) fires a cute happy bullet; at the end a muscly arm pops out of its nose and throws an UPPERCUT. The blunderbuss + angry-bullet version stays as the inactive fallback.
  paul: {
    machinegun: { special: "Machine Gun Uppercut", desc: "Hauls out a ridiculously huge modern machine gun and fires a cute, happy cartoon bullet low along the floor; when it reaches the rival a muscly arm pops out of its nose and throws an uppercut. The recoil sits him on his butt and his cap flies off. Jump it!", specialFx: "projectile", projectile: PROJECTILES.machinegun },
    machinegunVec: { special: "Machine Gun Uppercut", desc: "Hauls out a ridiculously huge modern machine gun and fires a cute, happy cartoon bullet low along the floor; when it reaches the rival a muscly arm pops out of its nose and throws an uppercut. The recoil sits him on his butt and his cap flies off. Jump it!", specialFx: "projectile", projectile: PROJECTILES.machinegunVec },
    blunderbuss: { special: "Blunderbuss Blam", desc: "Hauls out a ridiculously huge camo blunderbuss with a wobbly scope and fires a mean cartoon bullet low along the floor; when it reaches the rival a boxing glove springs out of its nose and punches. The recoil sits him on his butt and his cap flies off. Jump it!", specialFx: "projectile", projectile: PROJECTILES.cork },
  },
};

function C(id, name, opts) {
  return {
    id,
    name,
    title: opts.title || "",
    special: opts.special,
    desc: opts.desc,
    specialFx: opts.specialFx || id,
    projectile: opts.projectile || null,
    rush: opts.rush || null,
    vine: opts.vine || null,
    mat: opts.mat || null,
    hobby: opts.hobby ?? null,
    families: opts.families,
    art: opts.art || FULL,
  };
}

const SHARED = ["stasyuk", "kibitskiy"];

// Existing specials are kept. Placeholders and portrait-only fighters use a
// generic funny present toss until hobbies arrive.
export const CHARACTERS = {
  yuriy: C("yuriy", "Yuriy", { title: "Galaxy Gameplanner", special: "Mission-Critical Prompt", desc: "Sits down and types furiously while green code rain pours off him, asks GPT how to spell cat, and three C-A-T blocks roll out and hit way too hard. Jump them!", specialFx: "projectile", families: SHARED, projectile: PROJECTILES.prompt }),
  inna: C("inna", "Inna", { title: "Yoga Guru", special: "Yoga Mat Flip", desc: "Rolls out a yoga mat that unrolls across the yard, flips rivals upside down and carries them to the wall while she holds a perfect tree pose. Namaste!", specialFx: "mat", families: SHARED,
    mat: MATS.yoga }),
  ares: C("ares", "Ares", { title: "Block Builder", ...SPECIAL_VARIANTS.ares[SPECIAL_VARIANT.ares], families: SHARED }),
  mars: C("mars", "Mars", { title: "Orbit Oddball", ...SPECIAL_VARIANTS.mars[SPECIAL_VARIANT.mars], families: SHARED }),

  // Stasyuk-only
  grandpa_st: C("grandpa_st", "Grandpa", { title: "Golden Crooner", special: "Mic Drop Boink", desc: "Swings a giant microphone on its cord across the yard, reels a rival in like a fish, BOINKs them on the head and takes a bow.", specialFx: "vine", families: ["stasyuk"],
    vine: VINES.mic }),
  grandma_st: C("grandma_st", "Grandma", { title: "Stasyuk Grandma", special: "Served Borscht", desc: "Waves her ladle: a giant pot of borscht rises at the far end of the yard, tips over, and a hot red wave of soup sweeps rivals off their feet. Jump it!", specialFx: "projectile", families: ["stasyuk"],
    projectile: PROJECTILES.borscht }),
  vasily: C("vasily", "Vasily", { title: "Breezy Blueprint", special: "Venik Hurricane", desc: "Whirls a leafy sauna venik in each hand like helicopter blades and whips rivals off their feet.", specialFx: "rush", families: ["stasyuk"],
    rush: RUSHES.venik }),
  ally_b: C("ally_b", "Ally B", { title: "Top Realtor", special: "Sold-Sign Slide", desc: "Hoists a giant FOR SALE yard sign and glam-slides across the yard sign-first, then plants it on one knee. SOLD!", specialFx: "rush", families: ["stasyuk"],
    rush: RUSHES.forsale }),
  esther: C("esther", "Esther", { title: "Track Star", special: "Turbo Track Tackle", desc: "Spins her feet in one spot like a cartoon until the smoke pours out, then sprints across the yard with giant strides and tackles rivals all the way to the wall.", specialFx: "rush", families: ["stasyuk"],
    rush: RUSHES.sprint }),
  abby: C("abby", "Abby", { title: "Little Artist", special: "Paint Bubble Home Run", desc: "Swings a giant paintbrush like a baseball bat and smacks a head-sized paint bubble across the yard. SPLAT! Rivals get covered in paint.", specialFx: "projectile", families: ["stasyuk"],
    projectile: PROJECTILES.paint }),
  gracy: C("gracy", "Gracie", { title: "Cheer Captain", special: "Volleyball Spike Roll", desc: "Pops up a giant volleyball, jumps and SPIKES it into the floor, and it rolls across the yard bowling rivals over. Go team!", specialFx: "projectile", families: ["stasyuk"],
    projectile: PROJECTILES.volleyball }),
  esty: C("esty", "Esty", { title: "Pocket Thunder", special: "Booster Shot Slide", desc: "In her cute pink scrubs, pulls out an extra-ginormous cartoon syringe and glam-slides across the yard, syringe first, then strikes a pose on one knee.", specialFx: "rush", families: ["stasyuk"],
    rush: RUSHES.syringe }),
  roman: C("roman", "Roman", { title: "Coming Soon", special: "Laptop Hadouken", desc: "Pulls out a half-open laptop and hurls it across the yard like a fireball.", specialFx: "projectile", families: ["stasyuk"],
    projectile: PROJECTILES.laptop }),
  slavic: C("slavic", "Slavic", { title: "Easygoing Ace", special: "Hole-in-One Hurricane", desc: "Tees off with a golf club. FORE! The ball rolls across the yard, growing bigger and bigger until it is as big as a log, and bowls rivals over.", specialFx: "projectile", families: ["stasyuk"],
    projectile: PROJECTILES.golf }),
  alla_s: C("alla_s", "Ally S", { title: "Coming Soon", ...SPECIAL_VARIANTS.alla_s[SPECIAL_VARIANT.alla_s], families: ["stasyuk"] }),
  harper: C("harper", "Harper", { title: "Firecracker Captain", ...SPECIAL_VARIANTS.harper[SPECIAL_VARIANT.harper], families: ["stasyuk"] }),
  nora: C("nora", "Nora", { title: "Snow-Day Strategist", ...SPECIAL_VARIANTS.nora[SPECIAL_VARIANT.nora], families: ["stasyuk"] }),
  shiloh: C("shiloh", "Shiloh", { title: "Quiet Eclipse", ...SPECIAL_VARIANTS.shiloh[SPECIAL_VARIANT.shiloh], families: ["stasyuk"] }),
  aura: C("aura", "Aura", { title: "Newborn Knockout", special: "Diaper Blowout", desc: "The newest Stasyuk dozes off mid-fight, then snaps awake and hurls a loaded diaper low across the yard. BLOWOUT! A green stink cloud bursts and the stinky rival's left and right get swapped for a couple of seconds. Jump it!", specialFx: "projectile", projectile: PROJECTILES.diaper, families: ["stasyuk"] }),

  // Kibitskiy-only (existing Grandpa art lives here)
  faya: C("faya", "Faya", { title: "Coming Soon", special: "Vine Yank Boink", desc: "A leafy vine shoots across the yard, wraps a rival, reels them in for a silly BOINK on the head and sends them skidding back.", specialFx: "vine", families: ["kibitskiy"],
    vine: VINES.grab }),
  matt: C("matt", "Matt", { title: "Coming Soon", special: "Timber Tumble", desc: "Shoves a big rolling log across the yard that bowls rivals right off their feet.", specialFx: "projectile", families: ["kibitskiy"],
    projectile: PROJECTILES.log }),
  em: C("em", "Em", { title: "Silent Sidekick", special: "Rolling Pin Pirouette", desc: "Twirls across the yard like a ballerina, a giant hand mixer in one hand and a big rolling pin in the other, and little cookies tumble off her. FRESH BAKED!", specialFx: "rush", families: ["kibitskiy"],
    rush: RUSHES.pan }),
  phoebe: C("phoebe", "Phoebe", { title: "Sprout Scout", special: "Twinkle Toes Cartwheel", desc: "Cartwheels across the yard like a little gymnast, sparkles falling off her, and sticks the landing for a perfect 10.", specialFx: "rush", families: ["kibitskiy"],
    rush: RUSHES.cartwheel }),
  remi: C("remi", "Remi", { title: "Puddle Propeller", ...SPECIAL_VARIANTS.remi[SPECIAL_VARIANT.remi], families: ["kibitskiy"] }),
  grandpa: C("grandpa", "Grandpa", { title: "Bedrock Legend", special: "Special Delivery", desc: "Whistles in a car-hauler that backs up behind him, drops its ramp and sends one honking car rolling across the yard. Jump it!", specialFx: "projectile", families: ["kibitskiy"], projectile: PROJECTILES.delivery }),
  grandma_kb: C("grandma_kb", "Grandma", { title: "Kibitskiy Grandma", special: "Grandma's Power Chord", desc: "Sits down on a stool in a spotlight and strums a big worship chord: a rainbow sound wave rolls across the yard and makes rivals dance. Jump it!", specialFx: "projectile", families: ["kibitskiy"], projectile: PROJECTILES.chord }),
  bella: C("bella", "Bella", { title: "Garden Giggle", special: "Spiky Hug", specialFx: "projectile", projectile: PROJECTILES.hedgehog, desc: "Poofs into a chubby, funny hedgehog, curls into a spiky ball and rolls across the yard. Little spikes stick in the rival's bottom and they hop around. SPIKY HUG!", families: ["kibitskiy"] }),
  elizabeth: C("elizabeth", "Elizabeth", { title: "Royal Ripple", special: "Capybara Rodeo", specialFx: "projectile", projectile: PROJECTILES.capybara, desc: "Summons a giant, very calm capybara in a poof, hops on its back and rides it like a rodeo cowboy across the yard. YEEHAW!", families: ["kibitskiy"] }),
  paul: C("paul", "Paul", { title: "Outdoorsman", ...SPECIAL_VARIANTS.paul[SPECIAL_VARIANT.paul], families: ["kibitskiy"] }),
  liliya: C("liliya", "Liliya", { title: "Cardio Queen", special: "Treadmill Takeoff", desc: "Slams down a treadmill and jogs on it while the belt shoots across the yard like a conveyor, yanking rivals along with scrambling legs and flinging them into a spin. Jump it!", specialFx: "mat", mat: MATS.treadmill, families: ["kibitskiy"] }),
};

// Display order for each family party (do not alphabetize).
export const FAMILY_ROSTERS = {
  stasyuk: ["yuriy", "inna", "ares", "mars", "grandpa_st", "grandma_st", "vasily", "ally_b", "esther", "abby", "gracy", "esty", "roman", "slavic", "alla_s", "harper", "nora", "shiloh", "aura"],
  kibitskiy: ["yuriy", "inna", "ares", "mars", "faya", "matt", "em", "phoebe", "remi", "grandpa", "grandma_kb", "bella", "elizabeth", "paul", "liliya"],
};

export const BY_ID = CHARACTERS;

export function isFamily(id) {
  return Object.hasOwn(FAMILIES, id);
}

export function rosterFor(family) {
  return (FAMILY_ROSTERS[family] || []).map((id) => CHARACTERS[id]).filter(Boolean);
}

export function inFamily(charId, family) {
  return (FAMILY_ROSTERS[family] || []).includes(charId);
}

export const TEAMS = [
  { id: 0, name: "Team Candy Cane", short: "Candy Cane", color: "#e8364a", dark: "#8f1022", light: "#ffd3d9" },
  { id: 1, name: "Team Evergreen", short: "Evergreen", color: "#22a35a", dark: "#0b5a2c", light: "#cff5dd" },
];

export const MOVES = {
  lp: { label: "Jab", startup: 0.033, active: 0.08, recover: 0.14, dmg: 3, range: 130, kb: 200, up: 80, kind: "punch" },
  hp: { label: "Big Punch", startup: 0.17, active: 0.10, recover: 0.223, dmg: 11, range: 155, kb: 560, up: 320, kind: "punch", heavy: true },
  lk: { label: "Kick", startup: 0.049, active: 0.10, recover: 0.14, dmg: 4, range: 165, kb: 260, up: 60, kind: "kick" },
  hk: { label: "Big Kick", startup: 0.19, active: 0.12, recover: 0.263, dmg: 13, range: 195, kb: 680, up: 460, kind: "kick", heavy: true },
  // t215u: the same four buttons in the air (jump punch / jump kick: one move for light and heavy) and from a crouch (hold down):
  // down+punch = a rising uppercut that launches, down+kick = a low sweep that a standing guard can't block. game.js moveFor() picks them.
  jp: { label: "Jump Punch", startup: 0.06, active: 0.16, recover: 0.14, dmg: 6, range: 140, kb: 320, up: 160, kind: "punch", air: true },
  jk: { label: "Jump Kick", startup: 0.08, active: 0.18, recover: 0.16, dmg: 7, range: 170, kb: 380, up: 180, kind: "kick", air: true },
  clk: { label: "Low Kick", startup: 0.07, active: 0.10, recover: 0.20, dmg: 5, range: 170, kb: 240, up: 140, kind: "kick", low: true },
  cup: { label: "Uppercut", startup: 0.10, active: 0.10, recover: 0.30, dmg: 9, range: 135, kb: 260, up: 950, kind: "punch", heavy: true, launch: true },
};
// t215u: which row a button press becomes: airborne -> jp / jk, crouching -> cup / clk, otherwise the button's own move
export const AIR_MOVE = { lp: "jp", hp: "jp", lk: "jk", hk: "jk" };
export const CROUCH_MOVE = { lp: "cup", hp: "cup", lk: "clk", hk: "clk" };
// a sheet without the t215u rows (the legacy art) draws and aims the new moves with these rows
export const ROW_FALLBACK = { jp: "lp", jk: "lk", clk: "lk", cup: "hp" };
