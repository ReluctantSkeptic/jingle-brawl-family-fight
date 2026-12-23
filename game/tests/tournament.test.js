import test from "node:test";
import assert from "node:assert/strict";
import { CHARACTERS, rosterFor } from "../src/roster.js";
import {
  createTournament,
  getCurrentMatch,
  recordTournamentMatch,
  canReshuffle,
  serializeTournament,
  deserializeTournament,
  loadWinTracker,
  recordMatchResult,
  resetWinTracker,
  getStandings,
  getTopLeaders,
  pairKey,
} from "../src/tournament.js";

function seededRng(seed = 42) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function mockStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

const ALL_IDS = Object.keys(CHARACTERS);

function playFullTournament(t, rng) {
  let steps = 0;
  while (t.status === "active") {
    steps++;
    assert.ok(steps < 200, "Tournament must converge without infinite loops");
    const cur = getCurrentMatch(t);
    assert.ok(cur, "Active tournament must have a current match");
    const p1Wins = rng() > 0.45;
    const winnerId = p1Wins ? cur.p1 : cur.p2;
    const loserRounds = rng() > 0.5 ? 1 : 0;
    const winnerHpPct = Math.floor(rng() * 85) + 15;
    recordTournamentMatch(t, {
      winnerId,
      winnerRounds: 2,
      loserRounds,
      winnerHpPct,
      loserHpPct: 0,
    });
  }
  return steps;
}

test("tournament converges cleanly for every N from 2 to 20 and N=30", () => {
  const counts = [...Array.from({ length: 19 }, (_, i) => i + 2), 30];
  for (const N of counts) {
    const rng = seededRng(1000 + N * 37);
    const fighters = ALL_IDS.slice(0, N);
    const t = createTournament({ familyId: "all", fighters, rng });

    // Round 1: everyone plays once, except at most 1 bye if N is odd
    const r1 = t.rounds[0];
    assert.equal(r1.matches.length, Math.floor(N / 2), `N=${N} R1 match count`);
    assert.equal(r1.byeIds.length, N % 2, `N=${N} R1 bye count`);
    const r1Seen = new Set([...r1.byeIds, ...r1.matches.flatMap((m) => [m.p1, m.p2])]);
    assert.equal(r1Seen.size, N, `N=${N} all fighters accounted for in R1`);
    assert.equal(canReshuffle(t), true);

    playFullTournament(t, rng);

    assert.equal(t.status, "complete", `N=${N} should complete`);
    assert.ok(fighters.includes(t.championId), `N=${N} champion must be a valid fighter`);

    // Every round: no duplicate fighters, everyone plays at most once per round
    for (const round of t.rounds) {
      const seen = new Set();
      for (const b of round.byeIds) {
        assert.ok(!seen.has(b), `N=${N} R${round.number} duplicate bye ${b}`);
        seen.add(b);
      }
      for (const m of round.matches) {
        assert.notEqual(m.p1, m.p2, `N=${N} R${round.number} self-match`);
        assert.ok(!seen.has(m.p1), `N=${N} R${round.number} duplicate player ${m.p1}`);
        assert.ok(!seen.has(m.p2), `N=${N} R${round.number} duplicate player ${m.p2}`);
        seen.add(m.p1);
        seen.add(m.p2);
      }
    }

    // No player ever receives 2 byes in the same tournament
    const byeCounts = new Map();
    for (const round of t.rounds) {
      for (const b of round.byeIds) {
        byeCounts.set(b, (byeCounts.get(b) || 0) + 1);
        assert.ok(byeCounts.get(b) <= 1, `N=${N} player ${b} got more than 1 bye!`);
      }
    }

    // Final round must be CHAMPIONSHIP FINAL with 1 match
    const lastRound = t.rounds[t.rounds.length - 1];
    assert.equal(lastRound.name, "CHAMPIONSHIP FINAL", `N=${N} final round name`);
    assert.equal(lastRound.matches.length, 1, `N=${N} final has 1 match`);
    assert.equal(lastRound.matches[0].winnerId, t.championId);
  }
});

test("exact Kibitskiy (15) and Stasyuk (19) bracket progression", () => {
  const kbRoster = rosterFor("kibitskiy");
  const stRoster = rosterFor("stasyuk");
  assert.equal(kbRoster.length, 15);
  assert.equal(stRoster.length, 19);

  // Kibitskiy (15): R1 (7 matches + 1 bye -> 8) -> QF (4) -> SF (2) -> Final (1)
  const kb = createTournament({ familyId: "kibitskiy", rng: seededRng(7) });
  playFullTournament(kb, seededRng(77));
  assert.deepEqual(
    kb.rounds.map((r) => [r.name, r.matches.length, r.byeIds.length]),
    [
      ["ROUND 1", 7, 1],
      ["QUARTERFINALS", 4, 0],
      ["SEMIFINALS", 2, 0],
      ["CHAMPIONSHIP FINAL", 1, 0],
    ]
  );
  // R1 bye player must appear in Match 1 of Quarterfinals
  const kbR1Bye = kb.rounds[0].byeIds[0];
  const kbQf1 = kb.rounds[1].matches[0];
  assert.ok(kbQf1.p1 === kbR1Bye || kbQf1.p2 === kbR1Bye, "R1 bye plays Match 1 of R2");

  // Stasyuk (19): R1 (9 matches + 1 bye -> 10) -> Play-In (2 matches + 6 Top-Seed Byes -> 8) -> QF (4) -> SF (2) -> Final (1)
  const st = createTournament({ familyId: "stasyuk", rng: seededRng(19) });
  playFullTournament(st, seededRng(199));
  assert.deepEqual(
    st.rounds.map((r) => [r.name, r.matches.length, r.byeIds.length]),
    [
      ["ROUND 1", 9, 1],
      ["PLAY-IN ROUND", 2, 6],
      ["QUARTERFINALS", 4, 0],
      ["SEMIFINALS", 2, 0],
      ["CHAMPIONSHIP FINAL", 1, 0],
    ]
  );
  // Stasyuk R1 bye player must NOT receive a second bye in Play-In Round
  const stR1Bye = st.rounds[0].byeIds[0];
  assert.ok(!st.rounds[1].byeIds.includes(stR1Bye), "R1 bye player must play in Play-In, never get 2 byes");
});

test("Golden Wildcard awards Best Runner-Up when W is 1 short of power of 2 (N=6 -> W=3 -> 4, N=14 -> W=7 -> 8)", () => {
  // N=6: 3 R1 matches -> 3 winners -> Golden Wildcard picks highest-performing loser -> 4 Semifinalists
  const t6 = createTournament({ familyId: "all", fighters: ALL_IDS.slice(0, 6), rng: seededRng(3) });
  const r1 = t6.rounds[0];
  // Match 1: blowout 2-0 with 95% HP left
  recordTournamentMatch(t6, { winnerId: r1.matches[0].p1, winnerRounds: 2, loserRounds: 0, winnerHpPct: 95 });
  // Match 2: super close 2-1 with only 8% HP left -> loser should win Golden Wildcard!
  const expectedWildcard = r1.matches[1].p2;
  recordTournamentMatch(t6, { winnerId: r1.matches[1].p1, winnerRounds: 2, loserRounds: 1, winnerHpPct: 8 });
  // Match 3: 2-0 with 60% HP left
  const res = recordTournamentMatch(t6, { winnerId: r1.matches[2].p1, winnerRounds: 2, loserRounds: 0, winnerHpPct: 60 });

  assert.equal(res.roundComplete, true);
  assert.equal(res.wildcardId, expectedWildcard);
  assert.equal(t6.rounds[1].name, "SEMIFINALS");
  assert.equal(t6.rounds[1].kind, "wildcard");
  assert.equal(t6.rounds[1].matches.length, 2);
  assert.equal(t6.rounds[1].wildcardId, expectedWildcard);

  // Rematch avoidance: expectedWildcard should NOT immediately rematch r1.matches[1].p1 in Semifinals!
  const wcMatch = t6.rounds[1].matches.find((m) => m.p1 === expectedWildcard || m.p2 === expectedWildcard);
  assert.ok(wcMatch);
  const wcOpp = wcMatch.p1 === expectedWildcard ? wcMatch.p2 : wcMatch.p1;
  assert.notEqual(wcOpp, r1.matches[1].p1, "Golden Wildcard should avoid immediate rematch with R1 opponent");

  // N=14 -> 7 winners -> Golden Wildcard -> 8 Quarterfinalists
  const t14 = createTournament({ familyId: "all", fighters: ALL_IDS.slice(0, 14), rng: seededRng(14) });
  playFullTournament(t14, seededRng(140));
  assert.equal(t14.rounds[1].name, "QUARTERFINALS");
  assert.equal(t14.rounds[1].kind, "wildcard");
  assert.ok(t14.rounds[1].wildcardId);
});

test("serialize / deserialize tournament round-trips cleanly", () => {
  const t = createTournament({ familyId: "kibitskiy", rng: seededRng(99) });
  const cur = getCurrentMatch(t);
  recordTournamentMatch(t, { winnerId: cur.p1, winnerRounds: 2, loserRounds: 1, winnerHpPct: 42 });
  assert.equal(canReshuffle(t), false);
  const copy = deserializeTournament(serializeTournament(t));
  assert.deepEqual(copy, t);
});

test("Family Win Tracker persists wins, titles, win%, family filters, and reset", () => {
  const store = mockStorage();
  assert.deepEqual(getTopLeaders(3, store), []);

  recordMatchResult({ winnerId: "yuriy", loserId: "vasily", isTitle: false, now: 1000 }, store);
  recordMatchResult({ winnerId: "yuriy", loserId: "slavic", isTitle: true, now: 2000 }, store);
  recordMatchResult({ winnerId: "faya", loserId: "matt", isTitle: false, now: 3000 }, store);
  recordMatchResult({ winnerId: "vasily", loserId: "yuriy", isTitle: false, now: 4000 }, store);

  const loaded = loadWinTracker(store);
  assert.equal(loaded.fighters.yuriy.wins, 2);
  assert.equal(loaded.fighters.yuriy.losses, 1);
  assert.equal(loaded.fighters.yuriy.played, 3);
  assert.equal(loaded.fighters.yuriy.titles, 1);

  const all = getStandings({ family: "all", storage: store });
  assert.equal(all.length, 30);
  assert.equal(all[0].id, "yuriy");
  assert.equal(all[0].titles, 1);
  assert.equal(all[0].wins, 2);
  assert.equal(all[0].winPct, 67);

  // Filter by Stasyuk (19) and Kibitskiy (15)
  const st = getStandings({ family: "stasyuk", storage: store });
  assert.equal(st.length, 19);
  assert.ok(!st.some((r) => r.id === "faya"));
  assert.ok(st.some((r) => r.id === "vasily" && r.wins === 1));

  const kb = getStandings({ family: "kibitskiy", storage: store });
  assert.equal(kb.length, 15);
  assert.ok(kb.some((r) => r.id === "faya" && r.wins === 1 && r.winPct === 100));
  assert.ok(!kb.some((r) => r.id === "vasily"));

  const leaders = getTopLeaders(3, store);
  assert.equal(leaders.length, 3);
  assert.equal(leaders[0].id, "yuriy");

  resetWinTracker(store);
  assert.deepEqual(getTopLeaders(3, store), []);
});
