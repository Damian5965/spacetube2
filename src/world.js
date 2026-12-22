import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CFG, THEMES } from './config.js';

const R = CFG.R;
const SEG = CFG.SEG_LEN;
const N = CFG.SEG_COUNT;
export const TOTAL_LEN = N * SEG;

// deterministic PRNG so every run builds the same world
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// matrix that places something on the tube surface: local +Y = inward, local +Z = along tube
function surfaceMatrix(angle, radius, z) {
  const inward = new THREE.Vector3(-Math.cos(angle), -Math.sin(angle), 0);
  const zAxis = new THREE.Vector3(0, 0, 1);
  const xAxis = new THREE.Vector3().crossVectors(inward, zAxis);
  const m = new THREE.Matrix4().makeBasis(xAxis, inward, zAxis);
  m.setPosition(Math.cos(angle) * radius, Math.sin(angle) * radius, z);
  return m;
}
// works for both Object3D and BufferGeometry
function placeOnSurface(obj, angle, radius, z) {
  const m = surfaceMatrix(angle, radius, z);
  if (obj.isObject3D) {
    obj.position.setFromMatrixPosition(m);
    obj.quaternion.setFromRotationMatrix(m);
  } else {
    obj.applyMatrix4(m);
  }
}

function canvasTexture(w, h, draw, repeatX = 1, repeatY = 1) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function hazardTexture() {
  return canvasTexture(128, 64, (g, w, h) => {
    g.fillStyle = '#141414'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#f5b512';
    g.save(); g.translate(-h, 0); g.rotate(0);
    for (let x = 0; x < w * 2 + h; x += 32) {
      g.beginPath();
      g.moveTo(x, 0); g.lineTo(x + 16, 0); g.lineTo(x + 16 - h, h); g.lineTo(x - h, h);
      g.closePath(); g.fill();
    }
    g.restore();
  }, 1, 14);
}

function glowTexture() {
  return canvasTexture(128, 128, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.25, 'rgba(255,240,210,0.75)');
    gr.addColorStop(0.6, 'rgba(255,200,140,0.22)');
    gr.addColorStop(1, 'rgba(255,180,120,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
}

const THEME_STRIP = {
  start: 0xffb060, indus: 0xffb060, cargo: 0xffb060,
  glass: 0xfff2d8, station: 0xd6e6ff, ice: 0xbfeaff,
  neon: 0xff5ad1, end: 0xbfffee,
};

export function buildWorld(scene, assets) {
  const group = new THREE.Group();
  scene.add(group);

  const rnd = mulberry32(1337);
  const segments = [];      // {z0, z1, theme, idx}
  const obstacles = [];     // crates etc: {z, a, r, h}
  const debris = [];        // exterior pieces for slow spin

  const mMetal = new THREE.MeshStandardMaterial({ color: 0x777f8c, roughness: 0.42, metalness: 0.85 });
  const mMetalDk = new THREE.MeshStandardMaterial({ color: 0x3a3f48, roughness: 0.5, metalness: 0.8 });
  const hazardMat = new THREE.MeshStandardMaterial({
    map: hazardTexture(), roughness: 0.6, metalness: 0.4,
    emissive: 0x554400, emissiveIntensity: 0.25,
  });

  // ---------------- per-segment builder ----------------
  for (let i = 0; i < N; i++) {
    const theme = THEMES[i];
    const z0 = i * SEG, z1 = z0 + SEG, zc = z0 + SEG / 2;
    segments.push({ z0, z1, theme, idx: i });
    const seg = new THREE.Group();
    group.add(seg);
    const rr = mulberry32(1000 + i * 77);

    // --- shell ---
    const shellGeo = new THREE.CylinderGeometry(R, R, SEG, 44, 1, true);
    shellGeo.rotateX(Math.PI / 2);
    let shellMat;
    const repU = 6, repV = 3;
    switch (theme.id) {
      case 'glass':
        shellMat = new THREE.MeshPhysicalMaterial({
          color: 0x9fc4e8, transparent: true, opacity: 0.14, roughness: 0.06,
          metalness: 0.1, side: THREE.DoubleSide, depthWrite: false,
          emissive: 0x0a1420, emissiveIntensity: 0.5,
        });
        break;
      case 'station':
        shellMat = assets.materialTiled('station', 5, 2, { side: THREE.BackSide, color: 0xb9c4d6 });
        break;
      case 'ice':
        shellMat = assets.materialTiled('tube', repU, repV, {
          side: THREE.BackSide, color: 0xa8d4f0, emissive: 0x12293c, emissiveIntensity: 0.55,
        });
        break;
      case 'neon':
        shellMat = assets.materialTiled('tube', repU, repV, {
          side: THREE.BackSide, color: 0x4a3a55, emissive: 0x1a0a22, emissiveIntensity: 0.8,
        });
        break;
      default:
        shellMat = assets.materialTiled('tube', repU, repV, { side: THREE.BackSide });
    }
    const shell = new THREE.Mesh(shellGeo, shellMat);
    shell.position.z = zc;
    seg.add(shell);

    // --- ribs + struts (merged) ---
    const parts = [];
    const ribStep = 2;
    const ribStart = i === 0 ? z0 : z0 + ribStep;   // boundary ribs drawn once
    for (let z = ribStart; z <= z1 + 0.001; z += ribStep) {
      const t = new THREE.TorusGeometry(R - 0.05, theme.id === 'glass' ? 0.13 : 0.09, 6, 44);
      t.translate(0, 0, z);
      parts.push(t);
    }
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4 + Math.PI / 8;
      const b = new THREE.BoxGeometry(0.13, 0.10, SEG);
      placeOnSurface(b, a, R - 0.07, zc);
      parts.push(b);
    }
    const ribs = new THREE.Mesh(mergeGeometries(parts, false), mMetal);
    seg.add(ribs);

    // --- longitudinal emissive strips ---
    const stripColor = THEME_STRIP[theme.id] || 0xffb060;
    const stripMat = new THREE.MeshStandardMaterial({
      color: 0x0c0c0e, emissive: stripColor, emissiveIntensity: 3.6,
      roughness: 0.4, metalness: 0.2,
    });
    const strips = [];
    const stripAngles = theme.id === 'neon'
      ? [Math.PI / 4, Math.PI * 3 / 4, Math.PI * 5 / 4, Math.PI * 7 / 4, 0, Math.PI]
      : [Math.PI / 4, Math.PI * 3 / 4, Math.PI * 5 / 4, Math.PI * 7 / 4];
    for (const a of stripAngles) {
      const b = new THREE.BoxGeometry(0.5, 0.07, SEG * 0.86);
      placeOnSurface(b, a, R - 0.11, zc);
      strips.push(b);
    }
    seg.add(new THREE.Mesh(mergeGeometries(strips, false), stripMat));

    // neon accent: glowing rings
    if (theme.id === 'neon' || theme.id === 'glass') {
      const ringColor = theme.id === 'neon' ? 0x35e0ff : 0xff4fd8;
      const ringMat = new THREE.MeshStandardMaterial({
        color: 0x0a0a10, emissive: ringColor, emissiveIntensity: 4.2, roughness: 0.3,
      });
      const rings = [];
      for (let z = z0 + 2; z < z1; z += 4) {
        const t = new THREE.TorusGeometry(R - 0.12, 0.045, 6, 48);
        t.translate(0, 0, z);
        rings.push(t);
      }
      seg.add(new THREE.Mesh(mergeGeometries(rings, false), ringMat));
    }

    // --- hazard stripes near the floor (industrial) ---
    if (theme.id === 'indus' || theme.id === 'start' || theme.id === 'cargo') {
      const hz = [];
      for (const off of [-0.34, 0.34]) {
        const b = new THREE.BoxGeometry(0.5, 0.03, SEG);
        placeOnSurface(b, -Math.PI / 2 + off, R - 0.03, zc);
        hz.push(b);
      }
      seg.add(new THREE.Mesh(mergeGeometries(hz, false), hazardMat));
    }

    // --- red warning lamps (industrial / station) ---
    if (theme.id === 'indus' || theme.id === 'station' || theme.id === 'start') {
      const lampMat = new THREE.MeshStandardMaterial({
        color: 0x160406, emissive: 0xff2a3a, emissiveIntensity: 5, roughness: 0.4,
      });
      const lamps = [];
      for (const off of [-0.95, -Math.PI + 0.95]) {
        const b = new THREE.BoxGeometry(0.22, 0.09, 0.07);
        placeOnSurface(b, -Math.PI / 2 + off, R - 0.1, z0 + SEG * 0.5);
        lamps.push(b);
        const b2 = b.clone(); b2.translate(0, 0, -SEG * 0.32); lamps.push(b2);
        const b3 = b.clone(); b3.translate(0, 0, SEG * 0.32); lamps.push(b3);
      }
      seg.add(new THREE.Mesh(mergeGeometries(lamps, false), lampMat));
    }

    // --- ice crystals ---
    if (theme.id === 'ice') {
      const crys = [];
      const crystalMat = new THREE.MeshStandardMaterial({
        color: 0xbfeaff, transparent: true, opacity: 0.55, roughness: 0.12,
        metalness: 0.05, emissive: 0x2a6a9c, emissiveIntensity: 0.5,
      });
      const nC = 14;
      for (let c = 0; c < nC; c++) {
        const a = -Math.PI + rr() * Math.PI * 2;
        const h = 0.5 + rr() * 1.5;
        const geo = new THREE.ConeGeometry(0.10 + rr() * 0.16, h, 5);
        // point the cone inward (or down from the ceiling)
        const inward = new THREE.Vector3(-Math.cos(a), -Math.sin(a), 0);
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), inward);
        q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), (rr() - 0.5) * 0.7));
        const m = new THREE.Matrix4().compose(
          new THREE.Vector3(Math.cos(a) * (R - h * 0.42), Math.sin(a) * (R - h * 0.42), z0 + rr() * SEG),
          q, new THREE.Vector3(1, 1, 1));
        geo.applyMatrix4(m);
        crys.push(geo);
      }
      seg.add(new THREE.Mesh(mergeGeometries(crys, false), crystalMat));
    }

    // --- station: pipes + door ---
    if (theme.id === 'station') {
      const pipes = [];
      for (const off of [-1.15, 1.15]) {
        const c = new THREE.CylinderGeometry(0.13, 0.13, SEG, 10);
        c.rotateX(Math.PI / 2);
        placeOnSurface(c, -Math.PI / 2 + off, R - 0.26, zc);
        pipes.push(c);
        const c2 = new THREE.CylinderGeometry(0.08, 0.08, SEG, 8);
        c2.rotateX(Math.PI / 2);
        placeOnSurface(c2, -Math.PI / 2 + off + 0.12, R - 0.24, zc);
        pipes.push(c2);
      }
      seg.add(new THREE.Mesh(mergeGeometries(pipes, false), mMetalDk));

      // bulkhead door on the right wall
      const doorGroup = new THREE.Group();
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.2, 2.6), mMetalDk);
      door.position.set(0, 0, 0);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.6, 3.0), mMetal);
      frame.position.x = 0.03;
      const sign = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.28, 1.4),
        new THREE.MeshStandardMaterial({ color: 0x101418, emissive: 0xff3040, emissiveIntensity: 3.4 }));
      sign.position.set(-0.12, 1.5, 0);
      doorGroup.add(door, frame, sign);
      placeOnSurface(doorGroup, 0, R - 0.14, zc);
      seg.add(doorGroup);
    }

    // --- cargo: crates (with collision) ---
    if (theme.id === 'cargo' && assets.models.props) {
      const props = [];
      assets.models.props.scene.traverse((o) => { if (o.isMesh) props.push(o); });
      const spots = [[-0.6, z0 + 3.5], [0.35, z0 + 6.5], [-0.15, z0 + 9.5], [0.7, z0 + 12.5]];
      for (let ci = 0; ci < spots.length && ci < props.length; ci++) {
        const [offA, cz] = spots[ci];
        const src = props[ci % props.length];
        const mesh = new THREE.Mesh(src.geometry, src.material);
        const bb = new THREE.Box3().setFromObject(src);
        const size = new THREE.Vector3(); bb.getSize(size);
        const target = 0.85 + rr() * 0.5;
        const k = target / Math.max(size.x, size.y, size.z);
        mesh.scale.setScalar(k);
        const a = -Math.PI / 2 + offA;
        // rest on the curved floor
        const lift = target * 0.5 / Math.cos(offA) * 0.92;
        mesh.position.set(Math.cos(a) * (R - lift), Math.sin(a) * (R - lift), cz);
        mesh.rotation.set(0, rr() * Math.PI, (rr() - 0.5) * 0.15);
        seg.add(mesh);
        obstacles.push({ z: cz, a, r: target * 0.62, h: target });
      }
    }
  }

  // ---------------- end caps + glows ----------------
  const startCap = new THREE.Mesh(new THREE.CircleGeometry(R * 0.995, 44),
    new THREE.MeshStandardMaterial({ color: 0x1a1e26, roughness: 0.6, metalness: 0.7, emissive: 0x0a0e14, emissiveIntensity: 1 }));
  startCap.position.z = -0.05;
  group.add(startCap);

  const endCap = new THREE.Mesh(new THREE.CircleGeometry(R * 0.995, 44),
    new THREE.MeshStandardMaterial({ color: 0xdffbf4, emissive: 0x9fffe8, emissiveIntensity: 4.5, roughness: 0.3 }));
  endCap.rotation.y = Math.PI;
  endCap.position.z = TOTAL_LEN + 0.05;
  group.add(endCap);

  const glowTex = glowTexture();
  const mkGlow = (z, color, scale) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    s.position.set(0, 0, z); s.scale.setScalar(scale);
    group.add(s); return s;
  };
  const startGlow = mkGlow(0.4, 0xffc890, 7);
  const endGlow = mkGlow(TOTAL_LEN - 0.4, 0xcfffee, 11);

  // ---------------- space environment ----------------
  const env = new THREE.Group();
  scene.add(env);

  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(620, 40, 24),
    new THREE.MeshBasicMaterial({ map: assets.textures.space || null, side: THREE.BackSide, fog: false, depthWrite: false, depthTest: false })
  );
  sky.renderOrder = -10;
  env.add(sky);

  const PLANET_POS = new THREE.Vector3(-420, -540, 560);
  const planet = new THREE.Mesh(
    new THREE.SphereGeometry(235, 48, 32),
    new THREE.MeshStandardMaterial({
      map: assets.textures.planet || null, roughness: 0.95, metalness: 0, fog: false,
      emissive: 0x0b1424, emissiveIntensity: 0.5,
    })
  );
  planet.position.copy(PLANET_POS);
  env.add(planet);

  // atmosphere rim
  const atmo = new THREE.Mesh(
    new THREE.SphereGeometry(249, 48, 32),
    new THREE.ShaderMaterial({
      transparent: true, side: THREE.BackSide, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
      uniforms: { c: { value: new THREE.Color(0x5aa8ff) } },
      vertexShader: `varying vec3 vN; varying vec3 vP;
        void main(){ vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position,1.); vP = mv.xyz;
        gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec3 vN; varying vec3 vP; uniform vec3 c;
        void main(){ float f = pow(clamp(dot(normalize(vN), normalize(-vP)), 0., 1.), 2.2);
        gl_FragColor = vec4(c, 1.) * f * 1.6; }`,
    })
  );
  atmo.position.copy(PLANET_POS);
  env.add(atmo);

  // ---------------- exterior debris (station pieces + rocks) ----------------
  if (assets.models.station) {
    const pieces = [];
    assets.models.station.scene.traverse((o) => { if (o.isMesh) pieces.push(o); });
    assets.models.station.scene.updateMatrixWorld(true);
    for (let i = 0; i < pieces.length; i++) {
      const src = pieces[i];
      const geo = src.geometry.clone();
      geo.computeBoundingBox();
      geo.center();
      const size = new THREE.Vector3(); geo.boundingBox.getSize(size);
      const maxDim = Math.max(size.x, size.y, size.z) || 1;
      const target = 7 + rnd() * 22;
      const k = target / maxDim;
      const mat = (Array.isArray(src.material) ? src.material[0] : src.material).clone();
      mat.fog = false;
      const mesh = new THREE.Mesh(geo, mat);
      mesh.scale.setScalar(k);
      const a = rnd() * Math.PI * 2;
      const rad = 15 + rnd() * 40;
      const z = -20 + rnd() * (TOTAL_LEN + 40);
      mesh.position.set(Math.cos(a) * rad, Math.sin(a) * rad, z);
      mesh.rotation.set(rnd() * Math.PI, rnd() * Math.PI, rnd() * Math.PI);
      env.add(mesh);
      debris.push({ mesh, spin: new THREE.Vector3((rnd() - .5) * .05, (rnd() - .5) * .05, (rnd() - .5) * .05) });
    }
  }
  // asteroid rocks
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x2c313b, roughness: 0.95, metalness: 0.1, flatShading: true, fog: false });
  for (let i = 0; i < 16; i++) {
    const geo = new THREE.IcosahedronGeometry(0.8 + rnd() * 2.4, 0);
    const mesh = new THREE.Mesh(geo, rockMat);
    const a = rnd() * Math.PI * 2;
    const rad = 13 + rnd() * 45;
    mesh.position.set(Math.cos(a) * rad, Math.sin(a) * rad, -15 + rnd() * (TOTAL_LEN + 30));
    mesh.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
    env.add(mesh);
    debris.push({ mesh, spin: new THREE.Vector3((rnd() - .5) * .1, (rnd() - .5) * .1, (rnd() - .5) * .1) });
  }

  // ---------------- lights ----------------
  scene.add(new THREE.HemisphereLight(0x46597f, 0x14100a, 0.55));
  const sun = new THREE.DirectionalLight(0xcfe2ff, 1.45);
  sun.position.copy(PLANET_POS).normalize().multiplyScalar(300);
  scene.add(sun);

  const playerLight = new THREE.PointLight(0xffc088, 55, 20, 2);
  scene.add(playerLight);
  const themeLight = new THREE.PointLight(0xffb060, 30, 30, 2);
  scene.add(themeLight);

  scene.fog = new THREE.FogExp2(0x070a10, 0.0125);

  // ---------------- runtime update ----------------
  const _fogTarget = new THREE.Color();
  const _lightTarget = new THREE.Color();
  let curThemeIdx = -1;

  function segmentAt(z) {
    const i = Math.max(0, Math.min(N - 1, Math.floor(z / SEG)));
    return segments[i];
  }

  function update(dt, ctx) {
    // debris drift
    for (const d of debris) {
      d.mesh.rotation.x += d.spin.x * dt;
      d.mesh.rotation.y += d.spin.y * dt;
      d.mesh.rotation.z += d.spin.z * dt;
    }
    planet.rotation.y += dt * 0.004;
    startGlow.material.rotation += dt * 0.1;

    // theme-sensitive light + fog
    const seg = segmentAt(ctx.z);
    const th = seg.theme;
    if (seg.idx !== curThemeIdx) {
      curThemeIdx = seg.idx;
      _fogTarget.set(th.fog);
      _lightTarget.set(th.light);
      ctx.onSegment && ctx.onSegment(seg);
    }
    scene.fog.color.lerp(_fogTarget, 1 - Math.exp(-2.5 * dt));
    themeLight.color.lerp(_lightTarget, 1 - Math.exp(-3 * dt));
    themeLight.intensity += (th.li - themeLight.intensity) * (1 - Math.exp(-3 * dt));
    themeLight.position.set(0, 0, seg.z0 + SEG * 0.5);

    // player key light follows the hero
    if (ctx.playerPos) {
      playerLight.position.copy(ctx.playerPos);
      if (ctx.playerUp) playerLight.position.addScaledVector(ctx.playerUp, 1.4);
      if (ctx.playerFwd) playerLight.position.addScaledVector(ctx.playerFwd, 2.2);
    }
    // glow pulse
    endGlow.material.opacity = 0.85 + Math.sin(performance.now() * 0.002) * 0.15;
  }

  return {
    group, env, segments, obstacles, TOTAL_LEN,
    segmentAt, update,
    themeLight, playerLight,
  };
}
