import * as THREE from 'three';
import { CFG, THEMES } from './config.js';
import { buildWorld, TOTAL_LEN } from './world.js';
import { Player } from './player.js';
import { CameraRig } from './cameraRig.js';
import { Enemies } from './enemies.js';
import { Effects } from './effects.js';
import { createHero } from './hero.js';
import { Hud } from './hud.js';
import { Sfx } from './audio.js';
import { surfaceDist } from './mathx.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SEG_TYPES = {
  start: ['spider'],
  indus: ['spider', 'robot', 'mine'],
  glass: ['spider', 'mine'],
  station: ['robot', 'spider'],
  ice: ['spider', 'spider', 'mine'],
  neon: ['monster', 'spider'],
  cargo: ['spider', 'mine', 'robot'],
  end: [],
};

export class Game {
  constructor({ scene, camera, renderer, assets, input }) {
    this.scene = scene;
    this.camera = camera;
    this.renderer = renderer;
    this.assets = assets;
    this.input = input;

    this.hud = new Hud();
    this.sfx = new Sfx();
    this.effects = new Effects(scene);
    this.world = buildWorld(scene, assets);
    this.player = new Player(TOTAL_LEN);
    this.hero = createHero(assets);
    scene.add(this.hero.group);
    this.rig = new CameraRig(camera);
    this.enemies = new Enemies(scene, assets, this.effects);

    this.mode = 'menu';
    this.time = 0;
    this.score = 0;
    this.kills = 0;
    this.secIdx = 0;
    this._spawnPlan = [];
    this._cells = [];
    this._camCmd = { camFwd: new THREE.Vector3(0, 0, 1), move: { x: 0, y: 0 }, sprint: false, jump: false, obstacles: this.world.obstacles };

    this._buildCells();
    this._wireUi();
  }

  // ------------------------------------------------------------------ UI
  _wireUi() {
    const hud = this.hud;
    hud.on('btnStart', () => this.begin());
    hud.on('btnResume', () => this.resume());
    hud.on('btnRetry', () => this.begin());
    hud.on('btnAgain', () => this.begin());
    this.input.onEscape = () => {
      if (this.mode === 'playing') this.pause();
      else if (this.mode === 'paused') this.resume();
    };
    this.input.onLockLost = () => { if (this.mode === 'playing') this.pause(); };
  }

  begin() {
    this.sfx.resume();
    this.sfx.startAmbient();
    this.player.reset();
    this.score = 0; this.kills = 0; this.secIdx = 0;
    this._resetPlan();
    this._resetCells();
    for (const e of this.enemies.list) { e.alive = false; e.container.visible = false; }
    this.rig._init = false;
    this.mode = 'playing';
    this.input.enabled = true;
    this.input.requestLock();
    this.hud.hideAll();
    this.hud.hud(true);
    this.hud.setHp(CFG.MAX_HP);
    this.hud.setScore(0);
    this.hud.setKills(0);
    this.hud.setSector(1, THEMES.length);
    this.hud.sectionTitle(0, THEMES[0].name);
    this.hud.toast('Двигайся к спасательному доку');
  }

  pause() {
    if (this.mode !== 'playing') return;
    this.mode = 'paused';
    this.input.enabled = false;
    document.exitPointerLock && document.exitPointerLock();
    this.hud.show('scrPause');
  }

  resume() {
    this.mode = 'playing';
    this.input.enabled = true;
    this.input.requestLock();
    this.hud.hideAll();
  }

  // ------------------------------------------------------------- planning
  _resetPlan() {
    const rnd = mulberry32(4242);
    this._spawnPlan = [];
    for (let i = 1; i < THEMES.length - 1; i++) {
      const th = THEMES[i];
      const types = SEG_TYPES[th.id] || ['spider'];
      const count = 2 + Math.floor(i * 0.7);
      const spawns = [];
      for (let k = 0; k < count; k++) {
        const type = types[Math.floor(rnd() * types.length)];
        const z = i * CFG.SEG_LEN + 2 + rnd() * (CFG.SEG_LEN - 4);
        const a = -Math.PI + rnd() * Math.PI * 2;
        spawns.push({ type, z, a, done: false });
      }
      this._spawnPlan.push({ segIdx: i, z0: i * CFG.SEG_LEN, spawns, done: false });
    }
  }

  _buildCells() {
    const geo = new THREE.OctahedronGeometry(0.24, 0);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x0a2a18, emissive: 0x4dff9a, emissiveIntensity: 3.4, roughness: 0.3, metalness: 0.4,
    });
    const ringGeo = new THREE.TorusGeometry(0.34, 0.03, 6, 20);
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0x08110c, emissive: 0x4dff9a, emissiveIntensity: 2.2, roughness: 0.4,
    });
    for (let i = 0; i < THEMES.length * 2; i++) {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(geo, mat));
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = Math.PI / 2;
      g.add(ring);
      this.scene.add(g);
      this._cells.push({ mesh: g, z: 0, a: 0, h: 0.9, taken: false });
    }
    this._resetCells();
  }

  _resetCells() {
    const rnd = mulberry32(777);
    for (let i = 0; i < this._cells.length; i++) {
      const c = this._cells[i];
      const seg = Math.floor(i / 2);
      c.taken = false;
      c.mesh.visible = true;
      c.z = seg * CFG.SEG_LEN + 4 + (i % 2) * 7 + rnd() * 3;
      c.a = -Math.PI + rnd() * Math.PI * 2;
      c.h = 0.7 + rnd() * 1.4;
    }
  }

  // ------------------------------------------------------------- update
  update(dt) {
    this.time += dt;
    const p = this.player;

    // always animate the world (menu backdrop too)
    const ctx = {
      z: p.z,
      playerPos: p.pos, playerUp: p.up, playerFwd: p.fwd,
      onSegment: (seg) => {
        if (this.mode !== 'playing') return;
        this.secIdx = seg.idx;
        this.hud.setSector(seg.idx + 1, THEMES.length);
        this.hud.sectionTitle(seg.idx, seg.theme.name);
        if (seg.idx === THEMES.length - 1) this.hud.toast('Выход вперёд!');
      },
    };
    this.world.update(dt, ctx);
    this.effects.update(dt);

    if (this.mode !== 'playing') {
      // idle hero on the start pad, slow camera drift behind menu
      p.update(dt, { camFwd: this._camCmd.camFwd, move: { x: 0, y: 0 }, sprint: false, jump: false, obstacles: null });
      this.hero.group.position.copy(p.pos);
      this.hero.group.quaternion.copy(p.orient);
      this.hero.update(dt, { grounded: p.grounded, speedNorm: 0 });
      this.rig.update(dt, { x: dt * 12, y: 0 }, p);
      this._applyCamera();
      return;
    }

    // ---- input → camera → player ----
    this.input.poll();
    const look = this.input.consumeLook();
    this.rig.update(dt, look, p);
    this.rig.forward(this._camCmd.camFwd);
    this._camCmd.move.x = this.input.move.x;
    this._camCmd.move.y = this.input.move.y;
    this._camCmd.sprint = this.input.sprint;
    this._camCmd.jump = this.input.consumeJump();

    p.update(dt, this._camCmd);

    // events → audio/fx
    for (const ev of p.events) {
      if (ev === 'step') { this.sfx.step(); this.effects.dust(p.pos, 2); }
      else if (ev === 'jump') this.sfx.jump();
      else if (ev === 'land') this.sfx.land();
      else if (ev === 'hardland') { this.sfx.clank(); this.effects.dust(p.pos, 7); }
      else if (ev === 'bonk') this.sfx.clank();
      else if (ev === 'hurt') { this.sfx.hurt(); this.hud.vignette(1); }
      else if (ev === 'die') this._gameOver();
    }

    // hero visuals
    this.hero.group.position.copy(p.pos);
    this.hero.group.quaternion.copy(p.orient);
    this.hero.update(dt, { grounded: p.grounded, speedNorm: p.speedNorm });
    this.hero.group.visible = !(p.invuln > 0 && Math.floor(this.time * 14) % 2 === 0);

    // ---- EMP ----
    if (this.input.consumeEmp() && p.useEmp()) {
      this.sfx.emp();
      this.effects.emp(p.pos, CFG.EMP_RADIUS);
      const n = this.enemies.emp(p.pos, p.z, p.a);
      if (n > 0) {
        this.kills += n;
        this.score += n * CFG.SCORE_SPIDER;
        this.hud.setKills(this.kills);
        this.hud.toast(`+${n * CFG.SCORE_SPIDER} ЭМИ`);
      }
    }

    // ---- enemies ----
    this.enemies.update(dt, p, this.time);

    // stomp
    const stomped = this.enemies.tryStomp(p);
    if (stomped) {
      this.sfx.kill();
      this.kills++;
      this.score += CFG.SCORE_SPIDER;
      this.hud.setKills(this.kills);
      this.hud.toast('Прибит!');
    }

    // contacts
    for (const e of this.enemies.contacts) {
      if (e.type === 'mine') {
        if (this.enemies.kill(e)) {
          if (p.damage(e.dmg)) {
            this.sfx.kill();
            this.effects.emp(e.container.position, 3);
            this._knockback(p, e, 7);
          }
        }
        continue;
      }
      if (p.damage(e.dmg)) {
        this.sfx.hurt();
        this.effects.burst(p.pos, 0xff5a4a, 8, 4, 0.5);
        this._knockback(p, e, 5);
      }
    }

    // ---- pickups ----
    for (const c of this._cells) {
      if (c.taken) continue;
      c.mesh.rotation.y += dt * 2.2;
      c.mesh.rotation.x += dt * 0.7;
      const bob = Math.sin(this.time * 3 + c.z) * 0.12;
      const r = CFG.R - c.h;
      c.mesh.position.set(Math.cos(c.a) * r, Math.sin(c.a) * r, c.z + bob * 0);
      c.mesh.position.z = c.z;
      const d = surfaceDist(c.z, c.a, p.z, p.a, CFG.R);
      if (d < 1.0 && Math.abs(c.h - p.h) < 1.4) {
        c.taken = true;
        c.mesh.visible = false;
        this.score += CFG.SCORE_PICKUP;
        p.heal(12);
        this.sfx.pickup();
        this.effects.pickup(c.mesh.position);
        this.hud.toast(`+${CFG.SCORE_PICKUP} ЭНЕРГОЯЧЕЙКА`);
      }
    }

    // ---- spawns ----
    for (const plan of this._spawnPlan) {
      if (plan.done) continue;
      if (p.z > plan.z0 - 7) {
        plan.done = true;
        const alive = this.enemies.list.filter((e) => e.alive).length;
        if (alive < 14) {
          for (const s of plan.spawns) this.enemies.spawn(s.type, s.z, s.a);
        }
      }
    }

    // ---- score / hud ----
    this.score += Math.abs(p.vz) * dt * CFG.SCORE_M_PER_M;
    this.hud.setHp(p.hp);
    this.hud.setScore(Math.floor(this.score));
    this.hud.emp(1 - p.empCd / CFG.EMP_COOLDOWN, p.empCd <= 0);

    // ---- win ----
    if (p.z >= TOTAL_LEN - 1.4) this._win();

    this._applyCamera();
  }

  _applyCamera() {
    // speed → FOV kick for a sense of velocity
    const p = this.player;
    const targetFov = 74 + (this.mode === 'playing' ? 10 * p.speedNorm : 0);
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * 0.08;
      this.camera.updateProjectionMatrix();
    }
  }

  _knockback(p, e, force) {
    const dx = p.pos.x - e.container.position.x;
    const dy = p.pos.y - e.container.position.y;
    const dz = p.pos.z - e.container.position.z;
    const len = Math.hypot(dx, dy, dz) || 1;
    p.impulse({ x: dx / len, y: dy / len, z: dz / len }, force);
    p.jumpBoost(2.5);
  }

  _gameOver() {
    if (this.mode !== 'playing') return;
    this.mode = 'over';
    this.input.enabled = false;
    document.exitPointerLock && document.exitPointerLock();
    this.sfx.sting(false);
    this.sfx.stopAmbient();
    this.hud.hud(false);
    this.hud.over({ score: Math.floor(this.score), sector: this.secIdx + 1, kills: this.kills });
  }

  _win() {
    if (this.mode !== 'playing') return;
    this.mode = 'win';
    this.input.enabled = false;
    document.exitPointerLock && document.exitPointerLock();
    this.sfx.sting(true);
    this.sfx.stopAmbient();
    this.hud.hud(false);
    this.hud.win({ score: Math.floor(this.score) + 500, sector: THEMES.length, kills: this.kills });
  }
}
