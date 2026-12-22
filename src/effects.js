import * as THREE from 'three';

function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 1, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.4, 'rgba(255,255,255,0.5)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Sprite-particle pool: EMP shockwaves, sparks, dust, pickup pops.
export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.tex = glowTexture();
    this.pool = [];
    this.max = 120;
    for (let i = 0; i < this.max; i++) {
      const m = new THREE.SpriteMaterial({
        map: this.tex, transparent: true, depthWrite: false,
        blending: THREE.AdditiveBlending, color: 0xffffff, opacity: 0,
      });
      const s = new THREE.Sprite(m);
      s.visible = false;
      scene.add(s);
      this.pool.push({ s, life: 0, ttl: 1, vel: new THREE.Vector3(), size0: 1, size1: 2, grav: 0, fade: 1 });
    }
    this.idx = 0;

    // EMP shockwave sphere
    this.shockMat = new THREE.MeshBasicMaterial({
      color: 0x59f0ff, transparent: true, opacity: 0, wireframe: true,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    });
    this.shock = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), this.shockMat);
    this.shock.visible = false;
    scene.add(this.shock);
    this.shockT = 0;
  }

  _spawn(pos, color, n, speed, size, ttl, grav = 0) {
    for (let i = 0; i < n; i++) {
      const p = this.pool[this.idx = (this.idx + 1) % this.max];
      p.s.visible = true;
      p.s.position.copy(pos);
      p.s.material.color.set(color);
      p.s.material.opacity = 1;
      p.life = 0; p.ttl = ttl * (0.6 + Math.random() * 0.7);
      p.vel.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5)
        .normalize().multiplyScalar(speed * (0.4 + Math.random()));
      p.size0 = size * 0.5; p.size1 = size;
      p.grav = grav;
      p.s.scale.setScalar(p.size0);
    }
  }

  burst(pos, color = 0xffa050, n = 10, speed = 4, size = 0.5) {
    this._spawn(pos, color, n, speed, size, 0.55);
  }
  dust(pos, n = 5) {
    this._spawn(pos, 0xcfd8e6, n, 1.6, 0.42, 0.5, -1);
  }
  sparks(pos, n = 8) {
    this._spawn(pos, 0x66f2ff, n, 5, 0.34, 0.5, -4);
  }
  pickup(pos) {
    this._spawn(pos, 0x7dff9a, 12, 3.4, 0.5, 0.6, -2);
  }

  emp(pos, radius) {
    this.shock.visible = true;
    this.shock.position.copy(pos);
    this.shockT = 0;
    this.shockR = radius;
    this.shockMat.opacity = 0.9;
    this.shock.scale.setScalar(0.3);
    this._spawn(pos, 0x8ff8ff, 22, 8, 0.5, 0.7);
  }

  update(dt) {
    for (const p of this.pool) {
      if (!p.s.visible) continue;
      p.life += dt;
      const t = p.life / p.ttl;
      if (t >= 1) { p.s.visible = false; p.s.material.opacity = 0; continue; }
      p.vel.y += p.grav * dt;
      p.s.position.addScaledVector(p.vel, dt);
      p.s.scale.setScalar(p.size0 + (p.size1 - p.size0) * t);
      p.s.material.opacity = 1 - t * t;
    }
    if (this.shock.visible) {
      this.shockT += dt;
      const t = this.shockT / 0.45;
      if (t >= 1) { this.shock.visible = false; }
      else {
        this.shock.scale.setScalar(0.3 + this.shockR * t);
        this.shockMat.opacity = 0.9 * (1 - t);
      }
    }
  }
}
