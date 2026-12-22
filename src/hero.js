import * as THREE from 'three';

// ---------------------------------------------------------------------------
// The hero: a procedural sci-fi soldier in an orange suit with glowing
// magnetic boots and a teal spine light (matches the visual refs).
// Fully rigged with named joints and animated procedurally — but if a
// hero.glb is dropped into assets/models/ it is used instead and any
// embedded animation clips are mapped to the same states.
// ---------------------------------------------------------------------------

const ORANGE = 0xd97f33;
const ORANGE_DK = 0xa85e1e;
const SUIT = 0x24272e;
const SUIT_DK = 0x17191e;
const TEAL = 0x2ee6c8;
const BOOT = 0xffb340;

function mat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.35, ...opts });
}
function box(w, h, d, material) {
  const g = new THREE.BoxGeometry(w, h, d, 1, 1, 1);
  // slight bevel look via normals — keep simple boxes, they read well
  const m = new THREE.Mesh(g, material);
  m.castShadow = false; m.receiveShadow = false;
  return m;
}

export function createHero(assets) {
  if (assets && assets.models && assets.models.hero) return createGltfHero(assets.models.hero);
  return createProceduralHero();
}

// ---------------------------------------------------------------------------
function createProceduralHero() {
  const root = new THREE.Group();
  root.name = 'hero';

  const mArmor = mat(ORANGE, { roughness: 0.45, metalness: 0.45 });
  const mArmorDk = mat(ORANGE_DK, { roughness: 0.5, metalness: 0.5 });
  const mSuit = mat(SUIT, { roughness: 0.85, metalness: 0.1 });
  const mSuitDk = mat(SUIT_DK, { roughness: 0.9, metalness: 0.05 });
  const mDark = mat(0x111318, { roughness: 0.4, metalness: 0.7 });
  const mVisor = new THREE.MeshStandardMaterial({
    color: 0x0a1018, roughness: 0.08, metalness: 0.9,
    emissive: 0x0e3a44, emissiveIntensity: 0.7,
  });
  const mTeal = new THREE.MeshStandardMaterial({
    color: TEAL, emissive: TEAL, emissiveIntensity: 2.4, roughness: 0.3, metalness: 0,
  });
  const mBootGlow = new THREE.MeshStandardMaterial({
    color: BOOT, emissive: BOOT, emissiveIntensity: 3.0, roughness: 0.4, metalness: 0,
  });

  // ---------- skeleton ----------
  const hips = new THREE.Group(); hips.position.y = 1.01; root.add(hips);

  const spine = new THREE.Group(); hips.add(spine);
  const chest = new THREE.Group(); chest.position.y = 0.30; spine.add(chest);
  const neck = new THREE.Group(); neck.position.y = 0.20; chest.add(neck);
  const head = new THREE.Group(); head.position.y = 0.10; neck.add(head);

  const mkArm = (side) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(0.235 * side, 0.13, 0);
    chest.add(shoulder);
    const upper = new THREE.Group(); shoulder.add(upper);
    const elbow = new THREE.Group(); elbow.position.y = -0.27; upper.add(elbow);
    const fore = new THREE.Group(); elbow.add(fore);
    const wrist = new THREE.Group(); wrist.position.y = -0.25; fore.add(wrist);
    return { shoulder, upper, elbow, fore, wrist };
  };
  const mkLeg = (side) => {
    const hip = new THREE.Group();
    hip.position.set(0.115 * side, -0.02, 0);
    hips.add(hip);
    const thigh = new THREE.Group(); hip.add(thigh);
    const knee = new THREE.Group(); knee.position.y = -0.44; thigh.add(knee);
    const shin = new THREE.Group(); knee.add(shin);
    const ankle = new THREE.Group(); ankle.position.y = -0.42; shin.add(ankle);
    return { hip, thigh, knee, shin, ankle };
  };
  // note: limbs are symmetric — anatomical left/right side doesn't matter visually
  const armL = mkArm(+1), armR = mkArm(-1);
  const legL = mkLeg(+1), legR = mkLeg(-1);

  // ---------- geometry: torso ----------
  const pelvis = box(0.34, 0.20, 0.24, mSuit); pelvis.position.y = 0.02; hips.add(pelvis);
  const belt = box(0.37, 0.07, 0.26, mDark); belt.position.y = 0.12; hips.add(belt);

  const abdomen = box(0.30, 0.24, 0.21, mSuitDk); abdomen.position.y = 0.12; spine.add(abdomen);
  const chestPlate = box(0.40, 0.34, 0.26, mArmor); chestPlate.position.y = 0.14; chest.add(chestPlate);
  const chestPlate2 = box(0.30, 0.14, 0.28, mArmorDk); chestPlate2.position.y = 0.30; chest.add(chestPlate2);
  const collar = box(0.30, 0.08, 0.22, mDark); collar.position.y = 0.34; chest.add(collar);

  // backpack with teal spine strip (signature of the refs)
  const pack = box(0.32, 0.40, 0.14, mArmorDk); pack.position.set(0, 0.16, -0.19); chest.add(pack);
  const strip = box(0.055, 0.34, 0.02, mTeal); strip.position.set(0, 0.16, -0.265); chest.add(strip);
  const packTop = box(0.20, 0.06, 0.10, mDark); packTop.position.set(0, 0.38, -0.18); chest.add(packTop);

  // shoulder pads
  for (const s of [+1, -1]) {
    const pad = box(0.16, 0.13, 0.20, mArmor);
    pad.position.set(0.02, 0.05, 0); (s > 0 ? armL : armR).shoulder.add(pad);
  }

  // ---------- head ----------
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.155, 24, 18), mArmor);
  helmet.scale.set(1, 1.05, 1.08); helmet.position.y = 0.10; head.add(helmet);
  // phi patch centred at phi=π/2 → faces +Z (the front of the head)
  const visor = new THREE.Mesh(new THREE.SphereGeometry(0.137, 24, 16, Math.PI * 0.28, Math.PI * 0.44, Math.PI * 0.30, Math.PI * 0.42), mVisor);
  visor.position.y = 0.10; visor.scale.set(1.06, 1.02, 1.12); head.add(visor);
  const helmStripe = box(0.05, 0.10, 0.05, mTeal); helmStripe.position.set(0, 0.22, 0.05); head.add(helmStripe);

  // ---------- arms ----------
  for (const A of [armL, armR]) {
    const up = box(0.13, 0.26, 0.14, mSuit); up.position.y = -0.13; A.upper.add(up);
    const upPad = box(0.15, 0.14, 0.15, mArmor); upPad.position.y = -0.05; A.upper.add(upPad);
    const el = box(0.115, 0.24, 0.12, mSuitDk); el.position.y = -0.12; A.fore.add(el);
    const glove = box(0.12, 0.12, 0.13, mArmorDk); glove.position.y = -0.28; A.fore.add(glove);
    const knuckle = box(0.10, 0.05, 0.05, mDark); knuckle.position.set(0, -0.30, 0.05); A.fore.add(knuckle);
  }

  // ---------- legs ----------
  for (const L of [legL, legR]) {
    const th = box(0.165, 0.40, 0.18, mSuit); th.position.y = -0.21; L.thigh.add(th);
    const thPad = box(0.18, 0.18, 0.19, mArmor); thPad.position.y = -0.10; L.thigh.add(thPad);
    const sh = box(0.14, 0.38, 0.15, mSuitDk); sh.position.y = -0.20; L.shin.add(sh);
    const shinGuard = box(0.15, 0.22, 0.16, mArmorDk); shinGuard.position.set(0, -0.14, 0.015); L.shin.add(shinGuard);
    // magnetic boot
    const boot = box(0.17, 0.10, 0.30, mDark); boot.position.set(0, -0.04, 0.05); L.ankle.add(boot);
    const sole = box(0.15, 0.03, 0.27, mBootGlow); sole.position.set(0, -0.10, 0.05); L.ankle.add(sole);
    const toe = box(0.15, 0.06, 0.08, mArmorDk); toe.position.set(0, -0.05, 0.20); L.ankle.add(toe);
  }

  // ---------- state ----------
  const state = {
    t: 0, phase: 0, mode: 'idle',
    pose: null, // current blended values
  };
  const target = {};
  const cur = {};
  const RATE = 11;

  function setTarget(dt, opts) {
    const { mode, speedNorm = 0, grounded = true, t } = opts;
    const s = speedNorm;
    if (!grounded) {
      target.thighL = -0.75; target.thighR = -0.55;
      target.shinL = 1.35; target.shinR = 1.05;
      target.armL = 0.85; target.armR = 0.75;
      target.elbL = -0.5; target.elbR = -0.6;
      target.spineX = 0.16; target.spineY = 0; target.spineZ = 0;
      target.headX = -0.1;
      target.hipY = 0.92; target.hipRoll = 0; target.hipBob = 0;
    } else if (mode === 'run') {
      const p = state.phase;
      const swing = Math.sin(p);
      target.thighL = swing * 0.95;
      target.thighR = -swing * 0.95;
      target.shinL = Math.max(0, Math.sin(p - 1.9)) * 1.35 + 0.12;
      target.shinR = Math.max(0, Math.sin(p - 1.9 + Math.PI)) * 1.35 + 0.12;
      target.armL = -swing * 0.75 * (0.5 + 0.5 * s);
      target.armR = swing * 0.75 * (0.5 + 0.5 * s);
      target.elbL = -0.75 - 0.35 * Math.abs(swing);
      target.elbR = -0.75 - 0.35 * Math.abs(swing);
      target.spineX = 0.14 + 0.14 * s;
      target.spineY = Math.sin(p) * 0.07;
      target.spineZ = Math.cos(p) * 0.05;
      target.headX = -0.10 - 0.06 * s;
      target.hipY = 1.01;
      target.hipRoll = Math.cos(p) * 0.05;
      target.hipBob = Math.abs(Math.sin(p)) * 0.05;
    } else {
      // idle
      const b = Math.sin(t * 1.7);
      target.thighL = 0.02; target.thighR = -0.02;
      target.shinL = 0.05; target.shinR = 0.05;
      target.armL = -0.12 + b * 0.03; target.armR = -0.12 - b * 0.03;
      target.elbL = -0.35; target.elbR = -0.35;
      target.spineX = 0.03 + b * 0.015;
      target.spineY = Math.sin(t * 0.8) * 0.03;
      target.spineZ = 0;
      target.headX = b * 0.02;
      target.hipY = 1.01;
      target.hipRoll = 0;
      target.hipBob = b * 0.008;
    }
  }

  function apply(dt) {
    const k = 1 - Math.exp(-RATE * dt);
    for (const key in target) {
      if (cur[key] === undefined) cur[key] = target[key];
      cur[key] += (target[key] - cur[key]) * k;
    }
    legL.thigh.rotation.x = cur.thighL;
    legR.thigh.rotation.x = cur.thighR;
    legL.shin.rotation.x = cur.shinL;
    legR.shin.rotation.x = cur.shinR;
    armL.upper.rotation.x = cur.armL;
    armR.upper.rotation.x = cur.armR;
    armL.upper.rotation.z = 0.10;
    armR.upper.rotation.z = -0.10;
    armL.fore.rotation.x = cur.elbL;
    armR.fore.rotation.x = cur.elbR;
    spine.rotation.x = cur.spineX;
    spine.rotation.y = cur.spineY;
    spine.rotation.z = cur.spineZ;
    neck.rotation.x = cur.headX;
    hips.position.y = cur.hipY + cur.hipBob;
    hips.rotation.z = cur.hipRoll;
    // pulse the boot glow a little while running
    mBootGlow.emissiveIntensity = 2.4 + Math.sin(state.t * 9) * 0.5;
  }

  const api = {
    group: root,
    height: 1.72,
    procedural: true,
    update(dt, opts = {}) {
      state.t += dt;
      const speedNorm = opts.speedNorm || 0;
      const mode = !opts.grounded ? 'air' : (speedNorm > 0.05 ? 'run' : 'idle');
      state.mode = mode;
      if (mode === 'run') state.phase += dt * (7 + 9 * speedNorm) * (0.6 + 0.4 * speedNorm);
      else state.phase += dt * 2;
      setTarget(dt, { ...opts, mode, speedNorm });
      apply(dt);
    },
    // world-space foot positions (for step sounds / dust)
    footWorld(i, out) {
      const L = i === 0 ? legL : legR;
      L.ankle.getWorldPosition(out);
      return out;
    },
  };
  return api;
}

// ---------------------------------------------------------------------------
// Optional: use a user-provided hero.glb (e.g. exported from Action Forge).
// Plays embedded clips mapped to states by name; falls back to spinning in place.
// ---------------------------------------------------------------------------
function createGltfHero(gltf) {
  const root = new THREE.Group();
  const model = gltf.scene;
  root.add(model);

  // normalise scale to ~1.72 m tall
  const box = new THREE.Box3().setFromObject(model);
  const size = new THREE.Vector3(); box.getSize(size);
  const h = size.y || 1;
  const k = 1.72 / h;
  model.scale.setScalar(k);
  box.setFromObject(model);
  model.position.y -= box.min.y;   // feet on y=0

  const mixer = new THREE.AnimationMixer(model);
  const clips = gltf.animations || [];
  const find = (...names) =>
    clips.find((c) => names.some((n) => c.name.toLowerCase().includes(n)));
  const idle = find('idle', 'stand', 'breath') || clips[0];
  const run = find('run', 'sprint', 'jog', 'walk') || idle;
  const jump = find('jump', 'fall', 'air') || run;
  const actions = {};
  if (idle) actions.idle = mixer.clipAction(idle);
  if (run) actions.run = mixer.clipAction(run);
  if (jump) actions.jump = mixer.clipAction(jump);
  let current = null;
  function play(name) {
    const a = actions[name] || actions.idle;
    if (!a || a === current) return;
    if (current) current.fadeOut(0.2);
    a.reset().fadeIn(0.2).play();
    current = a;
  }
  play('idle');

  return {
    group: root,
    height: 1.72,
    procedural: false,
    update(dt, opts = {}) {
      mixer.update(dt);
      const mode = !opts.grounded ? 'jump' : ((opts.speedNorm || 0) > 0.05 ? 'run' : 'idle');
      play(mode);
    },
    footWorld(i, out) {
      out.setFromMatrixPosition(root.matrixWorld);
      return out;
    },
  };
}
