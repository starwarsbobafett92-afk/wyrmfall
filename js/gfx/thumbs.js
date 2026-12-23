// Renders a small picture of each item from its real 3D model, one per frame, and caches it.
import { THREE, put, box, cyl, cone, ball, flat, lit, glow, hue, mix, dispose } from './kit.js';
import { BY_ID, SETS, RARITY, DEFAULT_SHIP, DEFAULT_CREW, SECTOR } from '../data.js';
import { buildShip } from './ship.js';
import { buildCrew, buildBridge, trinket } from './bridge.js';
const cache = new Map(), queue = []; let r, scene, cam, busy = false;
function init() { r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); r.setSize(144, 108); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.3; scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(35, 4 / 3, .05, 100); scene.add(new THREE.HemisphereLight('#cfe2ff', '#3a2c24', 1.8)); const d = new THREE.DirectionalLight('#fff', 3); d.position.set(3, 5, 4); scene.add(d); }
const hash = s => { let n = 7; for (const c of s) n = (n * 31 + c.charCodeAt(0)) >>> 0; return n; };
export function relicModel(it) {
  const g = new THREE.Group(), n = hash(it.id), sec = SECTOR[it.set], gem = new THREE.MeshPhongMaterial({ color: sec.glow, emissive: sec.glow, emissiveIntensity: .45, flatShading: true, shininess: 90 }), metal = flat({ common: '#7d8791', uncommon: '#9a7b4f', rare: '#5f7fa8', epic: '#7d5aa8', legendary: '#d9a02b' }[it.rar]), bone = flat('#d9cfb6');
  switch (n % 7) {
    case 0: put(g, new THREE.OctahedronGeometry(.6), gem).scale.y = 1.4; put(g, new THREE.TorusGeometry(.75, .07, 5, 14), metal, 0, 0, 0, 1.2); break;
    case 1: put(g, cyl(.45, .3, .8, 7), metal); put(g, ball(.36, 1), gem, 0, .45); break;
    case 2: put(g, new THREE.TorusGeometry(.6, .13, 5, 9), metal); put(g, ball(.28, 1), gem); break;
    case 3: for (let i = 0; i < 5; i++) put(g, cone(.17, 1 + (i % 3) * .3, 5), i % 2 ? gem : bone, Math.cos(i * 1.26) * .35, 0, Math.sin(i * 1.26) * .35, Math.sin(i * 1.26) * .4, 0, -Math.cos(i * 1.26) * .4); break;
    case 4: put(g, box(.9, 1.1, .16), metal); put(g, box(.6, .8, .2), bone); put(g, new THREE.OctahedronGeometry(.24), gem, 0, 0, .15); break;
    case 5: put(g, cone(.35, 1.4, 5), bone, 0, .1, 0, 0, 0, .5); put(g, new THREE.TorusGeometry(.3, .08, 4, 8), metal, .25, -.35, 0, 1.2, .4); put(g, ball(.2), gem, .3, -.5); break;
    default: put(g, new THREE.IcosahedronGeometry(.6, 1), gem); for (const a of [0, 1, 2]) put(g, new THREE.TorusGeometry(.7, .045, 4, 16), metal, 0, 0, 0, a, a * 1.3);
  } return g;
}
function model(it) {
  const at = (x, y, z, lx = 0, ly = 0, lz = 0) => { cam.position.set(x, y, z); cam.lookAt(lx, ly, lz); };
  if (it.cat === 'module' || it.cat === 'paint' || it.cat === 'pattern' || it.cat === 'trail') { const s = DEFAULT_SHIP(); if (it.cat === 'module') s[it.slot] = it.id; else s[it.cat] = it.id; if (it.cat === 'pattern') s.paint = 'p_cobalt'; const g = buildShip(s); for (let i = 0; i < 2; i++) g.userData.update(1, .1, { thrust: it.cat === 'trail' ? 1 : .2 });
    const v = { engine: [5, 3.5, 11, 0, 0, 2.5], weapon: [6, 1.5, -7, 1.6, 0, -2], heavy: [3.5, -3.5, -6, 0, -.6, 0], sensor: [3.5, 3.4, 6, 0, 1.2, 1.6], reactor: [3, 3.4, 4.6, 0, .4, .4], shield: [8, 5, -8, 0, 0, .3], core: [4, 3, -7, 0, .5, -1.5] }[it.slot] || (it.cat === 'trail' ? [6, 3, 11, 0, 0, 3] : [8.5, 6, -9.5, 0, 0, 0]);
    if (it.slot === 'core') { dispose(g); s.theme = 'th_steel'; const b = buildBridge(s, {}); b.userData.update(1, .1, null); at(2.2, 3.6, -1.6, 0, 1, 2.2); return b; } at(...v); return g; }
  if (it.cat === 'theme') { const s = DEFAULT_SHIP(); s.theme = it.id; const b = buildBridge(s, {}); b.userData.update(1, .1, null); at(.6, 2.9, 3.6, -.3, 1.6, -4); return b; }
  if (it.cat === 'helm' || it.cat === 'suit') { const c = DEFAULT_CREW(); c.helm = it.cat === 'helm' ? it.id : 'h_none'; if (it.cat === 'suit') c.suit = it.id; const g = buildCrew(c); it.cat === 'helm' ? at(.36, 1.8, -.95, 0, 1.66, 0) : at(.9, 1.5, -3, 0, 1, 0); return g; }
  if (it.cat === 'strike') { const g = new THREE.Group(), c = hue(it.c, 1.7); put(g, ball(.42, 1), lit(mix(c, '#ffffff', .35), 1.2)); g.add(glow(c, 2.6, 1)); for (const a of [0, 1.1, 2.2]) put(g, new THREE.TorusGeometry(.72, .03, 4, 20), lit(c, 1), 0, 0, 0, a, a * .7); at(0, 0, 3.4); return g; }
  if (it.cat === 'trinket') { const g = trinket(it.id); g.userData.update?.(1); at(.35, .4, .75, 0, .15, 0); return g; }
  const g = relicModel(it); at(1.4, 1.1, 2.9); return g;
}
// Head-and-shoulders picture of a crew member.
export function portrait(key, crew, img) { if (cache.has(key)) { img.src = cache.get(key); return; } queue.push({ id: key, crew, img }); if (!busy) { busy = true; setTimeout(pump, 30); } }
function pump() { const j = queue.shift(); if (!j) { busy = false; return; } if (!cache.has(j.id)) { try { if (!r) init(); let m; if (j.crew) { m = buildCrew(j.crew); cam.position.set(.4, 1.75, -1.5); cam.lookAt(0, 1.5, 0); } else m = model(BY_ID[j.id]); scene.add(m); r.render(scene, cam); cache.set(j.id, r.domElement.toDataURL('image/png')); dispose(m); } catch (e) { console.warn('thumbnail', j.id, e); cache.set(j.id, ''); } } j.img.src = cache.get(j.id); setTimeout(pump, 12); }
export function thumb(id, img) { if (cache.has(id)) { img.src = cache.get(id); return; } queue.push({ id, img }); if (!busy) { busy = true; setTimeout(pump, 30); } }
