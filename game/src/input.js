// input.js — keyboard and mouse flight controls with a clean per-frame snapshot.
export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.pressed = new Set();
    this.mouseSteer = false;
    this.mouseX = 0; this.mouseY = 0;
    window.addEventListener('keydown', e => {
      const k = e.key.toLowerCase();
      if (['arrowup','arrowdown','arrowleft','arrowright',' '].includes(k)) e.preventDefault();
      if (!this.keys.has(k)) this.pressed.add(k);
      this.keys.add(k);
    });
    window.addEventListener('keyup', e => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());
    canvas.addEventListener('mousemove', e => {
      this.mouseX = (e.clientX / window.innerWidth) * 2 - 1;
      this.mouseY = (e.clientY / window.innerHeight) * 2 - 1;
    });
    canvas.addEventListener('mousedown', () => { this.mouseSteer = true; });
    window.addEventListener('mouseup', () => { this.mouseSteer = false; });
  }
  down(...ks) { return ks.some(k => this.keys.has(k)); }
  wasPressed(...ks) { return ks.some(k => this.pressed.has(k)); }
  endFrame() { this.pressed.clear(); }
  // Flight axes: pitch + = nose up, roll + = bank right, throttleDelta + = more power.
  flightAxes() {
    let pitch = 0, roll = 0, rudder = 0, throttleDelta = 0;
    if (this.down('arrowup')) pitch += 1;
    if (this.down('arrowdown')) pitch -= 1;
    if (this.down('arrowright')) roll += 1;
    if (this.down('arrowleft')) roll -= 1;
    if (this.down('a')) rudder -= 1;
    if (this.down('d')) rudder += 1;
    if (this.down('w', 'shift')) throttleDelta += 1;
    if (this.down('s', 'control')) throttleDelta -= 1;
    if (this.mouseSteer) {
      roll += Math.max(-1, Math.min(1, this.mouseX * 1.6));
      pitch += Math.max(-1, Math.min(1, -this.mouseY * 1.6));
    }
    const c = v => Math.max(-1, Math.min(1, v));
    return { pitch: c(pitch), roll: c(roll), rudder: c(rudder),
             throttleDelta: c(throttleDelta), brake: this.down('b') };
  }
}
