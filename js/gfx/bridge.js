// The bridge interior and the crew. Theme, command core, reactor, sensors, trinkets and trophies all change the room.
import { THREE, put, box, cyl, cone, ball, taper, lam, flat, lit, addMat, glow, blade, panelTex, grateTex, canvas, mix, hue, label, worldUV } from './kit.js';
import { BY_ID, ROLE_INFO, SECTOR, ROLES } from '../data.js';

export function buildCrew(c, { sit = false, drawn = false } = {}) {
  const g = new THREE.Group(), [a, b] = BY_ID[c.suit].c, suit = flat(a), trim = flat(b), skinM = flat('#c49a78'), dark = flat('#22252b'), gold = flat('#d6a63a'), bc = BY_ID[c.blade].c;
  const body = new THREE.Group(); g.add(body); const robe = ['s_sand', 's_violet'].includes(c.suit);
  put(body, taper(.44, .6, .4, .56, .26), suit, 0, 1.18); put(body, box(.46, .09, .3), trim, 0, .9); put(body, box(.13, .52, .02), trim, 0, 1.2, -.145); put(body, box(.6, .13, .3), trim, 0, 1.43);
  const H = new THREE.Group(); H.position.set(0, 1.62, 0); body.add(H); put(H, taper(.23, .28, .21, .25, .25), skinM); put(H, box(.05, .035, .02), dark, .055, .02, -.128); put(H, box(.05, .035, .02), dark, -.055, .02, -.128);
  const hair = flat('#3a2a20'); switch (c.helm) {
    case 'h_visor': put(H, box(.26, .12, .27), trim, 0, .11, .01); put(H, box(.24, .075, .04), lit('#59d0ff', 1), 0, .03, -.13); break;
    case 'h_hood': put(H, cone(.27, .5, 7), suit, 0, .12, .05, -.25); put(H, cyl(.2, .3, .2, 7, true), suit, 0, -.13, .02); break;
    case 'h_dome': put(H, ball(.22, 1), trim, 0, .03, .01); put(H, box(.27, .09, .06), lit('#ffc25a', .9), 0, .03, -.18); break;
    case 'h_crest': put(H, box(.27, .2, .29), trim, 0, .07, .01); put(H, taper(.04, .22, .04, .1, .42), flat('#c0392b'), 0, .24, .02); break;
    case 'h_horns': put(H, box(.28, .2, .3), dark, 0, .07, .01); for (const s of [1, -1]) put(H, cone(.055, .36, 5), gold, s * .19, .22, .02, -.3, 0, -s * .6); put(H, box(.22, .03, .02), lit('#ff5a3a', 1.4), 0, .03, -.15); break;
    case 'h_tails': put(H, box(.25, .12, .27), hair, 0, .11, .01); for (const s of [1, -1]) put(H, cyl(.045, .03, .5, 5), hair, s * .14, -.14, .06, .15, 0, s * .15); break;
    case 'h_halo': put(H, box(.25, .1, .27), gold, 0, .12, .01); { const r = put(H, new THREE.TorusGeometry(.27, .018, 5, 20), lit('#ffe28a', 1.7), 0, .12, .16); g.userData.halo = r; } break;
    default: put(H, box(.25, .1, .27), hair, 0, .13, .01); put(H, box(.25, .2, .07), hair, 0, .03, .12);
  }
  const arms = [1, -1].map(s => { const A = new THREE.Group(); A.position.set(s * .3, 1.42, 0); put(A, box(.14, .36, .16), suit, 0, -.17); put(A, box(.11, .32, .13), robe ? suit : trim, 0, -.45, -.03, .15); put(A, box(.09, .1, .1), dark, 0, -.64, -.06); body.add(A); return A; });
  if (robe) put(body, cyl(.24, .38, .85, 7), suit, 0, .5); const legs = [1, -1].map(s => { const L = new THREE.Group(); L.position.set(s * .12, .88, 0); const th = put(L, box(.17, .44, .19), robe ? suit : dark, 0, -.2), sh = put(L, box(.15, .44, .17), dark, 0, -.62); if (sit) { th.position.set(0, -.05, -.2); th.rotation.x = Math.PI / 2; sh.position.set(0, -.3, -.42); } body.add(L); return L; });
  if (sit) { body.position.y = -.42; arms.forEach(A => A.rotation.x = 1.05); if (robe) body.children.forEach(m => { if (m.geometry?.type === 'CylinderGeometry') m.visible = false; }); }
  const hilt = put(new THREE.Group(), cyl(.024, .028, .24, 7), flat('#aab4bd')); let sword;
  if (drawn) { const h = new THREE.Group(); h.position.set(0, -.68, -.08); h.add(hilt); sword = blade(hue(bc), 1.05); sword.position.y = .12; h.add(sword); h.rotation.set(-1.15, 0, .3); arms[0].add(h); arms[0].rotation.x = .75; } else { hilt.position.set(.25, .86, 0); body.add(hilt); }
  g.userData.update = t => { body.scale.y = 1 + Math.sin(t * 1.7 + a.length) * .006; H.rotation.y = Math.sin(t * .6) * .18; if (sit) arms.forEach((A, i) => A.rotation.x = 1.05 + Math.sin(t * 5 + i * 2) * .05); if (sword) { if (bc === 'prism') sword.userData.tint(hue(bc, t)); sword.scale.set(1 + Math.random() * .12, 1, 1 + Math.random() * .12); } if (g.userData.halo) g.userData.halo.rotation.z = t; };
  return g;
}

function screenTex(color, kind) { return canvas(128, 80, (g, w, h) => { g.fillStyle = '#04090e'; g.fillRect(0, 0, w, h); g.strokeStyle = color; g.fillStyle = color; g.lineWidth = 1.5; g.globalAlpha = .35; for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(i * 16, 0); g.lineTo(i * 16, h); g.stroke(); } g.globalAlpha = 1;
  if (kind === 0) { g.beginPath(); for (let x = 0; x < w; x++) g.lineTo(x, 40 + Math.sin(x * .13) * 18 * Math.sin(x * .03)); g.stroke(); } else if (kind === 1) { for (let r = 8; r < 38; r += 10) { g.beginPath(); g.arc(64, 40, r, 0, 7); g.stroke(); } g.fillRect(78, 26, 5, 5); g.fillRect(48, 50, 5, 5); } else if (kind === 2) for (let i = 0; i < 10; i++) { const k = 10 + Math.random() * 50; g.fillRect(6 + i * 12, h - k - 6, 8, k); } else for (let i = 0; i < 9; i++) g.fillRect(8, 6 + i * 8, 20 + Math.random() * 85, 3);
  g.globalAlpha = .13; g.fillStyle = '#000'; for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1); }); }

export function trinket(id) {
  const g = new THREE.Group(), P = (...a) => put(g, ...a); let up = null; switch (id) {
    case 'k_plant': P(cyl(.07, .05, .12, 7), flat('#a5573a'), 0, .06); for (let i = 0; i < 7; i++) P(cone(.025, .28, 4), flat('#4fa04a'), Math.cos(i) * .05, .22, Math.sin(i) * .05, Math.sin(i) * .6, 0, -Math.cos(i) * .6); break;
    case 'k_dice': for (const s of [1, -1]) { P(box(.09, .09, .09), flat('#e8e2d0'), s * .07, .3 + s * .04, 0, .4, s, .3); P(cyl(.004, .004, .3, 3), flat('#ddd'), s * .05, .48); } up = t => g.rotation.z = Math.sin(t * 2) * .12; break;
    case 'k_mug': P(cyl(.05, .045, .11, 8), flat('#e6e9ec'), 0, .055); P(new THREE.TorusGeometry(.032, .01, 4, 8), flat('#e6e9ec'), .06, .055); break;
    case 'k_globe': { P(cyl(.05, .07, .04, 8), flat('#444'), 0, .02); const b = P(new THREE.IcosahedronGeometry(.12, 1), new THREE.MeshBasicMaterial({ color: '#59d0ff', wireframe: true }), 0, .2); up = t => b.rotation.y = t; break; }
    case 'k_duck': P(ball(.07, 1), flat('#ffd23a'), 0, .07).scale.z = 1.3; P(ball(.045, 1), flat('#ffd23a'), 0, .16, -.05); P(cone(.02, .05, 4), flat('#ff7a2a'), 0, .155, -.11, -Math.PI / 2); break;
    case 'k_crystal': for (let i = 0; i < 5; i++) P(cone(.035, .16 + (i % 3) * .06, 5), new THREE.MeshPhongMaterial({ color: '#b98cff', emissive: '#6a2cff', flatShading: true }), Math.cos(i * 1.3) * .05, .09, Math.sin(i * 1.3) * .05, Math.sin(i) * .4, 0, Math.cos(i) * .4); break;
    case 'k_droid': { P(cyl(.06, .07, .13, 8), flat('#dfe4e8'), 0, .09); const h = P(ball(.062, 1), flat('#3f7fbf'), 0, .17); P(ball(.015), lit('#ff4a3a', 1.6), 0, .19, -.055); up = t => h.rotation.y = Math.sin(t) * 1.2; break; }
    case 'k_egg': { const e = P(ball(.1, 1), new THREE.MeshPhongMaterial({ color: '#7a2f2f', emissive: '#ff5a1a', emissiveIntensity: .4, flatShading: true }), 0, .13); e.scale.y = 1.35; P(new THREE.TorusGeometry(.08, .025, 4, 9), flat('#8a6a3a'), 0, .02, 0, Math.PI / 2); up = t => e.rotation.z = Math.max(0, Math.sin(t * 1.1) - .9) * Math.sin(t * 40); break; }
    case 'k_lantern': { P(cyl(.05, .06, .03, 6), flat('#6a5430'), 0, .015); P(cyl(.05, .05, .15, 6), addMat('#7affc0', .4), 0, .1); const s = glow('#7affc0', .35); s.position.y = .1; g.add(s); up = t => s.scale.setScalar(.32 + Math.sin(t * 4) * .05); break; }
    case 'k_orrery': { P(cyl(.01, .05, .14, 6), flat('#b8862f'), 0, .07); P(ball(.035, 1), lit('#ffd86a', 1.5), 0, .17); const o = [1, 2, 3].map(i => { const q = new THREE.Group(); q.position.y = .17; put(q, ball(.016), flat(['#5ab8ff', '#ff7a5a', '#9dff8a'][i - 1]), i * .05 + .02); g.add(q); return q; }); up = t => o.forEach((q, i) => q.rotation.y = t * (2 - i * .5)); break; }
    case 'k_whelp': { const m = flat('#4a8f6a'), b = P(ball(.09, 1), m, 0, .07); b.scale.set(1.2, .8, 1.5); P(ball(.05, 1), m, .06, .06, -.13); for (const s of [1, -1]) P(cone(.03, .15, 3), flat('#2f6a4a'), s * .08, .14, .02, .4, 0, -s * .9); P(new THREE.TorusGeometry(.12, .02, 4, 10, 3.6), m, 0, .03, 0, Math.PI / 2); up = t => b.scale.y = .8 + Math.sin(t * 1.6) * .06; break; }
  } g.userData.update = up; return g;
}

export const SEATS = { pilot: { p: [-1.75, 0, -2.75], eye: [-1.75, 1.5, -2.95] }, gunner: { p: [1.75, 0, -2.75], eye: [1.75, 1.5, -2.95] }, engineer: { p: [-2.6, .2, .1], eye: [-2.3, 1.95, -.1] }, captain: { p: [0, .45, 1.3], eye: [0, 2.3, .75] } };
export function buildBridge(ship, crew = {}, me = null) {
  const g = new THREE.Group(), th = BY_ID[ship.theme].c, id = ship.theme, wall = lam(panelTex(th.wall, th.trim, { rep: 1 })), wall2 = lam(panelTex(mix(th.wall, '#000000', .25), th.trim, { seams: 4 })), floor = lam(grateTex(th.floor, 5)), deck = lam(panelTex(th.floor, th.trim, { seams: 2, rep: 2 })), trim = flat(th.trim), dark = flat(mix(th.wall, '#000000', .7)), gl = lit(th.glow, 1.25), ups = [], uvs = (geo, mat) => mat.map && geo.type === 'BoxGeometry' ? worldUV(geo, mat === floor ? 9 : 2.4) : geo, P = (geo, mat, ...a) => put(g, uvs(geo, mat), mat, ...a), both = f => { f(1); f(-1); };
  P(box(9.4, .2, 9), floor, 0, -.1, 0); P(box(3, .3, 3.4), deck, 0, .1, 1.7); P(box(2.2, .3, 2), deck, 0, .3, 1.7); P(box(2.2, .2, 2.2), deck, -2.6, .08, .3);
  both(s => { P(box(.3, 4.4, 5), wall, s * 4.7, 2.1, 1.9); P(box(.3, 1.05, 4.4), wall2, s * 4.6, .5, -2.6, 0, s * .12); P(box(.26, .22, 4.5), trim, s * 4.45, 1.1, -2.6, 0, s * .12); P(box(.06, .06, 8), gl, s * 4.5, .12, .2);
    P(box(.22, 4.4, .3), trim, s * 4.5, 2.1, -.6); P(box(.16, 3.4, .16), trim, s * 3.95, 2.7, -4.7, .28, 0, s * .1); for (let i = 0; i < 3; i++) P(box(.08, .8, .32), gl, s * 4.52, 2.5, .6 + i * 1.3); });
  P(box(9.4, 4.4, .3), wall, 0, 2.1, 4.4); P(box(1.7, 2.7, .12), dark, 0, 1.4, 4.22); P(box(.05, 2.7, .14), gl, 0, 1.4, 4.2); P(box(9.4, .25, 5), wall2, 0, 4.35, 1.9);
  P(box(8.2, .95, .3), wall2, 0, .42, -5); P(box(8, .1, .5), trim, 0, .93, -4.9); P(box(8.4, .16, .16), trim, 0, 4.1, -4.15); P(box(.09, 3.4, .1), trim, 0, 2.5, -4.6, .27); for (const x of [-2.3, 0, 2.3]) P(box(.12, .12, 3.7), trim, x, 4.22, -2.4); both(s => P(box(.12, .12, 4), trim, s * 4.3, 4.2, -2.4));
  for (const x of [-2, 2]) P(box(1.4, .05, .3), gl, x, 4.18, 1.5);
  // the prow and the actual fitted guns are visible through the front window
  const pc = BY_ID[ship.paint].c; P(taper(6, .7, 1.2, .3, 7), flat(pc[0]), 0, -.35, -8.7); P(taper(1.4, .2, .4, .1, 6.8), flat(pc[1]), 0, .08, -8.6); both(s => { const w = ship.weapon, n = { wp_flak: 3, wp_rail: 2 }[w] || 1; for (let i = 0; i < n; i++) P(cyl(w === 'wp_lance' ? .05 : .09, .13, w === 'wp_rail' ? 3.4 : 2.2, 6), flat('#7d8791'), s * (2.5 + i * .24), .1, -7, Math.PI / 2); if (['wp_lance', 'wp_arc', 'wp_sun'].includes(w)) P(ball(.18), lit({ wp_lance: '#ff5a4a', wp_arc: '#8df1ff', wp_sun: '#ffcf5a' }[w], 1.5), s * 2.5, .1, -8.2); });
  // stations
  const scr = []; for (const r of ROLES) {
    const [x, y, z] = SEATS[r].p, c = ROLE_INFO[r].color, st = new THREE.Group(); st.position.set(x, y, z); g.add(st);
    put(st, box(.62, .1, .6), dark, 0, .45, .1); put(st, box(.62, .95, .12), trim, 0, .95, .42, .12); put(st, cyl(.08, .2, .42, 8), dark, 0, .22, .1); both(s => put(st, box(.09, .06, .5), dark, s * .36, .7, .05));
    const W = r === 'captain' ? 1.25 : 1.75; put(st, worldUV(taper(W, .66, W * .85, .5, .5), 1.6), wall2, 0, .34, -.98); put(st, box(W, .06, .56), trim, 0, .72, -.95, .32); const s = put(st, new THREE.PlaneGeometry(W * .86, .42), new THREE.MeshBasicMaterial({ map: screenTex(c, ROLES.indexOf(r)) }), 0, .775, -.94, -Math.PI / 2 + .32); scr.push(s);
    for (let i = 0; i < 8; i++) { const b = put(st, box(.05, .03, .05), lit([c, '#ffffff', '#ff5a4a'][i % 3], .9), -W * .4 + i * W * .115, .69, -.7, .32); ups.push(t => b.visible = Math.sin(t * (1 + i * .37) + i * 7) > -.6); }
    if (crew[r] && r !== me) { const m = buildCrew(crew[r].crew, { sit: true }); m.position.z = .08; st.add(m); ups.push(m.userData.update); if (crew[r].name) { const l = label(crew[r].name, c); l.position.set(0, 1.75, .1); st.add(l); } }
  }
  // sensor suite: hologram in the middle of the bridge
  const holo = new THREE.Group(); holo.position.set(.2, 0, -1.7); g.add(holo); if (ship.sensor !== 'sn_dish' || ship.core === 'co_tac') { put(holo, cyl(.42, .55, .55, 8), wall2, 0, .27); put(holo, cyl(.46, .46, .05, 8), gl, 0, .56); const c = { sn_mast: '#6dff9a', sn_orb: '#59d0ff', sn_halo: '#ffe39a', sn_dish: th.glow }[ship.sensor]; const m = put(holo, ship.sensor === 'sn_orb' ? new THREE.IcosahedronGeometry(.22, 1) : ship.sensor === 'sn_halo' ? new THREE.TorusKnotGeometry(.16, .03, 40, 5) : new THREE.OctahedronGeometry(.22), new THREE.MeshBasicMaterial({ color: c, wireframe: true }), 0, .9); ups.push(t => { m.rotation.y = t; m.position.y = .9 + Math.sin(t * 2) * .03; }); }
  if (ship.core === 'co_tac') { put(holo, cyl(.8, .8, .04, 6), addMat(th.glow, .3), 0, .62); }
  if (ship.core === 'co_choir') both(s => { for (let i = 0; i < 5; i++) { const p = P(cyl(.05, .06, 1.2 + i * .32, 6), new THREE.MeshPhongMaterial({ color: '#dff3ff', emissive: th.glow, emissiveIntensity: .4, flatShading: true }), s * (1.5 + i * .22), .9 + i * .16, 3.6); ups.push(t => p.material.emissiveIntensity = .3 + .5 * Math.max(0, Math.sin(t * 2 + i))); } });
  if (ship.core === 'co_link') for (const r of ROLES) if (r !== 'captain') { const a = new THREE.Vector3(0, .5, 1.3), b = new THREE.Vector3(...SEATS[r].p), L = a.distanceTo(b), m = P(box(.05, .02, L), addMat(ROLE_INFO[r].color, .8)); m.position.copy(a.lerp(b, .5)); m.position.y = .32; m.lookAt(b.x, .32, b.z); ups.push(t => m.material.opacity = .4 + .4 * Math.sin(t * 4 + L)); }
  // reactor column beside engineering
  const rc = { rx_core: '#ff9a4a', rx_twin: '#ffd05a', rx_cryo: '#a4f0ff', rx_star: '#fff2b0' }[ship.reactor]; for (const dx of ship.reactor === 'rx_twin' ? [0, .75] : [0]) { const x = -3.95 + dx, z = 2.4; P(cyl(.36, .42, .5, 8), dark, x, .25, z); P(cyl(.36, .36, .5, 8), dark, x, 3.9, z); const core = P(ship.reactor === 'rx_star' ? ball(.3, 1) : cyl(.2, .2, 3.1, 8), lit(rc, 1.4), x, 2.1, z), h = P(cyl(.32, .32, 3.2, 8, true), addMat(rc, .25), x, 2.1, z); ups.push((t, s) => { const k = 1 + Math.sin(t * 4) * .07 + (s?.temp || 0) * .004; core.scale.set(k, ship.reactor === 'rx_star' ? k : 1, k); h.material.opacity = .2 + (s?.temp || 0) * .004; }); }
  // theme dressing
  if (id === 'th_jungle') for (let i = 0; i < 16; i++) { const s = i % 2 ? 1 : -1; P(cone(.09, .8 + Math.random(), 4), flat(i % 3 ? '#4f8a3f' : '#7fae4a'), s * (4.35 - Math.random() * .3), 3.7 - Math.random() * .5, -3 + i * .45, Math.PI); }
  if (id === 'th_ice') for (let i = 0; i < 18; i++) P(cone(.07, .4 + Math.random() * .7, 5), new THREE.MeshPhongMaterial({ color: '#dff7ff', emissive: '#2a6a8a', flatShading: true }), -4.3 + (i % 9) * 1.07, 3.95, i < 9 ? -.4 : 3.6, Math.PI);
  if (id === 'th_brass') both(s => { for (let i = 0; i < 3; i++) { const w = P(new THREE.TorusGeometry(.32 + i * .1, .06, 4, 10), trim, s * 4.45, 3.1 - i * .4, 1 + i * .95, 0, Math.PI / 2); ups.push(t => w.rotation.x = t * .4 * (i % 2 ? 1 : -1)); } });
  if (id === 'th_void' || id === 'th_throne') both(s => { for (let i = 0; i < 3; i++) { P(cyl(.16, .2, 3.9, 6), trim, s * 4.1, 2, .2 + i * 1.8); const f = glow(th.glow, .8); f.position.set(s * 4, 3.2, .2 + i * 1.8); g.add(f); } });
  if (id === 'th_crimson') both(s => P(box(.04, 2.2, 1), flat('#8c1f27'), s * 4.5, 2.6, 2.6));
  // trinkets on the forward shelf, trophies on the walls
  ship.trinkets.forEach((k, i) => { if (k === 'k_none') return; const o = trinket(k); o.position.set([-.55, .5, -3.2][i], .98, -4.75); o.scale.setScalar(2); g.add(o); if (o.userData.update) ups.push(o.userData.update); });
  (ship.trophies || []).forEach((sid, i) => { const s = SECTOR[sid], T = new THREE.Group(), side = i % 2 ? 1 : -1; T.position.set(side * 4.4, 3.35, .3 + Math.floor(i / 2) * 1.35); T.rotation.y = -side * Math.PI / 2; T.scale.setScalar(.3); put(T, box(2.6, 2.4, .2), dark, 0, 0, -.6); put(T, taper(.8, .5, 1.5, 1.1, 2.2), flat(mix(s.body, '#e8dfc8', .4)), 0, 0, .7); for (const q of [1, -1]) { put(T, cone(.2, 1.5, 5), flat('#e8dfc8'), q * .6, .9, -.1, -.5, 0, -q * .4); put(T, ball(.18), lit(s.glow, 1.4), q * .6, .25, .7); } g.add(T); });
  const lamp = new THREE.PointLight(th.glow, 14, 12); lamp.position.set(0, 3.5, .6); g.add(lamp); const fr = new THREE.PointLight('#cfe4ff', 5, 9); fr.position.set(0, 2.6, -3.4); g.add(fr); const alarm = new THREE.PointLight('#ff2a1a', 0, 14); alarm.position.set(0, 3.2, -1); g.add(alarm);
  g.userData.update = (t, dt, S) => { for (const u of ups) u(t, S); const red = S && (S.hull < S.st.hull * .35 || S.threat); alarm.intensity = red ? 12 + Math.sin(t * 7) * 12 : 0; const dead = S?.emp > 0; lamp.intensity = dead ? Math.random() * 6 : 14; for (const s of scr) s.visible = !dead || Math.random() > .5; };
  return g;
}
