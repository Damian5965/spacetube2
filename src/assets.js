import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Central asset loader. Everything is optional-safe: if a file is missing the
// game falls back to procedural stand-ins so it always boots.
export class Assets {
  constructor(onProgress) {
    this.gltf = new GLTFLoader();
    this.tex = new THREE.TextureLoader();
    this.onProgress = onProgress || (() => {});
    this.models = {};        // name -> gltf
    this.textures = {};      // name -> texture
    this.materials = {};     // name -> material (borrowed from packs)
    this._cache = new Map(); // memo for tiled textures/materials
    this.total = 0;
    this.done = 0;
  }

  _tick(label) {
    this.done++;
    this.onProgress(Math.min(1, this.done / this.total), label);
  }

  async loadAll() {
    const jobs = [
      ['model', 'tube', './assets/models/tube.glb'],
      ['model', 'station', './assets/models/station.glb'],
      ['model', 'props', './assets/models/props.glb'],
      ['model', 'robot', './assets/models/robot.glb'],
      ['tex', 'space', './assets/img/space.jpg'],
      ['tex', 'planet', './assets/img/planet.jpg'],
      ['opt', 'hero', './assets/models/hero.glb'],
    ];
    this.total = jobs.length;
    await Promise.all(jobs.map(([kind, name, url]) => this._load(kind, name, url)));
    this._harvestMaterials();
    return this;
  }

  async _load(kind, name, url) {
    try {
      if (kind === 'opt') {
        // optional model —404 is fine
        const head = await fetch(url, { method: 'HEAD' });
        if (!head.ok) throw new Error('missing');
        this.models[name] = await this.gltf.loadAsync(url);
      } else if (kind === 'model') {
        this.models[name] = await this.gltf.loadAsync(url);
      } else {
        const t = await this.tex.loadAsync(url);
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 4;
        this.textures[name] = t;
      }
    } catch (e) {
      if (kind !== 'opt') console.warn('[assets] failed:', url, e);
      else console.info('[assets] optional model not present:', name);
    }
    this._tick(name);
  }

  // Borrow key materials out of the imported packs so our procedural geometry
  // wears the user's textures.
  _harvestMaterials() {
    const tube = this.models.tube;
    if (tube) {
      tube.scene.traverse((o) => {
        if (o.isMesh && o.material && !this.materials.tube) {
          const m = o.material.clone();
          m.side = THREE.BackSide;         // we view shells from inside
          this.materials.tube = m;
        }
      });
    }
    const station = this.models.station;
    if (station) {
      const seen = new Set();
      station.scene.traverse((o) => {
        if (o.isMesh && o.material && !seen.has(o.material.uuid)) {
          seen.add(o.material.uuid);
          const key = (o.material.name || '').toLowerCase();
          if (!this.materials.station && key.includes('wall')) this.materials.station = o.material.clone();
          if (!this.materials.stationEmissive && o.material.emissiveMap) this.materials.stationEmissive = o.material.clone();
        }
      });
      if (!this.materials.station && station.scene) {
        station.scene.traverse((o) => { if (o.isMesh && !this.materials.station) this.materials.station = o.material.clone(); });
      }
    }
    const props = this.models.props;
    if (props) {
      props.scene.traverse((o) => { if (o.isMesh && o.material && !this.materials.props) this.materials.props = o.material.clone(); });
    }
    const robot = this.models.robot;
    if (robot) {
      const seen = new Set();
      robot.scene.traverse((o) => {
        if (o.isMesh && o.material && !seen.has(o.material.uuid)) {
          seen.add(o.material.uuid);
          const key = (o.material.name || '').toLowerCase();
          if (key.includes('upper')) this.materials.robotUpper = o.material.clone();
          else this.materials.robotLower = o.material.clone();
        }
      });
    }
  }

  // returns a fresh clone of a harvested material, or a fallback
  material(name, fallbackOpts = {}) {
    const src = this.materials[name];
    if (src) {
      const m = src.clone();
      return m;
    }
    return new THREE.MeshStandardMaterial(fallbackOpts);
  }

  // Clone a texture with custom repeat (memoised — GPU-friendly)
  texClone(name, repX, repY) {
    const key = `t:${name}:${repX}:${repY}`;
    if (this._cache.has(key)) return this._cache.get(key);
    const src = this.textures[name];
    if (!src) return null;
    const t = src.clone();
    t.needsUpdate = true;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repX, repY);
    t.colorSpace = src.colorSpace;
    this._cache.set(key, t);
    return t;
  }

  // Clone a harvested material's maps with our own repeat (memoised)
  materialTiled(name, repX, repY, tweak = {}) {
    const key = `m:${name}:${repX}:${repY}:${JSON.stringify(tweak)}`;
    if (this._cache.has(key)) return this._cache.get(key);
    const src = this.materials[name];
    const m = src ? src.clone() : new THREE.MeshStandardMaterial({ color: 0x8a94a6, roughness: 0.6, metalness: 0.6 });
    const texCache = new Map();
    for (const slot of ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap']) {
      if (m[slot]) {
        const srcTex = m[slot];
        let t;
        if (texCache.has(srcTex.uuid)) t = texCache.get(srcTex.uuid);
        else {
          t = srcTex.clone();
          t.needsUpdate = true;
          t.wrapS = t.wrapT = THREE.RepeatWrapping;
          t.repeat.set(repX, repY);
          t.colorSpace = srcTex.colorSpace;
          t.channel = 0;
          texCache.set(srcTex.uuid, t);
        }
        m[slot] = t;
      }
    }
    Object.assign(m, tweak);
    m.needsUpdate = true;
    this._cache.set(key, m);
    return m;
  }
}
