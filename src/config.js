// ---- Global game configuration ----
export const CFG = {
  // tube geometry
  R: 4.0,                 // inner radius of the tube (m) — walkable surface
  SEG_LEN: 16,            // length of one compartment (m)
  SEG_COUNT: 13,          // number of compartments

  // player
  PLAYER_H: 1.7,          // visual height of the hero
  WALK: 5.2,              // m/s
  SPRINT: 8.4,            // m/s
  ACCEL: 26,              // ground accel
  AIR_ACCEL: 9,
  FRICTION: 12,
  JUMP_V: 7.6,            // jump speed along surface normal
  GRAV: 15.5,             // gravity toward the surface (magnetic boots fantasy)
  TURN: 10,               // turn smoothing rate

  // camera
  CAM_DIST: 5.4,
  CAM_HEIGHT: 1.55,
  CAM_PITCH_MIN: -0.55,
  CAM_PITCH_MAX: 0.75,
  CAM_SENS: 0.0023,

  // combat
  EMP_COOLDOWN: 3.5,
  EMP_RADIUS: 7.0,
  INVULN: 1.1,
  MAX_HP: 100,

  // enemies
  SPIDER_SPD: 4.6,
  ROBOT_SPD: 3.1,
  MONSTER_SPD: 3.6,
  MINE_SPD: 0.7,

  // scoring
  SCORE_PICKUP: 25,
  SCORE_SPIDER: 50,
  SCORE_MINE: 25,
  SCORE_ROBOT: 120,
  SCORE_MONSTER: 150,
  SCORE_M_PER_M: 1,       // per metre travelled
};

// compartment themes, in order (13)
export const THEMES = [
  { id: 'start',    name: 'ТАМБУР',            light: 0xffb060, li: 30, fog: 0x0a0c10 },
  { id: 'indus',    name: 'МАШИННЫЙ ОТСЕК',    light: 0xffa050, li: 30, fog: 0x0a0c10 },
  { id: 'glass',    name: 'СТЕКЛЯННЫЙ КОРИДОР',light: 0x8fb8ff, li: 22, fog: 0x05070d },
  { id: 'station',  name: 'МОДУЛЬ СТАНЦИИ',    light: 0xcfe0ff, li: 26, fog: 0x070a10 },
  { id: 'ice',      name: 'ЛОДЯНОЙ ТОННЕЛЬ',   light: 0x9fd8ff, li: 24, fog: 0x0a1420 },
  { id: 'indus',    name: 'ОРАНЖЕРЕЯ СИСТЕМ',  light: 0xffc860, li: 30, fog: 0x0d0c08 },
  { id: 'neon',     name: 'НОЧНОЙ МОДУЛЬ',     light: 0xff5ad1, li: 24, fog: 0x0d0612 },
  { id: 'glass',    name: 'ОБЗОРНАЯ ТРУБА',    light: 0x9fc4ff, li: 22, fog: 0x05070d },
  { id: 'cargo',    name: 'ГРУЗОВОЙ ТРЮМ',     light: 0xffb060, li: 30, fog: 0x0a0c10 },
  { id: 'ice',      name: 'КРИО-ХРАНИЛИЩЕ',    light: 0x9fd8ff, li: 24, fog: 0x0a1420 },
  { id: 'neon',     name: 'РЕСТОРАННЫЙ БЛОК',  light: 0xff5ad1, li: 24, fog: 0x0d0612 },
  { id: 'station',  name: 'ШЛЮЗОВОЙ УЗЕЛ',     light: 0xcfe0ff, li: 26, fog: 0x070a10 },
  { id: 'end',      name: 'СПАСАТЕЛЬНЫЙ ДОК',  light: 0xbfffee, li: 34, fog: 0x061014 },
];
