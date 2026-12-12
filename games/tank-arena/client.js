// ============================================================================
// Tank Arena → Veenter Water Balloon Drones — client (client.js)
// Phase 1-2 preview: runs the shared sim locally, renders it, sends inputs.
// Phase 3 will swap the local sim for a Durable Object connection — the
// input/snapshot plumbing below is already shaped for that swap.
// ============================================================================
/* global Sim */
const cvs = document.getElementById("game");
const ctx = cvs.getContext("2d");
const W = cvs.width, H = cvs.height;

// ---- match setup (phase 1-2 preview: solo vs AI, seeded map) ---------------
const SEED = (location.hash.match(/seed=(\d+)/) || [])[1] ? +location.hash.match(/seed=(\d+)/)[1] : (Date.now() % 100000);
const SEATS = [
  { team: "red", ai: 0 },   // seat 0: you
  { team: "red", ai: 4 },   // wingmate (medium)
  { team: "blue", ai: 5 },  // opposing medium
  { team: "blue", ai: 7 },  // opposing hard — beatable but pushy
];
const sim = new Sim(SEED, SEATS);
const MY_SEAT = 0;

// ---- fixed-step loop with interpolation (the DO-client pattern) ------------
const CTICK = 1 / 15;   // renamed: sim.js already owns TICK in the shared scope
let prev = sim.snapshot(), cur = prev, acc = 0, last = performance.now();

// ---- input -----------------------------------------------------------------
const input = { throttle: 0, steer: 0, aim: 0, fire: false };
const keys = {};
addEventListener("keydown", e => {
  keys[e.code] = true;
  if (e.code === "Space") e.preventDefault();
  if (e.code === "KeyR" && sim.winner) location.reload();
});
addEventListener("keyup", e => { keys[e.code] = false; });

let mouse = { x: W / 2, y: H / 2, down: false };
cvs.addEventListener("mousemove", e => {
  const r = cvs.getBoundingClientRect();
  mouse.x = (e.clientX - r.left) * (W / r.width);
  mouse.y = (e.clientY - r.top) * (H / r.height);
});
cvs.addEventListener("mousedown", () => { mouse.down = true; });
addEventListener("mouseup", () => { mouse.down = false; });

// ---- touch: twin FIXED analog sticks — left moves, right aims/throws ------
let hasTouch = false;
try { hasTouch = ("ontouchstart" in window) || navigator.maxTouchPoints > 0; } catch (e) {}
let joyL = { id: null, dx: 0, dy: 0 };  // left stick: movement
let joyR = { id: null, dx: 0, dy: 0 };  // right stick: aim + continuous throw

function screenToWorld(sx, sy) {
  const r = cvs.getBoundingClientRect();
  const cx = (sx - r.left) * (W / r.width), cy = (sy - r.top) * (H / r.height);
  return { x: (cx - W / 2) / ZOOM + cam.x, y: (cy - H / 2) / ZOOM + cam.y };
}

cvs.addEventListener("touchstart", e => {
  for (const t of e.changedTouches) {
    if (t.clientX < innerWidth / 2) {
      if (joyL.id === null) { joyL.id = t.identifier; joyL.dx = 0; joyL.dy = 0; }
    } else if (joyR.id === null) { joyR.id = t.identifier; joyR.dx = 0; joyR.dy = 0; }
  }
  e.preventDefault();
}, { passive: false });
cvs.addEventListener("touchmove", e => {
  for (const t of e.changedTouches) {
    if (t.identifier === joyL.id) {
      // relative to the LEFT stick base (fixed position)
      let dx = t.clientX - joyBase.lx, dy = t.clientY - joyBase.ly;
      const mag = Math.hypot(dx, dy);
      if (mag > joyBase.r) { dx *= joyBase.r / mag; dy *= joyBase.r / mag; }
      joyL.dx = dx; joyL.dy = dy;
    } else if (t.identifier === joyR.id) {
      let dx = t.clientX - joyBase.rx, dy = t.clientY - joyBase.ry;
      const mag = Math.hypot(dx, dy);
      if (mag > joyBase.r) { dx *= joyBase.r / mag; dy *= joyBase.r / mag; }
      joyR.dx = dx; joyR.dy = dy;
    }
  }
  e.preventDefault();
}, { passive: false });
cvs.addEventListener("touchend", e => {
  for (const t of e.changedTouches) {
    if (t.identifier === joyL.id) { joyL.id = null; joyL.dx = joyL.dy = 0; }
    if (t.identifier === joyR.id) { joyR.id = null; joyR.dx = joyR.dy = 0; }
  }
  e.preventDefault();
}, { passive: false });
cvs.addEventListener("touchcancel", e => {
  joyL.id = null; joyR.id = null; joyL.dx = joyL.dy = 0; joyR.dx = joyR.dy = 0;
}, { passive: false });

function gatherInput(now) {
  const portrait = hasTouch && innerHeight > innerWidth;
  if (portrait || sim.winner) return; // landscape required on touch devices
  const me = sim.tanks[MY_SEAT];
  let throttle = 0, steer = 0;
  if (keys.KeyW || keys.ArrowUp) throttle += 1;
  if (keys.KeyS || keys.ArrowDown) throttle -= 1;
  if (keys.KeyA || keys.ArrowLeft) steer -= 1;
  if (keys.KeyD || keys.ArrowRight) steer += 1;
  if (joyL.id !== null) {
    // left stick: up = forward, down = back, left/right = steer
    throttle = clampAbs(-joyL.dy / joyBase.r);
    steer = clampAbs(joyL.dx / joyBase.r);
    if (Math.abs(throttle) < 0.3) throttle = 0;
  }
  // aim: mouse for desktop; right stick = throw direction (twin-stick style)
  let fire = mouse.down || keys.Space;
  let aim;
  if (joyR.id !== null && Math.hypot(joyR.dx, joyR.dy) > joyBase.r * 0.25) {
    aim = Math.atan2(joyR.dy, joyR.dx); // screen down = world down
    fire = true; // deflected right stick throws continuously on cooldown
  } else {
    const wpt = screenToWorld(mouse.x, mouse.y);
    aim = Math.atan2(wpt.y - me.y, wpt.x - me.x);
  }
  sim.setInput(MY_SEAT, { throttle, steer, aim, fire });
  input.aim = aim;
}
function clampAbs(v) { return Math.max(-1, Math.min(1, v)); }

// ---- camera ----------------------------------------------------------------
const cam = { x: 800, y: 600 };
let ZOOM = 1.0; // recomputed in fit() so phones see enough of the arena

// ---- particles (client-side only FX) ---------------------------------------
const parts = [];
function spawnSplash(x, y, color, n, spread) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, sp = 40 + Math.random() * spread;
    parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 30, t: 0.5 + Math.random() * 0.4, c: color, r: 2 + Math.random() * 3 });
  }
}
function spawnBurst(x, y) {
  for (let i = 0; i < 26; i++) {
    const a = Math.random() * Math.PI * 2, sp = 60 + Math.random() * 190;
    parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60, t: 0.7 + Math.random() * 0.5, c: ["#4fc3f7", "#81d4fa", "#b3e5fc", "#e1f5fe"][i % 4], r: 2 + Math.random() * 4, g: 260 });
  }
}
function stepParts(dt) {
  for (const p of parts) { p.t -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += (p.g || 160) * dt; }
  let w = 0; for (const p of parts) if (p.t > 0) parts[w++] = p; parts.length = w;
}

const feed = []; // kill feed lines
function handleEvents(ev) {
  for (const e of ev) {
    if (e.kind === "splash") spawnSplash(e.x, e.y, "#4fc3f7", 14, 140);
    else if (e.kind === "leafhit") spawnSplash(e.x, e.y, "#2e7d32", 6, 80);
    else if (e.kind === "muzzle") spawnSplash(e.x, e.y, "#b3e5fc", 5, 70);
    else if (e.kind === "kill") {
      spawnBurst(e.x, e.y);
      const by = SEATS[e.by].team, vic = SEATS[e.seat];
      feed.unshift({ t: 3, text: `${by === "red" ? "🔴" : "🔵"} drone popped ${vic === "red" ? "🔴" : "🔵"}${e.by === MY_SEAT ? " (you!)" : ""}` });
      if (feed.length > 4) feed.length = 4;
    } else if (e.kind === "respawn") spawnSplash(sim.tanks[e.seat].x, sim.tanks[e.seat].y, "#b3e5fc", 10, 100);
  }
}

// ---- main loop -------------------------------------------------------------
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  acc += dt;
  let steps = 0;
  while (acc >= CTICK && steps < 6) {
    prev = cur;
    gatherInput(now);
    sim.step(CTICK);
    cur = sim.snapshot();
    handleEvents(cur.events);
    acc -= CTICK; steps++;
  }
  if (steps === 6) { prev = cur; acc = 0; } // tab was throttled: resync
  const alpha = acc / CTICK;
  stepParts(dt);
  for (const f of feed) f.t -= dt;
  let w = 0; for (const f of feed) if (f.t > 0) feed[w++] = f; feed.length = w;
  render(alpha, now);
  requestAnimationFrame(frame);
}

// ---- rendering -------------------------------------------------------------
function render(alpha, now) {
  const snap = cur, prevS = prev;
  const me = interpTank(MY_SEAT, alpha);
  cam.x = me.x - W / 2 / ZOOM; cam.y = me.y - H / 2 / ZOOM;
  cam.x = Math.max(0, Math.min(1600 - W / ZOOM, cam.x));
  cam.y = Math.max(0, Math.min(1200 - H / ZOOM, cam.y));

  // background: dark park green + grid
  ctx.fillStyle = "#173021"; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = "rgba(255,255,255,.045)"; ctx.lineWidth = 1;
  const gs = 40, ox = -(cam.x % gs) * ZOOM, oy = -(cam.y % gs) * ZOOM;
  ctx.beginPath();
  for (let x = ox; x < W; x += gs * ZOOM) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
  for (let y = oy; y < H; y += gs * ZOOM) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
  ctx.stroke();

  ctx.save();
  ctx.scale(ZOOM, ZOOM); ctx.translate(-cam.x, -cam.y);

  // hedges (bushes block movement, balloons and sight)
  for (const b of sim.bushes) {
    ctx.fillStyle = "#245c2e"; roundRect(b.x, b.y, b.w, b.h, 14); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.06)"; roundRect(b.x + 4, b.y + 4, b.w - 8, b.h / 2.4, 10); ctx.fill();
    ctx.fillStyle = "rgba(0,0,0,.18)"; roundRect(b.x + 6, b.y + b.h - 10, b.w - 12, 6, 3); ctx.fill();
  }

  // water balloons (interpolated)
  const bl = interpBullets(alpha);
  for (const b of bl) {
    const wob = Math.sin(now / 60 + b[3]) * 2;
    ctx.save(); ctx.translate(b[0], b[1] + wob);
    const team = b[2] === 0 ? "#39a7e0" : "#e2617a"; // not team-accurate: balloons are water-colored
    ctx.fillStyle = "#3aa7e0"; ctx.beginPath(); ctx.ellipse(0, 0, 6, 7.5, 0, 0, 7); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.75)"; ctx.beginPath(); ctx.ellipse(-2, -2.5, 1.6, 2.4, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = "#2a6f9e"; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(0, -7.5); ctx.quadraticCurveTo(3, -10, 1.5, -11.5); ctx.stroke();
    ctx.restore();
  }

  // drones (tanks) — LOS fade: unseen drones render ghosted
  for (let s = 0; s < 4; s++) {
    const t = interpTank(s, alpha);
    if (!t.alive) continue;
    const isMe = s === MY_SEAT;
    const visible = isMe || sim.los(me.x, me.y, t.x, t.y);
    ctx.globalAlpha = visible ? 1 : 0.16;
    drawDrone(t, now, isMe);
    ctx.globalAlpha = 1;
  }

  // particles
  for (const p of parts) {
    ctx.globalAlpha = Math.max(0, Math.min(1, p.t * 2));
    ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  drawHUD(snap, me, now);
}

function interpTank(s, alpha) {
  const a = prev.tanks[s], b = cur.tanks[s];
  if (!a || !b) return cur.tanks[s];
  let dx = b.x - a.x; if (dx > 800 || dx < -800) dx = 0; // respawn wrap guard
  let dy = b.y - a.y; if (dy > 800 || dy < -800) dy = 0;
  return { x: a.x + dx * alpha, y: a.y + dy * alpha, body: angLerp(a.body, b.body, alpha), turret: angLerp(a.turret, b.turret, alpha), hp: b.hp, alive: b.alive, respawn: b.respawn, team: b.team };
}
function interpBullets(alpha) {
  const out = [];
  const pb = prev.bullets, cb = cur.bullets;
  for (const b of cb) {
    // match nearest previous balloon to interpolate (they are short-lived)
    let best = null, bd = 1e9;
    for (const p of pb) { const d = Math.hypot(p[0] - b[0], p[1] - b[1]); if (d < bd) { bd = d; best = p; } }
    if (best && bd < 40) out.push([best[0] + (b[0] - best[0]) * alpha, best[1] + (b[1] - best[1]) * alpha, b[2], now3()]);
    else out.push([b[0], b[1], b[2], now3()]);
  }
  return out;
}
function now3() { return (Math.random() * 6); }
function angLerp(a, b, t) { let d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; return a + d * t; }
function roundRect(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

function drawDrone(t, now, isMe) {
  const bob = Math.sin(now / 240 + t.x) * 2.5;
  const x = t.x, y = t.y + bob;
  // drop shadow (hover height)
  ctx.fillStyle = "rgba(0,0,0,.25)"; ctx.beginPath(); ctx.ellipse(x, y + 16, 20, 8, 0, 0, 7); ctx.fill();
  // rotor arms + spinning rotors
  const spin = now / 40;
  ctx.strokeStyle = "rgba(30,50,60,.9)"; ctx.lineWidth = 4;
  for (const [dx, dy] of [[-14, -10], [14, -10], [-14, 10], [14, 10]]) {
    ctx.beginPath(); ctx.moveTo(x, y + bob); ctx.lineTo(x + dx, y + dy + bob); ctx.stroke();
    ctx.fillStyle = "rgba(180,220,240,.5)";
    ctx.beginPath(); ctx.ellipse(x + dx, y + dy + bob, 9, 3, spin, 0, 7); ctx.fill();
  }
  // balloon body: inflated water-balloon drone hull in team color
  const c = t.team === "red" ? "#e05a6a" : "#3aa7e0";
  ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(x, y + bob, 15, 13, 0, 0, 7); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.4)"; ctx.beginPath(); ctx.ellipse(x - 5, y - 4 + bob, 5, 3.4, -0.5, 0, 7); ctx.fill();
  // water cannon (turret)
  ctx.strokeStyle = "#274050"; ctx.lineWidth = 5; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(x, y + bob); ctx.lineTo(x + Math.cos(t.turret) * 20, y + bob + Math.sin(t.turret) * 20); ctx.stroke();
  ctx.fillStyle = "#16324a"; ctx.beginPath(); ctx.arc(x, y + bob, 6, 0, 7); ctx.fill();
  // hp pips
  for (let h = 0; h < 3; h++) {
    ctx.fillStyle = h < t.hp ? "#7CFC9A" : "rgba(0,0,0,.4)";
    ctx.fillRect(x - 12 + h * 9, y - 26 + bob, 7, 4);
  }
  // hit flash
  if (t.hitFlash > 0) { ctx.fillStyle = `rgba(255,255,255,${t.hitFlash * 2})`; ctx.beginPath(); ctx.ellipse(x, y + bob, 17, 15, 0, 0, 7); ctx.fill(); }
  // respawn countdown (for the player's own drone)
  if (!t.alive && isMe) {
    ctx.fillStyle = "#fff"; ctx.font = "bold 22px monospace"; ctx.textAlign = "center";
    ctx.fillText("Refilling: " + Math.ceil(t.respawn), x, y - 30); ctx.textAlign = "left";
  }
  if (isMe) { // small marker so you always know which drone is yours
    ctx.fillStyle = "#ffe066"; ctx.beginPath(); ctx.moveTo(x, y - 30 + bob); ctx.lineTo(x - 6, y - 38 + bob); ctx.lineTo(x + 6, y - 38 + bob); ctx.fill();
  }
}

function drawHUD(snap, me, now) {
  // (drawHUD runs in screen space)
  // portrait guard: landscape required on touch devices
  if (hasTouch && innerHeight > innerWidth) {
    ctx.fillStyle = "rgba(8,16,26,.92)"; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#ffe066"; ctx.font = "bold 30px monospace"; ctx.textAlign = "center";
    ctx.fillText("🔄", W / 2, H / 2 - 30);
    ctx.fillText("Turn your phone sideways", W / 2, H / 2 + 16);
    ctx.fillStyle = "rgba(255,255,255,.7)"; ctx.font = "14px monospace";
    ctx.fillText("this battle is played in landscape", W / 2, H / 2 + 44);
    ctx.textAlign = "left";
    return;
  }
  // team pops
  let red = 0, blue = 0;
  for (const t of snap.tanks) if (t.team === "red") red += t.kills; else blue += t.kills;
  ctx.font = "bold 26px monospace"; ctx.textAlign = "center";
  ctx.fillStyle = "#ff8a8a"; ctx.fillText("🔴 " + red, W / 2 - 90, 40);
  ctx.fillStyle = "#8ac6ff"; ctx.fillText(blue + " 🔵", W / 2 + 90, 40);
  ctx.fillStyle = "#fff"; ctx.fillText("—", W / 2, 40);
  ctx.font = "12px monospace"; ctx.fillStyle = "rgba(255,255,255,.65)";
  ctx.fillText("first to 10 pops wins", W / 2, 58);
  // kill feed
  ctx.font = "13px monospace"; ctx.textAlign = "right";
  feed.forEach((f, i) => { ctx.globalAlpha = Math.min(1, f.t); ctx.fillStyle = "#fff"; ctx.fillText(f.text, W - 16, 34 + i * 20); });
  ctx.globalAlpha = 1; ctx.textAlign = "left";
  // twin fixed sticks (always visible on touch devices)
  if (hasTouch) {
    for (const [jx, jy, j] of [[joyBase.lx, joyBase.ly, joyL], [joyBase.rx, joyBase.ry, joyR]]) {
      ctx.strokeStyle = "rgba(255,255,255,.30)"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(jx, jy, joyBase.r, 0, 7); ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,.06)"; ctx.beginPath(); ctx.arc(jx, jy, joyBase.r, 0, 7); ctx.fill();
      const kx = jx + (j.id !== null ? j.dx : 0), ky = jy + (j.id !== null ? j.dy : 0);
      ctx.fillStyle = j.id !== null ? "rgba(255,255,255,.55)" : "rgba(255,255,255,.25)";
      ctx.beginPath(); ctx.arc(kx, ky, 24, 0, 7); ctx.fill();
    }
    // stick labels (tiny)
    ctx.font = "10px monospace"; ctx.fillStyle = "rgba(255,255,255,.45)"; ctx.textAlign = "center";
    ctx.fillText("MOVE", joyBase.lx, joyBase.ly + joyBase.r + 14);
    ctx.fillText("SOAK", joyBase.rx, joyBase.ry + joyBase.r + 14);
    ctx.textAlign = "left";
  }
  // win screen
  if (snap.winner) {
    ctx.fillStyle = "rgba(10,20,30,.72)"; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = snap.winner === "red" ? "#ff8a8a" : "#8ac6ff"; ctx.font = "bold 44px monospace"; ctx.textAlign = "center";
    ctx.fillText((snap.winner === "red" ? "RED" : "BLUE") + " TEAM WINS!", W / 2, H / 2 - 20);
    ctx.fillStyle = "#fff"; ctx.font = "16px monospace";
    ctx.fillText("press R or tap to rematch", W / 2, H / 2 + 24);
    ctx.textAlign = "left";
    if (keys.KeyR) location.reload();
  }
  // touch hint
  ctx.font = "11px monospace"; ctx.fillStyle = "rgba(255,255,255,.4)"; ctx.textAlign = "center";
  ctx.fillText(hasTouch ? "left stick moves · right stick soaks" : "WASD drive · mouse aim · click/space throw", W / 2, H - 10);
  ctx.textAlign = "left";
}

// resize: landscape-first — phones get the full viewport, small heights zoom out
function fit() {
  cvs.width = Math.min(1280, innerWidth);
  cvs.height = Math.min(760, innerHeight);
  ZOOM = Math.max(0.72, Math.min(1.05, cvs.height / 620));
  joyBase.lx = 96; joyBase.ly = cvs.height - 104;
  joyBase.rx = cvs.width - 96; joyBase.ry = cvs.height - 104;
}
const joyBase = { lx: 96, ly: 0, rx: 0, ry: 0, r: 58 }; // positions set in fit()
addEventListener("resize", fit); fit();

requestAnimationFrame(frame);
