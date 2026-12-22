// Pure maths for running on the inner surface of a tube (no three.js deps → unit-testable).
// The tube axis is +Z. A point of the surface is identified by (z, a):
//   n̂(a) = (cos a, sin a, 0)   — outward normal (axis → wall)
//   û(a) = -n̂                  — "up" for a character standing on the wall
//   t̂(a) = (-sin a, cos a, 0)   — tangent around the circumference (a increases)

export const TAU = Math.PI * 2;

export function wrapAngle(a) {
  a = (a + Math.PI) % TAU;
  if (a < 0) a += TAU;
  return a - Math.PI;
}

export function shortestAngle(from, to) {
  return wrapAngle(to - from);
}

export function normalVec(a, out = { x: 0, y: 0, z: 0 }) {
  out.x = Math.cos(a); out.y = Math.sin(a); out.z = 0;
  return out;
}

export function upVec(a, out = { x: 0, y: 0, z: 0 }) {
  out.x = -Math.cos(a); out.y = -Math.sin(a); out.z = 0;
  return out;
}

export function tangentVec(a, out = { x: 0, y: 0, z: 0 }) {
  out.x = -Math.sin(a); out.y = Math.cos(a); out.z = 0;
  return out;
}

// world position of a point h metres above the surface (h = 0 → on the wall)
export function surfacePoint(z, a, h, R, out = { x: 0, y: 0, z: 0 }) {
  const r = R - h;
  out.x = r * Math.cos(a);
  out.y = r * Math.sin(a);
  out.z = z;
  return out;
}

// arc distance between two surface points (ignores h)
export function surfaceDist(z1, a1, z2, a2, R) {
  const dz = z1 - z2;
  let da = shortestAngle(a2, a1);
  const daArc = da * R;
  return Math.hypot(dz, daArc);
}

// Convert a 2D planar velocity (world XY direction) into (vz, angular va) at angle a.
// planarVel: {x,y,z} world velocity. tangential speed = va * (R - h)
export function splitVelocity(v, a, R, h) {
  const vz = v.z;
  const tx = -Math.sin(a), ty = Math.cos(a);
  const tangential = v.x * tx + v.y * ty;
  const r = Math.max(R - h, 0.6);
  return { vz, va: tangential / r };
}
