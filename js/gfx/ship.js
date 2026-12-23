// Modular ship: every equipped module adds its own geometry. The ship points towards -z.
import { THREE, put, box, cyl, cone, ball, taper, lam, flat, lit, addMat, glow, blade, canvas, mix, hue, worldUV, shellMat } from './kit.js';
import { BY_ID } from '../data.js';

function hullTex(paint, pattern) {
  const [a, b, c] = paint;
  return canvas(256, 256, (g, w, h) => {
    g.fillStyle = a; g.fillRect(0, 0, w, h); const rect = (x, y, W, H, s) => { g.fillStyle = s; g.fillRect(x, y, W, H); };
    if (pattern === 'pt_stripe') { rect(108, 0, 40, h, b); rect(100, 0, 4, h, c); rect(152, 0, 4, h, c); }
    if (pattern === 'pt_chevron') for (let y = -40; y < h; y += 52) { g.fillStyle = b; g.beginPath(); g.moveTo(0, y + 40); g.lineTo(128, y); g.lineTo(256, y + 40); g.lineTo(256, y + 62); g.lineTo(128, y + 22); g.lineTo(0, y + 62); g.fill(); }
    if (pattern === 'pt_check') for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) if ((i + j) % 2) rect(i * 32, j * 32, 32, 32, b);
    if (pattern === 'pt_claw') { g.strokeStyle = b; g.lineWidth = 13; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(40 + i * 50, 20); g.quadraticCurveTo(20 + i * 50, 130, 70 + i * 50, 240); g.stroke(); } }
    if (pattern === 'pt_circuit') { g.strokeStyle = c; g.lineWidth = 3; for (let i = 0; i < 22; i++) { let x = Math.floor(Math.random() * 16) * 16, y = Math.floor(Math.random() * 16) * 16; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 4; k++) { if (k % 2) x += 32 * (Math.random() < .5 ? -1 : 1); else y += 32; g.lineTo(x, y); } g.stroke(); rect(x - 4, y - 4, 8, 8, c); } }
    if (pattern === 'pt_scale') for (let y = 0; y < 17; y++) for (let x = 0; x < 9; x++) { g.fillStyle = mix(a, b, .25 + Math.random() * .6); g.beginPath(); g.arc(x * 32 + (y % 2 ? 16 : 0), y * 16, 17, 0, Math.PI); g.fill(); g.strokeStyle = 'rgba(0,0,0,.35)'; g.stroke(); }
    if (pattern === 'pt_star') { let p = null; for (let i = 0; i < 26; i++) { const x = Math.random() * w, y = Math.random() * h; rect(x - 2, y - 2, 5, 5, c); if (p && i % 4) { g.strokeStyle = b; g.lineWidth = 2; g.beginPath(); g.moveTo(...p); g.lineTo(x, y); g.stroke(); } p = [x, y]; } }
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { g.fillStyle = `rgba(${Math.random() < .5 ? '0,0,0' : '255,255,255'},${Math.random() * .13})`; g.fillRect(i * 32, j * 32, 32, 32); g.strokeStyle = 'rgba(0,0,0,.38)'; g.lineWidth = 1.5; if (Math.random() < .75) g.strokeRect(i * 32, j * 32, 32 * (Math.random() < .3 ? 2 : 1), 32); }
    for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * .14})`; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 1 + Math.random() * 3); }
  });
}

export function buildShip(cfg) {
  const g = new THREE.Group(), paint = BY_ID[cfg.paint].c, [cA, cB, cC] = paint, trail = BY_ID[cfg.trail].c, ram = BY_ID[cfg.ram].c, lv = id => cfg.lv?.[id] || 1;
  const hull = lam(hullTex(paint, cfg.pattern)), trim = flat(cB), acc = flat(cC), dark = flat('#23272e'), metal = flat('#7d8791'), glass = new THREE.MeshPhongMaterial({ color: '#0d2233', emissive: '#123d5c', shininess: 120, specular: '#bfe6ff', flatShading: true });
  const win = lit('#ffe7a8', 1.1), anim = [], flames = [], muzzles = []; const P = (geo, mat, ...a) => put(g, mat === hull && geo.type === 'BoxGeometry' ? worldUV(geo) : geo, mat, ...a), both = (f) => { f(1); f(-1); };
  const H = {}; // hardpoints set by the frame
  const windows = (x, y, z, n, dz = .28) => both(s => { for (let i = 0; i < n; i++) P(box(.04, .07, .13), win, s * x, y, z + i * dz); });

  switch (cfg.frame) {
    case 'fr_halberd':
      P(taper(5.4, 1, .5, .3, 7), hull, 0, 0, -.4); P(taper(3.6, .5, .4, .12, 5.4), trim, 0, .62, .1); P(box(1.5, 1, 1.3), hull, 0, 1.15, 1.9); P(taper(1.9, .4, 1.5, .3, .8), acc, 0, 1.8, 1.9); P(box(1.4, .2, .1), glass, 0, 1.82, 1.46);
      both(s => { P(taper(.8, 1.3, .4, .5, 4), trim, s * 2.4, 0, 1.1); P(box(.12, 1.1, 1.6), acc, s * 2.85, .2, 2); }); windows(1.95, .15, .4, 7);
      Object.assign(H, { eng: [1.35, 0, 3.1], gun: [2.05, -.05, -1], top: [0, 2, 2], belly: [0, -.6, .4], nose: [0, 0, -4], rad: 4.6 }); break;
    case 'fr_sparrow':
      P(taper(1, .9, .28, .24, 6.4), hull, 0, 0, -.7); P(taper(.7, .5, .3, .16, 1.7), glass, 0, .5, -.5); P(box(1.5, .9, 1.7), trim, 0, 0, 2);
      both(s => { for (const u of [1, -1]) { const w = P(taper(.12, 1.7, .1, .8, 3.6), hull, s * 2, u * .8, 1.6); w.geometry.rotateZ(Math.PI / 2); w.rotation.z = s * u * .38; P(box(.16, .16, 2.4), acc, s * 3.1, u * 1.22, .8); } });
      windows(.5, .1, .6, 3); Object.assign(H, { eng: [.62, 0, 2.95], gun: [3.1, 1.22, -.5], top: [0, .5, 1.8], belly: [0, -.5, .6], nose: [0, 0, -4], rad: 4.2 }); break;
    case 'fr_mantle': {
      const ring = P(new THREE.TorusGeometry(2.7, .42, 6, 16), hull, 0, 0, .7); anim.push(t => ring.rotation.z = t * .25); P(new THREE.TorusGeometry(2.7, .14, 4, 16), acc, 0, 0, .2);
      P(taper(1.3, 1.3, .5, .4, 7.4), hull, 0, 0, -.2); P(cyl(.75, .95, 1.4, 8), trim, 0, 0, .8, Math.PI / 2); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + .785, s = P(box(.22, 2.2, .5), metal, Math.cos(a) * 1.55, Math.sin(a) * 1.55, .7); s.rotation.z = a + Math.PI / 2; }
      P(taper(.9, .5, .5, .2, 1.4), glass, 0, .55, -1.7); windows(.62, .1, -.9, 6); Object.assign(H, { eng: [.55, 0, 3.6], gun: [1, -.3, -1.4], top: [0, .75, 2], belly: [0, -.75, 0], nose: [0, 0, -4], rad: 4.7 }); break; }
    case 'fr_wyrmbone': {
      const bone = lam(hull.map, '#e8dfc8'); for (let i = 0; i < 9; i++) { P(taper(.8, .8, .6, .6, .62), i % 2 ? bone : trim, 0, .25, -2.2 + i * .68); P(cone(.16, .7, 4), acc, 0, .95, -2.2 + i * .68, -.5); }
      for (let i = 0; i < 6; i++) { const r = 1.1 + Math.sin((i + 1) / 7 * Math.PI) * 1.1; P(new THREE.TorusGeometry(r, .13, 5, 12, Math.PI * 1.5), bone, 0, -.1, -1.6 + i * .85, 0, 0, -Math.PI * .25 - Math.PI * .0 + Math.PI); }
      P(taper(1.5, 1.1, .7, .5, 1.9), bone, 0, .2, -3.3); P(taper(1.1, .25, .5, .15, 1.6), bone, 0, -.45, -3.2, .16); both(s => { P(cone(.2, 1.9, 5), acc, s * .7, .9, -2.4, 1.1, 0, s * -.35); P(ball(.17), lit(hue(trail), 1.6), s * .52, .4, -3.75); }); const heart = P(ball(.62), lit(hue(trail), 1.2), 0, -.1, .7); anim.push(t => heart.scale.setScalar(1 + Math.sin(t * 3) * .1));
      Object.assign(H, { eng: [.8, 0, 3.6], gun: [1.7, .1, -1.6], top: [0, .8, 2.4], belly: [0, -1.4, .6], nose: [0, .1, -4.3], rad: 4.6 }); break; }
    default:
      P(taper(1.8, 1.3, .7, .5, 5.6), hull, 0, 0, -.6); P(taper(1.2, .6, .6, .18, 2), glass, 0, .72, -1.5); P(box(2, 1.1, 1.8), trim, 0, 0, 2.2);
      both(s => { P(box(1.4, .22, 1.5), metal, s * 1.6, 0, 1.4); P(taper(.75, .95, .5, .6, 3.4), hull, s * 2.35, 0, 1.2); P(box(.8, .3, .5), acc, s * 2.35, .5, 1); const f = P(taper(.1, 1.2, .1, .4, 1.4, 0, -.3), trim, s * .7, 1, 2.4); f.rotation.z = -s * .35; }); windows(.88, .1, -.7, 6);
      Object.assign(H, { eng: [2.35, 0, 2.9], gun: [1.25, -.35, -1.6], top: [0, .65, 1.6], belly: [0, -.65, 0], nose: [0, 0, -3.5], rad: 4.2 });
  }

  // engines
  const nozzle = (x, y, z, r, len = 1) => { P(cyl(r * .75, r, .7, 10, true), dark, x, y, z + .15, Math.PI / 2).material.side = THREE.DoubleSide; P(new THREE.TorusGeometry(r, r * .14, 5, 10), metal, x, y, z + .5); const f = P(cone(r * .82, 2.4 * len, 8), addMat(hue(trail), .75), x, y, z + .4 + 1.2 * len, Math.PI / 2), c = P(cone(r * .45, 1.5 * len, 8), addMat('#ffffff', .8), x, y, z + .4 + .75 * len, Math.PI / 2), s = glow(hue(trail), r * 3.4); s.position.set(x, y, z + .7); g.add(s); flames.push({ f, c, s, r, z: z + .4, len }); };
  const [ex, ey, ez] = H.eng, eL = 1 + .15 * (lv(cfg.engine) - 1);
  if (cfg.engine === 'en_quad') both(s => { nozzle(s * ex, ey + .34, ez, .3 * eL); nozzle(s * ex, ey - .34, ez, .3 * eL); });
  else if (cfg.engine === 'en_vector') both(s => { nozzle(s * ex, ey, ez, .4 * eL, 1.1); const v = P(taper(.08, 1.5, .08, .7, .9), acc, s * (ex + .35), ey, ez + .3); anim.push((t, st) => { v.rotation.y = (st.vx || 0) * .02; v.rotation.x = Math.sin(t * 2) * .05; }); P(box(1, .08, .7), acc, s * ex, ey + .55, ez + .3); });
  else if (cfg.engine === 'en_plasma') { both(s => P(box(Math.max(.3, ex), .3, .5), dark, s * ex * .5, ey, ez - .2)); nozzle(0, ey, ez, .8 * eL, 1.3); P(new THREE.TorusGeometry(1.05, .1, 5, 12), acc, 0, ey, ez + .1); }
  else if (cfg.engine === 'en_comet') { const c = P(ball(.55 * eL, 1), new THREE.MeshPhongMaterial({ color: '#cfefff', emissive: hue(trail), flatShading: true }), 0, ey, ez + .9); anim.push(t => c.rotation.set(t, t * 1.3, 0)); for (let i = 0; i < 3; i++) { const r = P(new THREE.TorusGeometry(.95, .06, 4, 14), metal, 0, ey, ez + .9); anim.push(t => r.rotation.set(t * (1 + i * .3) + i, t * .7 * (i + 1), 0)); } both(s => nozzle(s * ex, ey, ez, .28 * eL)); nozzle(0, ey, ez + 1, .34, 1.2); }
  else both(s => nozzle(s * ex, ey, ez, .45 * eL));

  // guns
  const [gx, gy, gz] = H.gun, wl = lv(cfg.weapon); both(s => {
    const x = s * gx, m = (dz = -1.6) => muzzles.push(new THREE.Vector3(x, gy, gz + dz)); P(box(.42, .36, .9), dark, x, gy, gz);
    if (cfg.weapon === 'wp_flak') { for (const [a, b] of [[.13, .13], [-.13, .13], [.13, -.13], [-.13, -.13]]) P(cyl(.1, .1, 1, 6), metal, x + a, gy + b, gz - .8, Math.PI / 2); m(-1.3); }
    else if (cfg.weapon === 'wp_lance') { P(cyl(.07, .16, 2.1, 6), metal, x, gy, gz - 1.2, Math.PI / 2); const o = P(ball(.17), lit('#ff5a4a', 1.5), x, gy, gz - 2.3); anim.push(t => o.scale.setScalar(1 + Math.sin(t * 9) * .15)); m(-2.4); }
    else if (cfg.weapon === 'wp_rail') { both(u => P(box(.08, .24, 2.8), metal, x + u * .13, gy, gz - 1.4)); for (let i = 0; i < 4; i++) P(box(.4, .34, .1), lit('#69c8ff', .9), x, gy, gz - .5 - i * .6); m(-2.8); }
    else if (cfg.weapon === 'wp_arc') { P(cyl(.06, .1, 1, 6), metal, x, gy, gz - .8, Math.PI / 2); for (let i = 0; i < 3; i++) P(new THREE.TorusGeometry(.26 - i * .05, .04, 4, 10), lit('#8df1ff', 1.1), x, gy, gz - .6 - i * .28); P(ball(.13), lit('#d5fbff', 1.6), x, gy, gz - 1.5); m(-1.5); }
    else if (cfg.weapon === 'wp_sun') { const o = P(ball(.3), lit('#ffcf5a', 1.7), x, gy, gz - .95); P(new THREE.TorusGeometry(.45, .07, 5, 12), flat('#d9a02b'), x, gy, gz - .95); const h = glow('#ffb03a', 1.6, .8); h.position.set(x, gy, gz - .95); g.add(h); anim.push(t => { o.rotation.y = t * 2; h.scale.setScalar(1.5 + Math.sin(t * 5) * .2); }); m(-1.4); }
    else { P(cyl(.08, .1, 1.7, 6), metal, x, gy, gz - 1, Math.PI / 2); P(cyl(.13, .13, .3, 6), dark, x, gy, gz - 1.7, Math.PI / 2); m(-1.9); }
    for (let i = 1; i < wl; i++) P(box(.46, .06, .1), lit(cC, 1.2), x, gy + .1, gz + .3 - i * .2);
  });
  // torpedo bay
  const [bx, by, bz] = H.belly, tubes = { hv_std: 2, hv_cluster: 6, hv_grav: 2, hv_nova: 3 }[cfg.heavy], tc = { hv_std: '#ffb060', hv_cluster: '#ffe070', hv_grav: '#a070ff', hv_nova: '#ffffff' }[cfg.heavy];
  P(box(.3 + tubes * .17, .36, 1.5), dark, bx, by - .1, bz); for (let i = 0; i < tubes; i++) { const x = bx + (i - (tubes - 1) / 2) * .22; P(cyl(.09, .09, .3, 6), metal, x, by - .1, bz - .8, Math.PI / 2); P(cone(.08, .25, 6), lit(tc, 1), x, by - .1, bz - 1, -Math.PI / 2); }
  // sensors
  const [tx, ty, tz] = H.top, S = new THREE.Group(); S.position.set(tx, ty, tz); g.add(S); const sl = 1 + .18 * (lv(cfg.sensor) - 1); S.scale.setScalar(sl);
  if (cfg.sensor === 'sn_mast') { put(S, cyl(.04, .09, 1.7, 5), metal, 0, .85); for (let i = 0; i < 4; i++) put(S, box(.7 - i * .13, .04, .04), acc, 0, .7 + i * .28); put(S, ball(.08), lit('#ff5a5a', 1.6), 0, 1.75); }
  else if (cfg.sensor === 'sn_orb') { const o = put(S, ball(.3, 1), new THREE.MeshPhongMaterial({ color: '#2c6f8f', emissive: '#1f8fbf', shininess: 100, flatShading: true }), 0, .8), r = put(S, new THREE.TorusGeometry(.48, .035, 4, 16), acc, 0, .8); anim.push(t => { o.position.y = r.position.y = .85 + Math.sin(t * 1.6) * .1; r.rotation.set(1.3, t, 0); }); }
  else if (cfg.sensor === 'sn_halo') { put(S, cone(.2, 1.6, 5), trim, 0, .8); for (let i = 0; i < 3; i++) { const r = put(S, new THREE.TorusGeometry(.35 + i * .16, .03, 4, 18), lit('#ffe39a', 1.2), 0, .7 + i * .35, Math.PI / 2); anim.push(t => r.rotation.z = t * (i % 2 ? -1 : 1)); } }
  else { put(S, cyl(.06, .12, .5, 6), metal, 0, .25); const d = put(S, new THREE.SphereGeometry(.45, 10, 4, 0, 6.3, 0, 1.1), new THREE.MeshPhongMaterial({ color: cC, side: 2, flatShading: true }), 0, .6); d.geometry.translate(0, -.35, 0); d.geometry.rotateX(-1.2); anim.push(t => d.rotation.y = t * .8); }
  // shield emitters
  const sm = lit({ sh_basic: '#4aa8ff', sh_plate: '#7ad0ff', sh_flux: '#74ffc0', sh_mirror: '#ffffff' }[cfg.shield], .9), plates = new THREE.Group(); g.add(plates);
  if (cfg.shield === 'sh_plate') { for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; put(plates, cyl(.5, .5, .06, 6), hull, Math.cos(a) * (H.rad - .5), 0, Math.sin(a) * (H.rad - .3), 0, 0, Math.PI / 2).rotation.y = -a; } anim.push(t => plates.rotation.y = t * .3); }
  else if (cfg.shield === 'sh_mirror') { for (let i = 0; i < 4; i++) { const a = i / 4 * 6.283 + .785; put(plates, new THREE.OctahedronGeometry(.36), new THREE.MeshPhongMaterial({ color: '#dfeaf2', specular: '#fff', shininess: 160, flatShading: true, emissive: '#30465a' }), Math.cos(a) * 3.4, Math.sin(a) * 1.6, .5); } anim.push(t => { plates.rotation.z = Math.sin(t * .5) * .3; plates.children.forEach((c, i) => c.rotation.y = t + i); }); }
  else if (cfg.shield === 'sh_flux') for (let i = 0; i < 3; i++) { const r = P(new THREE.TorusGeometry(1.5 + i * .12, .035, 4, 20), sm, 0, 0, -1 + i * 1.2); anim.push(t => r.scale.setScalar(1 + Math.sin(t * 3 + i * 2) * .06)); }
  else both(s => P(ball(.14), sm, s * gx * .8, gy + .4, gz + 1));
  // reactor glow vents and core upgrade strips
  const rc = { rx_core: '#ff9a4a', rx_twin: '#ffd05a', rx_cryo: '#a4f0ff', rx_star: '#fff2b0' }[cfg.reactor]; for (let i = 0; i < 2 + lv(cfg.reactor); i++) both(s => P(box(.06, .16, .3), lit(rc, 1.3), s * .55, ty - .05, tz - .9 - i * .4));
  for (let i = 1; i < lv(cfg.frame); i++) both(s => P(taper(.35, .3, .2, .15, 2.2), acc, s * (H.gun[0] * .62), -.45 - i * .12, .5));
  // the ram: a ship-sized energy blade lit during Crew Strikes
  const sword = blade(hue(ram), 11, .14); sword.position.set(...H.nose); sword.rotation.x = -Math.PI / 2; sword.visible = false; g.add(sword); P(cyl(.16, .2, .7, 8), metal, H.nose[0], H.nose[1], H.nose[2] + .1, Math.PI / 2);
  const bubble = P(new THREE.SphereGeometry(H.rad, 20, 14), shellMat('#58b4ff')); bubble.scale.set(1, .62, 1.12); bubble.visible = false;

  g.userData = { muzzles, nose: H.nose, sword, bubble, flash: 0,
    update(t, dt, st = {}) {
      for (const a of anim) a(t, st); const thr = st.thrust ?? .6, c = hue(trail, t);
      for (const f of flames) { const k = (.55 + thr * .7) * (.9 + Math.random() * .2); f.f.scale.set(1, k, 1); f.c.scale.set(1, k, 1); f.f.position.z = f.z + 1.2 * f.len * k; f.c.position.z = f.z + .75 * f.len * k; f.s.material.opacity = .25 + thr * .3; if (trail === 'prism') { f.f.material.color.set(c); f.s.material.color.set(c); } }
      if (sword.visible) { if (ram === 'prism') sword.userData.tint(hue(ram, t * 4)); }
      this.flash = Math.max(0, this.flash - dt * 2.5); bubble.visible = this.flash > .01; bubble.material.uniforms.o.value = this.flash;
    } };
  return g;
}
