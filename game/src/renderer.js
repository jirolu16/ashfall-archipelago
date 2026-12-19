// renderer.js — small WebGL1 engine: lit vertex-colour meshes, ocean, sky dome, particles.
import { mat4Multiply, mat4Perspective, mat4LookAt, mat4Translate, mat4RotateX, mat4RotateY, mat4RotateZ, mat4Scale, transformPoint, hexColor } from './math3d.js';

const MESH_VS = `
attribute vec3 aPos; attribute vec3 aNorm; attribute vec3 aCol;
uniform mat4 uMVP; uniform mat4 uModel;
varying vec3 vCol; varying vec3 vNorm; varying vec3 vWorld;
void main(){ vec4 w = uModel * vec4(aPos,1.0); vWorld = w.xyz;
  vNorm = normalize(mat3(uModel[0].xyz, uModel[1].xyz, uModel[2].xyz) * aNorm);
  vCol = aCol; gl_Position = uMVP * vec4(aPos,1.0); }`;
const MESH_FS = `
precision mediump float;
varying vec3 vCol; varying vec3 vNorm; varying vec3 vWorld;
uniform vec3 uSunDir; uniform vec3 uSunCol; uniform vec3 uAmbient;
uniform vec3 uCam; uniform vec3 uFogCol; uniform float uFogDensity; uniform float uEmissive;
void main(){
  vec3 n = normalize(vNorm);
  float diff = max(dot(n, normalize(uSunDir)), 0.0);
  vec3 viewDir = normalize(uCam - vWorld);
  vec3 halfV = normalize(viewDir + normalize(uSunDir));
  float spec = pow(max(dot(n, halfV), 0.0), 42.0) * 0.35;
  vec3 col = vCol * (uAmbient + uSunCol * diff) + uSunCol * spec + vCol * uEmissive;
  float dist = length(uCam - vWorld);
  float fog = 1.0 - exp(-uFogDensity * dist);
  gl_FragColor = vec4(mix(col, uFogCol, clamp(fog,0.0,1.0)), 1.0);
}`;
const OCEAN_VS = `
attribute vec3 aPos; uniform mat4 uMVP; uniform float uTime;
varying vec3 vWorld;
void main(){ vec3 p = aPos;
  p.y += sin(p.x*0.012 + uTime*1.1)*1.6 + cos(p.z*0.009 + uTime*0.8)*1.6;
  vWorld = p; gl_Position = uMVP * vec4(p,1.0); }`;
const OCEAN_FS = `
precision mediump float;
varying vec3 vWorld;
uniform vec3 uCam; uniform vec3 uSunDir; uniform vec3 uDeep; uniform vec3 uShallow;
uniform vec3 uFogCol; uniform float uFogDensity; uniform float uTime;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
void main(){
  vec3 viewDir = normalize(uCam - vWorld);
  float fres = pow(1.0 - max(viewDir.y, 0.0), 2.0);
  vec3 col = mix(uDeep, uShallow, fres*0.75);
  vec2 g = floor(vWorld.xz * 0.055 + vec2(uTime*0.7, uTime*0.45));
  float sparkle = step(0.965, hash(g)) * 0.55;
  vec3 halfV = normalize(viewDir + normalize(uSunDir));
  float glint = pow(max(halfV.y, 0.0), 90.0) * 0.9;
  col += vec3(1.0,0.85,0.6) * (sparkle + glint);
  float dist = length(uCam - vWorld);
  float fog = 1.0 - exp(-uFogDensity * dist);
  gl_FragColor = vec4(mix(col, uFogCol, clamp(fog,0.0,1.0)), 1.0);
}`;
const SKY_VS = `attribute vec3 aPos; uniform mat4 uMVP; varying vec3 vDir;
void main(){ vDir = aPos; vec4 p = uMVP * vec4(aPos,1.0); gl_Position = p.xyww; }`;
const SKY_FS = `
precision mediump float; varying vec3 vDir;
uniform vec3 uZenith; uniform vec3 uHorizon; uniform vec3 uSunDir; uniform vec3 uSunCol; uniform float uStars;
float hash(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,45.164)))*43758.5453); }
void main(){
  vec3 d = normalize(vDir);
  float t = pow(clamp(d.y, 0.0, 1.0), 0.55);
  vec3 col = mix(uHorizon, uZenith, t);
  float sunAmt = max(dot(d, normalize(uSunDir)), 0.0);
  col += uSunCol * (pow(sunAmt, 350.0)*1.6 + pow(sunAmt, 18.0)*0.38 + pow(sunAmt, 4.0)*0.12);
  if (uStars > 0.01 && d.y > 0.02) {
    vec3 cell = floor(d * 220.0);
    float s = step(0.9985, hash(cell)) * uStars * smoothstep(0.02, 0.35, d.y);
    col += vec3(s);
  }
  gl_FragColor = vec4(col, 1.0);
}`;
const POINT_VS = `
attribute vec3 aPos; attribute vec3 aCol; attribute float aSize;
uniform mat4 uMVP; varying vec3 vCol;
void main(){ vCol = aCol; vec4 p = uMVP * vec4(aPos,1.0);
  gl_PointSize = clamp(aSize * 320.0 / max(p.w, 1.0), 1.0, 64.0); gl_Position = p; }`;
const POINT_FS = `
precision mediump float; varying vec3 vCol; uniform float uAlpha;
void main(){ vec2 c = gl_PointCoord - 0.5; float d = length(c);
  float a = smoothstep(0.5, 0.08, d) * uAlpha; if (a < 0.01) discard;
  gl_FragColor = vec4(vCol, a); }`;

function compile(gl, type, src) {
  const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
  return sh;
}
function program(gl, vs, fs) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vs));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  const uniforms = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) { const info = gl.getActiveUniform(p, i); uniforms[info.name] = gl.getUniformLocation(p, info.name); }
  return { p, uniforms };
}

// Geometry accumulator: flat-shaded triangles with per-vertex colour.
export class GeoBuilder {
  constructor() { this.pos = []; this.norm = []; this.col = []; }
  tri(a, b, c, color) {
    const ux = b[0]-a[0], uy = b[1]-a[1], uz = b[2]-a[2];
    const vx = c[0]-a[0], vy = c[1]-a[1], vz = c[2]-a[2];
    let nx = uy*vz-uz*vy, ny = uz*vx-ux*vz, nz = ux*vy-uy*vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx/=l; ny/=l; nz/=l;
    for (const p of [a,b,c]) { this.pos.push(p[0],p[1],p[2]); this.norm.push(nx,ny,nz); this.col.push(color[0],color[1],color[2]); }
  }
  quad(a, b, c, d, color) { this.tri(a,b,c,color); this.tri(a,c,d,color); }
  // Axis-aligned box centred at (x,y,z), optionally rotated by a matrix.
  box(x, y, z, sx, sy, sz, color, matrix = null) {
    const hx=sx/2, hy=sy/2, hz=sz/2;
    let v = [[-hx,-hy,-hz],[hx,-hy,-hz],[hx,hy,-hz],[-hx,hy,-hz],[-hx,-hy,hz],[hx,-hy,hz],[hx,hy,hz],[-hx,hy,hz]];
    v = v.map(p => { const q = matrix ? transformPoint(matrix, p) : p; return [q[0]+x, q[1]+y, q[2]+z]; });
    const faces = [[0,1,2,3],[5,4,7,6],[4,0,3,7],[1,5,6,2],[3,2,6,7],[4,5,1,0]];
    for (const f of faces) this.quad(v[f[0]], v[f[1]], v[f[2]], v[f[3]], color);
  }
  cone(x, y, z, r, h, color, seg = 8) {
    const apex = [x, y + h, z];
    for (let i = 0; i < seg; i++) {
      const a1 = i/seg*Math.PI*2, a2 = (i+1)/seg*Math.PI*2;
      this.tri([x+Math.cos(a1)*r, y, z+Math.sin(a1)*r], [x+Math.cos(a2)*r, y, z+Math.sin(a2)*r], apex, color);
    }
  }
  cylinder(x, y, z, r, h, color, seg = 10, matrix = null) {
    for (let i = 0; i < seg; i++) {
      const a1 = i/seg*Math.PI*2, a2 = (i+1)/seg*Math.PI*2;
      let pts = [[Math.cos(a1)*r,-h/2,Math.sin(a1)*r],[Math.cos(a2)*r,-h/2,Math.sin(a2)*r],
                 [Math.cos(a2)*r,h/2,Math.sin(a2)*r],[Math.cos(a1)*r,h/2,Math.sin(a1)*r]];
      pts = pts.map(p => { const q = matrix ? transformPoint(matrix,p) : p; return [q[0]+x,q[1]+y,q[2]+z]; });
      this.quad(pts[0],pts[1],pts[2],pts[3],color);
    }
  }
  sphere(x, y, z, r, color, seg = 10, squash = 1) {
    for (let i = 0; i < seg; i++) {
      const t1 = i/seg*Math.PI, t2 = (i+1)/seg*Math.PI;
      for (let j = 0; j < seg; j++) {
        const p1 = j/seg*Math.PI*2, p2 = (j+1)/seg*Math.PI*2;
        const pt = (t,p) => [x + r*Math.sin(t)*Math.cos(p), y + r*Math.cos(t)*squash, z + r*Math.sin(t)*Math.sin(p)];
        this.quad(pt(t1,p1), pt(t1,p2), pt(t2,p2), pt(t2,p1), color);
      }
    }
  }
  torus(x, y, z, R, r, color, matrix = null, seg = 28, tube = 8) {
    const pt = (u, v) => {
      const p = [(R + r*Math.cos(v))*Math.cos(u), (R + r*Math.cos(v))*Math.sin(u), r*Math.sin(v)];
      const q = matrix ? transformPoint(matrix, p) : p;
      return [q[0]+x, q[1]+y, q[2]+z];
    };
    for (let i = 0; i < seg; i++) for (let j = 0; j < tube; j++) {
      const u1=i/seg*Math.PI*2, u2=(i+1)/seg*Math.PI*2, v1=j/tube*Math.PI*2, v2=(j+1)/tube*Math.PI*2;
      this.quad(pt(u1,v1), pt(u2,v1), pt(u2,v2), pt(u1,v2), color);
    }
  }
  get vertexCount() { return this.pos.length / 3; }
}

export class Renderer {
  constructor(canvas) {
    const gl = canvas.getContext('webgl', { antialias: true });
    if (!gl) throw new Error('no webgl');
    this.gl = gl; this.canvas = canvas;
    this.meshProg = program(gl, MESH_VS, MESH_FS);
    this.oceanProg = program(gl, OCEAN_VS, OCEAN_FS);
    this.skyProg = program(gl, SKY_VS, SKY_FS);
    this.pointProg = program(gl, POINT_VS, POINT_FS);
    gl.enable(gl.DEPTH_TEST);
    this.env = {
      sunDir: [0.45, 0.62, -0.35], sunCol: hexColor('#fff1d6'), ambient: [0.42,0.46,0.52],
      fogCol: hexColor('#bcd9ea'), fogDensity: 0.000085,
      zenith: hexColor('#2a6fc4'), horizon: hexColor('#cfe8f2'), stars: 0,
      deep: hexColor('#0d4a6e'), shallow: hexColor('#3fa7b8'),
    };
    this.time = 0;
  }
  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.floor(this.canvas.clientWidth * dpr), h = Math.floor(this.canvas.clientHeight * dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    this.gl.viewport(0, 0, w, h);
    this.aspect = w / h;
  }
  uploadMesh(builder) {
    const gl = this.gl;
    const make = arr => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW); return b; };
    return { pos: make(builder.pos), norm: make(builder.norm), col: make(builder.col), count: builder.vertexCount };
  }
  uploadDynamic(maxVerts) {
    const gl = this.gl;
    const make = () => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, maxVerts * 3 * 4, gl.DYNAMIC_DRAW); return b; };
    return { pos: make(), norm: make(), col: make(), count: 0, max: maxVerts };
  }
  updateDynamic(mesh, builder) {
    const gl = this.gl;
    const put = (buf, arr) => { gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Float32Array(arr)); };
    put(mesh.pos, builder.pos); put(mesh.norm, builder.norm); put(mesh.col, builder.col);
    mesh.count = Math.min(builder.vertexCount, mesh.max);
  }
  beginFrame(camPos, camTarget, up, fovy = 1.08) {
    this.resize();
    const gl = this.gl;
    gl.clearColor(this.env.fogCol[0], this.env.fogCol[1], this.env.fogCol[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    this.camPos = camPos;
    this.view = mat4LookAt(camPos, camTarget, up);
    this.proj = mat4Perspective(fovy, this.aspect, 0.5, 16000);
    this.vp = mat4Multiply(this.proj, this.view);
  }
  drawSky() {
    const gl = this.gl, { p, uniforms: u } = this.skyProg;
    if (!this.skyMesh) {
      const b = new GeoBuilder(); b.sphere(0, 0, 0, 1, [1,1,1], 18);
      this.skyMesh = this.uploadMesh(b);
    }
    gl.depthMask(false); gl.useProgram(p);
    const viewNoTrans = new Float32Array(this.view); viewNoTrans[12]=0; viewNoTrans[13]=0; viewNoTrans[14]=0;
    gl.uniformMatrix4fv(u.uMVP, false, mat4Multiply(this.proj, viewNoTrans));
    gl.uniform3fv(u.uZenith, this.env.zenith); gl.uniform3fv(u.uHorizon, this.env.horizon);
    gl.uniform3fv(u.uSunDir, this.env.sunDir); gl.uniform3fv(u.uSunCol, this.env.sunCol);
    gl.uniform1f(u.uStars, this.env.stars);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.skyMesh.pos);
    const loc = gl.getAttribLocation(p, 'aPos'); gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, this.skyMesh.count);
    gl.disableVertexAttribArray(loc); gl.depthMask(true);
  }
  drawMesh(mesh, model = null, emissive = 0) {
    if (!mesh.count) return;
    const gl = this.gl, { p, uniforms: u } = this.meshProg;
    gl.useProgram(p);
    const m = model || mat4Translate(0,0,0);
    gl.uniformMatrix4fv(u.uMVP, false, mat4Multiply(this.vp, m));
    gl.uniformMatrix4fv(u.uModel, false, m);
    gl.uniform3fv(u.uSunDir, this.env.sunDir); gl.uniform3fv(u.uSunCol, this.env.sunCol);
    gl.uniform3fv(u.uAmbient, this.env.ambient); gl.uniform3fv(u.uCam, this.camPos);
    gl.uniform3fv(u.uFogCol, this.env.fogCol); gl.uniform1f(u.uFogDensity, this.env.fogDensity);
    gl.uniform1f(u.uEmissive, emissive);
    const bind = (name, buf) => { const loc = gl.getAttribLocation(p, name);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 0, 0); return loc; };
    const locs = [bind('aPos', mesh.pos), bind('aNorm', mesh.norm), bind('aCol', mesh.col)];
    gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
    for (const l of locs) gl.disableVertexAttribArray(l);
  }
  drawOcean() {
    const gl = this.gl, { p, uniforms: u } = this.oceanProg;
    if (!this.oceanMesh) {
      const b = new GeoBuilder(); const S = 15000, N = 48;
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
        const x0 = -S/2 + S*i/N, x1 = -S/2 + S*(i+1)/N, z0 = -S/2 + S*j/N, z1 = -S/2 + S*(j+1)/N;
        b.quad([x0,0,z0],[x1,0,z0],[x1,0,z1],[x0,0,z1],[1,1,1]);
      }
      this.oceanMesh = this.uploadMesh(b);
    }
    gl.useProgram(p);
    gl.uniformMatrix4fv(u.uMVP, false, this.vp);
    gl.uniform1f(u.uTime, this.time);
    gl.uniform3fv(u.uCam, this.camPos); gl.uniform3fv(u.uSunDir, this.env.sunDir);
    gl.uniform3fv(u.uDeep, this.env.deep); gl.uniform3fv(u.uShallow, this.env.shallow);
    gl.uniform3fv(u.uFogCol, this.env.fogCol); gl.uniform1f(u.uFogDensity, this.env.fogDensity);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.oceanMesh.pos);
    const loc = gl.getAttribLocation(p, 'aPos'); gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, this.oceanMesh.count);
    gl.disableVertexAttribArray(loc);
  }
  drawPoints(points, alpha = 0.85) {
    // points: {pos:[], col:[], size:[]}
    const n = points.size.length; if (!n) return;
    const gl = this.gl, { p, uniforms: u } = this.pointProg;
    if (!this.pointBufs) {
      const make = () => gl.createBuffer();
      this.pointBufs = { pos: make(), col: make(), size: make() };
    }
    gl.useProgram(p);
    gl.uniformMatrix4fv(u.uMVP, false, this.vp);
    gl.uniform1f(u.uAlpha, alpha);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    const bind = (name, buf, arr, comps) => { const loc = gl.getAttribLocation(p, name);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, comps, gl.FLOAT, false, 0, 0); return loc; };
    const locs = [bind('aPos', this.pointBufs.pos, points.pos, 3),
                  bind('aCol', this.pointBufs.col, points.col, 3),
                  bind('aSize', this.pointBufs.size, points.size, 1)];
    gl.drawArrays(gl.POINTS, 0, n);
    for (const l of locs) gl.disableVertexAttribArray(l);
    gl.depthMask(true); gl.disable(gl.BLEND);
  }
}
export { mat4Translate, mat4RotateX, mat4RotateY, mat4RotateZ, mat4Scale, mat4Multiply };
