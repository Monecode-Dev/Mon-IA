// Visor de hologramas: el mismo dibujo que la app del teléfono (android-mon/.../HoloActivity.kt).
export const VERTEX = `attribute vec4 a; uniform mat4 m; uniform vec3 off; uniform float t; uniform float b; uniform vec2 px; uniform float ps; varying float y; varying float e; varying float d;
void main(){ float s=a.w; float p=clamp(b*1.7-s*0.7,0.0,1.0); p=1.0-pow(1.0-p,3.0); float ang=s*40.0+(1.0-p)*5.0; vec3 far=vec3(cos(ang),sin(s*91.0),sin(ang))*(2.6+s);
 vec3 v=mix(a.xyz*0.2+far,a.xyz,p)+off; float g=step(0.985,fract(sin(floor(t*9.0)+floor(v.y*14.0)*7.3)*437.5)); v.x+=g*0.02; y=v.y; e=1.0-p; vec4 q=m*vec4(v,1.0); d=clamp(1.75-q.w*0.28,0.25,1.2); q.xy+=px*q.w; gl_Position=q; gl_PointSize=ps*(1.0+2.0*e); }`
export const FRAGMENT = `precision mediump float; uniform vec3 c; uniform float al; uniform float tf; varying float y; varying float e; varying float d;
void main(){ float scan=0.82+0.18*sin(y*110.0+tf*5.0); float band=smoothstep(0.10,0.0,abs(y-(fract(tf*0.22)*3.0-1.5))); vec3 k=mix(c,vec3(1.0,0.75,0.3),e*0.8)+band*0.35; float o=al*scan*d*(1.0+band+e); gl_FragColor=vec4(k*o,o*0.6); }`
const GLOW = [[0, 0, .75], [1.4, 0, .16], [-1.4, 0, .16], [0, 1.4, .16], [0, -1.4, .16], [3.2, 3.2, .06], [-3.2, 3.2, .06], [3.2, -3.2, .06], [-3.2, -3.2, .06]]
const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o }
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
export class HoloView {
  constructor (canvas) {
    this.c = canvas; this.meshes = []; this.yaw = .5; this.pitch = .32; this.zoom = 1; this.spin = .35; this.picked = -1; this.explode = false; this.gold = false; this.apart = 0; this.onPick = () => {}; this.where = () => {}
    const gl = this.gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: true, preserveDrawingBuffer: false }); if (!gl) throw new Error('Este equipo no permite gráficos 3D')
    const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x }
    const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, VERTEX)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FRAGMENT)); gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p))
    gl.useProgram(p); gl.enableVertexAttribArray(0); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.clearColor(0, 0, 0, 0); this.u = Object.fromEntries(['m', 'off', 't', 'tf', 'b', 'px', 'ps', 'c', 'al'].map(n => [n, gl.getUniformLocation(p, n)])); this.touch(); this.last = performance.now(); const loop = () => { if (!window.monHidden) this.draw(); requestAnimationFrame(loop) }; loop()
  }
  buf (a, step) { const n = a.length / 3; const o = new Float32Array(n * 4); let s = 0; for (let i = 0; i < n; i++) { if (i % step === 0) s = Math.random(); o.set([a[i * 3], a[i * 3 + 1], a[i * 3 + 2], s], i * 4) } const b = this.gl.createBuffer(); this.gl.bindBuffer(this.gl.ARRAY_BUFFER, b); this.gl.bufferData(this.gl.ARRAY_BUFFER, o, this.gl.STATIC_DRAW); return b }
  show (h) {
    for (const m of this.meshes) { this.gl.deleteBuffer(m.lb); this.gl.deleteBuffer(m.db) }
    this.meshes = h.parts.map(p => { const a = p.lines.length ? p.lines : p.dots; const c = [0, 0, 0]; for (let i = 0; i < a.length; i++) c[i % 3] += a[i] * 3 / a.length; return { p, c, lb: this.buf(p.lines, 2), ln: p.lines.length / 3, db: this.buf(p.dots, 1), dn: p.dots.length / 3, move: [0, 0, 0], glow: 0 } })
    this.born = performance.now(); this.picked = -1; this.zoom = 1; this.explode = false; this.onPick(null)
  }
  clear () { this.show({ parts: [] }) }
  draw () {
    const gl = this.gl; const now = performance.now(); const dt = Math.min(.05, (now - this.last) / 1000); this.last = now; const t = (now % 1e6) / 1000; const d = window.devicePixelRatio || 1; const w = Math.round(this.c.clientWidth * d); const h = Math.round(this.c.clientHeight * d); if (this.c.width !== w || this.c.height !== h) { this.c.width = w; this.c.height = h } gl.viewport(0, 0, w, h)
    if (!this.down) { this.yaw += this.spin * dt; this.spin += (.35 - this.spin) * dt * 1.5 } this.apart += ((this.explode ? 1 : 0) - this.apart) * Math.min(1, dt * 6); gl.clear(gl.COLOR_BUFFER_BIT); if (!this.meshes.length) return
    const r = w / h; const f = 1 / (r < 1 ? Math.tan(.36) / r : Math.tan(.358)); const P = new Float32Array([f / r, 0, 0, 0, 0, f, 0, 0, 0, 0, -1.0067, -1, 0, 0, -.2007, 0]); const [cy, sy, cp, sp] = [Math.cos(this.yaw), Math.sin(this.yaw), Math.cos(this.pitch), Math.sin(this.pitch)]
    const V = new Float32Array([cy, sp * sy, -cp * sy, 0, 0, cp, sp, 0, sy, -sp * cy, cp * cy, 0, 0, 0, -(3.3 + 1.3 * this.apart) / this.zoom, 1]); this.m = mul(P, V); this.w = w / d; this.h = h / d; const u = this.u
    gl.uniformMatrix4fv(u.m, false, this.m); gl.uniform1f(u.t, t); gl.uniform1f(u.tf, t); gl.uniform1f(u.b, Math.min(1, (now - this.born) / 1700))
    this.meshes.forEach((m, i) => {
      const k = this.apart * .75; gl.uniform3f(u.off, ...m.c.map((x, j) => x * k + m.move[j])); m.glow += ((i === this.picked ? 1 : 0) - m.glow) * Math.min(1, dt * 10); const hot = (m.p.tone === 1) !== this.gold; const c = hot ? [1, .62, .16] : [.12, .72, 1]; const s = m.glow * .6; gl.uniform3f(u.c, c[0] + s, c[1] + s * .6, c[2] + s * .4)
      const dense = m.ln > 9000 ? Math.max(.2, Math.sqrt(4500 / m.ln)) : 1; const dim = this.picked >= 0 && i !== this.picked ? .45 : 1
      if (m.ln) { gl.bindBuffer(gl.ARRAY_BUFFER, m.lb); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 16, 0); for (const [x, y, a] of GLOW) { if (a < .2 && m.ln > 60000) continue; gl.uniform2f(u.px, x * d * 2 / w, y * d * 2 / h); gl.uniform1f(u.al, a * dense * dim * (1 + m.glow)); gl.uniform1f(u.ps, 2); gl.drawArrays(gl.LINES, 0, m.ln) } gl.uniform2f(u.px, 0, 0); gl.uniform1f(u.al, .28 * dense * dim); gl.uniform1f(u.ps, 4); gl.drawArrays(gl.POINTS, 0, m.ln) }
      if (m.dn) { gl.bindBuffer(gl.ARRAY_BUFFER, m.db); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 16, 0); gl.uniform2f(u.px, 0, 0); gl.uniform1f(u.al, (m.dn > 6000 ? .42 : .8) * dim); gl.uniform1f(u.ps, 3.5); gl.drawArrays(gl.POINTS, 0, m.dn) }
    }); this.where(this.meshes[this.picked] ? this.spot(this.meshes[this.picked]) : null)
  }
  spot (m) { const k = 1 + this.apart * .75; const v = [...m.c.map((x, j) => x * k + m.move[j]), 1]; const o = [0, 1, 2, 3].map(r => v.reduce((s, x, c) => s + this.m[c * 4 + r] * x, 0)); return o[3] <= 0 ? null : [(o[0] / o[3] + 1) / 2 * this.w, (1 - o[1] / o[3]) / 2 * this.h] }
  near (x, y) { let b = -1; let d = 90; this.meshes.forEach((m, i) => { const s = this.spot(m); if (s) { const q = Math.hypot(s[0] - x, s[1] - y); if (q < d) { d = q; b = i } } }); return b }
  touch () {
    const c = this.c; let px, py, far, at, held
    c.addEventListener('pointerdown', e => { c.setPointerCapture(e.pointerId); this.down = true; px = e.offsetX; py = e.offsetY; far = 0; at = e.timeStamp; held = -1 })
    c.addEventListener('pointermove', e => { if (!this.down) return; const a = e.offsetX - px; const b = e.offsetY - py; px = e.offsetX; py = e.offsetY; if (held < 0 && this.picked >= 0 && far < 10 && this.near(px, py) === this.picked) held = this.picked; far += Math.abs(a) + Math.abs(b); const m = this.meshes[held]; if (m) { const k = 3.3 / this.zoom / this.h; m.move[0] += a * k * Math.cos(this.yaw); m.move[2] += a * k * Math.sin(this.yaw); m.move[1] -= b * k } else { this.yaw += a * .008; this.pitch = clamp(this.pitch + b * .006, -1.5, 1.5); this.spin = clamp(a * .3, -6, 6) } })
    const up = e => { if (!this.down) return; this.down = false; if (far < 10 && e.timeStamp - at < 350) { const n = this.near(e.offsetX, e.offsetY); this.picked = n === this.picked ? -1 : n; const m = this.meshes[this.picked]; this.onPick(m ? { name: m.p.name, index: this.picked + 1, total: this.meshes.length } : null) } }
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up); c.addEventListener('wheel', e => { e.preventDefault(); this.zoom = clamp(this.zoom * Math.exp(-e.deltaY * .0012), .5, 5) }, { passive: false })
  }
}
