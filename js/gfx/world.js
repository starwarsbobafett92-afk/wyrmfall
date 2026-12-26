// Scene manager: hangar views and the battle view (bridge interior or chase camera).
import { THREE, put, box, cyl, cone, ball, lam, flat, lit, addMat, glow, glowTex, panelTex, grateTex, rockTex, canvas, mix, hue, dispose } from './kit.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { buildShip } from './ship.js';
import { buildDragon } from './dragon.js';
import { buildFoe } from './foe.js';
import { buildBridge, buildCrew, SEATS } from './bridge.js';
import { SECTOR, ELEMENTS, BY_ID } from '../data.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), R = (a, b) => a + Math.random() * (b - a), lerp = (a, b, k) => a + (b - a) * k, cl = (v, a, b) => Math.min(b, Math.max(a, v));
const PICK = { fuel: '#5ad1ff', scrap: '#ffc65a', torp: '#ff8a4a', patch: '#6dff8a', cache: '#d58bff' };
export const PICK_COLOR = PICK;

function sky(sec) {
  const [a, b, c] = sec.sky, tex = canvas(1024, 512, (g, w, h) => {
    g.fillStyle = a; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 46; i++) { const x = R(0, w), y = R(h * .2, h * .8), r = R(40, 190), col = Math.random() < .75 ? b : mix(b, c, .4); for (const ox of [0, -w, w]) { const q = g.createRadialGradient(x + ox, y, 0, x + ox, y, r); q.addColorStop(0, col + '22'); q.addColorStop(1, col + '00'); g.fillStyle = q; g.fillRect(x + ox - r, y - r, r * 2, r * 2); } }
  });
  const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.SphereGeometry(1500, 24, 16), new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, depthWrite: false })));
  const sp = new Float32Array(1500 * 3), sc = new Float32Array(1500 * 3), tint = new THREE.Color(c); for (let i = 0; i < 1500; i++) { const v = V(R(-1, 1), R(-1, 1), R(-1, 1)).normalize().multiplyScalar(1400), k = .25 + Math.random() ** 4 * 1.6, w = Math.random(); sp.set([v.x, v.y, v.z], i * 3); sc.set([k * (1 - w + w * tint.r), k * (1 - w + w * tint.g), k * (1 - w + w * tint.b)], i * 3); } const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.BufferAttribute(sp, 3)); sg.setAttribute("color", new THREE.BufferAttribute(sc, 3)); g.add(new THREE.Points(sg, new THREE.PointsMaterial({ size: 2, sizeAttenuation: false, vertexColors: true, fog: false, depthWrite: false })));
  const sun = glow(c, sec.id === 'solar' ? 900 : 260, 1); sun.position.set(-420, 260, -1100); g.add(sun); const core = glow('#ffffff', sec.id === 'solar' ? 380 : 90, 1); core.position.copy(sun.position); g.add(core); for (const k of [.55, .3, -.2]) { const f = glow(c, 40 + k * 50, .16); f.position.set(sun.position.x * k, sun.position.y * k, -1000); g.add(f); }
  const pt = canvas(256, 128, (q, w, h) => { for (let y = 0; y < h; y += 5) { q.fillStyle = mix(b, Math.random() < .5 ? a : c, Math.random() * .5); q.fillRect(0, y, w, 5); } for (let i = 0; i < 260; i++) { q.fillStyle = `rgba(0,0,0,${Math.random() * .2})`; q.fillRect(R(0, w), R(0, h), R(5, 50), 2); } });
  const planet = put(g, new THREE.SphereGeometry(190, 20, 14), lam(pt), 520, -240, -980); planet.name = 'planet'; if (sec.id === 'rime' || sec.id === 'umbral') put(g, new THREE.RingGeometry(240, 360, 40), addMat(c, .25), 520, -240, -980, 1.25, .25); return g;
}

export class World {
  constructor(el, opts) {
    this.el = el; this.opts = opts; const r = this.r = new THREE.WebGLRenderer({ canvas: el, antialias: opts.quality > 0, powerPreference: 'high-performance' }); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.15;
    this.cam = new THREE.PerspectiveCamera(66, 1, .08, 4000); this.scene = new THREE.Scene(); this.scene.add(this.cam); this.t = 0; this.trauma = 0; this.look = { x: 0, y: 0 }; this.orbit = { a: .7, h: .22, d: 0, auto: true }; this.mode = null; this.focus = 'ship'; this.view = 'bridge';
    this.comp = new EffectComposer(r); this.rp = new RenderPass(this.scene, this.cam); this.comp.addPass(this.rp); this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .62, .5, .82); this.comp.addPass(this.bloom); this.comp.addPass(new OutputPass());
    this.makeParticles(); addEventListener('resize', () => this.resize()); this.resize();
  }
  resize() { const w = innerWidth, h = innerHeight, q = [.7, 1, 1.75][this.opts.quality] ?? 1; this.r.setPixelRatio(Math.min(devicePixelRatio, q)); this.r.setSize(w, h, false); this.comp.setPixelRatio(Math.min(devicePixelRatio, q)); this.comp.setSize(w, h); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
  clear() { for (const o of [...this.scene.children]) if (o !== this.cam && o !== this.pts) dispose(o); this.fx = []; this.ents = new Map(); this.life.fill(0); this.bridge = this.ship = this.dragon = this.foe = this.foeK = null; }
  // Whatever we are fighting: a ship, or the dragon.
  get tgt() { return this.foe || this.dragon; }

  // ----- particles -----
  makeParticles() { const n = this.pn = 1100, g = new THREE.BufferGeometry(); this.pp = new Float32Array(n * 3).fill(9999); this.pc = new Float32Array(n * 3); this.pv = new Float32Array(n * 3); this.life = new Float32Array(n); this.maxl = new Float32Array(n).fill(1); this.base = new Float32Array(n * 3); this.pi = 0; g.setAttribute('position', new THREE.BufferAttribute(this.pp, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.pc, 3)); this.pts = new THREE.Points(g, new THREE.PointsMaterial({ size: 1.5, map: glowTex(), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); this.pts.frustumCulled = false; this.scene.add(this.pts); this.tc = new THREE.Color(); }
  spark(p, color, n = 10, sp = 12, life = .7, dz = 0) { this.tc.set(color); for (let k = 0; k < n; k++) { const i = this.pi = (this.pi + 1) % this.pn, j = i * 3; this.pp[j] = p.x; this.pp[j + 1] = p.y; this.pp[j + 2] = p.z; this.pv[j] = R(-sp, sp); this.pv[j + 1] = R(-sp, sp); this.pv[j + 2] = R(-sp, sp) + dz; this.base[j] = this.tc.r * 1.6; this.base[j + 1] = this.tc.g * 1.6; this.base[j + 2] = this.tc.b * 1.6; this.life[i] = this.maxl[i] = life * R(.5, 1.2); } }
  stepParticles(dt) { for (let i = 0; i < this.pn; i++) { if (this.life[i] <= 0) continue; const j = i * 3; this.life[i] -= dt; const f = Math.max(0, this.life[i] / this.maxl[i]); for (let k = 0; k < 3; k++) { this.pp[j + k] += this.pv[j + k] * dt; this.pc[j + k] = this.base[j + k] * f; } if (this.life[i] <= 0) this.pp[j] = 9999; } this.pts.geometry.attributes.position.needsUpdate = this.pts.geometry.attributes.color.needsUpdate = true; }
  addFx(o, life, up) { this.scene.add(o); this.fx.push({ o, t: 0, life, up }); }
  boom(p, r, color = '#ffb060') { this.spark(p, color, 14 + r * 4, 7 + r * 3, .8, 10); this.spark(p, '#ffffff', 5, 5, .35, 10); const g = glow(color, r * 6, 1); g.position.copy(p); this.addFx(g, .4, (o, f) => { o.material.opacity = 1 - f; o.scale.setScalar(r * (5 + f * 7)); }); }

  // ----- hangar -----
  hangar(prof, crew = []) {
    if (this.mode !== 'hangar') { this.clear(); this.mode = 'hangar'; this.scene.background = new THREE.Color('#05080d'); this.scene.fog = new THREE.Fog('#070c13', 26, 75); const s = this.set = new THREE.Group(); this.scene.add(s); const wall = lam(panelTex('#4a5663', '#24506f', { rep: 5 })), fl = lam(panelTex('#343c46', '#8a6a2a', { rep: 9 }));
      put(s, box(80, .4, 80), fl, 0, -.2); put(s, cyl(8.5, 9, .5, 12), lam(panelTex('#454f5b', '#b8862f', { rep: 3 })), 0, .2); put(s, new THREE.TorusGeometry(8.6, .08, 4, 36), lit('#5ab8ff', 1.4), 0, .5, 0, Math.PI / 2); put(s, box(80, 26, 1), wall, 0, 12, 26); for (const x of [1, -1]) { put(s, box(1, 26, 70), wall, x * 28, 12); for (let i = 0; i < 5; i++) { put(s, box(2, 24, 1.6), flat('#39434e'), x * 26, 12, -22 + i * 11); put(s, box(.2, 14, .3), lit('#5ab8ff', 1.3), x * 24.9, 10, -22 + i * 11); } for (let i = 0; i < 6; i++) put(s, box(R(1.6, 3), R(1.4, 2.6), 2), lam(panelTex(['#7a5a45', '#4d5c6b', '#6b6a3f'][i % 3], '#d8b890')), x * R(13, 21), 1.1, -14 + i * 5.5, 0, R(0, 3)); }
      put(s, box(80, 1, 60), wall, 0, 25); for (let i = 0; i < 4; i++) put(s, box(14, .3, .8), lit('#cfe6ff', 1.2), 0, 24.3, -12 + i * 8); const sk = sky(SECTOR.umbral); sk.position.z = -100; s.add(sk); put(s, box(80, 5, 1), wall, 0, 23, -30); const ff = put(s, new THREE.PlaneGeometry(56, 24), addMat('#3a8bff', .025), 0, 11, -29); ff.name = 'ff';
      s.add(new THREE.HemisphereLight('#a8c4e6', '#2a2320', 1.5)); const k = new THREE.DirectionalLight('#fff1d8', 2.4); k.position.set(8, 16, 10); s.add(k); const b = new THREE.PointLight('#4aa3ff', 220, 40); b.position.set(-9, 6, -9); s.add(b); const w = new THREE.PointLight('#ff9a4a', 150, 34); w.position.set(11, 3, 8); s.add(w); }
    const key = JSON.stringify([prof.ship, crew.map(c => [c.crew, c.role])]); if (key === this.hKey && this.ship) return; this.hKey = key; for (const o of [this.ship, this.bridge, this.squad]) if (o) dispose(o);
    this.ship = buildShip(prof.ship); this.ship.scale.setScalar(1.35); this.scene.add(this.ship);
    const by = {}; crew.forEach(c => by[c.role] = c); this.bridge = buildBridge(prof.ship, by, null); this.bridge.position.set(0, -60, 0); this.scene.add(this.bridge); this.bridge.add(new THREE.HemisphereLight('#cfe0f5', '#3a3530', .01));
    this.squad = new THREE.Group(); this.scene.add(this.squad); const n = crew.length; crew.forEach((c, i) => { const m = buildCrew(c.crew); m.position.set((i - (n - 1) / 2) * 1.5, .45, 7 + Math.abs(i - (n - 1) / 2) * -.35); m.rotation.y = Math.PI + (i - (n - 1) / 2) * -.12; this.squad.add(m); });
  }
  hangarCam(dt) {
    const o = this.orbit; if (o.auto) o.a += dt * .1; const s = this.ship, t = this.t, k = 1 - Math.exp(-dt * 4), wide = this.cam.aspect > 1.1; if (s) { s.position.y = 3.6 + Math.sin(t * .8) * .12; s.userData.update(t, dt, { thrust: .15 }); } this.bridge?.userData.update(t, dt, null); this.squad?.children.forEach(c => c.userData.update(t));
    let p, l, fov = 50; if (this.focus === 'bridge') { const a = Math.sin(o.a * 1.4) * .75; p = V(Math.sin(a) * 1.4, -57.1, 3.6); l = V(-Math.sin(a) * 3.2, -58.6 - o.h, -3); fov = 74; } else if (this.focus === 'crew') { const n = this.squad?.children.length || 1; p = V(Math.sin(o.a * .7) * 1.3, 1.9, 10.4 + n * 1.5); l = V(0, 1.5, 6.5); fov = 40; } else { const d = 15 + o.d; p = V(Math.sin(o.a) * d, 3.6 + o.h * 12, Math.cos(o.a) * d); l = V(0, 3.2, 0); }
    const jump = !this.hp || this.hp.distanceTo(p) > 25; this.hp = jump ? p : this.hp.lerp(p, k); this.hl = jump || !this.hl ? l : this.hl.lerp(l, k); this.cam.position.copy(this.hp); this.cam.up.set(0, 1, 0); this.cam.lookAt(this.hl); this.setFov(wide ? fov : fov + 34);
    // Shift the picture so the ship sits beside the menu panel instead of behind it.
    const off = wide ? this.panelShift || 0 : 0; this.cam.setViewOffset(innerWidth, innerHeight, off * innerWidth, wide ? 0 : innerHeight * .34, innerWidth, innerHeight);
  }
  setFov(f) { if (Math.abs(this.cam.fov - f) > .05) { this.cam.fov = f; this.cam.updateProjectionMatrix(); } }

  // ----- battle -----
  battle(cfg, crew, me) {
    this.clear(); this.mode = 'battle'; this.hKey = null; this.hp = null; this.cam.clearViewOffset(); this.sec = SECTOR[cfg.sector]; this.cfg = cfg; const s = this.scene; s.background = new THREE.Color(this.sec.sky[0]); s.fog = null; this.sky = sky(this.sec); s.add(this.sky);
    s.add(new THREE.HemisphereLight(mix(this.sec.sky[2], '#ffffff', .4), mix(this.sec.sky[1], '#000000', .2), 1.7)); const k = new THREE.DirectionalLight(this.sec.sky[2], 2.6); k.position.set(-6, 7, 9); s.add(k); const rim = new THREE.DirectionalLight('#ffffff', 1.1); rim.position.set(-4, 3, -8); s.add(rim);
    this.rig = new THREE.Group(); s.add(this.rig); this.ship = buildShip(cfg.ship); this.rig.add(this.ship); this.setSeat(crew, me); this.dragon = buildDragon(this.sec); s.add(this.dragon); this.pos = V(); this.vel = V(); this.dpos = V(0, 6, -260); this.S = null; this.strikeT = 0; this.age = 0;
    const n = 420, a = new Float32Array(n * 6); this.dust = Array.from({ length: n }, () => [R(-70, 70), R(-45, 45), R(-260, 20)]); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3)); this.streak = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: mix(this.sec.sky[2], '#ffffff', .4), transparent: true, opacity: .5, blending: THREE.AdditiveBlending })); this.streak.frustumCulled = false; s.add(this.streak);
    const nt = canvas(128, 128, (q, w, h) => { q.fillStyle = '#555'; q.fillRect(0, 0, w, h); for (let i = 0; i < 90; i++) { const x = R(0, w), y = R(0, h), r = R(5, 24), c = Math.random() < .5 ? '255,255,255' : '0,0,0', z = q.createRadialGradient(x, y, 0, x, y, r); z.addColorStop(0, `rgba(${c},.4)`); z.addColorStop(1, `rgba(${c},0)`); q.fillStyle = z; q.fillRect(x - r, y - r, r * 2, r * 2); } }); nt.repeat.set(3, 2);
    const cg = new THREE.CylinderGeometry(1, .07, 1, 18, 1, true); cg.translate(0, .5, 0); cg.rotateX(Math.PI / 2); const cm = addMat('#ffffff', .6); cm.map = nt; this.beam = new THREE.Mesh(cg, cm); this.beam.visible = false; s.add(this.beam); const c2 = addMat('#ffffff', .35); c2.map = nt; this.beam2 = new THREE.Mesh(cg, c2); s.add(this.beam2); this.beam2.visible = false;
    const ht = canvas(64, 64, q => { q.strokeStyle = '#fff'; q.lineWidth = 9; for (let i = -1; i < 3; i++) { q.beginPath(); q.moveTo(i * 32, 64); q.lineTo(i * 32 + 64, 0); q.stroke(); } }); const zm = addMat('#ff3b30', .2); zm.map = ht; this.zone = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), zm); this.zone.visible = false; s.add(this.zone);
    this.rocks = [0, 1, 2].map(() => { const q = new THREE.IcosahedronGeometry(1, 1), p = q.attributes.position, m = new Map(); for (let i = 0; i < p.count; i++) { const key = [p.getX(i), p.getY(i), p.getZ(i)].map(x => x.toFixed(3)).join(); if (!m.has(key)) m.set(key, R(.75, 1.2)); const f = m.get(key); p.setXYZ(i, p.getX(i) * f, p.getY(i) * f, p.getZ(i) * f); } q.computeVertexNormals(); return q; }); this.rockM = lam(rockTex(), mix(this.sec.sky[2], '#998877', .5));
  }
  setSeat(crew, me) { const by = {}; crew.forEach(c => by[c.role] = c); this.me = me; const key = JSON.stringify([me, crew.map(c => [c.role, c.name, c.crew])]); if (key === this.seatKey && this.bridge) return; this.seatKey = key; if (this.bridge) dispose(this.bridge); this.bridge = buildBridge(this.cfg.ship, by, me); this.rig.add(this.bridge); }
  snap(S) {
    const k = S.foe?.k || null; if (k !== this.foeK) { if (this.foe) dispose(this.foe); this.foeK = k; this.foe = k ? buildFoe(k) : null; if (k) { this.scene.add(this.foe); this.dpos.set(S.d.x, S.d.y, S.d.z); } } this.S = S; this.age = 0; const seen = new Set(); for (const e of S.ents) { seen.add(e.i); let o = this.ents.get(e.i); if (!o) { o = this.makeEnt(e); this.scene.add(o); this.ents.set(e.i, o); o.position.set(e.x, e.y, e.z); } o.userData.e = e; } for (const [i, o] of this.ents) if (!seen.has(i)) { o.parent?.remove(o); this.ents.delete(i); } }
  makeEnt(e) {
    const g = new THREE.Group(); this.lib ||= { fb: ball(.62, 1), min: cone(.8, 2.6, 4), wing: cone(.7, 2.6, 3) }; const c = e.e ? ELEMENTS[e.e].color : '#fff';
    if (e.k === 'fb') { this.fm ||= {}; const m = this.fm[c] ||= lit(mix(c, '#ffffff', .5), 1.7); const s = put(g, this.lib.fb, m); s.scale.setScalar(e.r); g.add(glow(c, e.r * 5.5, .9)); }
    else if (e.k === 'mis') { put(g, cone(.55, 2.6, 6), lit('#ffe0c0', 1.2), 0, 0, 0, Math.PI / 2); g.add(glow('#ff4a2a', 7, .9)); }
    else if (e.k === 'pod') { put(g, cyl(1.1, 1.5, 3.4, 6), flat('#6a4a3a'), 0, 0, 0, Math.PI / 2); put(g, cone(1.1, 1.6, 6), flat('#c9a24a'), 0, 0, 2.4, Math.PI / 2); const q = glow('#ffb050', 5, .9); q.position.z = -2.2; g.add(q); }
    else if (e.k === 'ion') { put(g, ball(1, 1), lit('#c8f4ff', 1.6)); g.add(glow('#4fe3ff', 11, 1)); }
    else if (e.k === 'ast') { const m = put(g, this.rocks[e.i % 3], this.rockM); m.scale.setScalar(e.r); g.userData.spin = V(R(-1, 1), R(-1, 1), R(-1, 1)); }
    else if (e.k === 'min') { this.mm ||= flat(mix(this.sec.body, '#000000', .2)); put(g, this.lib.min, this.mm, 0, 0, 0, Math.PI / 2); const w = [1, -1].map(s => put(g, this.lib.wing, this.mm, s * 1.5, .2, -.5, 0, 0, s * -1.5)); g.userData.wings = w; const q = glow(c, 2.6, .9); q.position.z = 1.1; g.add(q); }
    else { const pc = PICK[e.k], m = lit(pc, 1.1), geo = e.k === 'torp' ? cone(.5, 1.6, 6) : e.k === 'cool' ? cyl(.45, .45, 1.3, 8) : e.k === 'patch' ? box(1.4, .45, .45) : e.k === 'cache' ? new THREE.OctahedronGeometry(1.15) : box(.95, .95, .95); put(g, geo, m); if (e.k === 'patch') put(g, box(.45, 1.4, .45), m); g.add(glow(pc, e.k === 'cache' ? 7 : 4.5, .6)); put(g, new THREE.TorusGeometry(e.k === 'cache' ? 2.4 : 1.7, .06, 4, 18), m); g.userData.spin = V(.6, 1.6, 0); }
    return g;
  }
  muzzle(i) { const c = this.vMode === 'chase'; if (c) { const m = this.ship.userData.muzzles; return this.ship.localToWorld(m[i % m.length].clone()); } return this.rig.localToWorld(V(i % 2 ? 2.5 : -2.5, .1, -8)); }
  bolt(to, color, w) {
    this.gunI = (this.gunI || 0) + 1; const a = this.muzzle(this.gunI), b = V(...to), L = a.distanceTo(b), dir = b.clone().sub(a).normalize(), q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir); const fl = glow(color, 1.6, 1); fl.position.copy(a); this.addFx(fl, .07);
    if (w.beam || w.chain) { const n = w.chain ? 7 : 1; let p = a; for (let i = 1; i <= n; i++) { const e = a.clone().lerp(b, i / n); if (i < n) e.add(V(R(-2, 2), R(-2, 2), 0)); const l = p.distanceTo(e), g = new THREE.Group(); put(g, cyl(.05, .05, l, 5), lit('#ffffff', 1.5)); put(g, cyl(.2, .2, l, 6), addMat(color, .6)); g.position.copy(p).lerp(e, .5); g.quaternion.setFromUnitVectors(V(0, 1, 0), e.clone().sub(p).normalize()); this.addFx(g, w.chain ? .12 : .09); p = e; } this.spark(b, color, 3, 8, .35); return; }
    const rail = w.rate < 2, g = new THREE.Group(), len = rail ? 14 : 4.2, r = w.splash > 6 ? .24 : rail ? .1 : .13; put(g, cyl(r * .6, r * .6, len, 5), lit('#ffffff', 1.5)); put(g, cyl(r * 1.9, r * 1.9, len * 1.06, 6), addMat(color, .7)); g.quaternion.copy(q); g.position.copy(a); const T = L / (rail ? 900 : 420); this.addFx(g, T, (o, f) => o.position.copy(a).lerp(b, f)); setTimeout(() => { if (this.mode === 'battle') { if (w.splash > 6) this.boom(b, 1.6, color); else this.spark(b, color, 5, 9, .4); } }, T * 1000);
  }
  event(e) {
    if (this.mode !== 'battle' || !this.S) return; const S = this.S, ec = e.e && ELEMENTS[e.e] ? ELEMENTS[e.e].color : '#ffb060', nova = hue(BY_ID[this.cfg.ship.strike].c, this.t);
    switch (e.k) {
      case 'shot': if (Array.isArray(e.p)) { const w = S.st.weapon, c = w.beam ? '#ff5a4a' : w.chain ? '#8df1ff' : w.splash > 6 ? '#ffd05a' : w.splash ? '#ffb03a' : w.rate < 2 ? '#69c8ff' : '#7dff6a'; this.bolt(e.p, c, w); if (e.hit && e.hit > 0) this.tgt.userData.hurt(); } break;
      case 'torp': { const a = this.rig.localToWorld(V(0, -1.4, -3)), g = new THREE.Group(); g.add(glow('#ffb060', 3.2, 1)); put(g, ball(.3), lit('#ffffff', 1.6)); const part = this.tgt.userData.parts[e.part]?.p || this.dpos, side = V(R(-14, 14), R(-3, 10), 0); this.addFx(g, .9, (o, f) => { const p = a.clone().lerp(part, f * f).add(side.clone().multiplyScalar(Math.sin(f * Math.PI))); o.position.copy(p); if (Math.random() < .8) this.spark(p, '#ffa050', 1, 1.5, .5); }); break; }
      case 'torphit': this.boom(this.tgt.userData.parts[e.part]?.p.clone() || this.dpos.clone(), 5, e.weak ? '#ffe08a' : '#ff9a4a'); this.tgt.userData.hurt(); this.shake(.25); break;
      case 'boom': this.boom(V(e.x, e.y, e.z), Math.min(4, e.r || 1), ec); break;
      case 'hurt': this.shake(Math.min(.75, .15 + e.n * .025)); if (S.shield > 0) { this.ship.userData.flash = 1; this.ship.userData.bubble.material.uniforms.c.value.set(ELEMENTS[S.pol].color); } if (e.hull) this.spark(this.pos.clone().add(V(R(-2, 2), R(-1, 1), -2)), '#ffb070', 14, 9, .7); break;
      case 'foeend': { const p = V(e.x, e.y, e.z); if (e.how === 'dead') { for (let i = 0; i < 7; i++) setTimeout(() => this.mode === 'battle' && this.boom(p.clone().add(V(R(-13, 13), R(-5, 5), R(-4, 4))), i > 5 ? 11 : 4, i % 2 ? '#ffffff' : '#ff8a3a'), i * 140); this.shake(.5); } else this.spark(p, '#bfe6ff', 70, 40, .8); break; }
      case 'shdown': this.spark(this.dpos.clone(), '#9fd8ff', 60, 34, .7); break; case 'launch': this.spark(this.dpos.clone(), '#ffb060', 20, 10, .5, 12); break;
      case 'brace': case 'blocked': this.ship.userData.flash = 1.6; this.ship.userData.bubble.material.uniforms.c.value.set('#ffffff'); if (e.k === 'brace') this.spark(this.pos.clone().add(V(0, 0, -5)), '#8ff7e0', 26, 12, .5); break;
      case 'intruder': this.shake(.5); break;
      case 'pick': this.spark(V(e.x, e.y, 0), PICK[e.what] || '#fff', 22, 9, .7); break;
      case 'strike': this.strikeT = 2; this.novaShot(nova); break;
      case 'emp': this.shake(.8); break; case 'zap': this.shake(.5); this.spark(this.pos.clone().add(V(0, 1, -6)), '#8df1ff', 40, 18, .6); break; case 'jump': this.shake(.7); break; case 'contact': this.shake(.35); break; case 'roar': this.shake(.6); break; case 'act': if (e.a === 'nova') { this.boom(this.dpos.clone(), 16, ec); this.shake(1); } break;
      case 'stun': case 'broke': this.spark(this.dpos.clone(), '#ffe9a0', 50, 24, 1); break;
      case 'win': for (let i = 0; i < 9; i++) setTimeout(() => this.mode === 'battle' && this.dragon && this.boom(this.dragon.userData.pts[Math.min(33, i * 3)].clone(), 6, i % 2 ? '#ffffff' : this.sec.glow), i * 380); this.shake(.7); break;
      case 'lose': for (let i = 0; i < 6; i++) setTimeout(() => this.mode === 'battle' && this.boom(this.pos.clone().add(V(R(-3, 3), R(-2, 2), R(-4, 2))), 3, '#ff8a4a'), i * 330); this.shake(1); break;
    }
  }
  // Crew Strike: a star of light swells on the bow, then flies into the dragon.
  novaShot(c) {
    const g = new THREE.Group(), halo = glow(c, 6, 1); put(g, ball(.8, 1), lit(mix(c, '#ffffff', .45), 1.5)); g.add(halo); const rings = [0, 1].map(i => put(g, new THREE.TorusGeometry(1.5 + i * .5, .07, 4, 24), lit(c, 1.3))); let from = null;
    this.addFx(g, 1.5, (o, f) => { const nose = this.ship.localToWorld(V(...this.ship.userData.nose).add(V(0, 0, -2))), charge = cl(f / .5, 0, 1); rings.forEach((r, i) => r.rotation.set(f * 9 + i, f * 7 * (i ? -1 : 1), 0)); o.scale.setScalar(.2 + charge * 1.6); if (f < .5) { o.position.copy(nose); from = nose; this.spark(nose.clone().add(V(R(-4, 4), R(-3, 3), R(-4, 1))), c, 1, 2, .3); } else { const k = (f - .5) / .5; o.position.copy(from || nose).lerp(this.dpos, k * k); this.spark(o.position, c, 3, 3, .5, 12); } if (f >= 1) { this.boom(this.dpos.clone(), 11, c); this.spark(this.dpos, '#ffffff', 60, 30, 1); this.tgt?.userData.hurt(); this.shake(.8); } });
  }
  shake(n) { if (this.opts.shake) this.trauma = Math.min(1, this.trauma + n); }

  // What the cursor is pointing at: { g: 'd' | entity id | null, p: dragon part, pt: world point }
  aim(nx, ny, assist = 1) {
    const S = this.S; if (!S) return null; const ray = this.ray ||= new THREE.Raycaster(); ray.setFromCamera({ x: nx, y: ny }, this.cam); const o = ray.ray.origin, d = ray.ray.direction, tmp = V(); let best = null;
    const test = (p, r, val, bias = 0) => { tmp.copy(p).sub(o); const along = tmp.dot(d); if (along < 6) return; const off = tmp.addScaledVector(d, -along).length(); const score = off / r + bias; if (off < r && (!best || score < best.score)) best = { ...val, score, pt: [p.x, p.y, p.z], along }; };
    for (const [i, e] of this.ents) { const u = e.userData.e; if (['fb', 'ast', 'min', 'mis', 'pod'].includes(u.k)) test(e.position, (u.r + .5 + Math.max(0, -e.position.z) * .012) * assist, { g: i }, -.4); }
    if (this.tgt?.visible) { const D = this.tgt.userData; for (const k in D.parts) test(D.parts[k].p, D.parts[k].r * assist * .9, { g: 'd', p: k }, S.weak?.p === k ? -.6 : 0); if (!best) for (let i = 1; i < 26; i++) test(D.pts[i], (D.rad(i) + .5) * assist, { g: 'd', p: 'body' }, .5); }
    if (best) return best; const p = o.clone().addScaledVector(d, 120); return { g: null, p: null, pt: [p.x, p.y, p.z] };
  }
  screen(v) { const p = v.clone().project(this.cam); return { x: (p.x + 1) / 2 * innerWidth, y: (1 - p.y) / 2 * innerHeight, on: p.z < 1 && Math.abs(p.x) < 1.05 && Math.abs(p.y) < 1.05 }; }

  battleStep(dt, local) {
    const S = this.S; this.sky.position.copy(this.cam.position); this.sky.getObjectByName('planet').rotation.y += dt * .01; const t = this.t; if (!S) { this.cam.position.set(0, 2, 10); this.cam.lookAt(0, 0, -50); return; } this.age += dt;
    const sh = local || S.ship, k = local ? 1 : 1 - Math.exp(-dt * 14); this.pos.x = lerp(this.pos.x, local ? sh.x : sh.x + sh.vx * Math.min(.15, this.age), k); this.pos.y = lerp(this.pos.y, local ? sh.y : sh.y + sh.vy * Math.min(.15, this.age), k); this.vel.x = lerp(this.vel.x, sh.vx, 1 - Math.exp(-dt * 8)); this.vel.y = lerp(this.vel.y, sh.vy, 1 - Math.exp(-dt * 8));
    this.rig.position.copy(this.pos);     // A barrel roll is one full turn for the whole ship. Crewmates hear about it in steps, so they play it on their own clock to keep it smooth.
    if (local) this.rollT = sh.rollT; else { if (sh.rollT > .3 && !(this.rollT > 0) && !this.rolled) { this.rollT = .62; this.rolled = true; } if (sh.rollT <= 0) this.rolled = false; this.rollT = Math.max(0, (this.rollT || 0) - dt); } if (sh.rollT > 0) this.rollDir = sh.rollDir;
    const rf = this.rollT > 0 ? 1 - this.rollT / .62 : 0, full = -(this.rollDir || 1) * rf * rf * (3 - 2 * rf) * Math.PI * 2;
    const striking = this.strikeT > 0; this.vMode = striking || S.phase === 'win' || S.phase === 'lose' ? 'chase' : this.view; const chase = this.vMode === 'chase'; this.ship.visible = chase && !(S.phase === 'lose' && S.endT > 2); this.bridge.visible = !chase; this.ship.rotation.z = chase ? -this.vel.x * .014 : 0; this.rig.rotation.set(this.vel.y * .008, -this.vel.x * .005, -this.vel.x * .011 + (chase || this.opts.shake ? full : full * .16));
    const nitro = S.pow.eng > 2 ? 1.4 : 1, spd = (S.phase === 'intro' ? 26 : 60 + 14 * (S.pow.eng)) * nitro; this.ship.userData.update(t, dt, { vx: this.vel.x, thrust: .35 + S.pow.eng * .2 }); this.bridge.userData.update(t, dt, S);
    // dragon
    const D = S.d, dk = 1 - Math.exp(-dt * 12); this.dragon.visible = !this.foe && S.phase !== 'voyage' && (S.phase !== 'intro' || S.it > 6.2); if (this.foe) this.foe.userData.update(t, dt, { ...D, x: this.dpos.x, y: this.dpos.y, z: this.dpos.z }, this.pos, null, S.threat, S); else if (!this.dragon.visible) this.dpos.set(D.x, D.y, D.z); this.dpos.lerp(V(D.x, D.y, D.z), dk); if (this.dragon.visible) this.dragon.userData.update(t, dt, { ...D, x: this.dpos.x, y: this.dpos.y, z: this.dpos.z }, this.pos, S.weak, S.threat);
    for (const [, o] of this.ents) { const e = o.userData.e, a = Math.min(.3, this.age), q = 1 - Math.exp(-dt * 16); o.position.x = lerp(o.position.x, e.x + e.vx * a, q); o.position.y = lerp(o.position.y, e.y + e.vy * a, q); o.position.z = lerp(o.position.z, e.z + e.vz * a, q); const s = o.userData.spin; if (s) { o.children[0].rotation.x += s.x * dt; o.children[0].rotation.y += s.y * dt; } if (o.userData.wings) o.userData.wings.forEach((w, i) => w.rotation.z = (i ? 1 : -1) * (1.5 + Math.sin(t * 14 + e.i) * .5)); o.visible = chase || o.position.z < -9 || o.position.distanceTo(this.pos) > 9; if (e.k === 'fb' && Math.random() < dt * 22) this.spark(o.position, ELEMENTS[e.e].color, 1, 1, .45); }
    // breath cone and the relayed danger zone
    const th = S.threat, cut = th?.a === 'beam', br = (cut || th?.a === 'breath') && th.live, B = { L: [-13, 0, 15, 17], R: [13, 0, 15, 17], U: [0, 9, 28, 10], D: [0, -9, 28, 10], C: [0, 0, 10, 17] }[th?.lane]; this.beam.visible = this.beam2.visible = !!br; if (br) { if (cut) { B[2] *= .22; B[3] *= .22; } const m = this.tgt.userData.mouth(), g = V(B[0], B[1], 6), c = ELEMENTS[th.e].color, gro = cl(((cut ? 2.2 : 2.6) - th.t) * 3, .1, 1); for (const [b, f] of [[this.beam, 1], [this.beam2, .6]]) { b.position.copy(m); b.lookAt(g); b.scale.set(B[2] * f * (.95 + Math.random() * .1), B[3] * f, m.distanceTo(g) * gro); b.material.color.set(f < 1 ? mix(c, '#ffffff', .6) : c); } this.beam.material.map.offset.y -= dt * 2.4; this.beam.material.map.offset.x += dt * .3; this.shake(dt * .5); if (Math.random() < dt * 40) this.spark(V(B[0] + R(-B[2], B[2]) * .7, B[1] + R(-B[3], B[3]) * .6, R(-40, -8)), c, 2, 6, .5, 40); }
    const zone = th?.lane && !th.live && S.relay.lane; this.zone.visible = !!zone; if (zone) { const Z = th.a === 'charge' ? { L: [-14, 0, 19, 30], C: [0, 0, 19, 30], R: [14, 0, 19, 30] }[th.lane] : { L: [-14, 0, 32, 34], R: [14, 0, 32, 34], U: [0, 8, 60, 18], D: [0, -8, 60, 18], C: [0, 0, 20, 34] }[th.lane]; this.zone.position.set(Z[0], Z[1], -30); this.zone.scale.set(Z[2], Z[3], 1); this.zone.material.map.repeat.set(Z[2] / 7, Z[3] / 7); this.zone.material.map.offset.x = t * .6; this.zone.material.opacity = .13 + .1 * Math.sin(t * 9); }
    if (S.wing > 0 && Math.random() < dt * 16) { const a = V(R(-40, 40), R(-20, 25), 10), b = this.dpos.clone().add(V(R(-6, 6), R(-5, 5), 0)), g = glow('#9dff8a', 1.8, 1); this.addFx(g, .55, (o, f) => o.position.copy(a).lerp(b, f)); }
    if (striking) this.strikeT -= dt;
    const p = this.streak.geometry.attributes.position.array; for (let i = 0; i < this.dust.length; i++) { const d = this.dust[i]; d[2] += spd * dt; if (d[2] > 20) { d[0] = this.pos.x + R(-70, 70); d[1] = this.pos.y + R(-45, 45); d[2] = -260; } const near = !chase && d[2] > -9 && Math.hypot(d[0] - this.pos.x, d[1] - this.pos.y) < 8; p.set(near ? [0, 0, 99, 0, 0, 99] : [d[0], d[1], d[2], d[0], d[1], d[2] - spd * .022], i * 6); } this.streak.geometry.attributes.position.needsUpdate = true;
    // camera
    this.trauma = Math.max(0, this.trauma - dt * 1.3); const q = this.trauma ** 2, sx = Math.sin(t * 47) * q, sy = Math.sin(t * 39 + 2) * q; this.cam.up.set(0, 1, 0);

    if (chase) { const win = S.phase === 'win' || S.phase === 'lose', a = win ? (S.endT || 0) * .22 : 0, want = V(this.pos.x * .88 + Math.sin(a) * 16, this.pos.y * .85 + (win ? 4.2 : 6.6), Math.cos(a) * 16); this.cp = this.cp && this.wasChase ? this.cp.lerp(want, 1 - Math.exp(-dt * 9)) : want; this.cam.position.copy(this.cp).add(V(sx, sy, 0)); const l = win ? this.pos.clone().lerp(this.dpos, .1) : V(this.pos.x * .7 + this.look.x * 9, this.pos.y * .6 + 3.4 + this.look.y * 6, -40); this.cam.lookAt(l); this.cam.rotateZ(-this.vel.x * .002 + sx * .05); this.setFov(this.cam.aspect > 1 ? 62 : 80); }
    else { const eye = SEATS[this.me || 'captain'].eye; this.rig.updateMatrixWorld(); this.cam.position.copy(this.rig.localToWorld(V(eye[0] + sx * .12, eye[1] + sy * .12 + Math.sin(t * 1.3) * .006, eye[2]))); const wide = this.me === 'gunner' ? .42 : .3; this.cam.quaternion.copy(this.rig.quaternion).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-.02 + this.look.y * (wide * .6) + sy * .03, -this.look.x * wide - (this.me === 'pilot' ? .1 : 0), sx * .04, 'YXZ'))); this.setFov(this.cam.aspect > 1 ? 68 : 84); }
    this.wasChase = chase; this.cam.updateMatrixWorld();
  }
  frame(dt, local) {
    this.t += dt; if (this.mode === 'hangar') this.hangarCam(dt); else if (this.mode === 'battle') this.battleStep(dt, local);
    for (const f of this.fx || []) { f.t += dt; const k = Math.min(1, f.t / f.life); f.up?.(f.o, k); if (k >= 1) { dispose(f.o); f.dead = true; } } if (this.fx) this.fx = this.fx.filter(f => !f.dead); this.stepParticles(dt);
    if (this.opts.bloom) this.comp.render(dt); else this.r.render(this.scene, this.cam);
  }
}
