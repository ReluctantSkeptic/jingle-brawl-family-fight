// Tiny reconnecting WebSocket wrapper.
export function connect(path, onMsg, onStatus) {
  let ws = null, closed = false, tries = 0, queue = [];
  const open = () => {
    const proto = location.protocol === "https:" ? "wss:" : "ws:";
    ws = new WebSocket(`${proto}//${location.host}${path}`);
    ws.onopen = () => { tries = 0; onStatus && onStatus(true); for (const m of queue) ws.send(m); queue = []; };
    ws.onmessage = (ev) => { let m; try { m = JSON.parse(ev.data); } catch { return; } onMsg(m); };
    ws.onclose = (ev) => { onStatus && onStatus(false); if (closed || ev.code === 4000) return; setTimeout(open, Math.min(4000, 300 * 2 ** tries++)); };
    ws.onerror = () => { try { ws.close(); } catch {} };
  };
  open();
  return {
    send(obj) { const s = JSON.stringify(obj); if (ws && ws.readyState === 1) ws.send(s); else if (queue.length < 20) queue.push(s); },
    close() { closed = true; try { ws.close(); } catch {} },
  };
}
