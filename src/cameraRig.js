import * as THREE from 'three';
import { CFG } from './config.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// Third-person camera that lives in the tube's rotating surface frame:
// its "up" is the direction the hero considers up (even on the ceiling).
export class CameraRig {
  constructor(camera) {
    this.cam = camera;
    this.yawVec = new THREE.Vector3(0, 0, -1);   // horizontal look dir (⊥ up)
    this.pitch = 0.10;
    this.pos = new THREE.Vector3(0, 0, -6);
    this._target = new THREE.Vector3();
    this._desired = new THREE.Vector3();
    this._up = new THREE.Vector3(0, 1, 0);
    this._dir = new THREE.Vector3();
    this._behind = new THREE.Vector3();
    this._init = false;
    this.idleT = 0;
  }

  update(dt, look, player) {
    const up = player.up;

    // mouse look
    this.yawVec.applyAxisAngle(up, -look.x * CFG.CAM_SENS);
    this.pitch = clamp(this.pitch + look.y * CFG.CAM_SENS, CFG.CAM_PITCH_MIN, CFG.CAM_PITCH_MAX);
    this.yawVec.addScaledVector(up, -this.yawVec.dot(up));
    if (this.yawVec.lengthSq() < 1e-6) this.yawVec.set(0, 0, 1);
    this.yawVec.normalize();

    // soft auto-behind when the mouse rests
    if (Math.abs(look.x) < 0.01 && player.speedNorm > 0.05) {
      this.idleT += dt;
      if (this.idleT > 0.9) {
        this._behind.copy(player.fwd);   // camera looks where the hero faces → sits behind
        this._behind.addScaledVector(up, -this._behind.dot(up));
        if (this._behind.lengthSq() > 1e-6) {
          this._behind.normalize();
          this.yawVec.lerp(this._behind, 1 - Math.exp(-1.4 * dt)).normalize();
        }
      }
    } else this.idleT = 0;

    if (!this._init) {
      this.yawVec.copy(player.fwd);
      this.yawVec.addScaledVector(up, -this.yawVec.dot(up)).normalize();
      this._init = true;
    }

    // look direction with pitch
    this._dir.copy(this.yawVec).multiplyScalar(Math.cos(this.pitch));
    this._dir.addScaledVector(up, -Math.sin(this.pitch));   // pitch>0 → look down
    this._dir.normalize();

    // desired camera position: behind the hero along the view dir
    this._target.copy(player.head);
    this._desired.copy(this._target)
      .addScaledVector(this._dir, -CFG.CAM_DIST)
      .addScaledVector(up, 0.45);

    // keep the camera inside the tube
    const rad = Math.hypot(this._desired.x, this._desired.y);
    const maxR = CFG.R - 0.35;
    if (rad > maxR) { this._desired.x *= maxR / rad; this._desired.y *= maxR / rad; }
    this._desired.z = clamp(this._desired.z, 0.3, player.total - 0.3);

    const k = 1 - Math.exp(-14 * dt);
    this.pos.lerp(this._desired, k);
    this._up.lerp(up, 1 - Math.exp(-8 * dt)).normalize();

    this.cam.position.copy(this.pos);
    this.cam.up.copy(this._up);
    this.cam.lookAt(this._target);
  }

  // direction the camera is looking (for camera-relative movement)
  forward(out) { return out.copy(this._dir); }
}
