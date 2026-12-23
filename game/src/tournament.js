// Pure soccer-style knockout tournament engine & persistent Family Win Tracker.
// Zero DOM dependencies so Node unit tests and browser/Shield WebView share exact logic.
import { CHARACTERS, FAMILIES, FAMILY_IDS, rosterFor } from "./roster.js";

export const WIN_TRACKER_KEY = "jb.familyWins.v1";

function defaultStorage() {
  try {
    if (typeof globalThis !== "undefined" && globalThis.localStorage) return globalThis.localStorage;
  } catch {}
  return null;
}

function emptyEntry() {
  return { wins: 0, losses: 0, played: 0, titles: 0, lastWinAt: 0 };
}

export function loadWinTracker(storage = defaultStorage()) {
  const fresh = { version: 1, fighters: {}, updatedAt: 0 };
  if (!storage) return fresh;
  try {
    const raw = storage.getItem(WIN_TRACKER_KEY);
    if (!raw) return fresh;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || typeof parsed.fighters !== "object") return fresh;
    const fighters = {};
    for (const [id, v] of Object.entries(parsed.fighters)) {
      if (!CHARACTERS[id] || !v || typeof v !== "object") continue;
      const wins = Math.max(0, Number(v.wins) | 0);
      const losses = Math.max(0, Number(v.losses) | 0);
      const played = Math.max(wins + losses, Number(v.played) | 0);
      const titles = Math.max(0, Number(v.titles) | 0);
      const lastWinAt = Math.max(0, Number(v.lastWinAt) || 0);
      fighters[id] = { wins, losses, played, titles, lastWinAt };
    }
    return { version: 1, fighters, updatedAt: Number(parsed.updatedAt) || 0 };
  } catch {
    return fresh;
  }
}

export function saveWinTracker(data, storage = defaultStorage()) {
  if (!storage) return data;
  try {
    storage.setItem(WIN_TRACKER_KEY, JSON.stringify(data));
  } catch {}
  return data;
}

export function recordMatchResult({ winnerId, loserId = null, isTitle = false, now = Date.now() }, storage = defaultStorage()) {
  const data = loadWinTracker(storage);
  if (winnerId && CHARACTERS[winnerId]) {
    const w = data.fighters[winnerId] || emptyEntry();
    w.wins += 1;
    w.played += 1;
    if (isTitle) w.titles += 1;
    w.lastWinAt = now;
    data.fighters[winnerId] = w;
  }
  if (loserId && loserId !== winnerId && CHARACTERS[loserId]) {
    const l = data.fighters[loserId] || emptyEntry();
    l.losses += 1;
    l.played += 1;
    data.fighters[loserId] = l;
  }
  data.updatedAt = now;
  return saveWinTracker(data, storage);
}

export function resetWinTracker(storage = defaultStorage()) {
  const fresh = { version: 1, fighters: {}, updatedAt: 0 };
  if (storage) {
    try { storage.removeItem(WIN_TRACKER_KEY); } catch {}
  }
  return fresh;
}

export function getStandings({ family = "all", storage = defaultStorage() } = {}) {
  const data = loadWinTracker(storage);
  const chars = family === "all"
    ? Object.values(CHARACTERS)
    : FAMILY_IDS.includes(family)
      ? rosterFor(family)
      : Object.values(CHARACTERS);
  return chars.map((c) => {
    const s = data.fighters[c.id] || emptyEntry();
    const winPct = s.played > 0 ? Math.round((s.wins / s.played) * 100) : 0;
    return {
      id: c.id,
      name: c.name,
      title: c.title || "",
      families: c.families,
      wins: s.wins,
      losses: s.losses,
      played: s.played,
      titles: s.titles,
      winPct,
      lastWinAt: s.lastWinAt,
    };
  }).sort((a, b) =>
    (b.titles - a.titles) ||
    (b.wins - a.wins) ||
    (b.winPct - a.winPct) ||
    (b.played - a.played) ||
    a.name.localeCompare(b.name)
  );
}

export function getTopLeaders(limit = 3, storage = defaultStorage()) {
  return getStandings({ family: "all", storage })
    .filter((r) => r.wins > 0 || r.titles > 0)
    .slice(0, limit);
}

// ---------------------------------------------------------------------------
// Soccer-Style Knockout Tournament Engine
// ---------------------------------------------------------------------------

export function isPow2(n) {
  return n >= 2 && (n & (n - 1)) === 0;
}

export function prevPow2(n) {
  let p = 1;
  while (p * 2 < n) p *= 2;
  return p;
}

export function nextPow2(n) {
  let p = 1;
  while (p < n) p *= 2;
  return p;
}

export function pairKey(a, b) {
  return a < b ? `${a}:${b}` : `${b}:${a}`;
}

export function shuffle(list, rng = Math.random) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function calcPerfScore({ winnerRounds = 2, loserRounds = 0, winnerHpPct = 50 } = {}) {
  const rDiff = Math.max(1, winnerRounds - loserRounds);
  const hp = Math.max(0, Math.min(100, Math.round(winnerHpPct)));
  return rDiff * 100 + hp;
}

export function calcLoserPerf({ loserRounds = 0, winnerHpPct = 50, loserHpPct = 0 } = {}) {
  const wHp = Math.max(0, Math.min(100, Math.round(winnerHpPct)));
  const lHp = Math.max(0, Math.min(100, Math.round(loserHpPct)));
  return Math.max(0, loserRounds) * 100 + (100 - wHp) + Math.round(lHp * 0.5);
}

function knockoutRoundName(count, roundNumber) {
  if (count === 2) return "CHAMPIONSHIP FINAL";
  if (count === 4) return "SEMIFINALS";
  if (count === 8) return "QUARTERFINALS";
  if (roundNumber === 1) return "ROUND 1";
  return `ROUND OF ${count}`;
}

function compareByPerf(state) {
  return (a, b) => {
    const sa = state.stats[a], sb = state.stats[b];
    return (sb.perfScore - sa.perfScore) ||
      (sb.roundDiff - sa.roundDiff) ||
      (sb.hpMarginSum - sa.hpMarginSum) ||
      (sa.seedOrder - sb.seedOrder);
  };
}

// Classic tournament seeding (1 vs last, 2 vs second-last, ...) with adjacent-swap rematch avoidance.
function buildSeededPairs(ordered, playedPairsSet, priorityIds = new Set()) {
  const half = Math.floor(ordered.length / 2);
  const pairs = [];
  for (let i = 0; i < half; i++) {
    pairs.push([ordered[i], ordered[ordered.length - 1 - i]]);
  }
  // Avoid rematches by swapping the second fighter with another pair if that resolves the conflict cleanly.
  if (pairs.length >= 2) {
    for (let i = 0; i < pairs.length; i++) {
      if (!playedPairsSet.has(pairKey(pairs[i][0], pairs[i][1]))) continue;
      for (let j = 0; j < pairs.length; j++) {
        if (i === j) continue;
        const [a1, b1] = pairs[i];
        const [a2, b2] = pairs[j];
        if (!playedPairsSet.has(pairKey(a1, b2)) && !playedPairsSet.has(pairKey(a2, b1))) {
          pairs[i] = [a1, b2];
          pairs[j] = [a2, b1];
          break;
        }
      }
    }
  }
  // Put any player who had a bye in the previous round into Match 1 so they don't wait long.
  if (priorityIds.size > 0 && pairs.length > 1) {
    const idx = pairs.findIndex(([a, b]) => priorityIds.has(a) || priorityIds.has(b));
    if (idx > 0) {
      const [first] = pairs.splice(idx, 1);
      pairs.unshift(first);
    }
  }
  return pairs;
}

function makeMatch(p1, p2, index, roundNumber) {
  return {
    id: `r${roundNumber}-m${index + 1}`,
    p1,
    p2,
    winnerId: null,
    loserId: null,
    winnerRounds: 0,
    loserRounds: 0,
    winnerHpPct: 0,
    loserHpPct: 0,
    winnerPerf: 0,
    loserPerf: 0,
    completed: false,
  };
}

export function createTournament({ familyId = "stasyuk", fighters = null, rng = Math.random } = {}) {
  const baseList = Array.isArray(fighters) && fighters.length >= 2
    ? [...new Set(fighters)]
    : familyId === "all"
      ? Object.keys(CHARACTERS)
      : rosterFor(familyId).map((c) => c.id);

  if (baseList.length < 2) {
    throw new Error("Tournament requires at least 2 fighters");
  }

  const shuffled = shuffle(baseList, rng);
  const stats = {};
  shuffled.forEach((id, idx) => {
    stats[id] = {
      id,
      seedOrder: idx,
      matchesPlayed: 0,
      wins: 0,
      losses: 0,
      roundDiff: 0,
      hpMarginSum: 0,
      perfScore: 0,
      gotBye: false,
      gotWildcard: false,
    };
  });

  const byeIds = [];
  const matches = [];
  const pairCount = Math.floor(shuffled.length / 2);
  for (let i = 0; i < pairCount; i++) {
    matches.push(makeMatch(shuffled[i * 2], shuffled[i * 2 + 1], i, 1));
  }
  if (shuffled.length % 2 === 1) {
    const byePlayer = shuffled[shuffled.length - 1];
    byeIds.push(byePlayer);
    stats[byePlayer].gotBye = true;
  }

  const familyName = familyId === "all"
    ? "All Families"
    : (FAMILIES[familyId]?.name || familyId);

  const r1Name = shuffled.length === 2
    ? "CHAMPIONSHIP FINAL"
    : shuffled.length <= 4
      ? "SEMIFINALS"
      : "ROUND 1";

  return {
    version: 1,
    familyId,
    familyName,
    fighters: shuffled,
    status: "active", // "active" | "complete"
    championId: null,
    currentRoundIndex: 0,
    currentMatchIndex: 0,
    playedPairs: [],
    byeRecipients: [...byeIds],
    stats,
    rounds: [
      {
        number: 1,
        name: r1Name,
        kind: "opening", // "opening" | "knockout" | "wildcard" | "playin"
        matches,
        byeIds,
        wildcardId: null,
        wildcardNote: null,
      },
    ],
  };
}

export function getCurrentRound(state) {
  if (!state || state.status === "complete") return null;
  return state.rounds[state.currentRoundIndex] || null;
}

export function getCurrentMatch(state) {
  const round = getCurrentRound(state);
  if (!round) return null;
  const match = round.matches[state.currentMatchIndex];
  if (!match || match.completed) return null;
  return {
    roundIndex: state.currentRoundIndex,
    roundNumber: round.number,
    roundName: round.name,
    roundKind: round.kind,
    matchIndex: state.currentMatchIndex,
    totalInRound: round.matches.length,
    matchId: match.id,
    p1: match.p1,
    p2: match.p2,
    isFinal: round.name === "CHAMPIONSHIP FINAL",
  };
}

export function getRoundProgress(state) {
  const round = state.rounds[state.currentRoundIndex];
  if (!round) return { done: 0, total: 0 };
  const done = round.matches.filter((m) => m.completed).length;
  return { done, total: round.matches.length };
}

function advanceRound(state) {
  const prevRound = state.rounds[state.currentRoundIndex];
  const prevByes = new Set(prevRound.byeIds || []);
  const advancing = [
    ...(prevRound.byeIds || []),
    ...prevRound.matches.map((m) => m.winnerId).filter(Boolean),
  ];

  // Deduplicate defensively
  const uniqueAdv = [...new Set(advancing)];
  if (uniqueAdv.length <= 1) {
    state.status = "complete";
    state.championId = uniqueAdv[0] || null;
    return { tournamentComplete: true, championId: state.championId, wildcardId: null };
  }

  const W = uniqueAdv.length;
  const nextNum = prevRound.number + 1;
  const playedSet = new Set(state.playedPairs);
  const byeSet = new Set(state.byeRecipients);

  // Case 1: Exact power of 2 -> clean seeded knockout
  if (isPow2(W)) {
    const seeded = [...uniqueAdv].sort(compareByPerf(state));
    const pairs = buildSeededPairs(seeded, playedSet, prevByes);
    const matches = pairs.map(([a, b], i) => makeMatch(a, b, i, nextNum));
    state.rounds.push({
      number: nextNum,
      name: knockoutRoundName(W, nextNum),
      kind: "knockout",
      matches,
      byeIds: [],
      wildcardId: null,
      wildcardNote: null,
    });
    state.currentRoundIndex += 1;
    state.currentMatchIndex = 0;
    return { tournamentComplete: false, championId: null, wildcardId: null };
  }

  // Case 2: 1 short of a power of 2 (e.g. 3->4, 7->8, 15->16) -> GOLDEN WILDCARD!
  const targetPow2 = nextPow2(W);
  if (W + 1 === targetPow2) {
    const losers = prevRound.matches
      .filter((m) => m.loserId && !uniqueAdv.includes(m.loserId))
      .sort((a, b) => (b.loserPerf - a.loserPerf) || (b.loserRounds - a.loserRounds));
    if (losers.length > 0) {
      const bestLoser = losers[0];
      const wildcardId = bestLoser.loserId;
      state.stats[wildcardId].gotWildcard = true;
      const pool = [...uniqueAdv, wildcardId];
      // Seed advancing winners by perf, with wildcard at the bottom seed (underdog)
      const winnersSeeded = [...uniqueAdv].sort(compareByPerf(state));
      const seeded = [...winnersSeeded, wildcardId];
      const pairs = buildSeededPairs(seeded, playedSet, prevByes);
      const matches = pairs.map(([a, b], i) => makeMatch(a, b, i, nextNum));
      state.rounds.push({
        number: nextNum,
        name: knockoutRoundName(targetPow2, nextNum),
        kind: "wildcard",
        matches,
        byeIds: [],
        wildcardId,
        wildcardNote: `Best Runner-Up (${bestLoser.loserRounds}-${bestLoser.winnerRounds})`,
      });
      state.currentRoundIndex += 1;
      state.currentMatchIndex = 0;
      return { tournamentComplete: false, championId: null, wildcardId };
    }
  }

  // Case 3: Other non-power-of-2 -> Top-Seed Byes + Play-In Round to reduce cleanly to prevPow2(W)
  const target = prevPow2(W);
  const byeCount = 2 * target - W;
  // Never give the same player two byes in one tournament
  const eligibleForBye = uniqueAdv.filter((id) => !byeSet.has(id)).sort(compareByPerf(state));
  const alreadyHadBye = uniqueAdv.filter((id) => byeSet.has(id)).sort(compareByPerf(state));
  const topByes = eligibleForBye.slice(0, byeCount);
  const playInPool = [...eligibleForBye.slice(byeCount), ...alreadyHadBye].sort(compareByPerf(state));

  for (const id of topByes) {
    state.byeRecipients.push(id);
    state.stats[id].gotBye = true;
  }

  const pairs = buildSeededPairs(playInPool, playedSet, prevByes);
  const matches = pairs.map(([a, b], i) => makeMatch(a, b, i, nextNum));
  state.rounds.push({
    number: nextNum,
    name: `PLAY-IN ROUND`,
    kind: "playin",
    matches,
    byeIds: topByes,
    wildcardId: null,
    wildcardNote: null,
  });
  state.currentRoundIndex += 1;
  state.currentMatchIndex = 0;
  return { tournamentComplete: false, championId: null, wildcardId: null };
}

export function recordTournamentMatch(state, {
  winnerId,
  winnerRounds = 2,
  loserRounds = 0,
  winnerHpPct = 50,
  loserHpPct = 0,
}) {
  if (!state || state.status === "complete") {
    throw new Error("Tournament is already complete");
  }
  const round = state.rounds[state.currentRoundIndex];
  const match = round.matches[state.currentMatchIndex];
  if (!match || match.completed) {
    throw new Error("No active match to record");
  }
  if (winnerId !== match.p1 && winnerId !== match.p2) {
    throw new Error(`Winner ${winnerId} is not in match (${match.p1} vs ${match.p2})`);
  }
  const loserId = winnerId === match.p1 ? match.p2 : match.p1;
  const wPerf = calcPerfScore({ winnerRounds, loserRounds, winnerHpPct });
  const lPerf = calcLoserPerf({ loserRounds, winnerHpPct, loserHpPct });

  match.winnerId = winnerId;
  match.loserId = loserId;
  match.winnerRounds = winnerRounds;
  match.loserRounds = loserRounds;
  match.winnerHpPct = Math.max(0, Math.min(100, Math.round(winnerHpPct)));
  match.loserHpPct = Math.max(0, Math.min(100, Math.round(loserHpPct)));
  match.winnerPerf = wPerf;
  match.loserPerf = lPerf;
  match.completed = true;

  state.playedPairs.push(pairKey(match.p1, match.p2));

  const ws = state.stats[winnerId];
  ws.matchesPlayed += 1;
  ws.wins += 1;
  ws.roundDiff += (winnerRounds - loserRounds);
  ws.hpMarginSum += match.winnerHpPct;
  ws.perfScore += wPerf;

  const ls = state.stats[loserId];
  ls.matchesPlayed += 1;
  ls.losses += 1;
  ls.roundDiff -= (winnerRounds - loserRounds);

  // Move to next match or advance round
  if (state.currentMatchIndex + 1 < round.matches.length) {
    state.currentMatchIndex += 1;
    return {
      match,
      roundComplete: false,
      tournamentComplete: false,
      championId: null,
      wildcardId: null,
    };
  }

  const adv = advanceRound(state);
  return {
    match,
    roundComplete: true,
    ...adv,
  };
}

export function canReshuffle(state) {
  return !!state && state.status === "active" && state.currentRoundIndex === 0 && state.currentMatchIndex === 0 && !state.rounds[0]?.matches[0]?.completed;
}

export function serializeTournament(state) {
  return JSON.stringify(state);
}

export function deserializeTournament(raw) {
  try {
    const parsed = JSON.parse(raw);
    if (parsed && parsed.version === 1 && Array.isArray(parsed.rounds)) return parsed;
  } catch {}
  return null;
}
