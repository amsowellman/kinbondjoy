// ============================================================================
// Tank Arena → Veenter Water Balloon Drones — client (client.js)
// Unified client: works in BOTH hosting situations.
//   - Served by the Cloudflare Worker (workers.dev or kinbondjoy.pw once the
//     route is live): MULTIPLAYER — inputs go to the room's Durable Object,
//     snapshots come back at 15 Hz, client interpolates.
//   - Served as plain static files (GitHub Pages): SOLO practice — the local
//     sim runs in the browser with the identical ruleset.
// Detection is automatic: try the room WebSocket; if it can't connect, fall
// back to solo. The lobby also has an explicit Solo button.
// ============================================================================
/* global Sim */
const cvs = document.getElementById("game");
const ctx = cvs.getContext("2d");
let W = cvs.width, H = cvs.height; // updated by fit() on resize
const CTICK = 1 / 15;

let SEED = 0, MY_SEAT = 0, IS_OWNER = false;
let sim = null;          // the ruleset: local sim in solo, LOS oracle in net
let MODE = "lobby";      // "lobby" | "net" | "solo"
let prev = null, cur = null, lastSnapAt = 0, acc = 0;
const cam = { x: 800, y: 600 };
let ZOOM = 1.0;
let ws = null, wsOpen = false;
const parts = [], feed = [];

const SEATS = [
  { team: "red", ai: 0 }, { team: "red", ai: 4 },
  { team: "blue", ai: 5 }, { team: "blue", ai: 7 },
]; // solo-mode seats; net mode uses the room's seat config

// ---- lobby DOM -------------------------------------------------------------
const lobby = document.getElementById("lobby");
const seatBox = document.getElementById("seats");
const codeBox = document.getElementById("codebox");
const codeVal = document.getElementById("codeval");
const joinInput = document.getElementById("joincode");
const statusLine = document.getElementById("statusline");

function setStatus(s) { statusLine.textContent = s; }
function hideLobby() { lobby.style.display = "none"; }
function showLobby() { lobby.style.display = "block"; }
function resetLobbyDOM() {
  seatBox.innerHTML = "";
  codeBox.style.display = "none";
  document.getElementById("btnStart").style.display = "none";
  document.getElementById("btnSolo").style.display = "inline-block";
  setStatus("");
}

// ---- pause / in-game menu ---------------------------------------------------
const pauseBtn = document.getElementById("btnPause");
const pauseMenu = document.getElementById("pausemenu");
const btnRestart = document.getElementById("btnRestart");
let paused = false;
function showPlayChrome() { pauseBtn.style.display = "block"; }
function closePauseMenu() { paused = false; pauseMenu.style.display = "none"; }
function exitToMainMenu() {
  closePauseMenu();
  pauseBtn.style.display = "none";
  if (ws) { try { ws.close(); } catch (e) {} ws = null; wsOpen = false; }
  MODE = "lobby"; sim = null; prev = null; cur = null;
  resetLobbyDOM(); showLobby();
}
pauseBtn.addEventListener("click", () => {
  if (MODE === "lobby") return;
  paused = !paused;
  pauseMenu.style.display = paused ? "flex" : "none";
  btnRestart.style.display = MODE === "solo" ? "block" : "none";
  document.getElementById("btnExit").textContent = MODE === "solo" ? "🚪 Main menu" : "🚪 Leave room";
});
document.getElementById("btnResume").addEventListener("click", closePauseMenu);
btnRestart.addEventListener("click", () => { if (MODE === "solo") startSolo(); closePauseMenu(); });
document.getElementById("btnExit").addEventListener("click", exitToMainMenu);

const PREFIX = location.pathname.indexOf("/games/tank-arena") === 0 ? "/games/tank-arena" : "";
const mpNotice = document.getElementById("mpnotice");
function showMpNotice() { mpNotice.classList.remove("hide"); setStatus(""); }
function hideMpNotice() { mpNotice.classList.add("hide"); }
document.getElementById("btnNoticeSolo").addEventListener("click", () => { hideMpNotice(); startSolo(); });

document.getElementById("btnSolo").addEventListener("click", () => { hideMpNotice(); startSolo(); });
document.getElementById("btnCreate").addEventListener("click", async () => {
  setStatus("creating room…");
  try {
    const r = await fetch(PREFIX + "/api/create", { method: "POST" });
    if (!r.ok) throw new Error("server said " + r.status);
    const d = await r.json();
    codeBox.style.display = "block";
    codeVal.textContent = d.code;
    document.getElementById("sharelink").textContent = location.origin + (PREFIX || "/") + "?room=" + d.code;
    connect(d.code);
  } catch (e) {
    // no game server here (e.g. static hosting) — never silently drop into solo
    showMpNotice();
  }
});
document.getElementById("btnJoin").addEventListener("click", () => {
  const code = (joinInput.value || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (code.length >= 3) connect(code, false); else setStatus("enter a room code first");
});
joinInput.addEventListener("keydown", e => { if (e.key === "Enter") document.getElementById("btnJoin").click(); });

// ---- connection (multiplayer) ----------------------------------------------
function connect(code) {
  const proto = location.protocol === "https:" ? "wss:" : "ws:";
  setStatus("connecting to room " + code + "…");
  let sock;
  try { ws = sock = new WebSocket(proto + "//" + location.host + PREFIX + "/ws?room=" + code); }
  catch (e) { showMpNotice(); return; }
  ws.onopen = () => { wsOpen = true; setStatus("connected to room " + code); };
  ws.onclose = () => {
    if (ws !== sock) return; // socket was closed intentionally (left to menu)
    wsOpen = false;
    if (MODE === "net") { exitToMainMenu(); setStatus("disconnected from the room"); }
    else { showMpNotice(); } // couldn't reach a game server from this host
  };
  ws.onerror = () => {};
  ws.onmessage = ev => {
    let m = null; try { m = JSON.parse(ev.data); } catch (e) { return; }
    if (m.t === "welcome") {
      MODE = "net"; MY_SEAT = m.seat; IS_OWNER = m.owner;
      SEED = m.seed || 77;
      sim = new Sim(SEED || 77, m.seats.map(s => ({ team: s.team, ai: 0 })));
      if (m.phase === "play") { hideLobby(); showPlayChrome(); }
      else {
        // room lobby: everyone stays here until the owner taps START
        document.getElementById("btnSolo").style.display = "none";
        showLobby();
        codeBox.style.display = "block";
        if (typeof m.roomCode === "string" && m.roomCode) codeVal.textContent = m.roomCode;
        renderLobby(m.seats, "lobby");
        setStatus(IS_OWNER ? "friends can join from any device with the code above" : "waiting for the host to start…");
      }
    } else if (m.t === "lobby") {
      if (m.phase === "lobby" && MODE !== "lobby") {
        showLobby(); resetLobbyDOM(); renderLobby(m.seats, "lobby");
        if (!IS_OWNER) setStatus("waiting for the host to start…");
      } else if (m.phase === "lobby") {
        renderLobby(m.seats, "lobby");
      }
    } else if (m.t === "started") {
      SEED = m.seed;
      sim = new Sim(m.seed, m.seats.map(s => ({ team: s.team, ai: 0 })));
      MODE = "net"; hideLobby(); closePauseMenu(); showPlayChrome();
      prev = null; cur = null;
    } else if (m.t === "snap") {
      prev = cur; cur = m.s; lastSnapAt = performance.now();
      handleEvents(m.s.events || []);
    }
  };
}

function send(obj) { if (wsOpen && ws) { try { ws.send(JSON.stringify(obj)); } catch (e) {} } }

// ---- solo mode (works anywhere, including plain static hosting) -------------
function startSolo() {
  MODE = "solo"; MY_SEAT = 0; IS_OWNER = true;
  SEED = Math.floor(Math.random() * 100000);
  sim = new Sim(SEED, SEATS);
  prev = sim.snapshot(); cur = prev; acc = 0;
  hideLobby(); showPlayChrome(); closePauseMenu();
  feed.length = 0; parts.length = 0;
}

// ---- lobby rendering --------------------------------------------------------
function renderLobby(seats, phase) {
  const ownerControls = IS_OWNER && phase === "lobby";
  seatBox.innerHTML = "";
  seats.forEach((s, i) => {
    const row = document.createElement("div");
    row.className = "seatrow";
    const team = i < 2 ? "🔴" : "🔵";
    let kindText = "open — waiting";
    if (s.kind === "human") kindText = "👤 human" + (i === MY_SEAT ? " (you)" : "");
    else if (s.kind === "ai") kindText = "🤖 AI — level " + s.ai;
    else if (s.kind === "empty") kindText = "💤 empty (an AI fills in)";
    row.innerHTML = `<span class="seatteam">${team}</span> seat ${i}: ${kindText}`;
    if (ownerControls && s.kind === "ai") {
      const lvl = document.createElement("input");
      lvl.type = "range"; lvl.min = 1; lvl.max = 10; lvl.value = s.ai;
      lvl.addEventListener("input", () => {
        const ns = seats.map(x => ({ ...x }));
        ns[i].ai = +lvl.value; send({ t: "config", seats: ns });
      });
      row.appendChild(lvl);
    }
    if (ownerControls && s.kind === "open") {
      const mk = document.createElement("button");
      mk.textContent = "add AI";
      mk.addEventListener("click", () => {
        const ns = seats.map(x => ({ ...x }));
        ns[i].kind = "ai"; ns[i].ai = 5; send({ t: "config", seats: ns });
      });
      row.appendChild(mk);
    }
    seatBox.appendChild(row);
  });
  document.getElementById("btnStart").style.display = ownerControls ? "block" : "none";
}
document.getElementById("btnStart").addEventListener("click", () => send({ t: "start" }));

// ---- input ------------------------------------------------------------------
const input = { throttle: 0, steer: 0, aim: 0, fire: false };
const keys = {};
addEventListener("keydown", e => {
  keys[e.code] = true;
  if (e.code === "Space") e.preventDefault();
  if ((e.code === "Escape" || e.code === "KeyP") && MODE !== "lobby") pauseBtn.click();
  if (e.code === "KeyR" && cur && cur.winner && (MODE === "solo" || IS_OWNER)) {
    if (MODE === "solo") startSolo(); else send({ t: "rematch" });
  }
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

// touch: twin fixed analog sticks — left flies (directional), right soaks
let hasTouch = false, coarse = false;
try {
  hasTouch = ("ontouchstart" in window) || navigator.maxTouchPoints > 0;
  coarse = matchMedia("(pointer: coarse)").matches;
} catch (e) {}
const TOUCHY = hasTouch || coarse;
const joyL = { id: null, dx: 0, dy: 0 };
const joyR = { id: null, dx: 0, dy: 0 };
const joyBase = { lx: 96, ly: 0, rx: 0, ry: 0, r: 58 };

cvs.addEventListener("touchstart", e => {
  // winner overlay: tap anywhere for a rematch (touch has no R key)
  if (cur && cur.winner && MODE !== "lobby") {
    if (MODE === "solo") startSolo();
    else if (IS_OWNER) send({ t: "rematch" });
    e.preventDefault(); return;
  }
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

function portraitNow() { return TOUCHY && innerHeight > innerWidth; }

// per-tick input assembly + delivery (solo → local sim; net → WebSocket)
function tickInput() {
  if (MODE === "lobby" || sim === null) return;
  const me = sim.tanks[MY_SEAT];
  if (!me || !me.alive) return;
  let throttle = 0, steer = 0, aim = input.aim, fire = false;
  let omniX = null, omniY = null;
  if (keys.KeyW || keys.ArrowUp) throttle += 1;
  if (keys.KeyS || keys.ArrowDown) throttle -= 1;
  if (keys.KeyA || keys.ArrowLeft) steer -= 1;
  if (keys.KeyD || keys.ArrowRight) steer += 1;
  if (joyL.id !== null) {
    omniX = Math.max(-1, Math.min(1, joyL.dx / joyBase.r));
    omniY = Math.max(-1, Math.min(1, joyL.dy / joyBase.r));
    if (Math.hypot(omniX, omniY) < 0.12) { omniX = 0; omniY = 0; }
  }
  if (joyR.id !== null && Math.hypot(joyR.dx, joyR.dy) > joyBase.r * 0.25) {
    aim = Math.atan2(joyR.dy, joyR.dx);
    fire = true;
  } else {
    const wx = (mouse.x - W / 2) / ZOOM + cam.x, wy = (mouse.y - H / 2) / ZOOM + cam.y;
    aim = Math.atan2(wy - me.y, wx - me.x);
    fire = mouse.down || !!keys.Space;
  }
  const packet = { throttle, steer, aim, fire };
  if (omniX !== null) { packet.omniX = omniX; packet.omniY = omniY; }
  if (MODE === "solo") sim.setInput(MY_SEAT, packet);
  else send({ t: "in", ...packet });
}

// ---- particles + kill feed (client FX) -------------------------------------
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
function handleEvents(ev) {
  for (const e of ev) {
    if (e.kind === "splash") spawnSplash(e.x, e.y, "#4fc3f7", 14, 140);
    else if (e.kind === "leafhit") spawnSplash(e.x, e.y, "#2e7d32", 6, 80);
    else if (e.kind === "muzzle") spawnSplash(e.x, e.y, "#b3e5fc", 5, 70);
    else if (e.kind === "kill") {
      spawnBurst(e.x, e.y);
      feed.unshift({ t: 3, text: `${SEATS_SIDE(e.by)} drone popped ${SEATS_SIDE(e.seat)}${e.by === MY_SEAT ? " (you!)" : ""}` });
      if (feed.length > 4) feed.length = 4;
    } else if (e.kind === "respawn") spawnSplash(sim.tanks[e.seat].x, sim.tanks[e.seat].y, "#b3e5fc", 10, 100);
  }
}
function SEATS_SIDE(seat) { return seat <= 1 ? "🔴" : "🔵"; }

// ---- main loop ---------------------------------------------------------------
let lastFrame = performance.now();
let lastSimTime = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - lastFrame) / 1000); lastFrame = now;
  stepParts(dt);
  for (const f of feed) f.t -= dt;
  let w = 0; for (const f of feed) if (f.t > 0) feed[w++] = f; feed.length = w;

  if (MODE === "solo" && sim) {
    // local sim: fixed 15 Hz steps, interpolation between snapshots
    if (!paused) {
      acc += dt; let steps = 0;
      tickInput();
      while (acc >= CTICK && steps < 6) {
        prev = cur;
        sim.step(CTICK);
        cur = sim.snapshot();
        handleEvents(cur.events);
        acc -= CTICK; steps++;
      }
      if (steps === 6) { prev = cur; acc = 0; }
    }
    lastSnapAt = now;
    render(Math.min(1, acc / CTICK), now);
  } else if (MODE === "net" && cur) {
    if (!paused) tickInput();
    render(Math.min(1, (now - lastSnapAt) / 66), now);
  } else {
    renderLobbyBackdrop(now); // lobby/portrait visuals behind the overlay
  }
  requestAnimationFrame(frame);
}

function renderLobbyBackdrop(now) {
  ctx.fillStyle = "#173021"; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = "rgba(255,255,255,.045)"; ctx.lineWidth = 1;
  const gs = 40;
  ctx.beginPath();
  for (let x = 0; x < W; x += gs) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
  for (let y = 0; y < H; y += gs) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
  ctx.stroke();
  if (portraitNow()) drawRotateOverlay();
}

// ---- rendering ----------------------------------------------------------------
function portraitNow() { return TOUCHY && innerHeight > innerWidth; }
function drawRotateOverlay() {
  ctx.fillStyle = "rgba(8,16,26,.94)"; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#ffe066"; ctx.font = "bold 30px monospace"; ctx.textAlign = "center";
  ctx.fillText("🔄", W / 2, H / 2 - 26);
  ctx.fillText("Turn your phone sideways", W / 2, H / 2 + 14);
  ctx.fillStyle = "rgba(255,255,255,.7)"; ctx.font = "14px monospace";
  ctx.fillText("this battle is played in landscape", W / 2, H / 2 + 42);
  ctx.textAlign = "left";
}

function render(alpha, now) {
  if (portraitNow()) { drawRotateOverlay(); return; }
  const me = interpTank(MY_SEAT, alpha);
  if (!me) { renderLobbyBackdrop(now); return; }
  // zoom-to-fit: the WHOLE arena is always on screen; no follow-cam
  ZOOM = Math.min(W / 1600, H / 1200);
  cam.x = (1600 - W / ZOOM) / 2;
  cam.y = (1200 - H / ZOOM) / 2;

  ctx.fillStyle = "#0b1a12"; ctx.fillRect(0, 0, W, H); // outside-arena letterbox
  ctx.save();
  ctx.scale(ZOOM, ZOOM); ctx.translate(-cam.x, -cam.y);

  // arena floor + grid (world space)
  ctx.fillStyle = "#173021"; ctx.fillRect(0, 0, 1600, 1200);
  ctx.strokeStyle = "rgba(255,255,255,.045)"; ctx.lineWidth = 1 / ZOOM;
  ctx.beginPath();
  for (let x = 0; x <= 1600; x += 40) { ctx.moveTo(x, 0); ctx.lineTo(x, 1200); }
  for (let y = 0; y <= 1200; y += 40) { ctx.moveTo(0, y); ctx.lineTo(1600, y); }
  ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,.12)"; ctx.lineWidth = 3 / ZOOM;
  ctx.strokeRect(0, 0, 1600, 1200);

  for (const b of sim.bushes) {
    ctx.fillStyle = "#245c2e"; roundRect(b.x, b.y, b.w, b.h, 14); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.06)"; roundRect(b.x + 4, b.y + 4, b.w - 8, b.h / 2.4, 10); ctx.fill();
    ctx.fillStyle = "rgba(0,0,0,.18)"; roundRect(b.x + 6, b.y + b.h - 10, b.w - 12, 6, 3); ctx.fill();
  }

  if (cur) for (const b of cur.bullets) {
    ctx.save(); ctx.translate(b[0], b[1]);
    ctx.fillStyle = "#3aa7e0"; ctx.beginPath(); ctx.ellipse(0, 0, 6, 7.5, 0, 0, 7); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.75)"; ctx.beginPath(); ctx.ellipse(-2, -2.5, 1.6, 2.4, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = "#2a6f9e"; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(0, -7.5); ctx.quadraticCurveTo(3, -10, 1.5, -11.5); ctx.stroke();
    ctx.restore();
  }

  for (let s = 0; s < 4; s++) {
    const t = interpTank(s, alpha);
    if (!t.alive) continue;
    // always fully visible — no line-of-sight ghosting
    drawDrone(t, now, s === MY_SEAT);
  }

  for (const p of parts) {
    ctx.globalAlpha = Math.max(0, Math.min(1, p.t * 2));
    ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  drawHUD(cur, me, now);
}

function interpTank(s, alpha) {
  if (!cur || !cur.tanks[s]) return null;
  const a = prev && prev.tanks[s] ? prev.tanks[s] : cur.tanks[s];
  const b = cur.tanks[s];
  if (!a.alive && !b.alive) return { x: b.x, y: b.y, body: b.body, turret: b.turret, hp: b.hp, alive: false, respawn: b.respawn, team: b.team, hitFlash: 0 };
  let dx = b.x - a.x; if (dx > 800 || dx < -800) dx = 0;
  let dy = b.y - a.y; if (dy > 800 || dy < -800) dy = 0;
  return { x: a.x + dx * alpha, y: a.y + dy * alpha, body: angLerp(a.body, b.body, alpha), turret: angLerp(a.turret, b.turret, alpha), hp: b.hp, alive: b.alive, respawn: b.respawn, team: b.team, hitFlash: 0 };
}
function angLerp(a, b, t) { let d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; return a + d * t; }
function roundRect(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

function drawDrone(t, now, isMe) {
  const bob = Math.sin(now / 240 + t.x) * 2.5;
  const x = t.x, y = t.y + bob;
  ctx.fillStyle = "rgba(0,0,0,.25)"; ctx.beginPath(); ctx.ellipse(x, y + 16, 20, 8, 0, 0, 7); ctx.fill();
  const spin = now / 40;
  ctx.strokeStyle = "rgba(30,50,60,.9)"; ctx.lineWidth = 4;
  for (const [dx, dy] of [[-14, -10], [14, -10], [-14, 10], [14, 10]]) {
    ctx.beginPath(); ctx.moveTo(x, y + bob); ctx.lineTo(x + dx, y + dy + bob); ctx.stroke();
    ctx.fillStyle = "rgba(180,220,240,.5)";
    ctx.beginPath(); ctx.ellipse(x + dx, y + dy + bob, 9, 3, spin, 0, 7); ctx.fill();
  }
  const c = t.team === "red" ? "#e05a6a" : "#3aa7e0";
  ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(x, y + bob, 15, 13, 0, 0, 7); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.4)"; ctx.beginPath(); ctx.ellipse(x - 5, y - 4 + bob, 5, 3.4, -0.5, 0, 7); ctx.fill();
  ctx.strokeStyle = "#274050"; ctx.lineWidth = 5; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(x, y + bob); ctx.lineTo(x + Math.cos(t.turret) * 20, y + bob + Math.sin(t.turret) * 20); ctx.stroke();
  ctx.fillStyle = "#16324a"; ctx.beginPath(); ctx.arc(x, y + bob, 6, 0, 7); ctx.fill();
  for (let h = 0; h < 3; h++) {
    ctx.fillStyle = h < t.hp ? "#7CFC9A" : "rgba(0,0,0,.4)";
    ctx.fillRect(x - 12 + h * 9, y - 26 + bob, 7, 4);
  }
  if (isMe) {
    ctx.fillStyle = "#ffe066"; ctx.beginPath(); ctx.moveTo(x, y - 30 + bob); ctx.lineTo(x - 6, y - 38 + bob); ctx.lineTo(x + 6, y - 38 + bob); ctx.fill();
  }
}

function drawHUD(snap, me, now) {
  let red = 0, blue = 0;
  for (const t of snap.tanks) if (t.team === "red") red += t.kills; else blue += t.kills;
  ctx.font = "bold 26px monospace"; ctx.textAlign = "center";
  ctx.fillStyle = "#ff8a8a"; ctx.fillText("🔴 " + red, W / 2 - 90, 40);
  ctx.fillStyle = "#8ac6ff"; ctx.fillText(blue + " 🔵", W / 2 + 90, 40);
  ctx.fillStyle = "#fff"; ctx.fillText("—", W / 2, 40);
  ctx.font = "12px monospace"; ctx.fillStyle = "rgba(255,255,255,.65)";
  ctx.fillText("first to 10 pops wins", W / 2, 58);
  ctx.font = "13px monospace"; ctx.textAlign = "right";
  feed.forEach((f, i) => { ctx.globalAlpha = Math.min(1, f.t); ctx.fillStyle = "#fff"; ctx.fillText(f.text, W - 16, 34 + i * 20); });
  ctx.globalAlpha = 1; ctx.textAlign = "left";
  if (snap.winner) {
    ctx.fillStyle = "rgba(10,20,30,.72)"; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = snap.winner === "red" ? "#ff8a8a" : "#8ac6ff"; ctx.font = "bold 44px monospace"; ctx.textAlign = "center";
    ctx.fillText((snap.winner === "red" ? "RED" : "BLUE") + " TEAM WINS!", W / 2, H / 2 - 20);
    ctx.fillStyle = "#fff"; ctx.font = "16px monospace";
    if (MODE === "solo") ctx.fillText(TOUCHY ? "tap anywhere to rematch" : "tap R for a rematch", W / 2, H / 2 + 24);
    else ctx.fillText(IS_OWNER ? (TOUCHY ? "tap anywhere to rematch" : "tap rematch (R)") : "waiting for the room owner to rematch", W / 2, H / 2 + 24);
    ctx.textAlign = "left";
  }
  // twin fixed sticks (always drawn on touch devices)
  if (TOUCHY) {
    for (const [jx, jy, j, label] of [[joyBase.lx, joyBase.ly, joyL, "MOVE"], [joyBase.rx, joyBase.ry, joyR, "SOAK"]]) {
      ctx.strokeStyle = "rgba(255,255,255,.30)"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(jx, jy, joyBase.r, 0, 7); ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,.06)"; ctx.beginPath(); ctx.arc(jx, jy, joyBase.r, 0, 7); ctx.fill();
      const kx = jx + (j.id !== null ? j.dx : 0), ky = jy + (j.id !== null ? j.dy : 0);
      ctx.fillStyle = j.id !== null ? "rgba(255,255,255,.55)" : "rgba(255,255,255,.25)";
      ctx.beginPath(); ctx.arc(kx, ky, 24, 0, 7); ctx.fill();
      ctx.font = "10px monospace"; ctx.fillStyle = "rgba(255,255,255,.45)"; ctx.textAlign = "center";
      ctx.fillText(label, jx, jy + joyBase.r + 14);
    }
  }
  ctx.font = "11px monospace"; ctx.fillStyle = "rgba(255,255,255,.4)"; ctx.textAlign = "center";
  ctx.fillText(TOUCHY ? "left stick moves · right stick soaks" : "WASD drive · mouse aim · click/space throw", W / 2, H - 10);
  ctx.textAlign = "left";
}

// resize: canvas fills the viewport; low zoom floor so the arena is visible
function fit() {
  W = cvs.width = Math.min(1500, innerWidth);
  H = cvs.height = Math.min(850, innerHeight);
  cvs.style.width = innerWidth + "px";
  cvs.style.height = innerHeight + "px";
  ZOOM = 1; // real zoom is computed per-frame in render() (zoom-to-fit)
  joyBase.lx = 96; joyBase.ly = cvs.height - 104;
  joyBase.rx = cvs.width - 96; joyBase.ry = cvs.height - 104;
}
addEventListener("resize", fit); fit();

requestAnimationFrame(frame); // start the loop (was dropped in the unified rewrite)

// particles step (client FX only)
function stepParts(dt) {
  for (const p of parts) { p.t -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += (p.g || 160) * dt; }
  let w = 0; for (const p of parts) if (p.t > 0) parts[w++] = p; parts.length = w;
}
