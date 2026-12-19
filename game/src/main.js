// main.js — ASHFALL ARCHIPELAGO game loop: sorties, cameras, rings, cargo, landings, demos.
import { Renderer, GeoBuilder, mat4Translate, mat4RotateY, mat4RotateX, mat4Multiply } from './renderer.js';
import { buildTerrainMesh, buildPropsMesh, buildCloudsMesh, volcanoPlumePoints } from './world-props.js';
import { buildAircraftGeometry, FlightModel } from './aircraft.js';
import { MISSIONS, ringCourse, missionTarget, TIME_OF_DAY } from './missions.js';
import { ISLANDS, RUNWAYS, terrainHeight } from './archipelago.js';
import { drawFlightHud, drawTitle, drawMissionSelect, drawDebrief, drawPause } from './hud.js';
import { Input } from './input.js';
import { FlightAudio } from './audio.js';
import { clamp, lerp, hexColor, forwardFromYawPitch, wrapAngle, mat4FromYawPitchRoll } from './math3d.js';

const glCanvas = document.getElementById('gl');
const hudCanvas = document.getElementById('hud');
const hud = hudCanvas.getContext('2d');
let renderer;
try { renderer = new Renderer(glCanvas); }
catch (e) { document.getElementById('fallback').style.display = 'grid'; throw e; }
const input = new Input(glCanvas);
const audio = new FlightAudio();

const terrainMesh = buildTerrainMesh(renderer);
const props = buildPropsMesh(renderer);
const clouds = buildCloudsMesh(renderer);
const planeMesh = renderer.uploadDynamic(6000);
const dynamicMesh = renderer.uploadDynamic(30000);

const GOLD = hexColor('#ffc23a'), TEALRING = hexColor('#2fd8c8'), DIMRING = hexColor('#3a6b74');
const CRATE = hexColor('#c8a86a'), CHUTE = hexColor('#e86a2a'), BOAT = hexColor('#f4ead2');

class Game {
  constructor() {
    this.state = 'title'; // title | select | flying | paused | debrief
    this.plane = new FlightModel();
    this.mission = null; this.selectedMission = 0;
    this.rings = []; this.ringIndex = 0; this.target = null;
    this.score = 0; this.combo = 0; this.missionTime = 0;
    this.popups = []; this.message = ''; this.messageUntil = 0;
    this.cameraMode = 'chase'; // chase | cockpit | orbit
    this.time = 0; this.objectiveText = ''; this.targetScreen = null;
    this.terrainWarning = false; this.cargo = null; this.cratesLeft = 2;
    this.photosTaken = 0; this.photoMarkers = []; this.debrief = null;
    this.completed = {}; this.totalPay = 0;
    try {
      this.completed = JSON.parse(localStorage.getItem('ashfall-completed') || '{}');
      this.totalPay = Number(localStorage.getItem('ashfall-pay') || 0);
    } catch (e) { /* private mode */ }
    this.setTimeOfDay('golden');
    this.placeTitlePlane();
  }
  setTimeOfDay(name) {
    const t = TIME_OF_DAY[name];
    const env = renderer.env;
    env.sunDir = t.sunDir; env.sunCol = hexColor(t.sunCol); env.ambient = t.ambient;
    env.zenith = hexColor(t.zenith); env.horizon = hexColor(t.horizon);
    env.fogCol = hexColor(t.fog); env.fogDensity = t.fogDensity; env.stars = t.stars;
    env.deep = hexColor(t.deep); env.shallow = hexColor(t.shallow);
    this.timeOfDay = name;
  }
  placeTitlePlane() {
    // Autopilot circle around Emberfall for the title backdrop.
    this.plane.reset(1250, 620, 1250, 2.35);
    this.plane.speed = 54; this.plane.throttle = 0.62; this.plane.roll = -0.34;
  }
  startMission(index) {
    const m = index === null ? null : MISSIONS[index];
    this.mission = m;
    this.score = 0; this.combo = 0; this.missionTime = 0;
    this.ringIndex = 0; this.cargo = null; this.cratesLeft = 2; this.photosTaken = 0;
    this.popups = []; this.cameraMode = 'chase';
    if (m) {
      this.setTimeOfDay(m.time);
      this.rings = ringCourse(m);
      this.target = missionTarget(m);
      const from = ISLANDS[m.from];
      const first = this.rings[0] || this.target;
      const yaw = Math.atan2(-(first.x - from.x), -(first.z - from.z));
      const startX = from.x - Math.sin(yaw) * -700, startZ = from.z - Math.cos(yaw) * -700;
      this.plane.reset(from.x + Math.sin(yaw) * -650, Math.max(430, from.h + 240), from.z + Math.cos(yaw) * -650, yaw);
      this.plane.speed = 54; this.plane.throttle = 0.68;
      if (m.kind === 'photo') {
        const isl = ISLANDS[m.to];
        this.photoMarkers = [0, 1, 2].map(i => {
          const a = i / 3 * Math.PI * 2 + 0.6;
          return { x: isl.x + Math.cos(a) * isl.r * 0.34, y: isl.h + 210, z: isl.z + Math.sin(a) * isl.r * 0.34, done: false };
        });
      } else this.photoMarkers = [];
      this.say(m.brief, 7);
    } else {
      this.setTimeOfDay('day');
      this.rings = []; this.target = null; this.photoMarkers = [];
      this.plane.reset(-1500, 560, 1500, -0.7);
      this.plane.speed = 56; this.plane.throttle = 0.65;
      this.say('Free flight. Splash down in any harbour, ride the ash thermals, chase the sunset.', 6);
    }
    this.state = 'flying';
    audio.start();
  }
  say(text, seconds = 4) { this.message = text; this.messageUntil = this.time + seconds; }
  popup(text) { this.popups.push({ text, age: 0 }); }
  finish(success, title, lines, stars = 0) {
    this.state = 'debrief';
    this.debrief = { success, title, lines, stars };
    if (success) {
      audio.fanfare();
      if (this.mission) {
        const prev = this.completed[this.mission.id] || 0;
        if (stars > prev) this.completed[this.mission.id] = stars;
        this.totalPay += this.mission.pay;
        try {
          localStorage.setItem('ashfall-completed', JSON.stringify(this.completed));
          localStorage.setItem('ashfall-pay', String(this.totalPay));
        } catch (e) { /* ignore */ }
      }
    } else audio.thud();
  }
  starsFor(score, par) {
    const timeBonus = this.missionTime <= par ? 1 : 0;
    return clamp(1 + timeBonus + (this.plane.hull > 72 ? 1 : 0), 1, 3);
  }
  update(dt) {
    this.time += dt;
    renderer.time = this.time;
    for (const pop of this.popups) pop.age += dt;
    this.popups = this.popups.filter(p => p.age < 1.7);
    if (this.time > this.messageUntil) this.message = '';

    if (this.state === 'title') {
      // Gentle autopilot orbit.
      const p = this.plane;
      p.yaw += dt * 0.045; p.roll = -0.34; p.pitch = 0.02;
      p.propAngle += dt * 34;
      const fwd = forwardFromYawPitch(p.yaw, 0);
      p.pos[0] += fwd[0] * p.speed * dt; p.pos[2] += fwd[2] * p.speed * dt;
      p.pos[1] = 620 + Math.sin(this.time * 0.3) * 26;
      if (input.wasPressed('enter')) { this.state = 'select'; audio.start(); }
    } else if (this.state === 'select') {
      if (input.wasPressed('arrowdown')) this.selectedMission = (this.selectedMission + 1) % MISSIONS.length;
      if (input.wasPressed('arrowup')) this.selectedMission = (this.selectedMission + MISSIONS.length - 1) % MISSIONS.length;
      if (input.wasPressed('enter')) this.startMission(this.selectedMission);
      if (input.wasPressed('f')) this.startMission(null);
      if (input.wasPressed('escape')) { this.state = 'title'; this.setTimeOfDay('golden'); this.placeTitlePlane(); }
    } else if (this.state === 'debrief') {
      if (input.wasPressed('enter')) { this.state = 'select'; }
      if (input.wasPressed('r')) this.startMission(this.mission ? MISSIONS.indexOf(this.mission) : null);
    } else if (this.state === 'paused') {
      if (input.wasPressed('escape', 'p')) this.state = 'flying';
      if (input.wasPressed('q')) { this.state = 'select'; }
    } else if (this.state === 'flying') {
      this.updateFlight(dt);
    }
    audio.update(this.plane.throttle, this.plane.speed, this.state === 'flying' || this.state === 'title');
    input.endFrame();
  }
  updateFlight(dt) {
    const p = this.plane, m = this.mission;
    if (input.wasPressed('escape', 'p')) { this.state = 'paused'; return; }
    if (input.wasPressed('c')) {
      this.cameraMode = this.cameraMode === 'chase' ? 'cockpit' : this.cameraMode === 'cockpit' ? 'orbit' : 'chase';
      this.say(`Camera: ${this.cameraMode}`, 1.6);
    }
    if (input.wasPressed('m')) this.say(audio.toggleMute() ? 'Sound off' : 'Sound on', 1.6);
    if (input.wasPressed('f')) { p.flaps = p.flaps > 0 ? 0 : 1; this.say(p.flaps ? 'Flaps down — slower stall, more drag' : 'Flaps up', 2); }
    if (input.wasPressed(' ')) this.useAction();

    // Wind + storm gusts.
    let wind = m ? [...m.wind] : [2, 1];
    if (m && m.storm > 0) {
      const g = m.storm;
      wind[0] += Math.sin(this.time * 0.9) * 7 * g + Math.sin(this.time * 2.7) * 3.5 * g;
      wind[1] += Math.cos(this.time * 0.7) * 7 * g;
      p.roll += Math.sin(this.time * 3.1) * 0.11 * g * dt * 3;
      p.pitch += Math.sin(this.time * 2.3 + 1) * 0.05 * g * dt * 3;
    }
    const wasGround = p.onGround, prevHull = p.hull;
    p.step(dt, input.flightAxes(), wind);
    this.missionTime += dt;
    if (p.hull < prevHull - 2) { audio.thud(); this.popup('HULL DAMAGE'); this.combo = 0; }
    if (!wasGround && p.onGround && p.speed > 8) { audio.splash(); this.popup(p.pos[1] < 6 ? 'SPLASHDOWN' : 'TOUCHDOWN'); }
    if (p.crashed) {
      this.finish(false, 'SHE WENT DOWN', [
        'The Merganser broke up on impact.',
        `Score ${this.score} · hull ${Math.max(0, Math.round(p.hull))}% · time ${formatTime(this.missionTime)}`,
        'Flare late, keep the wings level, and let the floats kiss the water.',
      ]);
      return;
    }
    // Terrain warning: ground ahead and above us within 6 seconds.
    const fwd = forwardFromYawPitch(p.yaw, p.pitch);
    const aheadH = terrainHeight(p.pos[0] + fwd[0] * p.speed * 5, p.pos[2] + fwd[2] * p.speed * 5);
    this.terrainWarning = !p.onGround && aheadH > p.pos[1] - 30 && p.speed > 20;
    if ((p.stalled || this.terrainWarning) && Math.floor(this.time * 2) !== Math.floor((this.time - dt) * 2)) audio.warning();

    this.updateObjectives(dt);
  }
  useAction() {
    const p = this.plane, m = this.mission;
    if (!m) { this.say('Nothing to drop in free flight — enjoy the view.', 2.5); return; }
    if (m.kind === 'drop') {
      if (this.cargo) { this.say('Crate already falling…', 2); return; }
      if (this.cratesLeft <= 0) { this.say('No crates left. Land and we will reload you.', 3); return; }
      this.cratesLeft--;
      const fwd = forwardFromYawPitch(p.yaw, p.pitch);
      this.cargo = { pos: [p.pos[0], p.pos[1] - 4, p.pos[2]],
                     vel: [fwd[0] * p.speed, -2, fwd[2] * p.speed], landed: false };
      audio.dropWhistle();
      this.say('Crate away!', 2);
    } else if (m.kind === 'photo') {
      const marker = this.photoMarkers.find(mk => !mk.done &&
        Math.hypot(p.pos[0] - mk.x, p.pos[2] - mk.z) < 330 && Math.abs(p.pos[1] - mk.y) < 260);
      if (marker) {
        marker.done = true; this.photosTaken++;
        this.score += 250; audio.ringChime(this.photosTaken);
        this.popup(`PHOTO ${this.photosTaken}/3  +250`);
        if (this.photosTaken >= 3) this.completeMission('CRATER SURVEYED', 'Three sharp plates of Ashmother\'s crater.');
      } else this.say('No photo marker in frame — fly to a gold marker over the crater.', 3);
    }
  }
  updateObjectives(dt) {
    const p = this.plane, m = this.mission;
    if (!m) { this.objectiveText = ''; return; }
    // Rings in order.
    if (this.ringIndex < this.rings.length) {
      const r = this.rings[this.ringIndex];
      this.objectiveText = `Ring ${this.ringIndex + 1} of ${this.rings.length} — follow the gold ring`;
      const d = Math.hypot(p.pos[0] - r.x, p.pos[1] - r.y, p.pos[2] - r.z);
      if (d < r.radius) {
        this.ringIndex++; this.combo++;
        const pts = 100 + (this.combo - 1) * 25;
        this.score += pts; audio.ringChime(this.combo);
        this.popup(`RING ${this.ringIndex}/${this.rings.length}  +${pts}`);
        if (this.ringIndex >= this.rings.length) this.say(`All rings! Now land at ${ISLANDS[m.to].name}.`, 5);
      }
      return;
    }
    // Cargo falling.
    if (this.cargo && !this.cargo.landed) {
      const c = this.cargo;
      c.vel[1] = Math.max(c.vel[1] - 22 * dt, -13); // parachute terminal velocity
      c.vel[0] *= (1 - dt * 0.55); c.vel[2] *= (1 - dt * 0.55);
      c.pos[0] += c.vel[0] * dt; c.pos[1] += c.vel[1] * dt; c.pos[2] += c.vel[2] * dt;
      const groundY = Math.max(terrainHeight(c.pos[0], c.pos[2]), 0);
      if (c.pos[1] <= groundY + 2) {
        c.landed = true; c.pos[1] = groundY + 2;
        const dist = Math.hypot(c.pos[0] - this.target.x, c.pos[2] - this.target.z);
        if (dist < this.target.radius) {
          const pts = Math.round(600 - dist * 2.4);
          this.score += pts;
          this.completeMission('MEDICINE DELIVERED', `Crate landed ${Math.round(dist)} m from the cross. +${pts}`);
        } else {
          audio.thud();
          this.say(this.cratesLeft > 0
            ? `Crate missed by ${Math.round(dist)} m. One crate left — slower, lower, into the wind.`
            : `Crate missed by ${Math.round(dist)} m and the hold is empty.`, 6);
          if (this.cratesLeft <= 0) {
            this.finish(false, 'THE CLINIC WAITS', ['Both crates missed the drop zone.',
              `Score ${this.score}`, 'Drop upwind of the cross and let the parachute drift her in.']);
          }
          this.cargo = null;
        }
      }
      this.objectiveText = 'Crate falling — watch her drift';
      return;
    }
    if (m.kind === 'drop') { this.objectiveText = `Drop the crate on the red cross (${this.cratesLeft} aboard)`; return; }
    if (m.kind === 'photo') { this.objectiveText = `Photograph the crater markers ${this.photosTaken}/3 — SPACE in frame`; return; }
    if (m.kind === 'rescue') {
      this.objectiveText = 'Land on the water beside the stranded boat';
      const d = Math.hypot(p.pos[0] - this.target.x, p.pos[2] - this.target.z);
      if (p.onGround && p.pos[1] < 7 && d < this.target.radius && p.speed < 14) {
        this.score += 400;
        this.completeMission('CREW RESCUED', 'You taxied alongside and hauled them aboard.');
      }
      return;
    }
    // Landing finish for ring / storm / night sorties.
    const isl = ISLANDS[m.to], rw = RUNWAYS[m.to];
    const dIsl = Math.hypot(p.pos[0] - isl.x, p.pos[2] - isl.z);
    const dRw = Math.hypot(p.pos[0] - rw.x, p.pos[2] - rw.z);
    this.objectiveText = m.kind === 'landing'
      ? `Land on the ${isl.name} runway, between the lamps`
      : `Land or splash down at ${isl.name}`;
    if (p.onGround && p.speed < 13) {
      if (m.kind === 'landing') {
        if (dRw < rw.length * 0.62) { this.score += 450; this.completeMission('NIGHT MAIL DELIVERED', 'A lamp-lit runway landing, mail dry.'); }
      } else if (dIsl < isl.r * 1.25) {
        const bonus = dRw < rw.length * 0.62 ? 300 : 180;
        this.score += bonus;
        this.completeMission('MAIL DELIVERED', bonus === 300 ? 'Runway landing bonus +300.' : 'Harbour splashdown, mail dry.');
      }
    }
  }
  completeMission(title, detail) {
    const m = this.mission;
    const timeBonus = Math.max(0, Math.round((m.par - this.missionTime) * 2));
    const hullBonus = Math.round(this.plane.hull * 2);
    this.score += timeBonus + hullBonus;
    const stars = this.starsFor(this.score, m.par);
    this.finish(true, title, [
      detail,
      `Time ${formatTime(this.missionTime)} (par ${formatTime(m.par)}) · time bonus +${timeBonus}`,
      `Hull ${Math.round(this.plane.hull)}% · care bonus +${hullBonus}`,
      `Score ${this.score} · pay $${m.pay}`,
    ], stars);
  }
  // Where the camera sits this frame.
  camera() {
    const p = this.plane;
    if (this.state === 'title' || this.state === 'select') {
      const a = this.time * 0.045 + 2.35;
      const eye = [p.pos[0] + Math.cos(a) * 46, p.pos[1] + 13, p.pos[2] + Math.sin(a) * 46];
      const ahead = forwardFromYawPitch(p.yaw, 0);
      return { eye, target: [p.pos[0] + ahead[0] * 120, p.pos[1] - 6, p.pos[2] + ahead[2] * 120], up: [0, 1, 0] };
    }
    const fwd = forwardFromYawPitch(p.yaw, p.pitch);
    if (this.cameraMode === 'cockpit') {
      const eye = [p.pos[0] + fwd[0] * 3.4, p.pos[1] + 2.9, p.pos[2] + fwd[2] * 3.4];
      const target = [eye[0] + fwd[0] * 200, eye[1] + fwd[1] * 200 - 7, eye[2] + fwd[2] * 200];
      const up = [Math.sin(p.roll) * Math.cos(p.yaw), Math.cos(p.roll), -Math.sin(p.roll) * Math.sin(p.yaw)];
      return { eye, target, up };
    }
    if (this.cameraMode === 'orbit') {
      const a = this.time * 0.22;
      const eye = [p.pos[0] + Math.cos(a) * 42, p.pos[1] + 11, p.pos[2] + Math.sin(a) * 42];
      return { eye, target: p.pos, up: [0, 1, 0] };
    }
    // Chase: behind and above, smoothed by the render loop's stored camera.
    const back = 33, upAmt = 10.5;
    const right = [Math.cos(p.yaw), 0, -Math.sin(p.yaw)];
    const desired = [p.pos[0] - fwd[0] * back + right[0] * 8.5,
                     p.pos[1] - fwd[1] * back * 0.55 + upAmt,
                     p.pos[2] - fwd[2] * back + right[2] * 8.5];
    if (!this.smoothCam) this.smoothCam = desired;
    const k = this.demo ? 1 : 0.16;
    this.smoothCam = this.smoothCam.map((v, i) => lerp(v, desired[i], k));
    const target = [p.pos[0] + fwd[0] * 90, p.pos[1] + fwd[1] * 90 + 2, p.pos[2] + fwd[2] * 90];
    return { eye: this.smoothCam, target, up: [0, 1, 0] };
  }
  projectTarget() {
    this.targetScreen = null;
    if (this.state !== 'flying') return;
    let point = null, label = '';
    if (this.ringIndex < this.rings.length) { point = this.rings[this.ringIndex]; label = `RING ${this.ringIndex + 1}`; }
    else if (this.mission && this.mission.kind === 'photo') {
      const mk = this.photoMarkers.find(m => !m.done);
      if (mk) { point = mk; label = 'PHOTO'; }
    } else if (this.target && this.mission) { point = this.target; label = this.target.label; }
    if (!point || !renderer.vp) return;
    const m = renderer.vp;
    const x = m[0]*point.x + m[4]*point.y + m[8]*point.z + m[12];
    const y = m[1]*point.x + m[5]*point.y + m[9]*point.z + m[13];
    const w = m[3]*point.x + m[7]*point.y + m[11]*point.z + m[15];
    if (w <= 1) return;
    const sx = (x / w * 0.5 + 0.5) * hudCanvas.clientWidth;
    const sy = (0.5 - y / w * 0.5) * hudCanvas.clientHeight;
    const dist = Math.hypot(this.plane.pos[0] - point.x, this.plane.pos[1] - point.y, this.plane.pos[2] - point.z);
    this.targetScreen = {
      x: clamp(sx, 90, hudCanvas.clientWidth - 90),
      y: clamp(sy, 90, hudCanvas.clientHeight - 90),
      dist, label,
    };
  }
}
function formatTime(s) { return `${Math.floor(s/60)}:${String(Math.floor(s%60)).padStart(2,'0')}`; }

const game = new Game();

// Screenshot poses: ?demo=cover|cockpit|map|storm — deterministic, real game state.
function applyDemo(name) {
  game.demo = name;
  if (name === 'cover') {
    game.startMission(4); // Sirocco Slalom, golden hour
    const r = game.rings[2];
    game.plane.reset(r.x - Math.sin(r.heading) * -360 + Math.cos(r.heading) * 55, r.y + 18, r.z - Math.cos(r.heading) * -360 - Math.sin(r.heading) * 55, r.heading);
    game.plane.roll = -0.42; game.plane.pitch = 0.05; game.plane.speed = 49; game.plane.throttle = 0.78;
    game.ringIndex = 2; game.combo = 2; game.score = 225; game.missionTime = 74;
    game.objectiveText = 'Ring 3 of 7 — follow the gold ring';
    game.time = 40;
  } else if (name === 'cockpit') {
    game.startMission(5); // Lantern Isle night mail
    const rw = RUNWAYS[8];
    const yaw = rw.heading + Math.PI;
    game.plane.reset(rw.x - Math.sin(yaw) * -920, rw.y + 175, rw.z - Math.cos(yaw) * -920, yaw);
    game.plane.pitch = -0.06; game.plane.speed = 41; game.plane.throttle = 0.34; game.plane.flaps = 1;
    game.ringIndex = game.rings.length; game.score = 1150; game.missionTime = 188;
    game.cameraMode = 'cockpit';
    game.objectiveText = 'Land on the Lantern Isle runway, between the lamps';
    game.time = 90;
  } else if (name === 'map') {
    game.state = 'select'; game.selectedMission = 7; game.setTimeOfDay('dusk'); game.time = 12;
    game.completed = { 'first-post': 3, 'medicine-drop': 2, 'gullspire-rescue': 3, 'crater-survey': 2 };
  } else if (name === 'storm') {
    game.startMission(7); // Ash Storm Run at dusk
    const r = game.rings[3];
    game.plane.reset(r.x - Math.sin(r.heading) * -380 - Math.cos(r.heading) * 60, r.y + 30, r.z - Math.cos(r.heading) * -380 + Math.sin(r.heading) * 60, r.heading);
    game.plane.roll = 0.38; game.plane.pitch = 0.09; game.plane.speed = 55; game.plane.throttle = 0.92;
    game.plane.fuel = 58; game.plane.hull = 84;
    game.ringIndex = 3; game.combo = 3; game.score = 375; game.missionTime = 121;
    game.objectiveText = 'Ring 4 of 10 — follow the gold ring';
    game.time = 140;
  }
  game.smoothCam = null;
  game.message = '';
}
const demoName = new URLSearchParams(location.search).get('demo');
if (demoName) applyDemo(demoName);

function buildDynamicGeometry() {
  const b = new GeoBuilder();
  // Rings: gold next, teal upcoming, dim passed; beacon pillar of light under the next.
  game.rings.forEach((r, i) => {
    const col = i === game.ringIndex ? GOLD : i < game.ringIndex ? DIMRING : TEALRING;
    const pulse = i === game.ringIndex ? 1 + Math.sin(game.time * 4) * 0.035 : 1;
    b.torus(r.x, r.y, r.z, r.radius * pulse, 2.6, col, mat4RotateY(r.heading), 36, 8);
    if (i === game.ringIndex) {
      for (let s = 0; s < 10; s++) {
        const a = s / 10 * Math.PI * 2 + game.time * 1.4;
        b.sphere(r.x + Math.cos(a) * r.radius * pulse, r.y + Math.sin(a) * r.radius * pulse, r.z, 2.2, GOLD, 6);
      }
    }
  });
  // Photo markers over the crater.
  for (const mk of game.photoMarkers) {
    if (!mk.done) b.torus(mk.x, mk.y, mk.z, 42, 2.4, GOLD, mat4RotateX(Math.PI/2), 30, 7);
  }
  // Drop target: red cross + ring on the ground.
  if (game.mission && game.mission.kind === 'drop' && game.target) {
    const t = game.target, gy = Math.max(terrainHeight(t.x, t.z), 0) + 2;
    b.box(t.x, gy, t.z, 150, 2.5, 22, hexColor('#e83a2a'));
    b.box(t.x, gy, t.z, 22, 2.5, 150, hexColor('#e83a2a'));
    b.torus(t.x, gy + 3, t.z, t.radius, 2.2, GOLD, mat4RotateX(Math.PI/2), 40, 6);
  }
  // Rescue boat with a flare.
  if (game.mission && game.mission.kind === 'rescue' && game.target) {
    const t = game.target, bob = Math.sin(game.time * 1.6) * 0.8;
    b.box(t.x, 2.5 + bob, t.z, 11, 5, 34, BOAT, mat4RotateY(0.7));
    b.cylinder(t.x, 15 + bob, t.z, 0.8, 24, hexColor('#7a5a3a'), 6);
    b.sphere(t.x, 30 + bob, t.z, 3.2, hexColor('#ff5a2a'), 8);
  }
  // Destination runway lamps glow gold so the strip reads at dusk and night.
  if (game.mission) {
    const rw = RUNWAYS[game.mission.to];
    const rot = mat4RotateY(rw.heading);
    for (let i = 0; i <= 12; i++) for (const side of [-1, 1]) {
      const lx = side * (rw.width/2 + 4), lz = -rw.length/2 + i * rw.length / 12;
      b.sphere(rw.x + rot[0]*lx + rot[8]*lz, rw.y + 2.2, rw.z + rot[2]*lx + rot[10]*lz, 2.3, GOLD, 7);
    }
    b.box(rw.x, rw.y + 0.6, rw.z, 4, 1, rw.length * 0.92, GOLD, rot);
  }
  // Falling cargo crate + parachute.
  if (game.cargo) {
    const c = game.cargo;
    b.box(c.pos[0], c.pos[1], c.pos[2], 7, 7, 7, CRATE, mat4RotateY(game.time * 0.8));
    if (!c.landed) b.cone(c.pos[0], c.pos[1] + 7, c.pos[2], 13, 7, CHUTE, 12);
  }
  renderer.updateDynamic(dynamicMesh, b);
}

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  if (!game.demo) game.update(dt);
  else { renderer.time = game.time; game.plane.propAngle += dt * 30; }

  const cam = game.camera();
  renderer.beginFrame(cam.eye, cam.target, cam.up, game.cameraMode === 'cockpit' ? 1.18 : 1.08);
  renderer.drawSky();
  renderer.drawOcean();
  renderer.drawMesh(terrainMesh);
  renderer.drawMesh(props.mesh);
  renderer.drawMesh(clouds.mesh);
  buildDynamicGeometry();
  renderer.drawMesh(dynamicMesh, null, 0.55);
  // The seaplane herself (hidden nose-only in cockpit: still drawn, camera sits above the panel).
  const p = game.plane;
  const planeGeo = buildAircraftGeometry(p.propAngle, p.flaps * 0.55, p.rudder, p.aileron);
  renderer.updateDynamic(planeMesh, planeGeo);
  const model = mat4Multiply(mat4Translate(p.pos[0], p.pos[1], p.pos[2]),
                             mat4FromYawPitchRoll(p.yaw, p.pitch, p.roll));
  if (!(game.cameraMode === 'cockpit' && game.state === 'flying')) renderer.drawMesh(planeMesh, model, 0.04);
  // Ash plumes, embers, and storm rain streaks.
  renderer.drawPoints(volcanoPlumePoints(game.time), 0.5);
  if (game.mission && game.mission.storm > 0.6 && game.state === 'flying') {
    const pos = [], col = [], size = [];
    for (let i = 0; i < 260; i++) {
      const t = ((game.time * 0.9 + i * 0.618) % 1);
      pos.push(p.pos[0] + ((i * 137) % 700) - 350 + t * 190,
               p.pos[1] + 260 - t * 520,
               p.pos[2] + ((i * 251) % 700) - 350);
      col.push(0.75, 0.8, 0.88); size.push(3.4);
    }
    renderer.drawPoints({ pos, col, size }, 0.55);
  }
  game.projectTarget();

  // HUD overlay at CSS pixel scale.
  const W = hudCanvas.clientWidth, H = hudCanvas.clientHeight;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (hudCanvas.width !== Math.floor(W * dpr)) { hudCanvas.width = W * dpr; hudCanvas.height = H * dpr; }
  hud.setTransform(dpr, 0, 0, dpr, 0, 0);
  hud.clearRect(0, 0, W, H);
  if (game.state === 'title') drawTitle(hud, W, H, game);
  else if (game.state === 'select') drawMissionSelect(hud, W, H, game);
  else {
    drawFlightHud(hud, W, H, game);
    if (game.state === 'paused') drawPause(hud, W, H);
    if (game.state === 'debrief') drawDebrief(hud, W, H, game);
  }
}
requestAnimationFrame(frame);
