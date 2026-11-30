// Hand-drawn (canvas vector) Christmas attack graphics.
const TAU = Math.PI * 2;

export function star(ctx, x, y, rOut, rIn, n, fill, rot = 0) {
  ctx.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? rIn : rOut;
    const a = rot + (i * Math.PI) / n - Math.PI / 2;
    ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function circle(ctx, x, y, r, fill, stroke, lw = 4) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.lineWidth = lw; ctx.strokeStyle = stroke; ctx.stroke(); }
}

function rrect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

// Red knit mitten with fluffy cuff, pointing in `face` direction.
export function mitten(ctx, x, y, face, s = 1, heavy = false) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(face * s, s);
  if (heavy) { ctx.shadowColor = "#ffd34d"; ctx.shadowBlur = 25; }
  // speed lines
  ctx.strokeStyle = "rgba(255,255,255,.8)";
  ctx.lineWidth = 5;
  for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(-70, i * 16); ctx.lineTo(-34, i * 16); ctx.stroke(); }
  // cuff
  rrect(ctx, -34, -24, 22, 48, 10); ctx.fillStyle = "#fff"; ctx.fill();
  // hand
  ctx.beginPath(); ctx.ellipse(10, 0, 30, 26, 0, 0, TAU); ctx.fillStyle = heavy ? "#d4102b" : "#e8364a"; ctx.fill();
  ctx.lineWidth = 4; ctx.strokeStyle = "#6b0715"; ctx.stroke();
  // thumb
  ctx.beginPath(); ctx.ellipse(4, -24, 12, 10, -0.5, 0, TAU); ctx.fill(); ctx.stroke();
  // knit pattern
  ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-8, 8); ctx.lineTo(4, -4); ctx.lineTo(16, 8); ctx.lineTo(28, -4); ctx.stroke();
  star(ctx, 14, -10, 6, 3, 5, "#ffe066");
  ctx.restore();
}

// Curly-toed elf boot with a jingle bell.
export function boot(ctx, x, y, face, s = 1, heavy = false) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(face * s, s);
  if (heavy) { ctx.shadowColor = "#7cf7ff"; ctx.shadowBlur = 25; }
  ctx.strokeStyle = "rgba(255,255,255,.8)"; ctx.lineWidth = 5;
  for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(-80, i * 14); ctx.lineTo(-42, i * 14); ctx.stroke(); }
  ctx.beginPath();
  ctx.moveTo(-40, -22); ctx.lineTo(10, -22); ctx.quadraticCurveTo(40, -20, 50, -2);
  ctx.quadraticCurveTo(66, -8, 62, -26); // curly toe
  ctx.quadraticCurveTo(74, 4, 46, 16); ctx.lineTo(-40, 16); ctx.closePath();
  ctx.fillStyle = heavy ? "#138a43" : "#22a35a"; ctx.fill();
  ctx.lineWidth = 4; ctx.strokeStyle = "#063d1d"; ctx.stroke();
  rrect(ctx, -44, -26, 18, 46, 6); ctx.fillStyle = "#e8364a"; ctx.fill();
  circle(ctx, 62, -28, 8, "#ffcf33", "#9b6b00", 3);
  ctx.restore();
}

export function hitSpark(ctx, x, y, t, big, direction = 0) {
  if (direction) {
    ctx.save(); ctx.translate(x, y); ctx.scale(direction, 1);
    ctx.globalAlpha = 1 - t;
    const size = (big ? 35 : 21) * (1 - t * 0.55);
    star(ctx, 0, 0, size, size * 0.32, 6, "#fff6af", Math.PI / 6);
    ctx.lineCap = "round"; ctx.lineWidth = big ? 5 : 3; ctx.strokeStyle = "#ffbd49"; ctx.beginPath();
    for (const slope of [-0.65, 0, 0.65]) {
      const start = size * (0.7 + 2 * t), end = start + size * (1 - t);
      ctx.moveTo(start, start * slope); ctx.lineTo(end, end * slope);
    }
    ctx.stroke(); ctx.restore(); return;
  }
  const k = 1 - t; // t: 0..1
  const r = (big ? 90 : 60) * (0.6 + t * 0.6);
  ctx.save();
  ctx.globalAlpha = Math.max(0, k);
  star(ctx, x, y, r, r * 0.38, 8, big ? "#fff3a1" : "#ffffff", t * 2);
  star(ctx, x, y, r * 0.6, r * 0.25, 8, big ? "#ff7b2e" : "#ffd84d", -t * 3);
  ctx.restore();
}

let flakePath;
export function snowflake(ctx, x, y, r, rot = 0, color = "#fff") {
  if (!flakePath) {
    flakePath = new Path2D();
    const arm = new Path2D();
    arm.moveTo(0, 0); arm.lineTo(0, -1);
    arm.moveTo(0, -0.55); arm.lineTo(-0.25, -0.8);
    arm.moveTo(0, -0.55); arm.lineTo(0.25, -0.8);
    for (let i = 0; i < 6; i++) flakePath.addPath(arm, new DOMMatrix().rotate(i * 60));
  }
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(r, r);
  ctx.strokeStyle = color; ctx.lineWidth = Math.max(1.5 / r, 0.2); ctx.lineCap = "round";
  ctx.stroke(flakePath); ctx.restore();
}

export function snowball(ctx, x, y, r) {
  circle(ctx, x, y, r, "#f5fbff", "#9cc3e6", 3);
  circle(ctx, x - r * 0.3, y - r * 0.3, r * 0.3, "rgba(255,255,255,.9)");
}

export function fruitcake(ctx, x, y, r, rot) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  // flaming comet trail is drawn by caller
  rrect(ctx, -r, -r * 0.6, r * 2, r * 1.2, r * 0.3); ctx.fillStyle = "#7a4520"; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = "#3d1f08"; ctx.stroke();
  const dots = [[-0.6, -0.1, "#e8364a"], [-0.2, 0.25, "#22a35a"], [0.3, -0.05, "#e8364a"], [0.65, 0.3, "#ffcf33"], [0.05, -0.3, "#22a35a"], [-0.7, 0.35, "#ffcf33"]];
  for (const [dx, dy, c] of dots) circle(ctx, dx * r, dy * r, r * 0.12, c);
  ctx.beginPath(); ctx.moveTo(-r, -r * 0.45); ctx.lineTo(r, -r * 0.45);
  for (let i = 0; i <= 6; i++) ctx.quadraticCurveTo(r - (i + 0.5) * (r / 3), -r * 0.1, r - (i + 1) * (r / 3), -r * 0.45);
  ctx.fillStyle = "#fffdf0"; ctx.fill();
  ctx.restore();
}

export function heart(ctx, x, y, s, color = "#ff4d8d") {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.beginPath(); ctx.moveTo(0, 6); ctx.bezierCurveTo(-14, -6, -8, -16, 0, -8); ctx.bezierCurveTo(8, -16, 14, -6, 0, 6);
  ctx.fillStyle = color; ctx.fill(); ctx.restore();
}

export function mistletoe(ctx, x, y, s, t) {
  ctx.save(); ctx.translate(x, y + Math.sin(t * 6) * 4); ctx.scale(s, s);
  ctx.strokeStyle = "#5b3a1a"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, -60); ctx.lineTo(0, -10); ctx.stroke();
  for (const a of [-0.9, -0.4, 0.4, 0.9]) {
    ctx.save(); ctx.rotate(a); ctx.beginPath(); ctx.ellipse(0, 18, 9, 24, 0, 0, TAU); ctx.fillStyle = "#3aa04a"; ctx.fill(); ctx.strokeStyle = "#1c5a25"; ctx.stroke(); ctx.restore();
  }
  for (const [bx, by] of [[-6, 0], [6, 2], [0, 8]]) circle(ctx, bx, by, 6, "#fff", "#ccc", 2);
  ctx.fillStyle = "#e8364a"; ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(-16, -22); ctx.lineTo(-16, -4); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(16, -22); ctx.lineTo(16, -4); ctx.closePath(); ctx.fill();
  ctx.restore();
}

export function eggnogWave(ctx, x, y, face, h, t) {
  ctx.save(); ctx.translate(x, y); ctx.scale(face, 1);
  const g = ctx.createLinearGradient(0, -h, 0, 0); g.addColorStop(0, "#fff8dc"); g.addColorStop(1, "#f0d58c");
  ctx.beginPath(); ctx.moveTo(-160, 0); ctx.lineTo(-160, -h * 0.5);
  ctx.quadraticCurveTo(-60, -h * 1.1, 20, -h); ctx.quadraticCurveTo(80, -h * 0.95, 70, -h * 0.6);
  ctx.quadraticCurveTo(40, -h * 0.7, 40, -h * 0.4); ctx.quadraticCurveTo(70, -h * 0.1, 90, 0); ctx.closePath();
  ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = "#c79a3b"; ctx.stroke();
  ctx.fillStyle = "#8a5a2b";
  for (let i = 0; i < 14; i++) { const px = -150 + ((i * 53 + t * 300) % 220); const py = -h * 0.2 - ((i * 37) % (h * 0.6)); ctx.fillRect(px, py, 5, 5); }
  // floating cinnamon stick + crown
  ctx.save(); ctx.translate(-20, -h * 1.05); ctx.rotate(0.3 + Math.sin(t * 8) * 0.2);
  ctx.fillStyle = "#ffcf33"; ctx.beginPath(); ctx.moveTo(-22, 8); ctx.lineTo(-22, -10); ctx.lineTo(-11, 0); ctx.lineTo(0, -16); ctx.lineTo(11, 0); ctx.lineTo(22, -10); ctx.lineTo(22, 8); ctx.closePath(); ctx.fill(); ctx.restore();
  ctx.restore();
}

export function smokePuff(ctx, x, y, r, a) {
  ctx.save(); ctx.globalAlpha = a;
  for (const [dx, dy, k] of [[0, 0, 1], [-r * 0.6, r * 0.2, 0.7], [r * 0.6, r * 0.15, 0.75], [0, -r * 0.5, 0.7]]) circle(ctx, x + dx, y + dy, r * k, "#7d6b9e");
  ctx.restore();
}

export function stocking(ctx, x, y, s, wiggle) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(wiggle * 20) * 0.08); ctx.scale(s, s);
  ctx.beginPath(); ctx.moveTo(-40, -160); ctx.lineTo(40, -160); ctx.lineTo(40, -30); ctx.quadraticCurveTo(40, 0, 80, 0);
  ctx.quadraticCurveTo(110, 10, 100, 40); ctx.quadraticCurveTo(90, 60, 30, 55); ctx.quadraticCurveTo(-40, 55, -40, 0); ctx.closePath();
  ctx.fillStyle = "#e8364a"; ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = "#7a0a18"; ctx.stroke();
  ctx.fillStyle = "#fff"; ctx.fillRect(-40, -130, 80, 12); ctx.fillRect(-40, -100, 80, 12);
  rrect(ctx, -50, -190, 100, 38, 16); ctx.fill();
  ctx.restore();
}

export function snowmanBall(ctx, x, y, r, rot) {
  ctx.save(); ctx.translate(x, y);
  ctx.save(); ctx.rotate(rot); circle(ctx, 0, 0, r, "#f4faff", "#9cc3e6", 5);
  ctx.fillStyle = "#cfe3f5"; for (let i = 0; i < 5; i++) { ctx.rotate(TAU / 5); circle(ctx, r * 0.6, 0, r * 0.12, "#dceaf7"); }
  ctx.restore();
  // head riding on top
  circle(ctx, 0, -r - 34, 40, "#f4faff", "#9cc3e6", 4);
  circle(ctx, -13, -r - 42, 5, "#222"); circle(ctx, 13, -r - 42, 5, "#222");
  ctx.fillStyle = "#ff8c1a"; ctx.beginPath(); ctx.moveTo(0, -r - 34); ctx.lineTo(30, -r - 30); ctx.lineTo(0, -r - 26); ctx.fill();
  ctx.strokeStyle = "#222"; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, -r - 28, 14, 0.2, Math.PI - 0.2); ctx.stroke();
  ctx.fillStyle = "#1b1b2a"; ctx.fillRect(-26, -r - 74, 52, 8); ctx.fillRect(-17, -r - 108, 34, 36);
  ctx.fillStyle = "#e8364a"; ctx.fillRect(-17, -r - 82, 34, 7);
  ctx.fillStyle = "#e8364a"; ctx.fillRect(-36, -r - 6, 72, 12);
  ctx.restore();
}

export function bolt(ctx, x1, y1, x2, y2, t, color = "#ffd84d") {
  ctx.save(); ctx.lineCap = "round"; ctx.lineJoin = "round";
  for (const [w, c] of [[16, "rgba(255,216,77,.35)"], [7, color], [3, "#fff"]]) {
    ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x1, y1);
    const n = 9;
    for (let i = 1; i < n; i++) {
      const k = i / n; const jx = Math.sin(i * 12.7 + t * 40) * 26; const jy = Math.cos(i * 7.3 + t * 33) * 26;
      ctx.lineTo(x1 + (x2 - x1) * k + jx, y1 + (y2 - y1) * k + jy);
    }
    ctx.lineTo(x2, y2); ctx.stroke();
  }
  ctx.restore();
}

export function bell(ctx, x, y, s, rot) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(s, s);
  ctx.beginPath(); ctx.moveTo(-18, 12); ctx.quadraticCurveTo(-18, -22, 0, -24); ctx.quadraticCurveTo(18, -22, 18, 12); ctx.lineTo(24, 18); ctx.lineTo(-24, 18); ctx.closePath();
  ctx.fillStyle = "#ffcf33"; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = "#9b6b00"; ctx.stroke();
  circle(ctx, 0, 22, 6, "#c99400"); ctx.fillStyle = "#e8364a"; ctx.fillRect(-8, -32, 16, 8);
  ctx.restore();
}

export function santaHat(ctx, x, y, s, face = 1) {
  ctx.save(); ctx.translate(x * face, y); ctx.scale(s * face, s);
  ctx.beginPath(); ctx.moveTo(-40, 0); ctx.quadraticCurveTo(-10, -70, 40, -50); ctx.lineTo(40, 0); ctx.closePath(); ctx.fillStyle = "#e8364a"; ctx.fill();
  rrect(ctx, -46, -8, 92, 20, 10); ctx.fillStyle = "#fff"; ctx.fill(); circle(ctx, 44, -50, 12, "#fff");
  ctx.restore();
}

export function chestnut(ctx, x, y, r, t) {
  // flame trail
  for (let i = 0; i < 4; i++) circle(ctx, x - Math.cos(t * 30 + i) * 6 - i * 4, y + i * 8, r * (1 - i * 0.18), ["#ffef5a", "#ffb02e", "#ff6a1f", "#d92b16"][i]);
  ctx.beginPath(); ctx.moveTo(x - r, y + r * 0.2); ctx.quadraticCurveTo(x - r, y - r, x, y - r * 1.2); ctx.quadraticCurveTo(x + r, y - r, x + r, y + r * 0.2); ctx.quadraticCurveTo(x, y + r * 0.8, x - r, y + r * 0.2);
  ctx.fillStyle = "#6b3412"; ctx.fill(); ctx.fillStyle = "#e3c48d"; ctx.fillRect(x - r * 0.8, y + r * 0.05, r * 1.6, r * 0.25);
}

export function reindeer(ctx, x, y, face, t) {
  ctx.save(); ctx.translate(x, y); ctx.scale(face, 1);
  // rocket flame
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-90, -70 + i * 6); ctx.lineTo(-170 - Math.random() * 60, -60 + i * 6); ctx.lineTo(-90, -48 + i * 6); ctx.fillStyle = ["#ffef5a", "#ff9d2e", "#ff4a1f"][i]; ctx.fill(); }
  ctx.fillStyle = "#8b5a2b"; ctx.strokeStyle = "#3f2410"; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.ellipse(0, -60, 95, 38, 0, 0, TAU); ctx.fill(); ctx.stroke();
  const leg = Math.sin(t * 30) * 14;
  for (const [lx, d] of [[-60, leg], [-30, -leg], [40, leg], [70, -leg]]) { ctx.fillRect(lx - 7, -30, 14, 34 + d * 0.3); }
  ctx.beginPath(); ctx.ellipse(100, -110, 34, 28, -0.3, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.fillRect(70, -100, 26, 50);
  circle(ctx, 132, -102, 12, "#ff1f3d"); circle(ctx, 132, -102, 22, "rgba(255,40,60,.3)");
  circle(ctx, 98, -120, 5, "#111");
  ctx.strokeStyle = "#c9a26b"; ctx.lineWidth = 6; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(90, -134); ctx.lineTo(80, -180); ctx.lineTo(60, -196); ctx.moveTo(80, -170); ctx.lineTo(100, -186);
  ctx.moveTo(104, -136); ctx.lineTo(110, -178); ctx.lineTo(130, -190); ctx.stroke();
  // saddle + rocket
  ctx.fillStyle = "#e8364a"; ctx.fillRect(-40, -100, 70, 18);
  rrect(ctx, -110, -82, 70, 34, 14); ctx.fillStyle = "#c0c8d8"; ctx.fill(); ctx.strokeStyle = "#5b6478"; ctx.stroke();
  ctx.restore();
}

export function fort(ctx, x, y, face) {
  ctx.save(); ctx.translate(x, y); ctx.scale(face, 1);
  ctx.fillStyle = "#eef6ff"; ctx.strokeStyle = "#9cc3e6"; ctx.lineWidth = 3;
  for (let row = 0; row < 3; row++) for (let i = 0; i < 4 - (row === 2 ? 1 : 0); i++) {
    rrect(ctx, -10 + i * 42 + (row % 2) * 21, -36 - row * 34, 40, 32, 10); ctx.fill(); ctx.stroke();
  }
  ctx.fillStyle = "#e8364a"; ctx.fillRect(140, -170, 6, 70); ctx.beginPath(); ctx.moveTo(146, -170); ctx.lineTo(186, -156); ctx.lineTo(146, -142); ctx.fill();
  ctx.restore();
}

export function xmasTree(ctx, x, y, h) {
  const w = h * 0.6;
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = "#6b3f1d"; ctx.fillRect(-w * 0.1, -h * 0.15, w * 0.2, h * 0.15);
  for (let i = 0; i < 3; i++) {
    const top = -h * (0.45 + i * 0.22) - h * 0.1, bot = -h * (0.12 + i * 0.22), ww = w * (1 - i * 0.25);
    ctx.beginPath(); ctx.moveTo(0, top); ctx.lineTo(ww / 2, bot); ctx.lineTo(-ww / 2, bot); ctx.closePath(); ctx.fillStyle = "#1f8f4a"; ctx.fill(); ctx.strokeStyle = "#0b5a2c"; ctx.lineWidth = 4; ctx.stroke();
  }
  const orn = [[-0.2, 0.25, "#e8364a"], [0.18, 0.3, "#ffcf33"], [0, 0.45, "#4dabf7"], [-0.12, 0.6, "#ffcf33"], [0.1, 0.65, "#e8364a"], [0.03, 0.8, "#fff"]];
  for (const [ox, oy, c] of orn) circle(ctx, ox * w, -oy * h, Math.max(4, h * 0.035), c);
  star(ctx, 0, -h * 1.0, h * 0.09, h * 0.04, 5, "#ffe066");
  ctx.restore();
}

export function mug(ctx, x, y, face) {
  ctx.save(); ctx.translate(x, y); ctx.scale(face, 1); ctx.rotate(-0.35);
  rrect(ctx, -50, -70, 90, 100, 16); ctx.fillStyle = "#e8364a"; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = "#7a0a18"; ctx.stroke();
  ctx.beginPath(); ctx.arc(-54, -20, 22, Math.PI * 0.5, Math.PI * 1.5); ctx.lineWidth = 10; ctx.stroke();
  ctx.fillStyle = "#fff"; for (let i = 0; i < 4; i++) ctx.fillRect(-40 + i * 20, -40, 10, 10);
  ctx.beginPath(); ctx.ellipse(-5, -70, 45, 12, 0, 0, TAU); ctx.fillStyle = "#5a2e12"; ctx.fill();
  ctx.restore();
}

export function marshmallow(ctx, x, y, s) {
  rrect(ctx, x - 14 * s, y - 12 * s, 28 * s, 24 * s, 8 * s); ctx.fillStyle = "#fffaf3"; ctx.fill(); ctx.strokeStyle = "#e8d8c3"; ctx.lineWidth = 2; ctx.stroke();
}

export function coal(ctx, x, y, r, rot) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  ctx.beginPath();
  for (let i = 0; i < 11; i++) { const a = (i / 11) * TAU; const rr = r * (0.82 + ((i * 37) % 7) / 30); ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  ctx.closePath(); ctx.fillStyle = "#24222b"; ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = "#0c0b10"; ctx.stroke();
  ctx.fillStyle = "rgba(255,255,255,.12)"; ctx.beginPath(); ctx.ellipse(-r * 0.3, -r * 0.35, r * 0.25, r * 0.12, -0.6, 0, TAU); ctx.fill();
  // grumpy eyes
  ctx.rotate(-rot);
  ctx.fillStyle = "#ff3b3b"; circle(ctx, -r * 0.25, -r * 0.05, r * 0.1, "#ff3b3b"); circle(ctx, r * 0.25, -r * 0.05, r * 0.1, "#ff3b3b");
  ctx.strokeStyle = "#ff3b3b"; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(-r * 0.42, -r * 0.3); ctx.lineTo(-r * 0.12, -r * 0.18); ctx.moveTo(r * 0.42, -r * 0.3); ctx.lineTo(r * 0.12, -r * 0.18); ctx.stroke();
  ctx.restore();
}

export function gingerbread(ctx, x, y, s, t) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  const sw = Math.sin(t * 18) * 0.35;
  ctx.fillStyle = "#b8692f"; ctx.strokeStyle = "#6b3412"; ctx.lineWidth = 3;
  ctx.save(); ctx.translate(-12, -40); ctx.rotate(sw); rrect(ctx, -9, 0, 18, 42, 9); ctx.fill(); ctx.restore();
  ctx.save(); ctx.translate(12, -40); ctx.rotate(-sw); rrect(ctx, -9, 0, 18, 42, 9); ctx.fill(); ctx.restore();
  rrect(ctx, -26, -96, 52, 62, 20); ctx.fill();
  ctx.save(); ctx.translate(-24, -84); ctx.rotate(-1.2 - sw); rrect(ctx, -8, 0, 16, 36, 8); ctx.fill(); ctx.restore();
  ctx.save(); ctx.translate(24, -84); ctx.rotate(1.2 + sw); rrect(ctx, -8, 0, 16, 36, 8); ctx.fill(); ctx.restore();
  circle(ctx, 0, -116, 26, "#b8692f");
  circle(ctx, -9, -120, 4, "#fff"); circle(ctx, 9, -120, 4, "#fff");
  ctx.strokeStyle = "#fff"; ctx.beginPath(); ctx.arc(0, -112, 10, 0.3, Math.PI - 0.3); ctx.stroke();
  circle(ctx, 0, -80, 5, "#e8364a"); circle(ctx, 0, -62, 5, "#22a35a");
  // tiny soldier hat
  ctx.fillStyle = "#1b1b6b"; ctx.fillRect(-16, -170, 32, 34); ctx.fillStyle = "#ffcf33"; ctx.fillRect(-16, -142, 32, 6);
  ctx.restore();
}

export function scroll(ctx, x, y, w, t) {
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = "#fdf3d7"; ctx.strokeStyle = "#a07a3c"; ctx.lineWidth = 5;
  rrect(ctx, -w / 2, -70, w, 140, 10); ctx.fill(); ctx.stroke();
  circle(ctx, -w / 2, 0, 0, null);
  for (const sx of [-w / 2, w / 2]) { rrect(ctx, sx - 18, -84, 36, 168, 18); ctx.fillStyle = "#e3c48d"; ctx.fill(); ctx.stroke(); }
  ctx.fillStyle = "#7a0a18"; ctx.font = "40px 'Luckiest Guy', 'Trebuchet MS', sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText("THE NAUGHTY LIST", 0, -32);
  ctx.strokeStyle = "rgba(90,60,20,.5)"; ctx.lineWidth = 3;
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-w / 2 + 40, 6 + i * 20); ctx.lineTo(w / 2 - 40 - ((i * 97 + t * 0) % 120), 6 + i * 20); ctx.stroke(); }
  ctx.restore();
}

export function stamp(ctx, x, y, s, a) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(-0.25); ctx.scale(s, s); ctx.globalAlpha = a;
  ctx.strokeStyle = "#e01e37"; ctx.lineWidth = 6; rrect(ctx, -90, -30, 180, 60, 8); ctx.stroke();
  ctx.fillStyle = "#e01e37"; ctx.font = "40px 'Luckiest Guy', 'Trebuchet MS', sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("NAUGHTY", 0, 2);
  ctx.restore();
}

export function lightsString(ctx, x, y, len, face, t) {
  ctx.save(); ctx.translate(x, y); ctx.scale(face, 1);
  ctx.strokeStyle = "#1d3b22"; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(0, 0);
  const seg = 50; const n = Math.max(1, Math.floor(len / seg));
  for (let i = 1; i <= n; i++) ctx.quadraticCurveTo(i * seg - seg / 2, 22 * Math.sin(i + t * 10), i * seg, 0);
  ctx.stroke();
  const colors = ["#ff3b3b", "#ffd23f", "#3ddc84", "#4dabf7", "#ff7ae0"];
  for (let i = 1; i <= n; i++) {
    const c = colors[(i + Math.floor(t * 12)) % colors.length];
    const bx = i * seg - seg / 2, by = 11 * Math.sin(i + t * 10) + 12;
    ctx.save(); ctx.shadowColor = c; ctx.shadowBlur = 24; ctx.beginPath(); ctx.ellipse(bx, by, 9, 15, 0, 0, TAU); ctx.fillStyle = c; ctx.fill(); ctx.restore();
    ctx.fillStyle = "#555"; ctx.fillRect(bx - 5, by - 18, 10, 7);
  }
  ctx.restore();
}

export function present(ctx, x, y, r = 36, rot = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  const s = r / 36;
  ctx.scale(s, s);
  ctx.shadowColor = "rgba(0,0,0,.35)"; ctx.shadowBlur = 12;
  rrect(ctx, -28, -22, 56, 48, 6); ctx.fillStyle = "#e8364a"; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = "#6b0715"; ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = "#ffcf33";
  ctx.fillRect(-6, -22, 12, 48);
  ctx.fillRect(-28, -4, 56, 12);
  ctx.strokeStyle = "#b8860b"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(-14, -28, 12, 8, -0.5, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(14, -28, 12, 8, 0.5, 0, TAU); ctx.fill(); ctx.stroke();
  circle(ctx, 0, -24, 7, "#ffe98a", "#b8860b", 2);
  ctx.restore();
}
