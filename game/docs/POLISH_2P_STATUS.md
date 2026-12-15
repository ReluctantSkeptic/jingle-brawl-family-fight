# Jingle Brawl 2P polish: status (2026-12-15)
Branch polish/2p-2026-12-15 (local only). Base 17ed84c.

## Done
- Same-tick fairness: physics in passes plus position snapshots. The left seat's win rate went from 59.2% to 49.7%. Mirror asymmetry went from 861/1800 to 5/3600 (float ties at the walls). Commit 4f89869.
- Tip mirror: tips are now pixel-centre (tipX), and 136 left sp/sp2 tips were re-mirrored in JSON (no pixels changed). Commit 4f89869.
- Special clashes: ride vs rush and ride vs ride used to stall for ~10 s. They now clash, and a stuck ride is guarded. Vine/mat trades are fair. Commit 4f89869.
- Stunlock: a combo used to reset on a zero-frame stun gap, which allowed 47-damage wall locks. Fixed with COMBO_GRACE 0.1 s. Tests in stunlock.test.js.
- Inputs: e2e_2p_inputs.py covers 2 pads (same-frame down+punch gives the uppercut, same-frame presses, button map, unplug releases the stick) and 2 phones (taps arrive in order, hold/release). The phone-to-TV relay takes a median 3–5 ms locally.
- UI: the same move names everywhere (BIG PUNCH / BIG KICK / SPECIAL). CROUCH added to How to Play. Touch targets: mute 44 px on touch, a bigger pause hit area, menu plates 44 px min. Pause hides the inert pad (it used to overlap the mute button). The portrait pad buttons are bigger.

## Left (reported, not changed)
- The reach spread (lk 59–160) was a deliberate tune. Cup frame-2 tips float 11–28 px off the fist. em sp f7 feet sit at y=214. The Ares tower lasts 6.6 s by design.
- The TV lobby #char-grid is cut off at 668x375. The family lobby and phone picker still use the round 1 styling.

## Next
After screenshots, the before/after contact image, a 60–90 s 2P clip with a frame check, then the final commit.
