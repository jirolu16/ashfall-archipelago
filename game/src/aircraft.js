// aircraft.js — the "Merganser" mail seaplane model and its arcade flight model.
import { GeoBuilder, mat4RotateX, mat4RotateY, mat4RotateZ, mat4Multiply } from './renderer.js';
import { clamp, lerp, hexColor, forwardFromYawPitch, wrapAngle } from './math3d.js';
import { terrainHeight, thermalLift } from './archipelago.js';

const CREAM = hexColor('#f4ead2'), TEAL = hexColor('#14707e'), ORANGE = hexColor('#e86a2a');
const DARK = hexColor('#26303a'), GLASS = hexColor('#9fd8e8'), STEEL = hexColor('#9aa6b0');
const RED = hexColor('#d23c2a'), GREEN = hexColor('#2ac45a'), LAMP = hexColor('#ffe9a8');

// Builds the seaplane in local space: nose -Z, wings span X, up +Y. ~13 m long, 17 m span.
export function buildAircraftGeometry(propAngle, flapAngle, rudderAngle, aileronAngle) {
  const b = new GeoBuilder();
  // Fuselage: tapered sections from nose to tail.
  const sections = [
    { z: -6.4, w: 0.5, h: 0.9, y: 0.1 }, { z: -5.2, w: 1.5, h: 1.7, y: 0.15 },
    { z: -3.4, w: 1.9, h: 2.1, y: 0.25 }, { z: -0.6, w: 2.0, h: 2.2, y: 0.3 },
    { z: 2.2, w: 1.5, h: 1.8, y: 0.45 }, { z: 4.6, w: 0.9, h: 1.2, y: 0.7 },
    { z: 6.2, w: 0.35, h: 0.7, y: 0.95 },
  ];
  for (let i = 0; i < sections.length - 1; i++) {
    const s = sections[i], t = sections[i + 1];
    const ring = sec => [
      [-sec.w/2, sec.y - sec.h/2, sec.z], [sec.w/2, sec.y - sec.h/2, sec.z],
      [sec.w/2, sec.y + sec.h/2, sec.z], [-sec.w/2, sec.y + sec.h/2, sec.z],
    ];
    const a = ring(s), c = ring(t);
    const col = i === 2 ? ORANGE : CREAM;
    b.quad(a[0], c[0], c[1], a[1], TEAL);            // belly
    b.quad(a[1], c[1], c[2], a[2], col);             // right side
    b.quad(a[2], c[2], c[3], a[3], CREAM);           // top
    b.quad(a[3], c[3], c[0], a[0], col);             // left side
  }
  // Engine cowling + exhausts.
  b.cylinder(0, 0.15, -5.9, 0.95, 1.5, TEAL, 12, mat4RotateX(Math.PI/2));
  b.cylinder(-0.8, -0.55, -4.9, 0.16, 1.1, DARK, 6, mat4RotateX(Math.PI/2));
  b.cylinder(0.8, -0.55, -4.9, 0.16, 1.1, DARK, 6, mat4RotateX(Math.PI/2));
  // Propeller: spinner, two blades, translucent-looking blur disc (pale ring).
  b.cone(0, 0.15, -7.15, 0.34, 0.9, ORANGE, 10);
  const propRot = mat4RotateZ(propAngle);
  b.box(0, 0.15, -6.85, 0.34, 5.6, 0.09, DARK, propRot);
  b.box(0, 0.15, -6.85, 5.6, 0.34, 0.09, DARK, propRot);
  b.torus(0, 0.15, -6.88, 2.78, 0.045, STEEL, null, 36, 4);
  // Canopy glass + cabin windows.
  b.box(0, 1.28, -2.7, 1.55, 0.85, 2.3, GLASS, mat4RotateX(-0.1));
  for (const side of [-1, 1]) for (let i = 0; i < 3; i++) {
    b.box(side * 1.01, 0.78, -0.7 + i * 1.25, 0.06, 0.62, 0.8, GLASS);
  }
  // High wing with orange tips, struts, ailerons and flaps.
  b.box(0, 1.72, -1.15, 15.6, 0.24, 2.5, CREAM);
  b.box(-8.15, 1.72, -1.15, 1.5, 0.26, 2.5, ORANGE);
  b.box(8.15, 1.72, -1.15, 1.5, 0.26, 2.5, ORANGE);
  b.box(0, 1.86, -1.15, 3.4, 0.1, 2.54, TEAL);
  for (const side of [-1, 1]) {
    b.box(side * 6.1, 1.66, 0.28, 3.6, 0.13, 0.62, TEAL, mat4RotateX(aileronAngle * side));
    b.box(side * 2.4, 1.66, 0.28, 3.4, 0.13, 0.62, TEAL, mat4RotateX(flapAngle));
    b.box(side * 2.7, 0.55, -1.5, 0.14, 2.5, 0.14, STEEL, mat4RotateZ(side * 0.62));
    b.box(side * 2.7, 0.55, -0.55, 0.14, 2.5, 0.14, STEEL, mat4RotateZ(side * 0.62));
    // Nav lights: red left, green right.
    b.sphere(side * 8.95, 1.72, -1.15, 0.2, side < 0 ? RED : GREEN, 7);
  }
  b.sphere(0, 1.15, 6.25, 0.17, LAMP, 7);
  // Tail: fin, rudder, stabiliser, elevators.
  b.box(0, 1.85, 5.55, 0.2, 2.3, 1.9, ORANGE, mat4RotateX(0.18));
  b.box(0, 1.8, 6.35, 0.16, 2.0, 0.85, TEAL, mat4Multiply(mat4RotateY(rudderAngle), mat4RotateX(0.1)));
  b.box(0, 1.05, 5.75, 6.4, 0.18, 1.55, CREAM);
  b.box(-3.55, 1.05, 5.75, 0.85, 0.2, 1.55, ORANGE);
  b.box(3.55, 1.05, 5.75, 0.85, 0.2, 1.55, ORANGE);
  // Twin floats on struts — she lands on water and runways alike.
  for (const side of [-1, 1]) {
    b.box(side * 2.15, -2.35, -0.9, 0.95, 0.95, 8.6, TEAL);
    b.box(side * 2.15, -2.15, -5.35, 0.8, 0.7, 1.1, ORANGE, mat4RotateX(0.5));
    b.box(side * 2.15, -1.85, 3.1, 0.8, 0.6, 1.4, TEAL, mat4RotateX(-0.35));
    b.box(side * 1.55, -1.35, -3.3, 0.15, 2.1, 0.15, STEEL, mat4RotateZ(side * 0.5));
    b.box(side * 1.55, -1.35, 1.6, 0.15, 2.1, 0.15, STEEL, mat4RotateZ(side * 0.5));
    b.box(side * 2.15, -1.82, -0.9, 1.0, 0.12, 8.65, ORANGE);
  }
  // Mail sacks visible behind the cabin glass + antenna wire post.
  b.box(-0.45, 0.75, 1.9, 0.8, 0.9, 1.1, hexColor('#c8a86a'));
  b.box(0.45, 0.7, 2.6, 0.75, 0.85, 1.0, hexColor('#a8844e'));
  b.cylinder(0, 1.95, 0.9, 0.05, 1.0, DARK, 5);
  return b;
}

export class FlightModel {
  constructor() { this.reset(0, 300, 900, 0); }
  reset(x, y, z, yaw) {
    this.pos = [x, y, z]; this.yaw = yaw; this.pitch = 0; this.roll = 0;
    this.speed = 46; this.throttle = 0.55; this.verticalSpeed = 0;
    this.fuel = 100; this.hull = 100; this.flaps = 0; this.onGround = false;
    this.stalled = false; this.propAngle = 0; this.crashed = false;
    this.aileron = 0; this.rudder = 0; this.gForce = 1; this.thermal = 0;
  }
  // input: {pitch, roll, rudder, throttleDelta, brake} each -1..1; wind: [x,z] m/s
  step(dt, input, wind) {
    if (this.crashed) return;
    const authority = clamp(this.speed / 42, 0.25, 1.25);
    this.throttle = clamp(this.throttle + input.throttleDelta * dt * 0.55, 0, 1);
    if (this.fuel <= 0) this.throttle = 0;
    this.fuel = Math.max(0, this.fuel - this.throttle * dt * 0.22);
    // Roll banks the plane; bank turns it. Pitch trades speed for height.
    const targetRoll = input.roll * 1.05;
    this.roll += (targetRoll - this.roll) * Math.min(1, dt * 3.2);
    this.aileron = lerp(this.aileron, input.roll * 0.5, Math.min(1, dt * 8));
    this.rudder = lerp(this.rudder, input.rudder * 0.55, Math.min(1, dt * 8));
    this.yaw += (-Math.sin(this.roll) * 0.62 * authority + input.rudder * 0.14) * dt * (this.onGround ? 0.35 : 1);
    this.yaw = wrapAngle(this.yaw);
    const stallSpeed = 24 - this.flaps * 5;
    this.stalled = this.speed < stallSpeed && !this.onGround;
    const pitchInput = input.pitch * 0.62 * authority;
    this.pitch += (pitchInput - this.pitch * 0.55) * dt * 1.7;
    if (this.stalled) this.pitch -= dt * 0.85; // nose drops in a stall
    this.pitch = clamp(this.pitch, -1.05, 0.85);
    // Energy: engine thrust vs drag vs gravity along the flight path.
    const thrust = this.throttle * 15.5;
    const drag = 0.0038 * this.speed * this.speed + Math.abs(this.roll) * 1.6 + this.flaps * 2.2;
    const gravityAlong = -Math.sin(this.pitch) * 9.8;
    this.speed = clamp(this.speed + (thrust - drag + gravityAlong) * dt, 0, 118);
    const fwd = forwardFromYawPitch(this.yaw, this.pitch);
    this.thermal = thermalLift(this.pos[0], this.pos[1], this.pos[2]);
    const liftSink = this.stalled ? -9 : 0;
    this.verticalSpeed = fwd[1] * this.speed + this.thermal + liftSink;
    this.pos[0] += (fwd[0] * this.speed + wind[0]) * dt;
    this.pos[2] += (fwd[2] * this.speed + wind[1]) * dt;
    this.pos[1] += this.verticalSpeed * dt;
    this.propAngle += dt * (4 + this.throttle * 46);
    this.gForce = 1 + Math.abs(Math.sin(this.roll)) * this.speed / 55;
    // Ground / water contact.
    const groundY = Math.max(terrainHeight(this.pos[0], this.pos[2]), 0);
    const floatY = groundY + 2.9;
    this.onGround = false;
    if (this.pos[1] <= floatY) {
      const sink = -this.verticalSpeed;
      const gentle = sink < 7.5 && Math.abs(this.roll) < 0.42 && this.pitch > -0.32;
      if (!gentle && this.speed > 12) {
        this.hull -= (sink - 4) * 9 + Math.abs(this.roll) * 46;
        if (this.hull <= 0 || sink > 17) { this.crashed = true; this.pos[1] = floatY; return; }
      }
      this.pos[1] = floatY;
      this.onGround = true;
      this.pitch = lerp(this.pitch, 0.02, Math.min(1, dt * 4));
      this.roll = lerp(this.roll, 0, Math.min(1, dt * 4));
      const friction = input.brake ? 14 : 3.2;
      if (this.throttle < 0.35) this.speed = Math.max(0, this.speed - friction * dt);
      if (this.speed > stallSpeed + 6 && input.pitch > 0.25) this.pos[1] += dt * 6; // lift off
    }
    this.pos[1] = Math.min(this.pos[1], 2600);
  }
  get altitudeFt() { return Math.round(this.pos[1] * 3.281); }
  get speedKt() { return Math.round(this.speed * 1.944); }
}
