// Christmas Family Brawl - Worker + Durable Object room relay.
// The host (TV) browser runs the fight simulation; the Room DO relays
// phone inputs to the host and host state snapshots to the phones.
// Each room is locked to one family (stasyuk or kibitskiy) at creation.

const CODE_CHARS = "BCDFGHJKLMNPQRSTVWXZ";
const FAMILIES = new Set(["stasyuk", "kibitskiy"]);

function newCode() {
  let s = "";
  const rnd = crypto.getRandomValues(new Uint8Array(4));
  for (const b of rnd) s += CODE_CHARS[b % CODE_CHARS.length];
  return s;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/new") {
      const family = (url.searchParams.get("family") || "").toLowerCase();
      if (!FAMILIES.has(family)) {
        return Response.json({ error: "family required" }, { status: 400, headers: { "cache-control": "no-store" } });
      }
      const code = newCode();
      const stub = env.ROOMS.get(env.ROOMS.idFromName(code));
      await stub.fetch(new Request(`https://room/init?family=${family}`, { method: "POST" }));
      return Response.json({ code, family }, { headers: { "cache-control": "no-store" } });
    }
    const info = url.pathname.match(/^\/api\/room\/([A-Z]{4})$/i);
    if (info) {
      const code = info[1].toUpperCase();
      const stub = env.ROOMS.get(env.ROOMS.idFromName(code));
      return stub.fetch(new Request("https://room/info"));
    }
    const m = url.pathname.match(/^\/ws\/([A-Z]{4})$/i);
    if (m) {
      if (request.headers.get("Upgrade") !== "websocket") return new Response("expected websocket", { status: 426 });
      const code = m[1].toUpperCase();
      const stub = env.ROOMS.get(env.ROOMS.idFromName(code));
      return stub.fetch(request);
    }
    return env.ASSETS.fetch(request);
  },
};

export class Room {
  constructor(state, env) {
    this.state = state;
    this.host = null;
    this.players = new Map(); // pid -> ws
    this.lastState = null;
  }

  async family() {
    return (await this.state.storage.get("family")) || null;
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === "/init") {
      const family = (url.searchParams.get("family") || "").toLowerCase();
      if (FAMILIES.has(family)) await this.state.storage.put("family", family);
      return Response.json({ ok: true, family });
    }
    if (url.pathname === "/info") {
      return Response.json({ family: await this.family() }, { headers: { "cache-control": "no-store" } });
    }

    const role = url.searchParams.get("role");
    const pid = (url.searchParams.get("pid") || "").slice(0, 40);
    const family = await this.family();
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    server.accept();

    if (role === "host") {
      if (this.host) { try { this.host.close(4000, "replaced"); } catch {} }
      this.host = server;
      server.addEventListener("message", (ev) => this.fromHost(ev.data));
      server.addEventListener("close", () => { if (this.host === server) { this.host = null; this.broadcast(JSON.stringify({ t: "hostgone" })); } });
      try { server.send(JSON.stringify({ t: "welcome", family })); } catch {}
      for (const p of this.players.keys()) this.sendHost({ t: "hello", pid: p });
    } else {
      if (!pid) { server.close(4001, "pid required"); return new Response(null, { status: 101, webSocket: client }); }
      const old = this.players.get(pid);
      if (old) { try { old.close(4000, "replaced"); } catch {} }
      this.players.set(pid, server);
      server.addEventListener("message", (ev) => {
        let msg; try { msg = JSON.parse(ev.data); } catch { return; }
        if (msg.t === "ping") { try { server.send(JSON.stringify({ t: "pong", n: msg.n })); } catch {} return; }
        msg.pid = pid;
        this.sendHost(msg);
      });
      const gone = () => { if (this.players.get(pid) === server) { this.players.delete(pid); this.sendHost({ t: "bye", pid }); } };
      server.addEventListener("close", gone);
      server.addEventListener("error", gone);
      server.send(JSON.stringify({ t: "welcome", host: !!this.host, family }));
      if (this.lastState) server.send(this.lastState);
      this.sendHost({ t: "hello", pid });
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  sendHost(obj) {
    if (!this.host) return;
    try { this.host.send(JSON.stringify(obj)); } catch {}
  }

  fromHost(data) {
    let msg; try { msg = JSON.parse(data); } catch { return; }
    if (msg.t === "state") {
      this.lastState = data;
      this.broadcast(data);
    } else if (msg.t === "to" && msg.pid) {
      const ws = this.players.get(msg.pid);
      if (ws) { try { ws.send(JSON.stringify(msg.msg)); } catch {} }
    } else if (msg.t === "ping") {
      try { this.host.send(JSON.stringify({ t: "pong", n: msg.n })); } catch {}
    }
  }

  broadcast(data) {
    for (const ws of this.players.values()) { try { ws.send(data); } catch {} }
  }
}
