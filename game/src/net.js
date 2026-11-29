// Tiny reconnecting WebSocket wrapper.
export function connect(path, onMsg, onStatus) {
  let ws = null, closed = false, tries = 0;
  const open = () => {
    if (closed) return;
    const proto = location.protocol === "https:" ? "wss:" : "ws:";
    ws = new WebSocket(`${proto}//${location.host}${path}`);
    ws.onopen = () => { tries = 0; onStatus?.(true); };
    ws.onmessage = (ev) => { let m; try { m = JSON.parse(ev.data); } catch { return; } onMsg(m); };
    ws.onclose = (ev) => {
      onStatus?.(false, ev.code);
      if (!closed && ev.code !== 4000 && ev.code !== 4002) setTimeout(open, Math.min(4000, 300 * 2 ** tries++));
    };
    ws.onerror = () => { try { ws.close(); } catch {} };
  };
  open();
  return {
    // Clients resend their current selection on connect. Inputs belong to the live socket only.
    send(obj) { if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(obj)); },
    close() { closed = true; try { ws.close(); } catch {} },
  };
}
