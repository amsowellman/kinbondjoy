// ============================================================================
// Tank Arena → renamed in-flight: WATER BALLOON DRONES (sim.js)
//
// Same ruleset, new skin: the four units are hovering WATER BALLOON DRONES
// that soak each other with water balloons. "Bushes" are the park's hedge
// blocks — they block movement, balloons, AND line of sight, so drones can
// hide. Written environment-free so the same file runs in the browser today
// and inside a Cloudflare Durable Object in phase 3.
//
// A kid should be able to read this top to bottom. Sections:
//   1. constants          4. line of sight (hedges block sight)
//   2. seeded hedge map   5. the AI (one brain, difficulty 1-10)
//   3. the Sim class      6. helpers (geometry)
// ============================================================================

// ---- 1. constants ----------------------------------------------------------
var ARENA_W = 1600, ARENA_H = 1200;   // world units
var TICK = 1 / 15;                    // authoritative tick: 15 Hz (DO spec)
var TANK_R = 16;                      // drone body radius (kept the var name)
var TANK_SPEED = 130;                 // forward speed, world units / s
var TANK_REVERSE = 0.6 * TANK_SPEED;  // backing up is slower
var TANK_TURN = 2.6;                  // body rotation, radians / s
var TURRET_TURN = 6.0;                // cannon slew rate (rad/s)
var BALLOON_SPEED = 330;              // water balloons fly slower than bullets
var BALLOON_LIFE = 1.5;
var COOLDOWN = 0.6;                   // seconds between throws (refill)
var TANK_HP = 3;                      // direct hits to pop a drone
var RESPAWN_T = 3;                    // respawn countdown seconds
var WIN_KILLS = 10;                   // team pops that end the match
var TEAMS = ["red", "blue"];

// ---- 6. helpers (declared early; pure geometry, no state) ------------------
function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function angNorm(a) { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; }
function dist(ax, ay, bx, by) { return Math.hypot(bx - ax, by - ay); }
function lerp(a, b, t) { return a + (b - a) * t; }

// Mulberry32 — tiny seeded RNG so a room seed always builds the same map.
function makeRNG(seed) {
  var s = seed >>> 0;
  return function () {
    s = (s + 0x6D2B79F5) >>> 0;
    var t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Does the segment (x1,y1)-(x2,y2) cross axis-aligned rect r? (slab method)
function segHitsRect(x1, y1, x2, y2, r) {
  var dx = x2 - x1, dy = y2 - y1, t0 = 0, t1 = 1;
  var p = [-dx, dx, -dy, dy];
  var q = [x1 - r.x, r.x + r.w - x1, y1 - r.y, r.y + r.h - y1];
  for (var i = 0; i < 4; i++) {
    if (p[i] === 0) { if (q[i] < 0) return false; continue; }
    var t = q[i] / p[i];
    if (p[i] < 0) { if (t > t1) return false; if (t > t0) t0 = t; }
    else { if (t < t0) return false; if (t < t1) t1 = t; }
  }
  return true;
}

// ---- 2. seeded, mirrored bush map ------------------------------------------
// Bushes are rectangles. The right half mirrors the left so both teams get a
// fair map. Spawns stay clear: no bush within 140 units of a spawn point.
var SPAWNS = [
  { x: 120, y: 200, body: Math.PI / 2 },    // red seat 0  (left edge)
  { x: 120, y: ARENA_H - 200, body: Math.PI / 2 }, // red seat 1
  { x: ARENA_W - 120, y: 200, body: -Math.PI / 2 }, // blue seat 0 (right edge)
  { x: ARENA_W - 120, y: ARENA_H - 200, body: -Math.PI / 2 }, // blue seat 1
];

function genBushes(seed) {
  var rng = makeRNG(seed);
  var bushes = [];
  var tries = 0;
  while (bushes.length < 26 && tries < 400) {
    tries++;
    var w = 60 + rng() * 150, h = 60 + rng() * 150;
    var x = 90 + rng() * (ARENA_W / 2 - 90 - w);   // left half only
    var y = 40 + rng() * (ARENA_H - 80 - h);
    var r = { x: x, y: y, w: w, h: h };
    // keep spawn lanes clear
    var bad = false;
    for (var s = 0; s < 4; s++) {
      var sp = SPAWNS[s];
      if (sp.x - 140 < r.x + r.w && sp.x + 140 > r.x && sp.y - 140 < r.y + r.h && sp.y + 140 > r.y) bad = true;
    }
    // keep a center lane-ish gap and avoid big overlaps
    if (r.x + r.w > ARENA_W / 2 - 40 && r.x < ARENA_W / 2 + 40) continue;
    for (var b = 0; b < bushes.length; b++) {
      var o = bushes[b];
      if (r.x < o.x + o.w + 30 && r.x + r.w + 30 > o.x && r.y < o.y + o.h + 30 && r.y + r.h + 30 > o.y) bad = true;
    }
    if (bad) continue;
    bushes.push(r);
    bushes.push({ x: ARENA_W - r.x - r.w, y: r.y, w: r.w, h: r.h }); // mirror
  }
  return bushes;
}

// ---- 5. the AI --------------------------------------------------------------
// ONE brain, difficulty 1-10 interpolated. aiThink produces the same INPUT
// shape a human sends, so in phase 3 it runs verbatim inside the Durable
// Object. Higher levels: react faster, aim truer, lead better, use cover,
// retreat when hurt, and (8+) coordinate on a teammate's target.
function aiParams(level) {
  var l = clamp(level, 1, 10), t = (l - 1) / 9; // 0..1 across the range
  return {
    level: l,
    reaction: lerp(0.40, 0.06, t),   // seconds of aim lag
    aimErr: lerp(15, 1, t),          // degrees of aim noise
    lead: t,                         // 0 = no lead, 1 = perfect lead
    wander: l < 4,                   // low levels just cruise around
    useCover: l >= 4,                // hide to reload / dodge
    retreat: l >= 6,                 // back off when badly hurt
    coordinate: l >= 8,              // share targets with the team
    pathfind: l >= 6,                // route around bushes (A*)
    strafe: l >= 5,                  // circle-strafe while shooting
  };
}

// A tiny A* over a 40-unit grid, used by level 6+ bots to route around bushes.
function buildGrid(bushes) {
  var CS = 40, gw = Math.ceil(ARENA_W / CS), gh = Math.ceil(ARENA_H / CS);
  var blocked = new Uint8Array(gw * gh);
  for (var b = 0; b < bushes.length; b++) {
    var r = bushes[b];
    var x0 = Math.max(0, Math.floor(r.x / CS)), x1 = Math.min(gw - 1, Math.floor((r.x + r.w) / CS));
    var y0 = Math.max(0, Math.floor(r.y / CS)), y1 = Math.min(gh - 1, Math.floor((r.y + r.h) / CS));
    for (var gy = y0; gy <= y1; gy++) for (var gx = x0; gx <= x1; gx++) blocked[gy * gw + gx] = 1;
  }
  return { CS: CS, gw: gw, gh: gh, blocked: blocked };
}

function astarPath(grid, sx, sy, tx, ty) {
  var CS = grid.CS, gw = grid.gw, gh = grid.gh, blocked = grid.blocked;
  function cellOf(x, y) {
    return { gx: clamp(Math.floor(x / CS), 0, gw - 1), gy: clamp(Math.floor(y / CS), 0, gh - 1) };
  }
  var s = cellOf(sx, sy), t = cellOf(tx, ty);
  var start = s.gy * gw + s.gx, goal = t.gy * gw + t.gx;
  if (blocked[goal]) return null;
  var open = [{ i: start, f: 0, g: 0, parent: -1 }];
  var best = {}; best[start] = 0;
  var came = {}; came[start] = -1;
  var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  var guard = 0;
  while (open.length && guard++ < 3000) {
    var bi = 0;
    for (var i = 1; i < open.length; i++) if (open[i].f < open[bi].f) bi = i;
    var cur = open.splice(bi, 1)[0];
    if (cur.i === goal) {
      var path = [], c = cur.i;
      while (c !== -1) { path.push(c); c = came[c]; }
      path.reverse();
      return path.map(function (ci) { return { x: (ci % gw) * CS + CS / 2, y: Math.floor(ci / gw) * CS + CS / 2 }; });
    }
    var cx = cur.i % gw, cy = Math.floor(cur.i / gw);
    for (var d = 0; d < 8; d++) {
      var nx = cx + dirs[d][0], ny = cy + dirs[d][1];
      if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
      var ni = ny * gw + nx;
      if (blocked[ni]) continue;
      var ng = cur.g + (d < 4 ? 1 : 1.4142);
      if (best[ni] !== undefined && best[ni] <= ng) continue;
      best[ni] = ng; came[ni] = cur.i;
      var h = Math.abs(nx - t.gx) + Math.abs(ny - t.gy);
      open.push({ i: ni, f: ng + h, g: ng });
    }
  }
  return null;
}

// ---- 3. the Sim -------------------------------------------------------------
function Sim(seed, seatSpec) {
  // seatSpec: [{ team: "red"|"blue", ai: level 1-10 or 0 for human }, x4]
  this.seed = seed;
  this.rng = makeRNG((seed >>> 0) ^ 0x9E3779B9); // second stream for AI decisions
  this.bushes = genBushes(seed);
  this.grid = buildGrid(this.bushes);
  this.time = 0;
  this.winner = null;
  this.events = [];               // per-tick events the client turns into FX
  this.tanks = [];
  this.bullets = [];
  this.ai = [];                   // per-seat AI state (null for humans)
  for (var i = 0; i < 4; i++) {
    var spec = seatSpec[i], sp = SPAWNS[i];
    this.tanks.push({
      seat: i, team: spec.team, x: sp.x, y: sp.y, body: sp.body, turret: sp.body,
      hp: TANK_HP, alive: true, respawn: 0, cd: 0,
      kills: 0, deaths: 0,
      input: { throttle: 0, steer: 0, aim: sp.body, fire: false },
      hitFlash: 0,
    });
    this.ai.push(spec.ai > 0 ? { level: spec.ai, p: aiParams(spec.ai), target: -1, seenT: -9,
                                 seenX: 0, seenY: 0, errAim: 0, wp: null, repathT: 0, fireT: 0 } : null);
  }
}

Sim.prototype.setInput = function (seat, input) {
  var t = this.tanks[seat]; if (!t) return;
  t.input.throttle = clamp(input.throttle || 0, -1, 1);
  t.input.steer = clamp(input.steer || 0, -1, 1);
  if (typeof input.aim === "number") t.input.aim = input.aim;
  t.input.fire = !!input.fire;
  // omni mode (touch): the stick IS the movement direction — the drone flies
  // that way and turns its hull to match. No tank-style rotation to learn.
  if (typeof input.omniX === "number" && typeof input.omniY === "number") {
    t.input.omniX = clamp(input.omniX, -1, 1);
    t.input.omniY = clamp(input.omniY, -1, 1);
    t.input.omni = true;
  }
};

// line of sight: is the segment from (x1,y1) to (x2,y2) clear of bushes?
Sim.prototype.los = function (x1, y1, x2, y2) {
  for (var i = 0; i < this.bushes.length; i++)
    if (segHitsRect(x1, y1, x2, y2, this.bushes[i])) return false;
  return true;
};

// resolve a circle pushed out of every bush rect it overlaps
Sim.prototype.pushOutOfBushes = function (t) {
  for (var i = 0; i < this.bushes.length; i++) {
    var r = this.bushes[i];
    var cx = clamp(t.x, r.x, r.x + r.w), cy = clamp(t.y, r.y, r.y + r.h);
    var dx = t.x - cx, dy = t.y - cy, d = Math.hypot(dx, dy);
    if (d < TANK_R) {
      if (d < 0.001) { t.x = cx + TANK_R; continue; } // deep inside: nudge right
      var push = (TANK_R - d) / d;
      t.x += dx * push; t.y += dy * push;
    }
  }
  t.x = clamp(t.x, TANK_R, ARENA_W - TANK_R);
  t.y = clamp(t.y, TANK_R, ARENA_H - TANK_R);
};

Sim.prototype.step = function (dt) {
  dt = dt || TICK;
  this.time += dt;
  this.events.length = 0;

  // -- AI decides (before humans/bots move, using the current world) -------
  for (var s = 0; s < 4; s++) if (this.ai[s]) this.aiThink(s, dt);

  // -- tanks: drive, aim, fire, respawn ------------------------------------
  for (var i = 0; i < 4; i++) {
    var t = this.tanks[i], inp = t.input;
    if (!t.alive) {
      t.respawn -= dt;
      if (t.respawn <= 0 && !this.winner) {
        t.alive = true; t.hp = TANK_HP; t.cd = 0.5;
        var sp = SPAWNS[i]; t.x = sp.x; t.y = sp.y; t.body = sp.body; t.turret = sp.body;
        this.events.push({ kind: "respawn", seat: i });
      }
      continue;
    }
    t.cd -= dt; t.hitFlash = Math.max(0, t.hitFlash - dt); t.hurtT = Math.max(0, (t.hurtT || 0) - dt);
    if (inp.omni) {
      // directional (touch) flight: stick vector = velocity, hull faces it
      var mag = Math.hypot(inp.omniX, inp.omniY);
      if (mag > 0.12) {
        var mm = Math.min(1, mag);
        t.x += (inp.omniX / mag) * TANK_SPEED * mm * dt;
        t.y += (inp.omniY / mag) * TANK_SPEED * mm * dt;
        t.body = angNorm(Math.atan2(inp.omniY, inp.omniX));
      }
      this.pushOutOfBushes(t);
    } else {
      t.body = angNorm(t.body + inp.steer * TANK_TURN * dt);
      var spd = inp.throttle >= 0 ? TANK_SPEED : TANK_REVERSE;
      t.x += Math.cos(t.body) * inp.throttle * spd * dt;
      t.y += Math.sin(t.body) * inp.throttle * spd * dt;
      this.pushOutOfBushes(t);
    }
    // gentle tank-vs-tank separation so bodies never overlap
    for (var j = 0; j < 4; j++) {
      if (j === i || !this.tanks[j].alive) continue;
      var o = this.tanks[j], dx = t.x - o.x, dy = t.y - o.y, d = Math.hypot(dx, dy) || 0.001;
      if (d < TANK_R * 2) { var push = (TANK_R * 2 - d) / d / 2; t.x += dx * push; t.y += dy * push; o.x -= dx * push; o.y -= dy * push; }
    }
    // turret slew toward the commanded aim angle
    var ta = angNorm(inp.aim - t.turret);
    t.turret = angNorm(t.turret + clamp(ta, -TURRET_TURN * dt, TURRET_TURN * dt));
    // fire
  if (inp.fire && t.cd <= 0 && !this.winner) {
      t.cd = COOLDOWN;
      var mx = t.x + Math.cos(t.turret) * (TANK_R + 6), my = t.y + Math.sin(t.turret) * (TANK_R + 6);
      this.bullets.push({ x: mx, y: my, vx: Math.cos(t.turret) * BALLOON_SPEED, vy: Math.sin(t.turret) * BALLOON_SPEED, t: BALLOON_LIFE, owner: i, team: t.team, wob: this.rng() * 6 });
      this.events.push({ kind: "muzzle", seat: i, x: mx, y: my, a: t.turret });
    }
  }

  // -- bullets --------------------------------------------------------------
  for (var b = 0; b < this.bullets.length; b++) {
    var bl = this.bullets[b];
    bl.t -= dt; bl.x += bl.vx * dt; bl.y += bl.vy * dt;
    if (bl.t <= 0 || bl.x < 0 || bl.y < 0 || bl.x > ARENA_W || bl.y > ARENA_H) { bl.dead = true; continue; }
    var hitHedge = false;
    for (var k = 0; k < this.bushes.length; k++)
      if (bl.x > this.bushes[k].x && bl.x < this.bushes[k].x + this.bushes[k].w &&
          bl.y > this.bushes[k].y && bl.y < this.bushes[k].y + this.bushes[k].h) { hitHedge = true; break; }
    if (hitHedge) { bl.dead = true; this.events.push({ kind: "leafhit", x: bl.x, y: bl.y }); continue; }
    for (var tn = 0; tn < 4; tn++) {
      var tt = this.tanks[tn];
      if (!tt.alive || tn === bl.owner) continue;
      if (dist(bl.x, bl.y, tt.x, tt.y) < TANK_R + 3) {
        bl.dead = true; tt.hp--; tt.hitFlash = 0.25; tt.hurtT = 1.2;
        this.events.push({ kind: "splash", seat: tn, x: bl.x, y: bl.y });
        if (tt.hp <= 0) {
          tt.alive = false; tt.respawn = RESPAWN_T; tt.deaths++;
          this.tanks[bl.owner].kills++;
          this.events.push({ kind: "kill", seat: tn, by: bl.owner, x: tt.x, y: tt.y });
          var wt = this.tanks[bl.owner].team, kcnt = 0;
          for (var z = 0; z < 4; z++) if (this.tanks[z].team === wt) kcnt += this.tanks[z].kills;
          if (kcnt >= WIN_KILLS) this.winner = wt;
        }
        break;
      }
    }
  }
  var w2 = 0;
  for (var c = 0; c < this.bullets.length; c++) if (!this.bullets[c].dead) this.bullets[w2++] = this.bullets[c];
  this.bullets.length = w2;
};

// compact snapshot for rendering (and later for the DO -> client broadcast)
Sim.prototype.snapshot = function () {
  return {
    t: this.time, winner: this.winner,
    tanks: this.tanks.map(function (t) {
      return { x: Math.round(t.x), y: Math.round(t.y), body: +t.body.toFixed(3), turret: +t.turret.toFixed(3),
               hp: t.hp, alive: t.alive, respawn: +t.respawn.toFixed(2), team: t.team, kills: t.kills, deaths: t.deaths };
    }),
    bullets: this.bullets.map(function (b) { return [Math.round(b.x), Math.round(b.y), +Math.atan2(b.vy, b.vx).toFixed(2)]; }),
    events: this.events.slice(),
  };
};

// ---- 5b. the AI brain -------------------------------------------------------
// Produces an input for one bot seat. Reads the sim, writes nothing.
Sim.prototype.aiThink = function (seat, dt) {
  var me = this.tanks[seat], st = this.ai[seat], p = st.p;
  if (!me.alive) { this.setInput(seat, { throttle: 0, steer: 0, fire: false }); return; }
  var inp = { throttle: 0, steer: 0, aim: me.turret, fire: false };

  // -- perception (respect reaction time: memory of the last clear sighting)
  var best = -1, bd = 1e9;
  for (var e = 0; e < 4; e++) {
    if (e === seat || !this.tanks[e].alive || this.tanks[e].team === me.team) continue;
    var en = this.tanks[e];
    if (!this.los(me.x, me.y, en.x, en.y)) continue;
    var d = dist(me.x, me.y, en.x, en.y);
    if (d < bd) { bd = d; best = e; }
  }
  if (best >= 0) {
    if (st.target !== best) { st.target = best; st.seenT = this.time; st.errAim = (this.rng() * 2 - 1) * p.aimErr * Math.PI / 180; }
    else if (this.time - st.seenT >= p.reaction) { st.seenT = this.time; st.errAim = (this.rng() * 2 - 1) * p.aimErr * Math.PI / 180; }
    st.seenX = this.tanks[best].x; st.seenY = this.tanks[best].y;
  }
  var haveTarget = st.target >= 0 && this.tanks[st.target].alive && (this.time - st.seenT < 2.5);

  // HUNTING: when the line of sight has been lost for a while, drift toward
  // the enemy's side of the map so bots stay dangerous. The bot still cannot
  // SHOOT without a clear line of sight — hunting is not wall-hacking.
  var hunting = false;
  if (!haveTarget) {
    var enemyAlive = null;
    for (var ee = 0; ee < 4; ee++) if (ee !== seat && this.tanks[ee].alive && this.tanks[ee].team !== me.team) enemyAlive = ee;
    if (enemyAlive !== null && this.time - st.seenT > 2.5) {
      var ep = this.tanks[enemyAlive];
      st.wp = { x: clamp(ep.x + (this.rng() - 0.5) * 160, 60, ARENA_W - 60), y: clamp(ep.y + (this.rng() - 0.5) * 160, 60, ARENA_H - 60) };
      st.repathT = 1.5; hunting = true;
    }
  }

  // -- coordination (8+): prefer whatever a living teammate is already shooting
  if (p.coordinate && (!haveTarget || this.rng() < 0.02)) {
    for (var m = 0; m < 4; m++) {
      if (m === seat || !this.ai[m] || !this.tanks[m].alive) continue;
      if (this.ai[m].target >= 0 && this.tanks[this.ai[m].target].alive) { st.target = this.ai[m].target; haveTarget = true; break; }
    }
  }

  // -- aiming: lead the target by skill, offset by the level's aim error
  if (haveTarget) {
    var tgt = this.tanks[st.target];
    var tvx = (tgt.x - st.seenX) / Math.max(0.05, this.time - st.seenT || 0.05);
    var tvy = (tgt.y - st.seenY) / Math.max(0.05, this.time - st.seenT || 0.05);
    var tt = (bd / BALLOON_SPEED) * p.lead;
    var px = tgt.x + tvx * tt, py = tgt.y + tvy * tt;
    inp.aim = Math.atan2(py - me.y, px - me.x) + st.errAim;
    // fire only with a clear line and a roughly correct turret
    var clear = this.los(me.x, me.y, tgt.x, tgt.y);
    if (clear && Math.abs(angNorm(inp.aim - me.turret)) < 0.09) {
      st.fireT -= dt;
      if (st.fireT <= 0) { inp.fire = true; st.fireT = 0.05; }
    }
  }

  // -- movement -------------------------------------------------------------
  var goal = null;
  if (p.retreat && me.hp === 1 && haveTarget) {
    // hurt: pick a hiding spot roughly opposite the threat
    var ang = Math.atan2(me.y - this.tanks[st.target].y, me.x - this.tanks[st.target].x);
    goal = { x: clamp(me.x + Math.cos(ang) * 220, 40, ARENA_W - 40), y: clamp(me.y + Math.sin(ang) * 220, 40, ARENA_H - 40) };
  } else if (haveTarget && bd < 460 && bd > 170) {
    if (p.strafe) { // circle-strafe around the target
      var a2 = Math.atan2(me.y - tgt.y, me.x - tgt.x) + 0.9;
      goal = { x: tgt.x + Math.cos(a2) * 300, y: tgt.y + Math.sin(a2) * 300 };
    } else goal = { x: tgt.x, y: tgt.y };
  } else if (haveTarget && bd <= 170) {
    var away = Math.atan2(me.y - tgt.y, me.x - tgt.x);
    goal = { x: me.x + Math.cos(away) * 200, y: me.y + Math.sin(away) * 200 };
  } else if (haveTarget) {
    goal = { x: st.seenX, y: st.seenY }; // close on the last seen spot
  } else if (!st.wp || dist(me.x, me.y, st.wp.x, st.wp.y) < 60 || (st.repathT -= dt) <= 0) {
    st.repathT = 2 + this.rng() * 2;
    st.wp = { x: 80 + this.rng() * (ARENA_W - 160), y: 80 + this.rng() * (ARENA_H - 160) };
  }
  if (!goal) goal = st.wp || { x: ARENA_W / 2, y: ARENA_H / 2 };

  // route around bushes: A* at level 6+, else steer-and-slide
  if (p.pathfind && (!st.path || st.pathGoal !== (goal.x + "|" + goal.y))) {
    st.path = astarPath(this.grid, me.x, me.y, goal.x, goal.y);
    st.pathGoal = goal.x + "|" + goal.y; st.pathI = 0;
  }
  var dest = goal;
  if (p.pathfind && st.path && st.path.length) {
    while (st.pathI < st.path.length - 1 && dist(me.x, me.y, st.path[st.pathI].x, st.path[st.pathI].y) < 55) st.pathI++;
    dest = st.path[st.pathI] || goal;
  }
  var want = Math.atan2(dest.y - me.y, dest.x - me.x);
  // aim the BODY at the goal while keeping the TURRET on the target: to do
  // both, bias body steering so the turret keeps its line when firing.
  var turnTo = want;
  if (haveTarget && Math.abs(angNorm(inp.aim - me.body)) > 2.2) turnTo = inp.aim; // reposition
  var diff = angNorm(turnTo - me.body);
  inp.steer = clamp(diff * 2.2, -1, 1);
  inp.throttle = (Math.abs(diff) > 1.9 ? 0.35 : 1) * (dist(me.x, me.y, dest.x, dest.y) > 40 ? 1 : 0);
  // bush bump avoidance for non-pathfinders: if a forward ray hits a bush, rotate
  if (!p.pathfind) {
    var fx = me.x + Math.cos(me.body) * 70, fy = me.y + Math.sin(me.body) * 70;
    if (!this.los(me.x, me.y, fx, fy)) inp.steer = 1;
  }
  // cover seek (4+): after taking a hit, slide toward the nearest bush for cover
  if (p.useCover && (me.hurtT || 0) > 0 && haveTarget) {
    var nb = null, nd = 1e9;
    for (var k = 0; k < this.bushes.length; k++) {
      var r = this.bushes[k], cxx = r.x + r.w / 2, cyy = r.y + r.h / 2;
      var dd = dist(me.x, me.y, cxx, cyy);
      if (dd < nd && dd > 40) { nd = dd; nb = r; }
    }
    if (nb) {
      var ca = Math.atan2(nb.y + nb.h / 2 - me.y, nb.x + nb.w / 2 - me.x);
      inp.steer = clamp(angNorm(ca - me.body) * 2, -1, 1);
      inp.throttle = 0.8;
    }
  }
  this.setInput(seat, inp);
};

// export for node harness + browser
if (typeof module !== "undefined") module.exports = { Sim: Sim, aiParams: aiParams, genBushes: genBushes, buildGrid: buildGrid, astarPath: astarPath, segHitsRect: segHitsRect, SPAWNS: SPAWNS, ARENA_W: ARENA_W, ARENA_H: ARENA_H };
