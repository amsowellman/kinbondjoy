// Gridiron Brawl — 2-player Madden-style football for Android + Bluetooth pads
// Built 2026-12-25 (Steve). Phaser 3, vendored locally. Made-up teams.
// P1 = gamepad 0 (or WASD+Space), P2 = gamepad 1 (or arrows+Enter)
"use strict";

const TEAMS = {
  gulls:     { name:"GIG HARBOR GULLS",        color:0x2e6fb7, color2:0x9fd4ff, abbrev:"GHB" },
  squatch:   { name:"EMERALD CITY SQUATCHES",  color:0x1f7a3d, color2:0x9be8b4, abbrev:"ECS" },
  thunderbirds:{ name:"TACOMA THUNDERBIRDS",   color:0x8b1a1a, color2:0xf2b28c, abbrev:"TCT" },
  orcas:     { name:"PUGET ORCAS",             color:0x222222, color2:0x9fe8ff, abbrev:"PUG" },
  rainiers:  { name:"RAINIER ELKS",            color:0xd98e04, color2:0xfff0c2, abbrev:"REL" },
  krakens:   { name:"KRAKEN HARBOUR",          color:0x3a1f6e, color2:0xb39dff, abbrev:"KRH" },
};
// roster: [name, speed(0-1), agility(0-1)] — speed = max px/s, agility = cut/juke sharpness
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
};
const POS_SPOTS = [ // offensive formation spots relative to ball (x = downfield, y = across)
  { label:"QB",  dx:-16, dy:0 },     { label:"RB",  dx:-58, dy:-34 },
  { label:"WR1", dx:6,   dy:-150 },  { label:"WR2", dx:6,   dy:150 },
  { label:"TE",  dx:-4,  dy:56 },    { label:"OL1", dx:-44, dy:-20 },
  { label:"OL2", dx:-44, dy:20 },
];
const DEF_SPOTS = [
  { label:"DL1", dx:56, dy:-20 },   { label:"DL2", dx:56, dy:20 },
  { label:"LB",  dx:110, dy:0 },    { label:"CB1", dx:150, dy:-110 },
  { label:"CB2", dx:150, dy:110 },  { label:"S1",  dx:210, dy:-50 },
  { label:"S2",  dx:210, dy:50 },
];

let game;
const W = 1280, H = 720;
const FPS = 60;

class Scrimmage extends Phaser.Scene {
  constructor(){ super("scrim"); }

  create(){
    this.state = "kickoff"; // kickoff | presnap | live | tackle_pause | td | end
    this.down = 1; this.toGo = 10; this.ballOn = 35; // yards (0-100 from left), drive dir: home attacks right
    this.possession = "home"; this.quarter = 1; this.clock = 300; // 5-min quarters
    this.score = { home: 0, away: 0 };
    this.teams = { home: "gulls", away: "squatch" };
    this.msg = ""; this.msgT = 0;
    this.paused = false;

    // field
    const g = this.add.graphics();
    g.fillStyle(0x2e7d32); g.fillRect(0,0,W,H);
    for (let i=0;i<=40;i++){ // yard stripes every 5 yards
      const x = 80 + i*(W-160)/40;
      g.fillStyle(i%2? 0x2e7d32:0x338a38, 1); g.fillRect(x,40,(W-160)/40,H-80);
    }
    g.lineStyle(3,0xffffff,0.8);
    g.strokeRect(80,40,W-160,H-80);
    for (let i=0;i<=8;i++){
      const x = 80 + i*(W-160)/8;
      g.lineBetween(x,40,x,H-80);
      if (i>0 && i<8){ this.add.text(x-6, H/2-90, String(i*10), {font:"bold 26px monospace", color:"#ffffffaa"}).setAngle(-90); }
    }
    // end zones
    const homeEZ = this.add.rectangle(40, H/2, 80, H-80, TEAMS[this.teams.home].color);
    const awayEZ = this.add.rectangle(W-40, H/2, 80, H-80, TEAMS[this.teams.away].color);
    this.add.text(40, H/2, TEAMS[this.teams.home].abbrev, {font:"bold 20px monospace", color:"#fff"}).setOrigin(.5).setAngle(-90);
    this.add.text(W-40, H/2, TEAMS[this.teams.away].abbrev, {font:"bold 20px monospace", color:"#fff"}).setOrigin(.5).setAngle(-90);

    // HUD
    this.hud = this.add.text(W/2, 16, "", {font:"bold 20px monospace", color:"#fff", backgroundColor:"#000000aa", padding:{x:10,y:4}}).setOrigin(.5,0);
    this.bigMsg = this.add.text(W/2, H/2-80, "", {font:"bold 40px monospace", color:"#ffe14d", stroke:"#000", strokeThickness:7, align:"center", wordWrap:{width:900}}).setOrigin(.5).setAlpha(0);
    // control markers: yellow ring under human-controlled offensive player, red ring under defensive
    this.ringOff = this.add.ellipse(0,0, 34, 28).setStrokeStyle(3, 0xffe14d).setAlpha(0);
    this.ringDef = this.add.ellipse(0,0, 34, 28).setStrokeStyle(3, 0xff6b6b).setAlpha(0);

    this.buildTeams();
    this.input.on('pointerdown', (ptr)=>{
      if (this.state==="td"||this.state==="end") { this.nextDownOrRestart(); return; }
      if (this.state==="presnap"){ this.doSnap(); return; }
      if (this.state==="live" && this.carrier){ // tap = juke burst toward tap point
        const ang = Phaser.Math.Angle.Between(this.carrier.x, this.carrier.y, ptr.worldX, ptr.worldY);
        this.steer(this.carrier, Math.cos(ang), Math.sin(ang), true, true, 1/60);
      }
    });

    this.keys1 = this.input.keyboard.addKeys("W,A,S,D,SPACE,SHIFT,P");
    this.input.keyboard.on("keydown-P", ()=>{ this.paused = !this.paused; });
    this.keys2 = this.input.keyboard.addKeys("UP,LEFT,DOWN,RIGHT,ENTER");

    this.snapBall();
    if (/[?&]autostart\b/.test(location.search)) this.time.delayedCall(800, ()=> this.doSnap());
    this.clockEvt = this.time.addEvent({ delay:1000, loop:true, callback:()=>{ if (this.state==="live") this.tickClock(); } });
  }

  buildTeams(){
    this.players = [];
    const mk = (teamKey, side, defSpot, idx) => {
      const t = TEAMS[teamKey];
      const r = ROSTER[teamKey][idx % ROSTER[teamKey].length];
      const p = this.add.container(0,0);
      const body = this.add.ellipse(0,0, 26, 20, t.color);
      const num = this.add.text(0,0, String(idx+1), {font:"bold 12px monospace", color:"#fff"}).setOrigin(.5);
      p.add([body, num]);
      p.body = body; p.label = r.n; p.sp = r.sp; p.ag = r.ag;
      p.speed = 190 + 210*r.sp;   // px/s
      p.agility = .55 + .45*r.ag; // turn multiplier
      p.vx = 0; p.vy = 0; p.dir = 0; // radians of travel
      p.side = side; p.pos = defSpot.label; p.homeSpot = defSpot;
      p.hasBall = false; p.stunT = 0; p.jukeCd = 0; p.tackleCd = 0;
      this.players.push(p);
      return p;
    };
    // away offense faces left (attacks left→right is home). home = left team attacks right.
    POS_SPOTS.forEach((s,i)=> mk(this.teams.home, "home", s, i));   // home offense
    DEF_SPOTS.forEach((s,i)=> mk(this.teams.away, "away", s, i));   // away defense
    this.offense = this.players.slice(0,7);
    this.defense = this.players.slice(7);
    this.ball = this.add.ellipse(0,0,10,7,0x8a5a2b);
    this.carrier = null;
  }

  fieldX(yard){ return 80 + (W-160)*yard/100; }
  yardOf(x){ return (x-80)/(W-160)*100; }

  snapBall(){
    // position offense/defense at the line, ball at ballOn
    const dir = this.possession==="home" ? 1 : -1;
    const bx = this.fieldX(this.ballOn), by = H/2;
    this.lineOfScrim = bx;
    this.firstDownX = this.fieldX(Math.max(0, Math.min(100, this.ballOn + dir*this.toGo)));
    this.offense.forEach((p,i)=>{
      const s = p.homeSpot;
      p.x = bx - dir*s.dx; p.y = by + s.dy; p.dir = dir>0?0:Math.PI;
      p.hasBall=false; p.stunT=0; p.vx=0; p.vy=0;
    });
    this.defense.forEach((p,i)=>{
      const s = p.homeSpot;
      p.x = bx + dir*(s.dx+30); p.y = by + s.dy; p.dir = dir>0?Math.PI:0;
      p.stunT=0; p.vx=0; p.vy=0;
    });
    const qb = this.offense[0];
    this.ball.x = qb.x; this.ball.y = qb.y; this.carrier = null;
    this.state = "presnap";
    this.setMsg("DOWN "+this.down+" & "+this.toGo+" — PRESS SNAP (P1: SPACE / P2: ENTER)");
  }

  doSnap(){
    if (this.state!=="presnap") return;
    this.state = "live";
    this.carrier = this.offense[0]; // QB takes snap
    this.carrier.hasBall = true;
    this.lineScrimYard = this.ballOn;
    this.setMsg(""); this.playT = 0;
  }

  tickClock(){
    this.clock--;
    if (this.clock<=0){ this.clock=0; this.quarter++;
      if (this.quarter>4){ this.state="end"; this.setMsg("FINAL — "+TEAMS[this.teams.home].abbrev+" "+this.score.home+" : "+this.score.away+" "+TEAMS[this.teams.away].abbrev); }
      else { this.clock=300; this.setMsg("END OF Q"+(this.quarter-1)); }
    }
  }

  scoreTD(sideWho){
    // sideWho = side of the scoring player; TD = crossed opponent's end zone
    const pts = 7; // TD + auto XP for simplicity
    this.score[sideWho] += pts;
    this.state = "td";
    this.bigMsg.setAlpha(1).setText("TOUCHDOWN!\n"+TEAMS[this.teams[sideWho]].name);
    this.time.delayedCall(2200, ()=>{ this.bigMsg.setAlpha(0); this.kickoffReset(sideWho==="home"?"away":"home"); });
  }

  kickoffReset(receiving){
    this.possession = receiving;
    this.ballOn = receiving==="home" ? 25 : 75; this.down=1; this.toGo=10;
    this.buildTeams(); this.snapBall();
  }

  nextDownOrRestart(){
    if (this.state==="td") return; // auto-reset
    if (this.state==="end"){ this.scene.restart(); return; }
  }

  tackle(carrier, tackler){
    if (this.state!=="live") return;
    carrier.hasBall=false; carrier.stunT=1.2;
    this.carrier = null;
    this.ball.x = carrier.x; this.ball.y = carrier.y;
    const endYard = this.yardOf(carrier.x);
    const dir = this.possession==="home" ? 1 : -1;
    const gained = (endYard - this.lineScrimYard) * dir;
    this.ballOn = Math.max(1, Math.min(99, endYard));
    this.state = "tackle_pause";
    this.setMsg("TACKLED! +" + Math.max(0,Math.round(gained)) + " yds");
    this.time.delayedCall(1200, ()=> this.settleDown());
  }

  settleDown(){
    const dir = this.possession==="home" ? 1 : -1;
    const spot = this.ballOn;
    const gained = (spot - this.lineScrimYard)*dir;
    this.toGo -= gained;
    if (this.toGo <= 0){ this.down=1; this.toGo=Math.min(10, 100-spot*dir>0?10:10); this.setMsg("FIRST DOWN!"); }
    else { this.down++; if (this.down>4){
      // turnover on downs
      this.possession = this.possession==="home"?"away":"home";
      this.down=1; this.toGo=10; this.setMsg("TURNOVER ON DOWNS!");
      this.ballOn = this.possession==="home"? spot : 100-spot;
      this.buildTeams(); this.snapBall(); return;
    }}
    // flip coordinates when possession changes handled; re-spot ball for new down
    if (this.possession==="away") this.ballOn = 100-spot;
    else this.ballOn = spot;
    this.buildTeams(); this.snapBall();
  }

  setMsg(s){ this.msg = s; this.msgT = 2.2; }

  update(t, dtMs){
    const dt = Math.min(dtMs,50)/1000;
    if (this.paused) return;
    const pads = this.input.gamepad.gamepads || [];

    if (this.state==="presnap"){
      const p1snap = (pads[0] && pads[0].buttons[0] && pads[0].buttons[0].pressed) || Phaser.Input.Keyboard.JustDown(this.keys1.SPACE);
      const p2snap = (pads[1] && pads[1].buttons[0] && pads[1].buttons[0].pressed) || Phaser.Input.Keyboard.JustDown(this.keys2.ENTER);
      if (p1snap && this.possession==="home") this.doSnap();
      if (p2snap && this.possession==="away") this.doSnap();
    }

    if (this.state==="live"){
      this.playT += dt;
      // controls: P1 drives selected offensive player (switch with Y/button 3), P2 drives defense
      this.drivePlayer(this.offense, pads[0], this.keys1, dt, "off", 0);
      this.drivePlayer(this.defense, pads[1], this.keys2, dt, "def", 1);
      this.moveAllAI(dt);
      this.ball.x = this.carrier ? this.carrier.x : this.ball.x;
      this.ball.y = this.carrier ? this.carrier.y : this.ball.y;
      // tackle check
      if (this.carrier){
        for (const d of this.defense){
          if (d.stunT<=0 && Phaser.Math.Distance.Between(d.x,d.y,this.carrier.x,this.carrier.y) < 24){
            this.tackle(this.carrier, d); break;
          }
        }
        // TD check: cross the opponent end zone line (re-check carrier: tackle may have fired this frame)
        if (this.carrier){
          const dir = this.possession==="home"?1:-1;
          const goalX = dir>0 ? W-80 : 80;
          if ((dir>0 && this.carrier.x >= goalX) || (dir<0 && this.carrier.x <= goalX)){
            this.scoreTD(this.possession);
          }
        }
      }
    }

    if (this.ringOff){ const o=this._humanOff; if(o){ this.ringOff.setAlpha(1).setPosition(o.x,o.y);} else this.ringOff.setAlpha(0); }
    if (this.ringDef){ const d=this._humanDef; if(d){ this.ringDef.setAlpha(1).setPosition(d.x,d.y);} else this.ringDef.setAlpha(0); }
    this.hud.setText(
      TEAMS[this.teams.home].abbrev+" "+this.score.home+"   Q"+this.quarter+" "+this.fmt(this.clock)+"   "+this.score.away+" "+TEAMS[this.teams.away].abbrev
      + (this.state==="live"||this.state==="presnap" ? ("   •   "+this.ordinal(this.down)+" & "+Math.max(1,Math.ceil(this.toGo))+" at "+Math.round(this.possession==="home"?this.ballOn:100-this.ballOn)) : "")
    );
    if (this.msgT>0){ this.msgT-=dt; this.bigMsg.setAlpha(Math.min(1,this.msgT*2)).setText(this.msg); }
  }

  fmt(s){ const m=Math.floor(s/60), r=s%60; return m+":"+String(r).padStart(2,"0"); }
  ordinal(n){ return n===1?"1st":n===2?"2nd":n===3?"3rd":"4th"; }

  drivePlayer(group, pad, keys, dt, role, padIdx){
    // Human drives the closest eligible player to the ball (QB first play; then carrier or nearest)
    // pad button 3 (Y) switches control to the next offensive player (when not carrying) — Steve 2026-12-25
    if (role==="off" && pad && pad.connected){
      const y = pad.buttons[3] && pad.buttons[3].pressed;
      if (y && !this._yPrev && !this.carrier){ // switch control manually
        this._switchPending = true;
      }
      this._yPrev = y;
    }
    let sel = this.carrier && group.includes(this.carrier) ? this.carrier : null;
    if (!sel){
      // offensive: after handoff/pick, human controls nearest to ball; defensive: nearest to carrier/ball
      let best=null, bd=1e9;
      for (const p of group){ if (p.stunT>0) continue;
        const d = Phaser.Math.Distance.Between(p.x,p.y,this.ball.x,this.ball.y);
        if (d<bd){ bd=d; best=p; } }
      sel = best;
    }
    if (!sel) return;
    if (role==="off") this._humanOff = sel; else this._humanDef = sel;
    let ix=0, iy=0, sprint=false, juke=false;
    if (pad && pad.connected){
      ix = pad.axes[0]||0; iy = pad.axes[1]||0;
      sprint = pad.buttons[10] && pad.buttons[10].pressed || (pad.buttons[7]&&pad.buttons[7].pressed);
      juke = pad.buttons[1] && pad.buttons[1].pressed;
    } else if (role==="off"){
      ix = (keys.D.isDown?1:0) - (keys.A.isDown?1:0);
      iy = (keys.S.isDown?1:0) - (keys.W.isDown?1:0);
      sprint = keys.SHIFT.isDown; juke = false;
    } else {
      ix = (keys.RIGHT.isDown?1:0) - (keys.LEFT.isDown?1:0);
      iy = (keys.DOWN.isDown?1:0) - (keys.UP.isDown?1:0);
      sprint = false; juke = false;
    }
    this.steer(sel, ix, iy, sprint, juke, dt);
    if (role==="off" && this.carrier && sel===this.carrier){ /* human carries */ }
  }

  steer(p, ix, iy, sprint, juke, dt){
    const mag = Math.hypot(ix,iy);
    p.jukeCd = Math.max(0, p.jukeCd-dt);
    let sp = p.speed * (sprint?1.18:1);
    if (mag>0.2){
      const target = Math.atan2(iy,ix);
      // agility: faster heading turn
      let dA = Phaser.Math.Angle.Wrap(target - p.dir);
      const turn = (2.6 + 4*p.agility) * dt * (juke && p.jukeCd<=0 ? 2.2 : 1);
      p.dir += Phaser.Math.Clamp(dA, -turn, turn);
      const accel = sp * (0.35 + 0.65*p.agility);
      p.vx += Math.cos(p.dir)*accel*dt*4;
      p.vy += Math.sin(p.dir)*accel*dt*4;
      const vmax = sp;
      const v = Math.hypot(p.vx,p.vy);
      if (v>vmax){ p.vx = p.vx/v*vmax; p.vy = p.vy/v*vmax; }
      if (juke && p.jukeCd<=0){ p.jukeCd = 1.4; p.vx*=1.5; p.vy*=1.5; } // burst juke
    } else {
      p.vx *= Math.pow(0.02, dt); p.vy *= Math.pow(0.02, dt); // quick stop
    }
    p.x += p.vx*dt; p.y += p.vy*dt;
    p.y = Phaser.Math.Clamp(p.y, 46, H-46);
    p.x = Phaser.Math.Clamp(p.x, 82, W-82);
  }

  moveAllAI(dt){
    if (this.state!=="live") return;
    const dir = this.possession==="home"?1:-1;
    const goalX = dir>0 ? W-80 : 80;
    // offense AI (non-controlled): run routes / block
    this.offense.forEach((p,i)=>{
      if (p===this.carrier) return;
      if (p.stunT>0){ p.stunT-=dt; return; }
      const s = p.homeSpot;
      let tx, ty;
      if (this.carrier===p) { tx=goalX; ty=p.y; }
      else if (this.carrier){ // block nearest defender to carrier
        let best=null,bd=1e9;
        for (const d of this.defense){ const dd=Phaser.Math.Distance.Between(d.x,d.y,this.carrier.x,this.carrier.y); if(dd<bd){bd=dd;best=d;} }
        tx = best ? best.x + (this.carrier.x-best.x)*0.3 : this.carrier.x;
        ty = best ? best.y : this.carrier.y;
      } else if (s.label.startsWith("WR") || s.label==="TE"){ // streak routes at the snap
        tx = p.x + dir*220; ty = p.y + (s.dy>0? 30 : -30);
      } else if (s.label==="RB"){ // swing route
        tx = p.x + dir*40; ty = p.y - 90*dir*Math.sign(s.dy||1);
      } else { tx = p.x; ty = p.y; } // OL hold
      const ang = Math.atan2(ty-p.y, tx-p.x);
      const mag = Math.hypot(tx-p.x,ty-p.y) > 12 ? 1 : 0;
      this.steer(p, Math.cos(ang)*mag, Math.sin(ang)*mag, false, false, dt);
    });
    // defense AI: pursue carrier (or ball); controlled defender skipped
    const humanDef = this.humanDef;
    this.defense.forEach((p)=>{
      if (p===this.carrier) return;
      if (p.stunT>0){ p.stunT-=dt; return; }
      let tx=this.ball.x, ty=this.ball.y;
      if (this.carrier){ tx=this.carrier.x + this.carrier.vx*0.25; ty=this.carrier.y + this.carrier.vy*0.25; }
      const ang = Math.atan2(ty-p.y, tx-p.x);
      const mag = Math.hypot(tx-p.x,ty-p.y) > 10 ? 1 : 0;
      this.steer(p, Math.cos(ang)*mag, Math.sin(ang)*mag, false, false, dt);
    });
  }
}

window.addEventListener('load', ()=>{
  game = new Phaser.Game({
    type: Phaser.AUTO, width: W, height: H, parent: "game",
    backgroundColor: "#0a1a0a", scale:{ mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    input: { gamepad: true },
    scene: [Scrimmage],
  });
});
