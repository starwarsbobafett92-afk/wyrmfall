// Early-2000s look: chunky geometry, small tiling textures, additive glow sprites.
import * as THREE from 'three';
export { THREE };
const R = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
export const col = c => new THREE.Color(c);
export const mix = (a, b, t) => '#' + col(a).lerp(col(b), t).getHexString();
export function hue(c, t = 0) { return c === 'prism' ? '#' + new THREE.Color().setHSL((t * .18) % 1, 1, .6).getHexString() : c; }

export function canvas(w, h, draw, rep) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; if (rep) t.repeat.set(rep, rep); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 2; return t;
}
function grime(g, w, h, n = 500, a = .09) { for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${Math.random() < .55 ? '0,0,0' : '255,255,255'},${R(a)})`; g.fillRect(R(w), R(h), R(1, 5), R(1, 3)); } }
export function panelTex(base, trim, { size = 128, rivets = true, rep = 1, seams = 2 } = {}) {
  return canvas(size, size, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    const n = seams, s = w / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      g.fillStyle = mix(base, Math.random() < .5 ? '#000000' : '#ffffff', R(.02, .13)); g.fillRect(i * s, j * s, s, s);
      g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(i * s, j * s, s, 2); g.fillRect(i * s, j * s, 2, s);
      g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(i * s, (j + 1) * s - 2, s, 2); g.fillRect((i + 1) * s - 2, j * s, 2, s);
      if (Math.random() < .4) { g.fillStyle = trim; g.globalAlpha = .75; g.fillRect(i * s + 8, j * s + s * .7, s - 16, 5); g.globalAlpha = 1; }
      if (rivets) { g.fillStyle = 'rgba(0,0,0,.45)'; for (const [x, y] of [[5, 5], [s - 8, 5], [5, s - 8], [s - 8, s - 8]]) g.fillRect(i * s + x, j * s + y, 3, 3); }
    }
    grime(g, w, h);
  }, rep);
}
export function grateTex(base, rep = 1) { return canvas(64, 64, (g, w, h) => { g.fillStyle = mix(base, '#000000', .55); g.fillRect(0, 0, w, h); g.fillStyle = base; for (let i = 0; i < 4; i++) { g.fillRect(i * 16, 0, 5, h); g.fillRect(0, i * 16, w, 5); } grime(g, w, h, 200, .15); }, rep); }
export function scaleTex(a, b) { return canvas(128, 128, (g, w, h) => { g.fillStyle = mix(a, '#000000', .35); g.fillRect(0, 0, w, h); for (let y = 9; y >= -1; y--) for (let x = -1; x < 9; x++) { const px = x * 16 + (y % 2 ? 8 : 0), py = y * 14; g.fillStyle = mix(a, b, R(.0, .35)); g.beginPath(); g.moveTo(px, py); g.lineTo(px + 16, py); g.lineTo(px + 14, py + 11); g.lineTo(px + 8, py + 18); g.lineTo(px + 2, py + 11); g.fill(); g.strokeStyle = 'rgba(0,0,0,.45)'; g.stroke(); } grime(g, w, h, 250); }); }
export function rockTex() { return canvas(64, 64, (g, w, h) => { g.fillStyle = '#6d645a'; g.fillRect(0, 0, w, h); grime(g, w, h, 700, .25); }); }
let glowT; export function glowTex() { return glowT ||= canvas(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.22, 'rgba(255,255,255,.55)'); r.addColorStop(.55, 'rgba(255,255,255,.13)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }); }

export const lam = (map, color = '#ffffff', o = {}) => new THREE.MeshPhongMaterial({ map, color, flatShading: true, shininess: 22, specular: 0x333333, ...o });
export const flat = (color, o = {}) => new THREE.MeshPhongMaterial({ color, flatShading: true, shininess: 30, specular: 0x444444, ...o });
export const lit = (color, k = 1) => { const m = new THREE.MeshBasicMaterial({ color }); m.color.multiplyScalar(k); return m; };
export const addMat = (color, opacity = 1) => new THREE.MeshBasicMaterial({ color, opacity, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
export function glow(color, size = 1, opacity = 1) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color, opacity, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); s.scale.setScalar(size); return s; }

export function put(parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); parent.add(m); return m; }
export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const cyl = (a, b, h, n = 8, open = false) => new THREE.CylinderGeometry(a, b, h, n, 1, open);
export const cone = (r, h, n = 6) => new THREE.ConeGeometry(r, h, n);
export const ball = (r, d = 1) => new THREE.IcosahedronGeometry(r, d);
// Box whose front (-z) face is w2 x h2 and shifted by (dx,dy): the basic low-poly hull piece.
export function taper(w1, h1, w2, h2, d, dx = 0, dy = 0) { const g = box(1, 1, d), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const f = p.getZ(i) < 0; p.setX(i, p.getX(i) * (f ? w2 : w1) + (f ? dx : 0)); p.setY(i, p.getY(i) * (f ? h2 : h1) + (f ? dy : 0)); } g.computeVertexNormals(); return g; }
// Energy blade: white-hot core inside a coloured halo.
export function blade(color, len = 1, r = .022) {
  const g = new THREE.Group(), core = put(g, cyl(r, r, len, 6), lit('#ffffff', 1.15), 0, len / 2), halo = put(g, cyl(r * 2.3, r * 2.3, len * 1.03, 8), addMat(color, .85), 0, len / 2), wide = put(g, cyl(r * 5, r * 5, len * 1.05, 8), addMat(color, .3), 0, len / 2);
  g.userData.tint = c => { halo.material.color.set(c); wide.material.color.set(c); }; g.userData.core = core; return g;
}
export function dispose(o) { o.traverse(m => { m.geometry?.dispose?.(); for (const x of [].concat(m.material || [])) { if (x.map && x.map !== glowT) x.map.dispose(); x.dispose(); } }); o.parent?.remove(o); }
export function label(text, color = '#cfe6ff') { const t = canvas(256, 48, g => { g.font = '600 26px "Saira Semi Condensed",sans-serif'; g.textAlign = 'center'; g.shadowColor = '#000'; g.shadowBlur = 6; g.fillStyle = color; g.fillText(text, 128, 32, 250); }); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false })); s.scale.set(1.1, .206, 1); return s; }
// Box-project UVs in world units so hull textures keep one texel density on long pieces.
export function worldUV(g, s = 5) { const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)); if (ay >= ax && ay >= az) u.setXY(i, x / s + .5, z / s + .5); else if (ax >= az) u.setXY(i, z / s + .5, y / s + .12); else u.setXY(i, x / s + .5, y / s + .12); } return g; }
// Shield shell: transparent facing the camera, bright at the rim.
export function shellMat(color) { return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(color) }, o: { value: 0 } }, vertexShader: 'varying float r; void main(){ vec4 p = modelViewMatrix * vec4(position,1.); vec3 n = normalize(normalMatrix * normal); r = pow(1. - abs(dot(n, normalize(-p.xyz))), 2.6); gl_Position = projectionMatrix * p; }', fragmentShader: 'uniform vec3 c; uniform float o; varying float r; void main(){ gl_FragColor = vec4(c * 1.7, (.05 + r) * o); }' }); }
