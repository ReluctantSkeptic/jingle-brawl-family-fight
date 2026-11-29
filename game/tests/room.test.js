import assert from "node:assert/strict";
import { test } from "node:test";
import worker, { Room } from "../src/worker.js";
import { connect } from "../src/net.js";

test("a room code collision preserves the original family and retries allocation", async () => {
  const data = new Map();
  const storage = { get: key => data.get(key), put: (key, value) => data.set(key, value), transaction: fn => fn(storage) };
  const room = new Room({ storage });
  const init = family => room.fetch(new Request(`https://room/init?family=${family}`, { method: "POST" }));
  assert.equal((await init("stasyuk")).status, 200);
  assert.equal((await init("kibitskiy")).status, 409);
  assert.equal(await room.family(), "stasyuk");
  let attempts = 0;
  const rooms = { idFromName: code => code, get: () => ({ fetch: () => new Response(null, { status: ++attempts === 1 ? 409 : 200 }) }) };
  const response = await worker.fetch(new Request("https://game/api/new?family=kibitskiy"), { ROOMS: rooms });
  assert.equal(response.status, 200);
  assert.equal(attempts, 2);
});

test("closing a controller during retry backoff keeps it disconnected", t => {
  let opened = 0, retry;
  class Socket {
    constructor() { opened++; }
    close() {}
  }
  t.mock.method(globalThis, "setTimeout", callback => { retry = callback; });
  const previous = { WebSocket: globalThis.WebSocket, location: globalThis.location };
  globalThis.WebSocket = class extends Socket { constructor() { super(); socket = this; } };
  globalThis.location = new URL("http://localhost");
  let socket;
  try {
    const connection = connect("/ws/ROOM", () => {});
    socket.onclose({ code: 1006 });
    connection.close();
    retry();
    assert.equal(opened, 1);
  } finally {
    Object.assign(globalThis, previous);
  }
});
