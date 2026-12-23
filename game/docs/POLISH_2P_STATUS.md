# Jingle Brawl 2P polish (2026-12-15)
Branch polish/2p-2026-12-15, local commits only. Base 17ed84c. npm test: 203/203.

| # | Issue (found by) | Fix | File |
|---|---|---|---|
| 1 | The left seat won 59.2% of mirrored 2P fights. Team 0 cancelled P2's same-tick hits and saw P2 a tick late. 861/1800 mirror runs diverged (sim2p harness) | Physics now runs in passes with a start-of-tick position snapshot, so simultaneous hits trade. Now 49.7%, and 5/3600 runs diverge (float ties at the walls) | src/game.js |
| 2 | Facing left, strike tips reached 1 px further (no pixel-centre mirror), and 136 left sp/sp2 tips were mis-mirrored | tipX pixel-centre mirror. Left tips re-mirrored in JSON only, no pixels changed | src/fightAtlas.js, public/img/duel/*.json |
| 3 | Ride vs rush and ride vs ride specials passed through each other or stalled for ~10 s. One fix attempt left a ride stuck | entClash/endEnt plus a dismount guard | src/game.js |
| 4 | Vine/mat same-tick trades favored P1 | seenDown snapshot | src/game.js |
| 5 | Wall stunlock: the combo reset on a zero-frame stun gap, so the cap never hit (47-damage locks) | COMBO_GRACE 0.1 s before a combo resets | src/game.js, tests/stunlock.test.js |
| 6 | Pad: down + punch on the same frame sometimes gave a standing jab (the buttons were read before the stick) | Sticks synced before button events | src/solo.js, tests/e2e_2p_inputs.py |
| 7 | Move names differed by screen (BIG P / SP vs BIG PUNCH / SPECIAL). How to Play lacked CROUCH | One set of names everywhere | src/solo.js, src/gamepad.js, src/home.js |
| 8 | Touch targets under 40 px (mute, pause, menu plates). Phone-landscape pause: the pad's left button overlapped the mute button | Mute 44 px on touch, pause hit area enlarged, plates min 44 px, pad hidden while paused. UI audit: overlaps 2 to 0, small targets 80 to 56 (the rest are the pause icon's drawn box, whose hit area is bigger, and the select tiles) | src/audio.js, src/solo.css |
| 9 | Stale e2e asserts (2v2/4P gap ≥100/107). Bodies rest at 60..108 by size | Asserts set to ≥58 | tests/e2e_arcade_gamepad.py |

Inputs: 2 pads and 2 phones e2e pass. Phone-to-TV relay: median 3–5 ms locally, every tap in order, no stuck holds. Pad unplug releases the stick.

Not changed:
- Reach spread (lk 59–160) is the deliberate tune.
- Cup frame-2 tips float 11–28 px off the fist.
- em sp f7 feet sit at y=214.
- The Ares tower lasts 6.6 s by design.
- The TV lobby #char-grid is cut off at 668x375.
- The family lobby and phone picker still use the round 1 styling.
- One unreproduced flake in e2e_arcade_gamepad: the human moved 0 px during a 2P cast. 1 in 6 runs; debug output added.

Evidence: docs/polish2p/ui_before_after.jpg, docs/polish2p/jingle_brawl_2p_polish.mp4 (80 s, 2 pads). I checked 40 frame samples (one every 2 s): no character or style swaps.
