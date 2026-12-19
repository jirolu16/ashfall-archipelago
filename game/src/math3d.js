// math3d.js — vectors, 4x4 matrices and easing for the flight renderer.
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const deg = r => r * 180 / Math.PI;
export const rad = d => d * Math.PI / 180;
export function wrapAngle(a) { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; }
export function headingDeg(yaw) { let h = deg(-yaw) % 360; if (h < 0) h += 360; return h; }

// Deterministic hash noise so every pilot flies the same archipelago.
export function hash2(x, z) {
  let n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return n - Math.floor(n);
}
export function valueNoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  return lerp(lerp(hash2(xi, zi), hash2(xi + 1, zi), u), lerp(hash2(xi, zi + 1), hash2(xi + 1, zi + 1), u), v);
}
export function fbm(x, z, octaves = 4) {
  let sum = 0, amp = 0.5, freq = 1;
  for (let i = 0; i < octaves; i++) { sum += amp * valueNoise(x * freq, z * freq); amp *= 0.5; freq *= 2.03; }
  return sum;
}

export function mat4Identity() { return new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]); }
export function mat4Multiply(a, b) {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  }
  return o;
}
export function mat4Perspective(fovy, aspect, near, far) {
  const f = 1 / Math.tan(fovy / 2), o = new Float32Array(16);
  o[0] = f / aspect; o[5] = f; o[10] = (far + near) / (near - far); o[11] = -1;
  o[14] = 2 * far * near / (near - far);
  return o;
}
export function mat4LookAt(eye, target, up) {
  let zx = eye[0] - target[0], zy = eye[1] - target[1], zz = eye[2] - target[2];
  let l = Math.hypot(zx, zy, zz) || 1; zx /= l; zy /= l; zz /= l;
  let xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx;
  l = Math.hypot(xx, xy, xz) || 1; xx /= l; xy /= l; xz /= l;
  const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
  const o = mat4Identity();
  o[0] = xx; o[4] = xy; o[8] = xz;
  o[1] = yx; o[5] = yy; o[9] = yz;
  o[2] = zx; o[6] = zy; o[10] = zz;
  o[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
  o[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
  o[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
  return o;
}
export function mat4Translate(x, y, z) { const o = mat4Identity(); o[12] = x; o[13] = y; o[14] = z; return o; }
export function mat4Scale(x, y, z) { const o = mat4Identity(); o[0] = x; o[5] = y; o[10] = z; return o; }
export function mat4RotateX(a) { const c = Math.cos(a), s = Math.sin(a), o = mat4Identity(); o[5] = c; o[6] = s; o[9] = -s; o[10] = c; return o; }
export function mat4RotateY(a) { const c = Math.cos(a), s = Math.sin(a), o = mat4Identity(); o[0] = c; o[2] = -s; o[8] = s; o[10] = c; return o; }
export function mat4RotateZ(a) { const c = Math.cos(a), s = Math.sin(a), o = mat4Identity(); o[0] = c; o[1] = s; o[4] = -s; o[5] = c; return o; }
// Aircraft orientation: yaw about Y, then pitch about X, then roll about Z (nose is -Z).
export function mat4FromYawPitchRoll(yaw, pitch, roll) {
  return mat4Multiply(mat4RotateY(yaw), mat4Multiply(mat4RotateX(pitch), mat4RotateZ(roll)));
}
export function transformPoint(m, p) {
  return [
    m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
    m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
    m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14],
  ];
}
export function forwardFromYawPitch(yaw, pitch) {
  return [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
}
export function hexColor(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
export function mixColor(a, b, t) { return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; }
