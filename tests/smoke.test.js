// Node smoke test: exercises the full game logic without a browser.
// Run: npm test
import assert from 'node:assert';

// ---------------------------------------------------------------- DOM stubs
function makeEl() {
  return {
    addEventListener() {}, removeEventListener() {},
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    style: { setProperty() {}, transform: '', width: '', opacity: '' },
    textContent: '', appendChild() {},
    requestPointerLock() {},
    getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100 }; },
  };
}
const ctx2d = () => {
  const grad = { addColorStop() {} };
  return {
    fillStyle: null,
    fillRect() {}, save() {}, restore() {}, translate() {}, rotate() {},
    beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, fill() {},
    createRadialGradient() { return grad; },
  };
};
globalThis.window = globalThis;
globalThis.matchMedia = () => ({ matches: false });
globalThis.addEventListener = () => {};
globalThis.removeEventListener = () => {};
globalThis.innerWidth = 1280;
globalThis.innerHeight = 720;
globalThis.document = {
  createElement: () => ({ width: 0, height: 0, getContext: ctx2d }),
  getElementById: () => makeEl(),
  addEventListener() {},
  exitPointerLock() {},
  pointerLockElement: null,
};

// ---------------------------------------------------------------- imports
const { wrapAngle, shortestAngle, surfacePoint, surfaceDist } = await import('../src/mathx.js');
const { CFG, THEMES } = await import('../src/config.js');
const { Player } = await import('../src/player.js');
const { createHero } = await import('../src/hero.js');
const { buildWorld, TOTAL_LEN } = await import('../src/world.js');
const { Enemies } = await import('../src/enemies.js');
const { Effects } = await import('../src/effects.js');
const { Game } = await import('../src/game.js');
const { Input } = await import('../src/input.js');
const THREE = await import('three');

// ---------------------------------------------------------------- mathx
assert.ok(Math.abs(Math.abs(wrapAngle(Math.PI * 3)) - Math.PI) < 1e-9, 'wrapAngle');
assert.ok(Math.abs(shortestAngle(-3.0, 3.0)) > 0, 'shortestAngle wraps');
const sp = surfacePoint(5, -Math.PI / 2, 0, 4);
assert.ok(Math.abs(sp.x) < 1e-9 && Math.abs(sp.y + 4) < 1e-9, 'floor point');
const d = surfaceDist(0, 0, 0, Math.PI, 4);
assert.ok(Math.abs(d - Math.PI * 4) < 1e-6, 'antipodal arc');
console.log('✔ mathx');

// ---------------------------------------------------------------- player
const player = new Player(TOTAL_LEN);
const cmd = { camFwd: new THREE.Vector3(0, 0, 1), move: { x: 0, y: 0 }, sprint: false, jump: false, obstacles: null };
// walk forward 2 s
cmd.move.y = 1;
for (let i = 0; i < 120; i++) player.update(1 / 60, cmd);
assert.ok(player.z > 8, `player moved forward (z=${player.z.toFixed(2)})`);
// strafe around the tube
const a0 = player.a;
cmd.move.y = 0; cmd.move.x = 1;
for (let i = 0; i < 60; i++) player.update(1 / 60, cmd);
assert.ok(Math.abs(shortestAngle(a0, player.a)) > 0.1, 'strafe changes angle');
// jump returns to the surface
cmd.move.x = 0;
cmd.jump = true; player.update(1 / 60, cmd); cmd.jump = false;
assert.ok(!player.grounded, 'airborne after jump');
let air = 0;
for (let i = 0; i < 300; i++) { player.update(1 / 60, cmd); if (!player.grounded) air++; }
assert.ok(player.grounded && air > 20 && air < 250, `landed (air=${air} frames)`);
// damage + invulnerability
assert.ok(player.damage(30), 'damage applied');
assert.strictEqual(player.hp, 70);
assert.ok(!player.damage(30), 'invulnerable');
player.invuln = 0;
// EMP cooldown
assert.ok(player.useEmp(), 'emp ready');
assert.ok(!player.useEmp(), 'emp on cooldown');
// clamps at the far wall
player.z = TOTAL_LEN - 0.5; player.vz = 10;
for (let i = 0; i < 10; i++) player.update(1 / 60, cmd);
assert.ok(player.z <= TOTAL_LEN - 0.8 + 1e-6, 'clamped at end');
console.log('✔ player');

// ---------------------------------------------------------------- hero
const hero = createHero({ models: {} });
let heroParts = 0; hero.group.traverse(() => heroParts++);
assert.ok(heroParts > 30, `hero built (${heroParts} parts)`);
for (let i = 0; i < 30; i++) hero.update(1 / 60, { grounded: true, speedNorm: 0.8 });
hero.update(1 / 60, { grounded: false, speedNorm: 0 });
console.log('✔ hero');

// ---------------------------------------------------------------- world
const scene = new THREE.Scene();
const fakeAssets = {
  models: {},
  textures: { space: null, planet: null },
  materialTiled: () => new THREE.MeshStandardMaterial(),
  materials: {},
};
const world = buildWorld(scene, fakeAssets);
assert.strictEqual(world.segments.length, THEMES.length);
assert.strictEqual(TOTAL_LEN, CFG.SEG_LEN * CFG.SEG_COUNT);
let meshes = 0; scene.traverse((o) => { if (o.isMesh) meshes++; });
assert.ok(meshes > 60, `world meshes (${meshes})`);
console.log('✔ world:', meshes, 'meshes');

// ---------------------------------------------------------------- enemies
const effects = new Effects(scene);
const enemies = new Enemies(scene, { models: {} }, effects);
const e1 = enemies.spawn('spider', player.z + 6, player.a);
const e2 = enemies.spawn('monster', player.z + 10, player.a + 0.5);
const e3 = enemies.spawn('mine', player.z + 12, player.a - 0.5);
const e4 = enemies.spawn('robot', player.z + 14, player.a);
assert.ok(e1 && e2 && e3 && e4, 'spawns');
for (let i = 0; i < 180; i++) enemies.update(1 / 60, player, i / 60);
assert.ok(e1.alive, 'spider alive');
const before = enemies.list.filter((e) => e.alive).length;
const kills = enemies.emp(player.pos, player.z, player.a);
assert.ok(kills >= 1, `emp kills (${kills})`);
console.log('✔ enemies (kills=' + kills + ', alive before=' + before + ')');

// ---- robot rig: build a synthetic scene from the real robot.glb node tree ----
{
  const fs = await import('node:fs');
  const buf = fs.readFileSync('assets/models/robot.glb');
  const jsonLen = buf.readUInt32LE(12);
  const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
  const root = new THREE.Group();
  const nodes = gltf.nodes;
  const build = (i) => {
    const n = nodes[i];
    const o = new THREE.Object3D();
    o.name = n.name || '';
    if (n.translation) o.position.fromArray(n.translation);
    if (n.rotation) o.quaternion.fromArray(n.rotation);
    if (n.scale) o.scale.fromArray(n.scale);
    if (n.mesh !== undefined) o.add(new THREE.Mesh(new THREE.BoxGeometry(300, 300, 300)));
    for (const c of n.children || []) o.add(build(c));
    return o;
  };
  const sceneIdx = gltf.scenes[0].nodes[0];
  root.add(build(sceneIdx));
  const fakeRobot = { scene: root };
  const en2 = new Enemies(new THREE.Scene(), { models: { robot: fakeRobot } }, effects);
  const r = en2.spawn('robot', player.z + 8, player.a);
  assert.ok(r.gait && r.gait.length === 4, `gait built (${r.gait && r.gait.length})`);
  assert.ok(Number.isFinite(r.model.scale.x) && r.model.scale.x > 0, 'robot scaled');
  const leg0 = r.gait[0];
  const qBefore = leg0.hip.quaternion.clone();
  r.moving = true;
  for (let i = 0; i < 30; i++) en2.update(1 / 60, player, i / 60);
  assert.ok(qBefore.angleTo(leg0.hip.quaternion) > 0.01, 'legs animate');
  console.log('✔ robot rig (scale=' + r.model.scale.x.toFixed(4) + ', gait=4)');
}

// ---------------------------------------------------------------- full game
const input = new Input(makeEl());
const camera = new THREE.PerspectiveCamera(74, 1.6, 0.1, 1000);
const game = new Game({ scene: new THREE.Scene(), camera, renderer: {}, assets: { models: {}, textures: {}, materialTiled: () => new THREE.MeshStandardMaterial() }, input });
game.begin();
assert.strictEqual(game.mode, 'playing');
// clear the battle plan: this part measures pure traversal
game._spawnPlan = [];
input.keys.KeyW = true;
for (let i = 0; i < 900; i++) {
  game.update(1 / 60);
  if (i === 600) { input.keys.KeyW = false; input.jumpQueued = true; }
}
assert.strictEqual(game.mode, 'playing', 'still playing after sim');
assert.ok(game.player.z > 40, `progressed (z=${game.player.z.toFixed(1)})`);
assert.ok(game.score > 0, `score grew (${game.score.toFixed(1)})`);

// spawn trigger: entering a segment queues its enemies
const zNow = game.player.z;
game._spawnPlan.push({
  segIdx: 1, z0: 16, done: false,
  spawns: [{ type: 'spider', z: zNow + 8, a: game.player.a, done: false }],
});
game.update(1 / 60);
const spawned = game.enemies.list.filter((e) => e.alive).length;
assert.ok(spawned > 0, `enemies spawned (${spawned})`);
// EMP through the HUD path
input.empQueued = true;
game.update(1 / 60);
// take a hit
const hp0 = game.player.hp;
game.player.invuln = 0;
game.player.damage(10);
game.update(1 / 60);
assert.ok(game.player.hp <= hp0, 'hud sees damage');
// pause / resume path
game.pause(); assert.strictEqual(game.mode, 'paused');
game.resume(); assert.strictEqual(game.mode, 'playing');
console.log('✔ game integration (score=' + Math.floor(game.score) + ', spawned=' + spawned + ')');

console.log('\nALL SMOKE TESTS PASSED');
