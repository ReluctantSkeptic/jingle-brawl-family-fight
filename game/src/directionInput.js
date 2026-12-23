// Publish held movement and fresh facing intent separately.
// A second pointer or the other arrow is a new press even while a key is held.
// t215u: "d" (down = crouch) is held the same way; it never turns the fighter.
export function directionInput(send) {
  const held = new Map();
  const has = (direction) => [...held.values()].includes(direction);
  function emit(aim) {
    const input = { l: has("l"), r: has("r"), d: has("d") };
    if (aim) input.aim = aim;
    send(input);
  }
  return {
    has,
    press(source, direction) {
      if (held.get(source) === direction) return;
      held.set(source, direction);
      emit(direction === "l" ? -1 : direction === "r" ? 1 : 0);
    },
    release(source) {
      if (held.delete(source)) emit();
    },
    clear() {
      if (!held.size) return;
      held.clear();
      emit();
    },
  };
}
