# Duel sprite proportions

Measured 4,144 frame references in both facings. Run medians pool both facings and exclude low-confidence landmarks. All dimensions are in source pixels.

Head dimensions come from checked boxes or same-fighter image feature transfers. Body height spans chin to the base of the main silhouette. Body width spans its pixels below the chin. Torso is the median inner-silhouette diameter in the upper trunk band. If the chin is within the last 18% of the crop, the prone-pose fallback uses the bounds and maximum thickness of the silhouette outside the head box. Torso values can include overlapped arms or hair. The body bounds show crouches, tucks and extensions. The head and torso columns use an 8% review threshold. Flag counts include repeated cels and can overlap. Check neck or limb landmarks visually before changing the art.

[Measurements and signed deviations for each cel](consistency_frames.csv)

| Fighter | Run head H × W | Run body H × W | Run torso | Cels | Head >8% | Torso >8% | Landmark review | Flagged rows (cels) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| abby | 80 × 73 | 104.5 × 121 | 33.1 | 144 | 92 | 121 | 0 | idle 12, jump 10, wave 8, fail 16, lp 12, hp 16, lk 14, hk 20, sp 12, hit 8 |
| alla_s | 74.5 × 68 | 112 × 118.5 | 35.7 | 144 | 48 | 110 | 0 | idle 12, jump 9, wave 8, fail 16, lp 12, hp 16, lk 10, hk 20, sp 12, hit 8, run 2 |
| ally_b | 81 × 77.5 | 105.5 × 122 | 34.3 | 144 | 92 | 88 | 0 | idle 12, jump 10, wave 8, fail 16, lp 12, hp 16, lk 12, hk 17, sp 12, hit 8 |
| ares | 102 × 101.5 | 97.5 × 128 | 43.1 | 142 | 56 | 49 | 0 | jump 10, wave 6, fail 16, lp 5, hp 9, lk 10, hk 10, sp 5, hit 6 |
| bella | 99 × 96 | 100.5 × 114 | 54.2 | 142 | 106 | 121 | 0 | idle 12, run 4, jump 10, wave 7, fail 14, lp 12, hp 16, lk 14, hk 18, sp 12, hit 8 |
| elizabeth | 98 × 99 | 102 × 122 | 44.0 | 142 | 112 | 102 | 0 | idle 12, jump 10, wave 8, fail 16, lp 11, hp 16, lk 14, hk 18, sp 12, hit 8, run 4 |
| em | 87.5 × 84 | 112 × 127 | 48.7 | 142 | 86 | 79 | 0 | idle 4, run 10, jump 10, wave 8, fail 16, lp 10, hp 12, lk 11, hk 16, sp 9, hit 7 |
| esther | 94.5 × 96 | 105.5 × 133 | 68.0 | 142 | 130 | 122 | 0 | idle 12, run 11, jump 10, wave 7, fail 16, lp 12, hp 16, lk 14, hk 18, sp 12, hit 8 |
| esty | 94 × 101.5 | 106 × 130 | 64.2 | 142 | 105 | 128 | 0 | idle 12, run 9, jump 10, wave 4, fail 16, lp 12, hp 16, lk 14, hk 18, sp 12, hit 8 |
| faya | 71 × 74 | 117 × 125 | 32.1 | 144 | 67 | 52 | 0 | idle 12, jump 5, wave 4, fail 16, lp 6, hp 14, lk 13, hk 13, sp 10, hit 8 |
| gracy | 90 × 81 | 110 × 122 | 58.9 | 142 | 103 | 131 | 0 | idle 12, run 7, jump 10, wave 8, fail 16, lp 12, hp 16, lk 14, hk 18, sp 12, hit 8 |
| grandma_kb | 75.5 × 86 | 112.5 × 122.5 | 40.2 | 144 | 73 | 78 | 0 | idle 12, jump 6, wave 8, fail 16, lp 12, hp 16, lk 14, hk 17, sp 12, hit 6 |
| grandma_st | 80.5 × 92 | 107.5 × 116 | 35.8 | 144 | 69 | 78 | 0 | idle 8, jump 9, wave 8, fail 16, lp 8, hp 14, lk 14, hk 14, sp 10, hit 3 |
| grandpa | 101.5 × 91 | 98.5 × 126 | 66.9 | 142 | 120 | 122 | 0 | idle 12, run 6, jump 10, wave 7, fail 16, lp 12, hp 16, lk 14, hk 18, sp 12, hit 8 |
| grandpa_st | 88 × 81.5 | 97.5 × 140 | 45.6 | 144 | 60 | 75 | 0 | jump 4, wave 8, fail 16, lp 12, hp 12, lk 14, hk 10, sp 8, hit 3 |
| harper | 94.5 × 84.5 | 105 × 128 | 55.5 | 142 | 95 | 40 | 0 | run 7, jump 8, wave 8, fail 16, lp 10, hp 14, lk 11, hk 15, sp 8, hit 6 |
| inna | 79.5 × 79.5 | 100.5 × 113 | 26.2 | 142 | 76 | 119 | 0 | idle 12, run 2, jump 10, wave 6, fail 14, lp 12, hp 16, lk 13, hk 18, sp 12, hit 8 |
| liliya | 74 × 83 | 111.5 × 119.5 | 29.4 | 144 | 56 | 66 | 0 | idle 6, jump 10, wave 8, fail 15, lp 8, hp 11, lk 8, hk 16, sp 7, hit 2 |
| mars | 108 × 97 | 92 × 117 | 40.4 | 142 | 118 | 66 | 0 | idle 12, run 4, jump 10, wave 8, fail 16, lp 12, hp 16, lk 14, hk 18, sp 12, hit 8 |
| matt | 84 × 82.5 | 101.5 × 131 | 42.1 | 144 | 78 | 73 | 0 | jump 4, wave 8, fail 15, lp 12, hp 14, lk 14, hk 18, sp 12, hit 4 |
| nora | 84.5 × 78 | 104 × 119 | 36.9 | 144 | 32 | 88 | 0 | jump 4, wave 8, fail 16, lp 12, hp 15, lk 13, hk 13, sp 12, hit 5 |
| paul | 84 × 76 | 100.5 × 141.5 | 47.5 | 144 | 72 | 82 | 0 | jump 10, wave 8, fail 14, lp 11, hp 14, lk 12, hk 18, sp 12, hit 2 |
| phoebe | 91 × 89.5 | 107.5 × 128 | 51.7 | 142 | 103 | 66 | 0 | idle 6, run 9, jump 10, wave 8, fail 16, lp 10, hp 15, lk 14, hk 17, sp 12, hit 6 |
| remi | 116 × 97 | 83 × 93 | 49.3 | 142 | 95 | 109 | 0 | idle 12, jump 10, fail 11, lp 12, hp 16, lk 14, hk 18, sp 12, hit 8, run 7, wave 2 |
| roman | 79 × 74 | 107 × 125 | 33.8 | 144 | 65 | 88 | 0 | jump 5, wave 8, fail 16, lp 12, hp 16, lk 14, hk 18, sp 12, hit 6 |
| shiloh | 106.5 × 103 | 93.5 × 112 | 48.5 | 142 | 114 | 61 | 0 | idle 12, run 2, jump 10, wave 8, fail 16, lp 12, hp 16, lk 14, hk 14, sp 12, hit 8 |
| slavic | 85.5 × 105 | 92.5 × 124 | 39.2 | 142 | 72 | 124 | 0 | idle 12, run 4, jump 10, wave 8, fail 16, lp 12, hp 16, lk 13, hk 17, sp 12, hit 8 |
| vasily | 89.5 × 72.5 | 109 × 108 | 59.3 | 142 | 58 | 100 | 0 | idle 12, run 7, jump 10, wave 4, fail 16, lp 10, hp 14, lk 14, hk 18, sp 8, hit 7 |
| yuriy | 93 × 90.5 | 90.5 × 125.5 | 34.2 | 144 | 80 | 108 | 0 | idle 12, jump 10, wave 8, fail 16, lp 12, hp 16, lk 14, hk 16, sp 12, hit 8 |
