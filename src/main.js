import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

// Итоговый пасс: база + glow, затем ACES-тонмаппинг и sRGB.
// Заменяет OutputPass, потому что на части драйверов (SwiftShader / софт-GL)
// аддитивное смешивание в half-float буфер EffectComposer не работает —
// финальный blend UnrealBloomPass затирал сцену чёрным и экран гас.
const FinalShader = {
  uniforms: {
    tDiffuse: { value: null },
    tGlow: { value: null },
    glowStrength: { value: 0.75 },
    toneMappingExposure: { value: 1 },
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform sampler2D tGlow;
    uniform float glowStrength;
    // чанки tonemapping_pars_fragment / colorspace_pars_fragment три.js
    // сам подставляет в префикс ShaderMaterial — включать их здесь нельзя
    varying vec2 vUv;
    void main() {
      vec4 base = texture2D(tDiffuse, vUv);
      vec3 glow = texture2D(tGlow, vUv).rgb;
      // NaN/Inf guard: NaN проваливает самосравнение, ±Inf выходит за 1e10
      if (!(glow.x >= -1e10 && glow.x <= 1e10)) glow.x = 0.0;
      if (!(glow.y >= -1e10 && glow.y <= 1e10)) glow.y = 0.0;
      if (!(glow.z >= -1e10 && glow.z <= 1e10)) glow.z = 0.0;
      gl_FragColor = vec4(base.rgb + glow * glowStrength, base.a);
      #ifdef ACES_FILMIC_TONE_MAPPING
        gl_FragColor.rgb = ACESFilmicToneMapping(gl_FragColor.rgb);
      #endif
      #ifdef SRGB_TRANSFER
        gl_FragColor = sRGBTransferOETF(gl_FragColor);
      #endif
    }`,
};
import { Assets } from './assets.js';
import { Game } from './game.js';
import { Input } from './input.js';

async function init() {
  const app = document.getElementById('app');
  const hud = { loading: (p, t) => {
    document.getElementById('loadFill').style.width = `${Math.round(p * 100)}%`;
    if (t) document.getElementById('loadText').textContent = t;
  }};

  // ---------- renderer ----------
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  app.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(74, innerWidth / innerHeight, 0.1, 1600);
  camera.position.set(0, -2, -4);

  // ---------- postprocessing ----------
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.55, 0.5, 0.82);
  // Гасим финальный blend bloom: на софт-GL он затирает буфер сцены чёрным.
  // Glow остаётся в собственной RT bloom'а и складывается с базой в FinalPass.
  bloom.blendMaterial.colorWrite = false;
  // На софт-GL half-float RT bloom'а отдаёт NaN при линейной фильтрации —
  // NaN в аддитивном сложении гасит весь пиксель. Меняем внутренние RT
  // на 8 бит: для glow точности хватает, а Inf/NaN фиксированный формат не хранит.
  for (const rt of [bloom.renderTargetBright, ...bloom.renderTargetsHorizontal, ...bloom.renderTargetsVertical]) {
    rt.texture.type = THREE.UnsignedByteType;
  }
  composer.addPass(bloom);
  const finalPass = new ShaderPass(FinalShader);
  finalPass.material.defines = { ACES_FILMIC_TONE_MAPPING: '', SRGB_TRANSFER: '' };
  finalPass.material.needsUpdate = true;
  finalPass.uniforms.tGlow.value = bloom.renderTargetsHorizontal[0].texture;
  finalPass.uniforms.toneMappingExposure.value = renderer.toneMappingExposure;
  composer.addPass(finalPass);

  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
    composer.setSize(innerWidth, innerHeight);
  });

  // ---------- assets ----------
  hud.loading(0.02, 'Загрузка модулей…');
  const assets = await new Assets((p, label) => hud.loading(0.02 + p * 0.96, `Загрузка: ${label}`)).loadAll();
  hud.loading(1, 'Готово');

  // ---------- game ----------
  const input = new Input(renderer.domElement);
  const game = new Game({ scene, camera, renderer, assets, input });
  window.__game = game;   // debug handle

  // menu backdrop: render the tube with a drifting camera
  game.hud.show('scrMenu');

  // ---------- loop ----------
  window.__dbg = { renderer, composer, scene, camera, game, bypass: false };
  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    game.update(dt);
    finalPass.uniforms.toneMappingExposure.value = renderer.toneMappingExposure;
    if (window.__dbg.bypass) renderer.render(scene, camera);
    else composer.render();
  }
  requestAnimationFrame(frame);

  // hide loading once first frame is up
  requestAnimationFrame(() => {
    setTimeout(() => document.getElementById('scrLoad').classList.add('hidden'), 350);
  });
}

init().catch((e) => {
  console.error(e);
  const el = document.getElementById('loadText');
  if (el) el.textContent = 'Ошибка: ' + e.message;
});
