// Demo fighter order: a shuffled deck walked two at a time, so every fighter appears once before any repeats.
export function shuffle(a, rnd = Math.random) {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; }
  return r;
}
export function createPairQueue(ids, rnd = Math.random) {
  let deck = [];
  return function nextPair() {
    if (ids.length < 2) return [ids[0], ids[0]];
    if (deck.length === 0) deck = shuffle(ids, rnd);
    const a = deck.shift();
    if (deck.length === 0) deck = shuffle(ids.filter(id => id !== a), rnd);   // odd roster: the partner comes from the next deck
    return [a, deck.shift()];
  };
}
