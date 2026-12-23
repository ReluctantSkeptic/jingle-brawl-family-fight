# Fireside Den - STATUS (round 2, 2026-12-15)

Branch polish/2p-2026-12-15, after fb927d1. Nothing pushed, merged or deployed.

## Done
- v2 art at 480x270 (4x pixels at 1920x1080), one shared 61-colour palette, nearest-neighbour only (no AA).
- More holiday: multicolour strings on window frames, beam and bench edge, garland and bow, a bigger tree, more presents, candles and a nutcracker on the bench, 4 stockings, the wreath on the white chimney wall.
- Parallax layers (src/firesideStage.js) driven by the camera plus the fighters' midpoint: sky/yard (slowest), room wall, floor scrolled row by row (SF2 style), corner present piles in front (fastest, below the feet line, clear of bodies and HUD). Symmetric clamp of +/-28 art px, so both sides get the same space.
- Alive details: twinkling bulbs (8 Hz stepped), 4-frame fire with a warm floor pulse, snow outside the glass only, a pale sleigh silhouette 4 s in and then every 21 s, a toy train on the back edge every 30 s, a sleeping cat (breathes, zzz) that twitches on heavy hits and wakes with a "!" on KO, and the wreath, stockings and ornaments jiggle on heavy hits and KOs.
- The stage only reads game state (camera, fighter x, shake, KO). It never writes it, so the simulation is untouched.

## Verified
- npm test: 208/208 (exact mirror and swapped-seat tests pass).
- Real TV lobby match at 1366x768 with phones at 390 and 320 wide: feet on the floor, HUD clear, no console errors.
- Phone portrait (390x844, solo, stage injected): feet on the floor.
- FPS at 390x844 with 4x CPU throttle: Fireside 37 fps (stage draw median 3.9 ms) vs Holiday House 25 fps on the same setup.
- No sprite files changed since fb927d1. Fighters checked on the clip contact sheet.

## Deliverables
- docs/stages/fireside_v2_preview.jpg (committed)
- docs/stages/fireside_v2_clip.mp4 (22.6 s, not committed)

## Notes
- After changing art, run fireside/v2/build_v2.py and then npm run build. public/app.js bundles firesideAtlas.js.
- Solo mode only offers the two original arenas, so the phone-portrait shot and the clip inject the stage.

# Round 3 (2026-12-16): tree moved, right window floor-to-ceiling
- Yuriy: "Move the Christmas tree in the big window area on right and the window is same height as other window in it floor to ceiling."
- fireside/v2/r3_edit.py edits room_layer.png inside build_v2.py: the right sliding door's top frame is lifted to y52 (floor-to-ceiling, same top line as the tall windows); the tree and its presents move to stand in front of that window (its cut-off left side completed by mirroring); the old tree spot on the left becomes the tall corner window from the reference photo over oak lower cabinets, with a multicolour light string on its frame.
- The right door's light string now runs around the taller frame. Glass holes, the low (tree base) layer and bulbs were updated to match.
- Still 480x270 / 4x pixels, 61 colours, no people, no indoor snow. Fire, sleigh, train, cat and jiggles unchanged; the sleigh still reads in the big left window and in the right window beside the tree.
- npm test 208/208 (mirror-2p 7/7). e2e 2p_inputs and full_match pass. e2e_select and e2e_fight_atlas fail on lobby selectors (".choose" text is now "PLAYER SELECT", ".family-tag" missing), unrelated to the stage.
- Deliverables: fireside_r3_preview.jpg (committed), fireside_r3_clip.mp4 (15 s, not committed).
