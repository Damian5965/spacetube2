import * as THREE from 'three';
import { CFG } from './config.js';
import { shortestAngle, surfaceDist } from './mathx.js';

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _up = new THREE.Vector3();
const _fwd = new THREE.Vector3();
const _x = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _qi = new THREE.Quaternion();

function surfaceUp(a, out) { return out.set(-Math.cos(a), -Math.sin(a), 0); }
function tangent(a, out) { return out.set(-Math.sin(a), Math.cos(a), 0); }

// orient an object sitting on the tube surface; fwd is a world direction
function orientOnSurface(obj, a, fwd) {
  surfaceUp(a, _up);
  _fwd.copy(fwd).addScaledVector(_up, -fwd.dot(_up));
  if (_fwd.lengthSq() < 1e-8) _fwd.set(0, 0, 1).addScaledVector(_up, -_up.z);
  _fwd.normalize();
  _x.crossVectors(_up, _fwd).normalize();
  _m.makeBasis(_x, _up, _fwd);
  obj.quaternion.setFromRotationMatrix(_m);
}
function placeAt(obj, z, a, h) {
  const r = CFG.R - h;
  obj.position.set(Math.cos(a) * r, Math.sin(a) * r, z);
}

// ===========================================================================
export class Enemies {
  constructor(scene, assets, effects) {
    this.scene = scene;
    this.assets = assets;
    this.fx = effects;
    this.list = [];
    this.contacts = [];
    this._buildProtos();
  }

  _buildProtos() {
    // ---- spider drone ----
    this.spiderProto = (() => {
      const g = new THREE.Group();
      const mBody = new THREE.MeshStandardMaterial({ color: 0x57222a, roughness: 0.4, metalness: 0.85 });
      const mLeg = new THREE.MeshStandardMaterial({ color: 0x31161a, roughness: 0.5, metalness: 0.8 });
      const mEye = new THREE.MeshStandardMaterial({ color: 0x30040a, emissive: 0xff2436, emissiveIntensity: 5, roughness: 0.3 });

      const body = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 9), mBody);
      body.scale.set(1, 0.6, 1.15);
      body.position.y = 0.34;

      // legs (merged, fixed spread — animated by body wiggle)
      const legGeos = [];
      for (let i = 0; i < 6; i++) {
        const th = (i / 6) * Math.PI * 2 + 0.4;
        const dir = new THREE.Vector3(Math.cos(th), -0.75, Math.sin(th)).normalize();
        const lg = new THREE.CylinderGeometry(0.02, 0.035, 0.62, 5);
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
        const m = new THREE.Matrix4().compose(
          new THREE.Vector3(Math.cos(th) * 0.24, 0.30, Math.sin(th) * 0.24).addScaledVector(dir, 0.24),
          q, new THREE.Vector3(1, 1, 1));
        lg.applyMatrix4(m);
        legGeos.push(lg);
      }
      const legs = new THREE.Mesh(mergeSimple(legGeos), mLeg);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 9), mEye);
      eye.position.set(0, 0.36, 0.3);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.03, 6, 16),
        new THREE.MeshStandardMaterial({ color: 0x220a0c, emissive: 0xff2436, emissiveIntensity: 2.2 }));
      ring.rotation.x = Math.PI / 2; ring.position.y = 0.34;
      const wig = new THREE.Group(); wig.add(body, legs, ring);
      const root = new THREE.Group(); root.add(wig, eye);   // children[0]=wig, children[1]=eye
      return root;
    })();

    // ---- peekaboo monster ----
    this.monsterProto = (() => {
      const root = new THREE.Group();
      const mBody = new THREE.MeshStandardMaterial({ color: 0xf09a34, roughness: 0.75, metalness: 0.05 });
      const mStar = new THREE.MeshStandardMaterial({ color: 0xf7b23f, roughness: 0.7, metalness: 0.05 });
      const mEyeW = new THREE.MeshStandardMaterial({ color: 0xf7f7f2, roughness: 0.25 });
      const mPupil = new THREE.MeshStandardMaterial({ color: 0x101014, roughness: 0.3 });
      const mFoot = new THREE.MeshStandardMaterial({ color: 0xd97f22, roughness: 0.8 });

      const body = new THREE.Mesh(new THREE.SphereGeometry(0.44, 20, 15), mBody);
      body.position.y = 0.46; body.scale.set(1, 0.94, 0.96);

      // star frill around the face
      const shape = new THREE.Shape();
      const spikes = 9, ro = 0.66, ri = 0.44;
      for (let i = 0; i < spikes * 2; i++) {
        const r = i % 2 === 0 ? ro : ri;
        const ang = (i / (spikes * 2)) * Math.PI * 2 + Math.PI / 2;
        const x = Math.cos(ang) * r, y = Math.sin(ang) * r;
        i === 0 ? shape.moveTo(x, y) : shape.lineTo(x, y);
      }
      shape.closePath();
      const star = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.1, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 }), mStar);
      star.position.set(0, 0.58, 0.30);

      const eyes = new THREE.Group();
      for (const s of [-1, 1]) {
        const w = new THREE.Mesh(new THREE.SphereGeometry(0.135, 14, 11), mEyeW);
        w.position.set(0.17 * s, 0.60, 0.44); w.scale.z = 0.7;
        const p = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), mPupil);
        p.position.set(0.17 * s, 0.60, 0.53);
        eyes.add(w, p);
      }

      // little tentacle feet
      const footGeos = [];
      for (let i = 0; i < 8; i++) {
        const th = (i / 8) * Math.PI * 2;
        const fg = new THREE.ConeGeometry(0.06, 0.2, 6);
        fg.rotateZ(Math.PI);                     // point down
        fg.translate(Math.cos(th) * 0.26, 0.08, Math.sin(th) * 0.26);
        footGeos.push(fg);
      }
      const feet = new THREE.Mesh(mergeSimple(footGeos), mFoot);

      root.add(body, star, eyes, feet);   // children: [body, star, eyes, feet]
      return root;
    })();

    // ---- star mine ----
    this.mineProto = (() => {
      const root = new THREE.Group();
      const shape = new THREE.Shape();
      const spikes = 8, ro = 0.5, ri = 0.2;
      for (let i = 0; i < spikes * 2; i++) {
        const r = i % 2 === 0 ? ro : ri;
        const ang = (i / (spikes * 2)) * Math.PI * 2;
        const x = Math.cos(ang) * r, y = Math.sin(ang) * r;
        i === 0 ? shape.moveTo(x, y) : shape.lineTo(x, y);
      }
      shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.16, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 1 });
      geo.translate(0, 0, -0.08);
      const mShell = new THREE.MeshStandardMaterial({ color: 0x43474f, roughness: 0.35, metalness: 0.9 });
      const mCore = new THREE.MeshStandardMaterial({ color: 0x2a0508, emissive: 0xff2030, emissiveIntensity: 5.5, roughness: 0.3 });
      const star = new THREE.Mesh(geo, mShell);
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 9), mCore);
      root.add(star, core);
      return root;
    })();
  }

  // ---- spawning ----------------------------------------------------------
  spawn(type, z, a) {
    let e = this.list.find((x) => !x.alive && x.type === type);
    if (!e) {
      e = this._create(type);
      this.list.push(e);
      this.scene.add(e.container);
    }
    e.alive = true;
    e.z = z; e.a = a;
    e.h = type === 'mine' ? 0.8 : 0;
    e.stun = 0;
    e.phase = Math.random() * 6;
    e.hitT = 0;
    e.container.visible = true;
    e.container.scale.setScalar(type === 'monster' ? 1 : 1);
    this._place(e);
    return e;
  }

  _create(type) {
    const container = new THREE.Group();
    const base = {
      type, container, alive: false, z: 0, a: 0, h: 0,
      vz: 0, va: 0, phase: 0, stun: 0, hitT: 0,
      radius: 0.8, dmg: 15, speed: 0,
    };
    if (type === 'spider') {
      const model = this.spiderProto.clone(true);
      container.add(model);
      Object.assign(base, { model, speed: CFG.SPIDER_SPD, radius: 0.85, dmg: 15, hp: 1 });
    } else if (type === 'monster') {
      const model = this.monsterProto.clone(true);
      container.add(model);
      Object.assign(base, { model, speed: CFG.MONSTER_SPD, radius: 1.0, dmg: 20, hp: 2, hop: 0 });
    } else if (type === 'mine') {
      const model = this.mineProto.clone(true);
      container.add(model);
      Object.assign(base, { model, speed: CFG.MINE_SPD, radius: 0.7, dmg: 30, hp: 1, drift: Math.random() * 6 });
    } else if (type === 'robot') {
      const { inner, gait } = this._makeRobot();
      container.add(inner);
      Object.assign(base, { model: inner, gait, speed: CFG.ROBOT_SPD, radius: 1.15, dmg: 25, hp: 3 });
    }
    return base;
  }

  // Build a correctly-oriented, auto-scaled robot with runtime-computed gait axes.
  _makeRobot() {
    const src = this.assets.models.robot;
    const inner = new THREE.Group();
    if (!src) {
      // fallback box-bot
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.2, 1.0),
        new THREE.MeshStandardMaterial({ color: 0x8a94a6, metalness: 0.8, roughness: 0.4 }));
      b.position.y = 0.9; inner.add(b);
      return { inner, gait: null };
    }
    const model = src.scene.clone(true);
    inner.add(model);
    inner.updateMatrixWorld(true);

    // locate joints
    const find = (re) => {
      let out = null;
      model.traverse((o) => { if (!out && re.test(o.name)) out = o; });
      return out;
    };
    const joints = {
      LF: find(/^LFUpperLeg/), RF: find(/^RFUpperLeg/),
      LB: find(/^BLUpperLeg/), BR: find(/^BRUpperLeg/),
      kLF: find(/^LFLowerLeg/), kRF: find(/^RFLowerLeg/),
      kLB: find(/^BLLowerLeg/), kBR: find(/^BRLowerLeg/),
    };
    const pelvis = find(/^Pelvis/) || model;

    // front / up in model space (world == model space at this moment)
    const wp = (o) => o.getWorldPosition(new THREE.Vector3());
    let front = new THREE.Vector3(0, 0, 1);
    if (joints.LF && joints.RF && joints.LB && joints.BR) {
      const fm = wp(joints.LF).add(wp(joints.RF)).multiplyScalar(0.5);
      const bm = wp(joints.LB).add(wp(joints.BR)).multiplyScalar(0.5);
      front = fm.sub(bm);
      front.y = 0;
      if (front.lengthSq() < 1e-6) front.set(0, 0, 1);
      front.normalize();
    }
    const up = new THREE.Vector3(0, 1, 0);

    // correction: modelFront → +Z, modelUp → +Y
    const z2 = front.clone();
    const y2 = up.clone();
    const x2 = new THREE.Vector3().crossVectors(y2, z2).normalize();
    const b2 = new THREE.Matrix4().makeBasis(x2, y2, z2);
    const corr = new THREE.Quaternion().setFromRotationMatrix(b2.transpose());
    inner.quaternion.copy(corr);

    // scale to ~1.9 m and rest feet on y=0
    inner.updateMatrixWorld(true);
    let box = new THREE.Box3().setFromObject(inner);
    const size = new THREE.Vector3(); box.getSize(size);
    const target = 1.9;
    const k = target / Math.max(size.y, 0.001);
    inner.scale.setScalar(k);
    inner.updateMatrixWorld(true);
    box = new THREE.Box3().setFromObject(inner);
    model.position.y -= box.min.y / k;

    // gait axes: swing legs front-back. axis was measured in the ORIGINAL
    // model space — bring it into the corrected world frame (inner.quaternion)
    // before expressing it in each joint's parent frame.
    let axis = new THREE.Vector3().crossVectors(up, front).normalize();
    if (axis.lengthSq() < 1e-6) axis.set(1, 0, 0);
    axis.applyQuaternion(corr);          // → corrected/world space
    const gait = [];
    const pairs = [
      [joints.LF, joints.kLF, 0], [joints.RF, joints.kRF, Math.PI],
      [joints.LB, joints.kLB, Math.PI], [joints.BR, joints.kBR, 0],
    ];
    for (const [hip, knee, off] of pairs) {
      if (!hip) continue;
      const parentQ = hip.parent.getWorldQuaternion(new THREE.Quaternion());
      const axisHip = axis.clone().applyQuaternion(parentQ.clone().invert());
      let axisKnee = axisHip.clone();
      if (knee) {
        const hipQ = hip.getWorldQuaternion(new THREE.Quaternion());
        axisKnee = axis.clone().applyQuaternion(hipQ.clone().invert());
      }
      gait.push({
        hip, knee, off,
        restHip: hip.quaternion.clone(),
        restKnee: knee ? knee.quaternion.clone() : null,
        axisHip, axisKnee,
        qHip: new THREE.Quaternion(), qKnee: new THREE.Quaternion(),
      });
    }
    return { inner, gait };
  }

  // ---- per-frame ---------------------------------------------------------
  _place(e) {
    placeAt(e.container, e.z, e.a, e.h);
  }

  update(dt, player, time) {
    this.contacts.length = 0;
    const pz = player.z, pa = player.a, ph = player.h;

    for (const e of this.list) {
      if (!e.alive) continue;
      const dist = surfaceDist(e.z, e.a, pz, pa, CFG.R);

      // despawn when far behind
      if (e.z < pz - 40 || dist > 70) { e.alive = false; e.container.visible = false; continue; }

      if (e.stun > 0) {
        e.stun -= dt;
        if (e.model) e.model.rotation.z = Math.sin(time * 30) * 0.06 * Math.min(1, e.stun);
        if (e.type !== 'mine') this._orient(e, dt, 0, null);
        this._place(e);
        if (e.stun <= 0 && e.model) e.model.rotation.z = 0;
        continue;
      }

      // move toward the player on the surface
      const da = shortestAngle(e.a, pa);
      const daArc = da * CFG.R;
      const dz = pz - e.z;
      const d = Math.hypot(dz, daArc) || 1e-5;
      let sp = e.speed;
      if (e.type === 'spider' && dist > 30) sp = 0;      // patrol idle until close
      if (e.type === 'robot' && dist > 34) sp = 0;
      const nx = dz / d, na = daArc / d;
      e.z += nx * sp * dt;
      e.a += ((na * sp) / CFG.R) * dt;
      e.z = Math.max(0.5, Math.min(CFG.SEG_LEN * CFG.SEG_COUNT - 0.5, e.z));

      // type-specific vertical behaviour
      if (e.type === 'mine') {
        e.drift += dt;
        e.h = 0.75 + Math.sin(e.drift * 1.7 + e.z) * 0.35;
      } else if (e.type === 'monster') {
        e.hop = (e.hop || 0) + dt * 5.2;
        e.h = Math.abs(Math.sin(e.hop)) * 0.45;
        const squash = 1 - Math.max(0, Math.sin(e.hop)) * 0.0;
        e.model.scale.y = 1 - (1 - Math.abs(Math.cos(e.hop))) * 0.12;
        e.model.scale.x = e.model.scale.z = 1 + (1 - Math.abs(Math.cos(e.hop))) * 0.06;
      } else if (e.type === 'spider') {
        e.phase += dt * (5 + sp * 1.6);
      } else if (e.type === 'robot') {
        e.moving = sp > 0.1;
        e.phase += dt * (2.2 + (e.moving ? 3.4 : 0.4));
      }

      // orientation + animation
      _v1.set(0, 0, 0);
      const fw = _v1.set(nx, 0, 0);
      // world forward = axis dir * nx + tangent * na
      fw.set(0, 0, nx).addScaledVector(tangent(e.a, _v2), na).normalize();
      this._orient(e, dt, sp, fw);

      // wiggles
      if (e.type === 'spider' && e.model) {
        const wig = e.model.children[0];
        if (wig) {
          wig.rotation.y = Math.sin(e.phase) * 0.22;
          wig.position.y = Math.abs(Math.sin(e.phase)) * 0.05;
        }
      } else if (e.type === 'monster' && e.model) {
        const star = e.model.children[1];
        if (star) star.rotation.z = Math.sin(time * 1.6 + e.z) * 0.12;
        // pupils look at the player
        const eyes = e.model.children[2];
        if (eyes) {
          _qi.copy(e.container.quaternion).invert();
          _v3.set(player.pos.x, player.pos.y, player.pos.z).sub(e.container.position).applyQuaternion(_qi);
          const rx = Math.max(-1, Math.min(1, _v3.x * 2));
          const ry = Math.max(-1, Math.min(1, _v3.y * 2));
          eyes.rotation.y = rx * 0.35;
          eyes.rotation.x = -ry * 0.3;
        }
      } else if (e.type === 'mine' && e.model) {
        e.model.rotation.z += dt * 1.4;
        e.model.rotation.x += dt * 0.8;
      } else if (e.type === 'robot' && e.gait) {
        this._gait(e, dt);
      }

      this._place(e);

      // contact with player (only when close on the surface)
      const pd = surfaceDist(e.z, e.a, pz, pa, CFG.R);
      const vh = Math.abs(e.h - ph);
      if (pd < e.radius + 0.45 && vh < 1.6) this.contacts.push(e);
    }
  }

  _orient(e, dt, sp, fwd) {
    if (!fwd) {
      // face current velocity
      fwd = _v1.set(0, 0, e.vz || 0);
      fwd.set(0, 0, 1);
    }
    orientOnSurface(e.container, e.a, fwd);
  }

  _gait(e, dt) {
    const g = e.gait;
    const amp = e.stun > 0 ? 0 : (e.moving ? 0.55 : 0.1);
    for (const leg of g) {
      const s = Math.sin(e.phase + leg.off);
      const c = Math.max(0, Math.sin(e.phase + leg.off + 1.7));
      leg.qHip.setFromAxisAngle(leg.axisHip, s * amp * 0.9);
      leg.hip.quaternion.copy(leg.restHip).premultiply(leg.qHip);
      if (leg.knee && leg.restKnee) {
        leg.qKnee.setFromAxisAngle(leg.axisKnee, c * amp * 1.1);
        leg.knee.quaternion.copy(leg.restKnee).premultiply(leg.qKnee);
      }
    }
    // body bob
    e.model.position.y = Math.abs(Math.sin(e.phase * 2)) * 0.05;
  }

  // ---- combat ------------------------------------------------------------
  // returns number of kills
  emp(playerPos, playerZ, playerA) {
    let kills = 0;
    for (const e of this.list) {
      if (!e.alive) continue;
      const d = surfaceDist(e.z, e.a, playerZ, playerA, CFG.R);
      if (d > CFG.EMP_RADIUS) continue;
      if (e.type === 'spider' || e.type === 'mine') { if (this.kill(e)) kills++; }
      else { e.stun = 3.0; }
    }
    return kills;
  }

  kill(e) {
    if (!e.alive) return false;
    e.alive = false;
    e.container.visible = false;
    const p = e.container.position;
    const color = e.type === 'monster' ? 0xffa050 : (e.type === 'robot' ? 0x66f2ff : 0xff5a4a);
    this.fx.burst(p, color, e.type === 'robot' ? 18 : 12, 5, 0.6);
    return true;
  }

  // stomp: player falling onto a spider
  tryStomp(player) {
    if (player.grounded || player.vh >= 0) return null;
    for (const e of this.list) {
      if (!e.alive || e.type === 'spider') {
        if (!e.alive) continue;
        const d = surfaceDist(e.z, e.a, player.z, player.a, CFG.R);
        if (d < 1.0 && Math.abs(e.h - player.h) < 1.1 && player.h > 0.35) {
          this.kill(e);
          player.jumpBoost(6.5);
          return e;
        }
      }
    }
    return null;
  }
}

// tiny merge helper (avoids importing BufferGeometryUtils here)
function mergeSimple(geos) {
  // all geos are non-indexed? cylinders/cones are indexed — convert
  const attrs = ['position', 'normal', 'uv'];
  let total = 0;
  const parts = geos.map((g) => (g.index ? g.toNonIndexed() : g));
  for (const g of parts) total += g.getAttribute('position').count;
  const out = new THREE.BufferGeometry();
  for (const name of attrs) {
    const ItemSize = name === 'uv' ? 2 : 3;
    const arr = new Float32Array(total * ItemSize);
    let off = 0;
    for (const g of parts) {
      const src = g.getAttribute(name);
      if (!src) continue;
      arr.set(src.array, off);
      off += src.count * ItemSize;
    }
    out.setAttribute(name, new THREE.BufferAttribute(arr, ItemSize));
  }
  out.computeBoundingSphere();
  return out;
}
