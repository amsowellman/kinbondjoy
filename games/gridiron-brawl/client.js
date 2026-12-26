// Gridiron Brawl 3D — two-player arcade football (Three.js)
// Built 2026-12-25/26 for Steve. 3D low-poly field + players, made-up teams.
// P1 = gamepad 0 (or WASD+Space+Shift), P2 = gamepad 1 (or Arrows+Enter)
"use strict";

const TEAMS = {
  gulls:       { name:"GIG HARBOR GULLS",       color:0x2e6fb7, color2:0x9fd4ff },
  squatch:     { name:"EMERALD CITY SQUATCHES", color:0x1f7a3d, color2:0x9be8b4 },
  thunderbirds:{ name:"TACOMA THUNDERBIRDS",    color:0x8b1a1a, color2:0xf2b28c },
  orcas:       { name:"PUGET ORCAS",            color:0x222222, color2:0x9fe8ff },
  elks:        { name:"RAINIER ELKS",           color:0xd98e04, color2:0xfff0c2 },
  krakens:     { name:"KRAKEN HARBOUR",         color:0x3a1f6e, color2:0xb39dff },
};
// roster: [name, speed(0-1), agility(0-1)]
const ROSTER = {
  gulls: [
    { n:"QUICKSORT",  sp:.95, ag:.90 }, { n:"BARNACLE", sp:.70, ag:.85 },
    { n:"LONGSHORE",  sp:.80, ag:.60 }, { n:"TAILWIND", sp:.90, ag:.70 },
    { n:"MOORAGE",    sp:.60, ag:.55 }, { n:"KEELHAUL", sp:.65, ag:.50 },
    { n:"UPDRAFT",    sp:.88, ag:.75 },
  ],
  squatch: [
    { n:"BIGFOOT",    sp:.75, ag:.60 }, { n:"TIMBER",   sp:.85, ag:.70 },
    { n:"ELKWALLOW",  sp:.92, ag:.88 }, { n:"MOSSBACK", sp:.55, ag:.65 },
    { n:"FIRBALL",    sp:.78, ag:.72 }, { n:"STOMPY",   sp:.50, ag:.45 },
    { n:"RIDGETOP",   sp:.83, ag:.66 },
  ],
  thunderbirds: [
    { n:"THUNDER",    sp:.93, ag:.80 }, { n:"Gale",     sp:.85, ag:.82 },
    { n:"STORMWING",  sp:.88, ag:.74 }, { n:"DRUMBEAT", sp:.70, ag:.60 },
    { n:"TALON",      sp:.90, ag:.85 }, { n:"RUMBLE",   sp:.58, ag:.50 },
    { n:"DUSTDEVIL",  sp:.82, ag:.78 },
  ],
  orcas: [
    { n:"FINSPEED",   sp:.97, ag:.85 }, { n:"BLOWHOLE", sp:.65, ag:.75 },
    { n:"PODLEADER",  sp:.82, ag:.70 }, { n:"DEEPDIVE", sp:.76, ag:.80 },
    { n:"SLIPSTREAM", sp:.91, ag:.77 }, { n:"ROCKFIN",  sp:.55, ag:.48 },
    { n:"SURFJUMP",   sp:.86, ag:.88 },
  ],
  elks: [
    { n:"ANTLER",     sp:.84, ag:.66 }, { n:"BULLWINKLE", sp:.72, ag:.58 },
    { n:"MEADOW",     sp:.88, ag:.84 }, { n:"GRAZER",   sp:.62, ag:.55 },
    { n:"RUTTING",    sp:.90, ag:.62 }, { n:"FOREST",   sp:.70, ag:.65 },
    { n:"BUGLE",      sp:.80, ag:.80 },
  ],
  krakens: [
    { n:"TENTACLE",   sp:.87, ag:.78 }, { n:"INKJET",   sp:.90, ag:.86 },
    { n:"MAW",        sp:.66, ag:.52 }, { n:"ABYSS",    sp:.80, ag:.72 },
    { n:"BEAK",       sp:.85, ag:.75 }, { n:"SUCKER",   sp:.58, ag:.60 },
    { n:"LEVITHAN",   sp:.76, ag:.55 },
  ],
};
const POS_SPOTS = [ // dx = downfield yards (positive = attack direction), dy = lateral
  { label:"QB",  dx:-1.5, dy:0 },   { label:"RB",  dx:-5.5, dy:-3.5 },
  { label:"WR1", dx:0.5,  dy:-15 }, { label:"WR2", dx:0.5,  dy:15 },
  { label:"TE",  dx:-0.5, dy:5.5 }, { label:"OL1", dx:-4.5, dy:-2 },
  { label:"OL2", dx:-4.5, dy:2 },
];
const DEF_SPOTS = [
  { label:"DL1", dx:5.5, dy:-2 },    { label:"DL2", dx:5.5, dy:2 },
  { label:"LB",  dx:11,  dy:0 },    { label:"CB1", dx:15,  dy:-11 },
  { label:"CB2", dx:15,  dy:11 },   { label:"S1",  dx:21,  dy:-5 },
  { label:"S2",  dx:21,  dy:5 },
];

// ---------------- menu wiring ----------------
const menuEl = document.getElementById("menu");
const controlsEl = document.getElementById("controls");
const teamsEl = document.getElementById("teams");
let menuSel = 0, screen = "menu"; // menu | controls | teams
let teamPick = { home:null, away:null, turn:"home" };
const menuActs = ()=> [...menuEl.querySelectorAll(".btn")];
function refreshMenuSel(){ menuActs().forEach((b,i)=> b.classList.toggle("sel", i===menuSel)); }
function showScreen(name){
  screen = name;
  menuEl.classList.toggle("show", name==="menu");
  controlsEl.classList.toggle("show", name==="controls");
  teamsEl.classList.toggle("show", name==="teams");
  document.getElementById("menuHint").style.display = name==="menu" ? "block" : "none";
  if (name==="menu") refreshMenuSel();
}
function menuActivate(act){
  if (act==="start"){ startGame(); }
  else if (act==="controls"){ showScreen("controls"); }
  else if (act==="teams"){ buildTeamButtons(); showScreen("teams"); }
  else if (act==="back"){ teamPick = { home:null, away:null, turn:"home" }; showScreen("menu"); }
}
document.querySelectorAll(".btn").forEach(b=>{
  b.addEventListener("click", ()=> menuActivate(b.dataset.act));
});
function buildTeamButtons(){
  const wrap = document.getElementById("teamBtns"); wrap.innerHTML="";
  for (const k of Object.keys(TEAMS)){
    const t = TEAMS[k];
    const b = document.createElement("div");
    b.className = "btn small"; b.dataset.team = k;
    b.style.background = "#"+t.color.toString(16).padStart(6,"0");
    b.style.borderColor = "#"+t.color2.toString(16).padStart(6,"0");
    b.textContent = t.name;
    b.onclick = ()=> pickTeam(k);
    wrap.appendChild(b);
  }
}
function pickTeam(k){
  const hex = "#"+TEAMS[k].color.toString(16).padStart(6,"0");
  if (teamPick.turn==="home"){ teamPick.home = k; teamPick.turn="away"; document.querySelectorAll("#teamBtns .btn").forEach(b=> b.style.outline=""); 
    const b=[...document.querySelectorAll("#teamBtns .btn")].find(x=>x.dataset.team===k); b.style.outline="4px solid #ffe14d";
    teamsEl.querySelector(".subtitle").textContent = "P2 picks next (different team)";
  } else if (k!==teamPick.home){
    teamPick.away = k; startGame();
  }
}
function startGame(){
  showScreen("none");
  if (!renderer) initThree();
  resetMatch(teamPick.home||"gulls", teamPick.away||"squatch");
  running = true;
}

// ---------------- three.js world ----------------
let renderer, scene, camera, running = false;
const W2 = 53.3, LEN = 120; // NFL field in yards
const SCALE = 1.0; // 1 unit = 1 yard
const YARD_PX = 1; // world units per yard

function initThree(){
  renderer = new THREE.WebGLRenderer({ antialias:true });
  renderer.setSize(innerWidth, innerHeight);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  document.getElementById("game").appendChild(renderer.domElement);
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x87b7e8); // sky
  scene.fog = new THREE.Fog(0x87b7e8, 90, 220);

  camera = new THREE.PerspectiveCamera(55, innerWidth/innerHeight, 0.1, 400);

  // lights
  scene.add(new THREE.AmbientLight(0xffffff, .55));
  const sun = new THREE.DirectionalLight(0xfff2d9, .9);
  sun.position.set(30, 60, 20); scene.add(sun);

  addField();
  addStands();
  window.addEventListener("resize", onResize);
  requestAnimationFrame(loop);
}
function onResize(){
  if (!renderer) return;
  camera.aspect = innerWidth/innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
}

function addField(){
  // grass base
  const g = new THREE.Group(); g.name="field";
  const turf = new THREE.Mesh(new THREE.PlaneGeometry(W2*SCALE+20, LEN*SCALE+20), new THREE.MeshLambertMaterial({color:0x1d5c22}));
  turf.rotation.x = -Math.PI/2; g.add(turf);
  // alternating mow stripes
  for (let i=0;i<24;i++){
    const stripe = new THREE.Mesh(new THREE.PlaneGeometry(W2*SCALE, (LEN*SCALE)/24), new THREE.MeshLambertMaterial({color: i%2?0x2e7d32:0x338a38}));
    stripe.rotation.x = -Math.PI/2;
    stripe.position.z = -LEN/2 + (i+.5)*LEN/24;
    g.add(stripe);
  }
  // yard lines every 5 yards, numbers every 10
  const lineMat = new THREE.MeshBasicMaterial({color:0xffffff});
  for (let y=0;y<=24;y++){
    const z = -LEN/2 + y*5;
    const line = new THREE.Mesh(new THREE.PlaneGeometry(W2*SCALE, .3), lineMat);
    line.rotation.x = -Math.PI/2; line.position.set(0, .01, z);
    if (y===0 || y===24) { line.scale.set(1,4,1); } // goal lines + back lines thicker
    g.add(line);
  }
  // hash marks skipped for simplicity
  // end zones: colored, slightly raised
  const ezH = new THREE.Mesh(new THREE.BoxGeometry(W2*SCALE, .2, 10*SCALE), new THREE.MeshLambertMaterial({color:0x2e6fb7}));
  ezH.position.set(0, .1, -LEN/2+5); g.add(ezH);
  const ezA = new THREE.Mesh(new THREE.BoxGeometry(W2*SCALE, .2, 10*SCALE), new THREE.MeshLambertMaterial({color:0x1f7a3d}));
  ezA.position.set(0, .1, LEN/2-5); g.add(ezA);
  // goal posts
  [[-LEN/2+0],[LEN/2-0]].forEach(([z])=>{
    const post = new THREE.Group();
    const mat = new THREE.MeshLambertMaterial({color:0xffe14d});
    const left = new THREE.Mesh(new THREE.CylinderGeometry(.15,.15,6), mat); left.position.set(-3,3,0);
    const right = new THREE.Mesh(new THREE.CylinderGeometry(.15,.15,6), mat); right.position.set(3,3,0);
    const cross = new THREE.Mesh(new THREE.CylinderGeometry(.15,.15,6.2), mat); cross.rotation.z=Math.PI/2; cross.position.set(0,6,0);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(.2,.2,4), mat); stem.position.set(0,2,0);
    post.add(left,right,cross,stem); post.position.z = z;
    g.add(post);
  });
  scene.add(g);
}
function addStands(){
  // low-poly crowd bleachers on both sidelines
  const mat = new THREE.MeshLambertMaterial({color:0x35543a});
  for (const side of [-1,1]){
    for (let tier=0; tier<4; tier++){
      const b = new THREE.Mesh(new THREE.BoxGeometry(140, 1.2+tier*.8, 3), mat);
      b.position.set(0, (1.2+tier*.8)/2, side*(W2/2+6+tier*3));
      scene.add(b);
    }
  }
}

// ---------------- match state ----------------
let P = { players:[], offense:[], defense:[], ball:null, carrier:null,
  down:1, toGo:10, ballOn:35, possession:"home", quarter:1, clock:300,
  score:{home:0,away:0}, teams:{home:"gulls",away:"squatch"}, state:"presnap", lineScrimYard:35 };
let hud, bigMsg, humanOff=null, humanDef=null;

function makePlayerMesh(color, accent){
  const grp = new THREE.Group();
  // low-poly capsule-ish player: body + head + shoulder pads
  const body = new THREE.Mesh(new THREE.CylinderGeometry(.45,.55,1.5,7), new THREE.MeshLambertMaterial({color}));
  body.position.y = 1.0;
  const head = new THREE.Mesh(new THREE.SphereGeometry(.34,8,6), new THREE.MeshLambertMaterial({color:0xd9a066}));
  head.position.y = 2.05;
  const pads = new THREE.Mesh(new THREE.BoxGeometry(1.05,.32,.7), new THREE.MeshLambertMaterial({color:accent}));
  pads.position.y = 1.65;
  grp.add(body, head, pads);
  return grp;
}

function resetMatch(homeKey, awayKey){
  P.teams = { home:homeKey, away:awayKey };
  // clear old meshes
  if (P.group) scene.remove(P.group);
  P.group = new THREE.Group();
  P.players = []; P.offense = []; P.defense = [];
  P.down=1; P.toGo=10; P.ballOn=35; P.possession="home";
  P.quarter=1; P.clock=300; P.score={home:0,away:0}; P.state="presnap";
  const mk = (teamKey, groupArr, spot, idx) => {
    const t = TEAMS[teamKey];
    const r = ROSTER[teamKey][idx % ROSTER[teamKey].length];
    const m = makePlayerMesh(t.color, t.color2);
    m.userData = { name:r.n, sp:r.sp, ag:r.ag,
      speed: 6.2 + 4.2*r.sp,   // yards/s (NFL ~ 8-10 yd/s sprint; arcade-tuned)
      agility: .55 + .45*r.ag, vx:0, vz:0, dir:0,
      pos:spot.label, homeSpot:spot, stunT:0, jukeCd:0, hasBall:false };
    P.group.add(m);
    P.players.push(m); groupArr.push(m);
  };
  POS_SPOTS.forEach((s,i)=> mk(homeKey, P.offense, s, i));
  DEF_SPOTS.forEach((s,i)=> mk(awayKey, P.defense, s, i));
  // ball
  if (P.ball) P.group.remove(P.ball);
  P.ball = new THREE.Mesh(new THREE.SphereGeometry(.28,8,6), new THREE.MeshLambertMaterial({color:0x8a5a2b}));
  P.ball.scale.set(1,.7,1.6);
  P.group.add(P.ball);
  // rings
  P.ringOff = new THREE.Mesh(new THREE.RingGeometry(.85,1.05,20), new THREE.MeshBasicMaterial({color:0xffe14d, side:THREE.DoubleSide}));
  P.ringOff.rotation.x = -Math.PI/2; P.ringOff.position.y=.05;
  P.ringDef = new THREE.Mesh(new THREE.RingGeometry(.85,1.05,20), new THREE.MeshBasicMaterial({color:0xff6b6b, side:THREE.DoubleSide}));
  P.ringDef.rotation.x = -Math.PI/2; P.ringDef.position.y=.05;
  P.group.add(P.ringOff, P.ringDef);
  // HUD
  if (!hud){
    hud = document.createElement("div");
    hud.style.cssText = "position:fixed;top:8px;left:50%;transform:translateX(-50%);z-index:4;font:bold 20px monospace;color:#fff;background:#000000aa;padding:6px 14px;border-radius:8px;";
    document.body.appendChild(hud);
    bigMsg = document.createElement("div");
    bigMsg.style.cssText = "position:fixed;top:38%;width:100%;text-align:center;z-index:4;font:bold 44px monospace;color:#ffe14d;text-shadow:0 3px 0 #000;opacity:0;transition:opacity .3s;";
    document.body.appendChild(bigMsg);
  }
  scene.add(P.group);
  lineSet();
}

function lineSet(){
  const dir = P.possession==="home" ? 1 : -1; // home attacks +z
  const bx = 0, bz = fieldZ(P.ballOn);
  P.lineScrimYard = P.ballOn;
  P.firstDownZ = fieldZ(Math.max(0, Math.min(100, P.ballOn + dir*P.toGo)));
  P.offense.forEach((p)=>{
    const s = p.userData.homeSpot;
    p.position.set(s.dy*SCALE_RATIO_X, 0, bz - dir*s.dx);
    p.rotation.y = dir>0?0:Math.PI;
    p.userData.hasBall=false; p.userData.stunT=0; p.userData.vx=0; p.userData.vz=0;
  });
  P.defense.forEach((p)=>{
    const s = p.userData.homeSpot;
    p.position.set(s.dy*SCALE_RATIO_X, 0, bz + dir*(s.dx+3));
    p.rotation.y = dir>0?Math.PI:0;
    p.userData.stunT=0; p.userData.vx=0; p.userData.vz=0;
  });
  const qb = P.offense[0];
  P.ball.position.set(qb.position.x, .8, qb.position.z);
  P.carrier = null;
  P.state = "presnap";
  setMsg("DOWN "+P.down+" & "+P.toGo+" — P1: SPACE  /  P2: ENTER  (or A on pad)");
}
const SCALE_RATIO_X = 1.0; // lateral yards map 1:1
function fieldZ(yard){ return -LEN/2 + yard; } // yard 0 at away end zone (home attacks +z)
function yardOfZ(z){ return z + LEN/2; }

function setMsg(s){
  bigMsg.textContent = s;
  bigMsg.style.opacity = s ? 1 : 0;
  if (s) setTimeout(()=>{ if (bigMsg.textContent===s) bigMsg.style.opacity=0; }, 2600);
}

// ---------------- input ----------------
const keys = {};
addEventListener("keydown", e=>{ keys[e.key.toLowerCase()] = true; if (["ArrowUp","ArrowDown","ArrowLeft","ArrowRight"," "].includes(e.key)) e.preventDefault();
  if (screen!=="none"){ menuKey(e); return; }
  if (e.key.toLowerCase()==="p" && P){ P.paused = !P.paused; }
});
addEventListener("keyup", e=>{ keys[e.key.toLowerCase()] = false; });

let menuSelT = 0;
function menuKey(e){
  if (screen==="menu"){
    if (e.key==="ArrowUp"||e.key==="w"){ menuSel=(menuSel+menuActs().length-1)%menuActs().length; refreshMenuSel(); }
    else if (e.key==="ArrowDown"||e.key==="s"){ menuSel=(menuSel+1)%menuActs().length; refreshMenuSel(); }
    else if (e.key===" "||e.key==="Enter"){ menuActivate(menuActs()[menuSel].dataset.act); }
  } else if (screen==="controls"||screen==="teams"){
    if (e.key==="Escape"||e.key==="Backspace"){ menuActivate("back"); }
    else if (e.key===" "||e.key==="Enter"&&(screen==="controls")){ menuActivate("back"); }
  }
}
// gamepad menu nav
let padMenuPrev = {u:false,d:false,a:false,b:false};
function padMenuNav(){
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  const g = [...pads].find(Boolean); if (!g) return;
  const du = g.buttons[12]&&g.buttons[12].pressed, dd = g.buttons[13]&&g.buttons[13].pressed;
  const a = g.buttons[0]&&g.buttons[0].pressed, b = g.buttons[1]&&g.buttons[1].pressed;
  if (screen==="menu"){
    if (du&&!padMenuPrev.u){ menuSel=(menuSel+menuActs().length-1)%menuActs().length; refreshMenuSel(); }
    if (dd&&!padMenuPrev.d){ menuSel=(menuSel+1)%menuActs().length; refreshMenuSel(); }
    if (a&&!padMenuPrev.a){ menuActivate(menuActs()[menuSel].dataset.act); }
  } else if (screen!=="none"){
    if (b&&!padMenuPrev.b){ menuActivate("back"); }
    else if (a&&!padMenuPrev.a&&(screen==="controls")){ menuActivate("back"); }
    else if (a&&!padMenuPrev.a&&(screen==="teams")){
      // pads pick teams too: A cycles to first un-picked team for current turn
      const used = new Set(Object.values(teamPick).filter(Boolean));
      const kk = Object.keys(TEAMS).find(k=>!used.has(k));
      if (kk) pickTeam(kk);
    }
  }
  padMenuPrev = {u:du,d:dd,a,b};
}

function padSnapshot(i){
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  const g = [...pads].filter(Boolean)[i];
  if (!g) return null;
  return {
    ax: g.axes[0]||0, ay: g.axes[1]||0,
    a: g.buttons[0]&&g.buttons[0].pressed,
    b: g.buttons[1]&&g.buttons[1].pressed,
    y: g.buttons[3]&&g.buttons[3].pressed,
    sprint: (g.buttons[10]&&g.buttons[10].pressed) || (g.buttons[7]&&g.buttons[7].pressed),
    start: g.buttons[9]&&g.buttons[9].pressed,
  };
}

// ---------------- gameplay loop ----------------
let lastT = 0;
function loop(t){
  requestAnimationFrame(loop);
  if (!running){ return; }
  const dt = Math.min((t-lastT)/1000, .05); lastT = t;
  padMenuNav();
  if (screen!=="none"){ renderer.render(scene,camera); return; }
  update(dt);
  renderer.render(scene, camera);
}

function update(dt){
  if (P.paused) return;
  if (P.state==="live"){
    P.clock -= dt;
    if (P.clock<=0){ P.clock=0; P.quarter++;
      if (P.quarter>4){ P.state="end"; setMsg("FINAL — "+TEAMS[P.teams.home].name+" "+P.score.home+" : "+P.score.away+" "+TEAMS[P.teams.away].name); }
      else { P.clock=300; setMsg("END OF Q"+(P.quarter-1)); }
    }
  }
  const pads = [padSnapshot(0), padSnapshot(1)];

  if (P.state==="presnap"){
    const p1 = (pads[0]&&pads[0].a) || keys[" "];
    const p2 = (pads[1]&&pads[1].a) || keys["enter"];
    if (p1 && P.possession==="home") doSnap();
    else if (p2 && P.possession==="away") doSnap();
  }
  if (P.state==="live"){
    drive(P.offense, pads[0], "p1", dt);
    drive(P.defense, pads[1], "p2", dt);
    aiOffense(dt); aiDefense(dt);
    if (P.carrier){
      P.ball.position.set(P.carrier.position.x, .8, P.carrier.position.z);
      // tackle check
      for (const d of P.defense){
        if (d.userData.stunT>0) continue;
        const dx=d.position.x-P.carrier.position.x, dz=d.position.z-P.carrier.position.z;
        if (dx*dx+dz*dz < 2.2*2.2){ tackle(); break; }
      }
      // TD check (home attacks +z goal at LEN/2-10..LEN/2; away attacks -z)
      if (P.carrier){
        const dir = P.possession==="home"?1:-1;
        const goalZ = dir>0 ? LEN/2-10 : -LEN/2+10;
        if ((dir>0 && P.carrier.position.z >= goalZ) || (dir<0 && P.carrier.position.z <= goalZ)){
          scoreTD(P.possession);
        }
      }
    }
  }
  // rings follow humans
  if (humanOff){ P.ringOff.position.set(humanOff.position.x, .05, humanOff.position.z); P.ringOff.visible=true; } else P.ringOff.visible=false;
  if (humanDef){ P.ringDef.position.set(humanDef.position.x, .05, humanDef.position.z); P.ringDef.visible=true; } else P.ringDef.visible=false;
  // camera: elevated side view following the ball
  const cx = P.ball.position.x*.4, cz = P.ball.position.z;
  camera.position.lerp(new THREE.Vector3(cx*.6, 26, cz - 30), .06);
  camera.lookAt(P.ball.position.x*.5, 0, P.ball.position.z*.7);
  // HUD
  if (hud) hud.textContent =
    TEAMS[P.teams.home].name.split(" ").pop().toUpperCase()+" "+P.score.home
    +"   Q"+P.quarter+" "+fmt(P.clock)
    +"   "+P.score.away+" "+TEAMS[P.teams.away].name.split(" ").pop().toUpperCase()
    +(P.state==="live"||P.state==="presnap" ? ("   •   "+ordinal(P.down)+" & "+Math.max(1,Math.ceil(P.toGo))+" at "+Math.round(P.possession==="home"?P.ballOn:100-P.ballOn)) : "");
}
function fmt(s){ const m=Math.floor(s/60), r=Math.floor(s%60); return m+":"+String(r).padStart(2,"0"); }
function ordinal(n){ return n===1?"1st":n===2?"2nd":n===3?"3rd":"4th"; }

function doSnap(){
  if (P.state!=="presnap") return;
  P.state="live";
  P.carrier = P.offense[0];
  P.carrier.userData.hasBall = true;
  P.lineScrimYard = P.ballOn;
  setMsg("");
}

function drive(group, pad, who, dt){
  let sel;
  if (who==="p1"){
    sel = (P.carrier && group.includes(P.carrier)) ? P.carrier : nearest(group);
    humanOff = sel;
  } else {
    sel = nearest(group); humanDef = sel;
  }
  if (!sel) return;
  let ix=0, iz=0, sprint=false, juke=false;
  if (pad){ ix=pad.ax; iz=pad.ay; sprint=pad.sprint; juke=pad.b; }
  else if (who==="p1"){
    ix=(keys["d"]?1:0)-(keys["a"]?1:0); iz=(keys["s"]?1:0)-(keys["w"]?1:0); sprint=!!keys["shift"];
  } else {
    ix=(keys["arrowright"]?1:0)-(keys["arrowleft"]?1:0); iz=(keys["arrowdown"]?1:0)-(keys["arrowup"]?1:0);
  }
  steer(sel, ix, iz, sprint, juke, dt);
}
function nearest(group){
  let best=null, bd=1e9;
  for (const p of group){ if (p.userData.stunT>0) continue;
    const dx=p.position.x-P.ball.position.x, dz=p.position.z-P.ball.position.z;
    const d=dx*dx+dz*dz; if (d<bd){bd=d;best=p;} }
  return best;
}
function steer(p, ix, iz, sprint, juke, dt){
  const u = p.userData;
  u.jukeCd = Math.max(0, u.jukeCd-dt);
  const mag = Math.hypot(ix,iz);
  let sp = u.speed * (sprint?1.16:1);
  if (mag>0.2){
    const target = Math.atan2(iz, ix);
    let dA = ((target - u.dir + Math.PI*3) % (Math.PI*2)) - Math.PI;
    const turn = (2.6 + 4*u.agility) * dt * (juke && u.jukeCd<=0 ? 2.1 : 1);
    u.dir += Math.max(-turn, Math.min(turn, dA));
    const accel = sp * (0.35 + 0.65*u.agility);
    u.vx += Math.cos(u.dir)*accel*dt*4;
    u.vz += Math.sin(u.dir)*accel*dt*4;
    const v = Math.hypot(u.vx,u.vz);
    if (v>sp){ u.vx=u.vx/v*sp; u.vz=u.vz/v*sp; }
    if (juke && u.jukeCd<=0){ u.jukeCd=1.4; u.vx*=1.45; u.vz*=1.45; }
  } else { u.vx *= Math.pow(.02, dt); u.vz *= Math.pow(.02, dt); }
  p.position.x += u.vx*dt; p.position.z += u.vz*dt;
  p.position.x = Math.max(-W2/2+1, Math.min(W2/2-1, p.position.x));
  p.position.z = Math.max(-LEN/2+1, Math.min(LEN/2-1, p.position.z));
  if (mag>0.2) p.rotation.y = u.dir + Math.PI/2; // model faces +x by default? cylinder axis is Y; rotate to heading
}

function aiOffense(dt){
  if (P.state!=="live") return;
  const dir = P.possession==="home"?1:-1;
  for (const p of P.offense){
    if (p===P.carrier) continue;
    const u=p.userData; if (u.stunT>0){ u.stunT-=dt; continue; }
    let tx, tz;
    if (P.carrier===p){ tx=0; tz=dir*(LEN/2-10); }
    else if (P.carrier){ // block nearest defender
      let best=null,bd=1e9;
      for (const d of P.defense){ const dd=dist2(d.position, P.carrier.position); if(dd<bd){bd=dd;best=d;} }
      tx = best ? best.position.x*.35 + P.carrier.position.x*.65 : P.carrier.position.x;
      tz = best ? best.position.z*.35 + P.carrier.position.z*.65 : P.carrier.position.z;
    } else {
      const s=u.homeSpot;
      if (s.label.startsWith("WR")||s.label==="TE"){ tx=p.position.x + dir*6; tz=p.position.z + (s.dy>0?2:-2); }
      else if (s.label==="RB"){ tx=p.position.x + dir*3; tz=p.position.z - dir*4; }
      else { tx=p.position.x; tz=p.position.z; }
    }
    const ang=Math.atan2(tz-p.position.z, tx-p.position.x);
    const mag = Math.hypot(tx-p.position.x,tz-p.position.z)>1.5?1:0;
    steer(p, Math.cos(ang)*mag, Math.sin(ang)*mag, false, false, dt);
  }
}
function aiDefense(dt){
  if (P.state!=="live") return;
  for (const p of P.defense){
    if (p===P.carrier) continue;
    const u=p.userData; if (u.stunT>0){ u.stunT-=dt; continue; }
    let tx=P.ball.position.x, tz=P.ball.position.z;
    if (P.carrier){ tx=P.carrier.position.x + P.carrier.userData.vx*.25; tz=P.carrier.position.z + P.carrier.userData.vz*.25; }
    const ang=Math.atan2(tz-p.position.z, tx-p.position.x);
    const mag = Math.hypot(tx-p.position.x,tz-p.position.z)>0.8?1:0;
    steer(p, Math.cos(ang)*mag, Math.sin(ang)*mag, false, false, dt);
  }
}
function dist2(a,b){ const dx=a.x-b.x, dz=a.z-b.z; return dx*dx+dz*dz; }

function tackle(){
  if (P.state!=="live") return;
  const endYard = yardOfZ(P.carrier.position.z);
  P.carrier.userData.hasBall=false; P.carrier.userData.stunT=1.2;
  const gained = (endYard - P.lineScrimYard) * (P.possession==="home"?1:-1);
  P.carrier = null;
  P.state="tackle_pause";
  setMsg("TACKLED! +" + Math.max(0,Math.round(gained)) + " yd");
  setTimeout(()=> settleDown(gained, endYard), 1100);
}
function settleDown(gained, endYard){
  P.toGo -= gained;
  if (P.toGo <= 0){ P.down=1; P.toGo=10; setMsg("FIRST DOWN!"); }
  else { P.down++; if (P.down>4){
    P.possession = P.possession==="home"?"away":"home";
    P.down=1; P.toGo=10;
    P.ballOn = P.possession==="home" ? 100-endYard : endYard;
    setMsg("TURNOVER ON DOWNS!");
    lineSet(); return;
  }}
  P.ballOn = endYard;
  lineSet();
}
function scoreTD(who){
  P.score[who] += 7;
  P.state="td";
  setMsg("TOUCHDOWN!\n"+TEAMS[P.teams[who]].name);
  setTimeout(()=>{ kickoffReset(who==="home"?"away":"home"); }, 2300);
}
function kickoffReset(receiving){
  P.possession = receiving;
  P.ballOn = receiving==="home" ? 25 : 75;
  P.down=1; P.toGo=10;
  lineSet();
}
