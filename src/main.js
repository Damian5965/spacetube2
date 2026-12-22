import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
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
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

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
  const clock = new THREE.Clock();
  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    game.update(dt);
    composer.render();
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
