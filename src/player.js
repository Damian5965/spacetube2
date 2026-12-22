import * as THREE from 'three';
import { CFG } from './config.js';
import { wrapAngle, shortestAngle } from './mathx.js';

const _up = new THREE.Vector3();
const _t = new THREE.Vector3();
const _camF = new THREE.Vector3();
const _right = new THREE.Vector3();
const _wish = new THREE.Vector3();
const _v = new THREE.Vector3();
const _fwd = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _x = new THREE.Vector3();

// The player walks on the inner surface of the tube. Position is (z, a, h):
// z along the axis, a around the circumference, h height above the surface.
export class Player {
  constructor(totalLen) {
    this.total = totalLen;
    this.reset();
    this.orient = new THREE.Quaternion();
    this.pos = new THREE.Vector3();
    this.up = new THREE.Vector3(0, 1, 0);
    this.fwd = new THREE.Vector3(0, 0, 1);
    this.head = new THREE.Vector3();
    this.events = [];
    this._stepDist = 0;
  }

  reset() {
    this.z = 3.0;
    this.a = -Math.PI / 2;
    this.h = 0;
    this.vz = 0; this.va = 0; this.vh = 0;
    this.grounded = true;
    this.hp = CFG.MAX_HP;
    this.invuln = 0;
    this.empCd = 0;
    this.dead = false;
    this.speedNorm = 0;
    this.distance = 0;
    if (this.orient) {
      this._syncFrame();
      this._buildBasis(this.fwd.copy(this._axisFwd()));
      this.orient.copy(this._basisQuat);
    }
  }

  _axisFwd() { return new THREE.Vector3(0, 0, 1); }

  _syncFrame() {
    _up.set(-Math.cos(this.a), -Math.sin(this.a), 0);   // inward = up
    _t.set(-Math.sin(this.a), Math.cos(this.a), 0);     // tangent (a grows)
    this.up.copy(_up);
    this._t = _t.clone();
  }

  _buildBasis(fwd) {
    _x.crossVectors(this.up, fwd).normalize();
    _m.makeBasis(_x, this.up, fwd);
    this._basisQuat = this._basisQuat || new THREE.Quaternion();
    this._basisQuat.setFromRotationMatrix(_m);
  }

  // ---- queries ----------------------------------------------------------
  surfacePos(out = this.pos) {
    const r = CFG.R - this.h;
    out.set(Math.cos(this.a) * r, Math.sin(this.a) * r, this.z);
    return out;
  }

  planarVelocity(out = _v) {
    const r = Math.max(CFG.R - this.h, 0.6);
    out.set(_t.x * this.va * r, _t.y * this.va * r, this.vz);
    return out;
  }

  // ---- per-frame update -------------------------------------------------
  update(dt, cmd) {
    this.events.length = 0;
    if (this.dead) { this._syncFrame(); this.surfacePos(); return; }

    this.invuln = Math.max(0, this.invuln - dt);
    this.empCd = Math.max(0, this.empCd - dt);

    this._syncFrame();
    const up = this.up;

    // camera forward projected onto the surface tangent plane
    _camF.copy(cmd.camFwd);
    _camF.addScaledVector(up, -_camF.dot(up));
    if (_camF.lengthSq() < 1e-6) _camF.set(0, 0, 1).addScaledVector(up, -up.z);
    _camF.normalize();
    _right.crossVectors(_camF, up).normalize();   // screen-right of the view

    // desired world velocity (camera relative)
    const speed = cmd.sprint ? CFG.SPRINT : CFG.WALK;
    _wish.set(0, 0, 0)
      .addScaledVector(_camF, cmd.move.y)
      .addScaledVector(_right, cmd.move.x);
    const want = _wish.length();
    if (want > 1) _wish.multiplyScalar(1 / want);
    _wish.multiplyScalar(speed * Math.min(1, want));

    this.planarVelocity(_v);
    const grounded = this.grounded;
    const rate = grounded ? (want > 0.01 ? CFG.ACCEL : CFG.FRICTION) : CFG.AIR_ACCEL;
    const k = 1 - Math.exp(-rate * dt);
    _v.x += (_wish.x - _v.x) * k;
    _v.y += (_wish.y - _v.y) * k;
    _v.z += (_wish.z - _v.z) * k;
    if (!grounded) { const drag = Math.exp(-0.5 * dt); _v.multiplyScalar(drag); }

    // split into axis / angular
    const r = Math.max(CFG.R - this.h, 0.6);
    this.vz = _v.z;
    const tang = _v.x * _t.x + _v.y * _t.y;
    this.va = tang / r;

    // jump
    if (grounded && cmd.jump) {
      this.grounded = false;
      this.vh = CFG.JUMP_V;
      this.events.push('jump');
    }
    if (!this.grounded) {
      this.vh -= CFG.GRAV * dt;
      this.h += this.vh * dt;
      if (this.h <= 0) {
        this.h = 0;
        this.grounded = true;
        this.events.push(this.vh < -5 ? 'hardland' : 'land');
        this.vh = 0;
      }
    }

    // integrate
    const dz = this.vz * dt;
    this.z += dz;
    this.a = wrapAngle(this.a + this.va * dt);
    const planarSpeed = Math.hypot(_v.x, _v.y);
    this.speedNorm = Math.min(1, planarSpeed / CFG.SPRINT);
    if (this.grounded) {
      this.distance += Math.abs(dz);
      this._stepDist += planarSpeed * dt;
      if (this._stepDist > (cmd.sprint ? 1.5 : 1.15)) {
        this._stepDist = 0;
        this.events.push('step');
      }
    }

    // walls of the level
    if (this.z < 0.8) { this.z = 0.8; if (this.vz < 0) { this.vz = 0; this.events.push('bonk'); } }
    if (this.z > this.total - 0.8) { this.z = this.total - 0.8; if (this.vz > 0) { this.vz = 0; this.events.push('bonk'); } }

    // crate obstacles (can be jumped over)
    const obs = cmd.obstacles;
    if (obs) {
      for (let i = 0; i < obs.length; i++) {
        const o = obs[i];
        if (Math.abs(o.z - this.z) > 3 || this.h > o.h * 0.75) continue;
        const da = shortestAngle(this.a, o.a);
        const dz2 = o.z - this.z;
        const daArc = da * CFG.R;
        const d = Math.hypot(dz2, daArc);
        const minD = o.r + 0.4;
        if (d < minD && d > 1e-4) {
          const push = (minD - d);
          const nx = dz2 / d, na = daArc / d;
          this.z -= nx * push * 0.6;
          this.a = wrapAngle(this.a - (na / CFG.R) * push * 0.6);
          // kill velocity into the crate
          const vn = this.vz * nx + (this.va * CFG.R) * na;
          if (vn > 0) {
            this.vz -= vn * nx;
            this.va -= (vn * na) / CFG.R;
          }
        }
      }
    }

    // orientation: face movement direction (or camera when idle)
    this.planarVelocity(_v);
    const sp = Math.hypot(_v.x, _v.y);
    if (sp > 0.4) _fwd.set(_v.x / sp, _v.y / sp, 0);
    else _fwd.copy(_camF);
    _fwd.addScaledVector(up, -_fwd.dot(up));
    if (_fwd.lengthSq() < 1e-6) _fwd.set(0, 0, 1);
    _fwd.normalize();
    this.fwd.copy(_fwd);
    this._buildBasis(_fwd);
    this.orient.slerp(this._basisQuat, 1 - Math.exp(-CFG.TURN * dt));

    this.surfacePos();
    this.head.copy(this.pos).addScaledVector(up, 1.45);
  }

  // ---- combat -----------------------------------------------------------
  damage(amount) {
    if (this.invuln > 0 || this.dead) return false;
    this.hp = Math.max(0, this.hp - amount);
    this.invuln = CFG.INVULN;
    this.events.push('hurt');
    if (this.hp <= 0) { this.dead = true; this.events.push('die'); }
    return true;
  }

  heal(v) { this.hp = Math.min(CFG.MAX_HP, this.hp + v); }

  useEmp() {
    if (this.empCd > 0 || this.dead) return false;
    this.empCd = CFG.EMP_COOLDOWN;
    this.events.push('emp');
    return true;
  }

  // knockback in a world direction
  impulse(dir, force) {
    const r = Math.max(CFG.R - this.h, 0.6);
    this.vz += dir.z * force;
    const tang = dir.x * _t.x + dir.y * _t.y;
    this.va += (tang * force) / r;
  }

  jumpBoost(v) { this.grounded = false; this.vh = v; }
}
