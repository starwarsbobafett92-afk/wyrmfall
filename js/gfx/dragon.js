// Procedural dragon: a tube-skinned spine that trails behind the head, plus jaw, horns, wings and legs.
import { THREE, put, box, cone, ball, taper, lam, flat, lit, addMat, glow, scaleTex, mix } from './kit.js';
const N = 34, SIDES = 9, GAP = 2.15;

export function buildDragon(sec) {
  const g = new THREE.Group(), bone = sec.id === 'ossuary', skin = lam(scaleTex(sec.body, sec.belly), '#ffffff', { side: THREE.DoubleSide, emissive: sec.glow, emissiveIntensity: .05 }), belly = lam(scaleTex(sec.belly, sec.body)), horn = flat(mix(sec.belly, '#efe6cf', .55)), glowM = lit(sec.glow, 1.6), dark = flat(mix(sec.body, '#000000', .6));
  // --- body tube ---
  const pos = new Float32Array((N) * (SIDES + 1) * 3), uv = new Float32Array(N * (SIDES + 1) * 2), idx = [];
  for (let i = 0; i < N; i++) for (let j = 0; j <= SIDES; j++) { const k = i * (SIDES + 1) + j; uv[k * 2] = j / SIDES * 3; uv[k * 2 + 1] = i * .55; if (i < N - 1 && j < SIDES) { const b = k + SIDES + 1; idx.push(k, b, k + 1, k + 1, b, b + 1); } }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx);
  const body = new THREE.Mesh(geo, skin); body.frustumCulled = false; g.add(body);
  const rad = i => { const f = i / (N - 1); return (f < .12 ? 1.25 + f * 4 : f < .34 ? 1.7 + Math.sin((f - .12) / .22 * Math.PI) * 1.75 : Math.max(.14, 1.75 * (1 - (f - .34) / .66) ** .85)) * (bone ? .72 : 1); };
  const pts = Array.from({ length: N }, (_, i) => new THREE.Vector3(0, 0, -i * GAP)), lag = pts.map(p => p.clone());
  // --- spines along the back ---
  const spikes = []; for (let i = 1; i < N - 1; i++) { const s = put(g, cone(.2 + rad(i) * .16, .9 + rad(i) * .75, 4), horn); spikes.push([i, s]); if (bone && i > 5 && i < 15) { const r = new THREE.Mesh(new THREE.TorusGeometry(rad(i) * 1.7, .2, 4, 10, Math.PI * 1.5), horn); g.add(r); spikes.push([i, r, 1]); } }
  // --- head ---
  const head = new THREE.Group(); g.add(head); head.scale.setScalar(1.5);
  put(head, taper(1.7, 1.5, 2.3, 1.75, 1.9), skin, 0, .1, -.6); // cranium (narrow at the neck)
  put(head, taper(1.05, .55, 1.9, 1.15, 2.8), skin, 0, .12, 1.7).rotation.y = 0; // snout
  put(head, taper(.75, .4, .9, .5, .5), dark, 0, .28, 3.1); for (const s of [1, -1]) { put(head, box(.16, .12, .14), glowM, s * .22, .38, 3.35);
    put(head, taper(.5, .3, .7, .45, 1.7), skin, s * .75, .72, .8, .12, s * -.12); // brow
    put(head, ball(.25, 1), glowM, s * .88, .42, .95).scale.set(.7, .75, 1.2); const e = glow(sec.glow, 2.1, .8); e.position.set(s * 1, .45, 1.1); head.add(e);
    for (let i = 0; i < 5; i++) put(head, cone(.09, .42 - i * .03, 4), horn, s * (.42 + i * .1), -.32, 2.9 - i * .42, Math.PI);
    put(head, cone(.1, .7, 4), horn, s * .35, -.4, 3, Math.PI); // fangs
    put(head, taper(.06, .7, .06, 1.7, 1.5), skin, s * 1.2, .1, -1.1, 0, s * .6); } // frills
  for (let i = 0; i < sec.horns; i++) { const s = i % 2 ? 1 : -1, k = Math.floor(i / 2), len = 2.5 - k * .45, h = new THREE.Group(); h.position.set(s * (.55 + k * .28), .95 - k * .3, -.9); h.rotation.set(-1.05 + k * .14, 0, -s * (.25 + k * .38)); put(h, cone(.26 - k * .03, len, 5), horn, 0, len / 2); const tip = put(h, cone(.15, len * .7, 5), horn, 0, len * .95, .24, .55); tip.name = 'tip'; head.add(h); }
  const jaw = new THREE.Group(); jaw.position.set(0, -.42, .1); head.add(jaw); put(jaw, taper(.7, .3, 1.5, .5, 3), belly, 0, -.15, 1.5); for (const s of [1, -1]) for (let i = 0; i < 4; i++) put(jaw, cone(.08, .4, 4), horn, s * (.33 + i * .1), .18, 2.8 - i * .5); const chin = put(jaw, cone(.16, .9, 4), horn, 0, -.6, 2.5, 2.7);
  const maw = glow(sec.glow, .1, 1); maw.position.set(0, -.2, 2.2); head.add(maw);
  // --- wings: two hinged sections with bat-like membrane ---
  const mem = new THREE.MeshPhongMaterial({ map: skin.map, color: mix(sec.belly, sec.glow, .35), side: THREE.DoubleSide, transparent: true, opacity: bone ? .35 : .9, emissive: sec.glow, emissiveIntensity: .16, flatShading: true });
  const tri = v => { const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(v.flat(), 3)); b.setAttribute('uv', new THREE.Float32BufferAttribute(v.flatMap(p => [p[0] * .12, p[2] * .12]), 2)); b.computeVertexNormals(); return b; };
  const strut = (p, a, b, r) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), L = A.distanceTo(B), m = new THREE.Mesh(new THREE.CylinderGeometry(r * .45, r, L, 5), skin); m.position.copy(A).lerp(B, .5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.sub(A).normalize()); p.add(m); };
  const wings = [1, -1].map(s => { const w = new THREE.Group(), o = new THREE.Group(), i = 10.5, tip = 13; w.add(o); o.position.set(s * i, 1.6, 1.5); g.add(w); strut(w, [0, 0, 0], [s * i, 1.6, 1.5], .75); w.add(new THREE.Mesh(tri([[0, 0, 0], [s * i, 1.6, 1.5], [s * i * .85, .4, -9], [0, 0, 0], [s * i * .85, .4, -9], [s * 1.5, -.2, -8]]), mem));
    const f = [[s * tip, 1, -3], [s * tip * .8, .2, -9], [s * tip * .42, -.2, -12], [-s * i * .15, -1.2, -10.5]]; f.slice(0, 3).forEach((p, k) => strut(o, [0, 0, 0], p, .4 - k * .06)); for (let k = 0; k < 3; k++) { const m = [(f[k][0] + f[k + 1][0]) * .43, 0, (f[k][2] + f[k + 1][2]) * .42]; o.add(new THREE.Mesh(tri([[0, 0, 0], f[k], m, [0, 0, 0], m, f[k + 1]]), mem)); } put(o, cone(.3, 1.8, 4), horn, 0, .9, .4, .3); return { w, o, s }; });
  // --- legs ---
  const legs = [[11, 1], [11, -1], [16, 1], [16, -1]].map(([i, s]) => { const l = new THREE.Group(); put(l, taper(.7, .7, 1.1, 1.1, 3), skin, s * .5, -1, 0, 1.1); put(l, taper(.5, .5, .7, .7, 2.6), skin, s * .8, -2.6, .9, -.5); for (let k = -1; k < 2; k++) put(l, cone(.17, 1.3, 4), horn, s * .8 + k * .35, -3.2, 2.2, 1.9); g.add(l); return { l, i, s }; });
  const tailFin = put(g, taper(.1, .4, .1, 3, 3.4), mem); const stormy = ['tempest', 'umbral', 'solar'].includes(sec.id); const orbs = stormy ? Array.from({ length: 7 }, (_, i) => { const o = glow(sec.glow, 3.4, .5); g.add(o); return [4 + i * 4, o]; }) : [];
  // --- weak-point markers ---
  const parts = {}; for (const [k, r] of Object.entries({ head: 3.4, chest: 4, wingL: 5, wingR: 5, tail: 3 })) { const o = new THREE.Group(), gem = put(o, new THREE.OctahedronGeometry(.95), lit('#ffffff', 1.5)), ring = put(o, new THREE.RingGeometry(1.9, 2.2, 6), addMat('#ffffff', .9)), h = glow('#ffe08a', 8, .8); o.add(h); o.visible = false; g.add(o); parts[k] = { o, gem, ring, r, p: new THREE.Vector3() }; }
  const light = new THREE.PointLight(sec.glow, 900, 90); head.add(light); light.position.z = 3;

  const v = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), side = new THREE.Vector3(), nrm = new THREE.Vector3(), dir = new THREE.Vector3(); let last = null, trail = -1, flap = 0, open = 0, flash = 0, sink = 0;
  g.userData = {
    parts, head, pts, rad, hurt() { flash = 1; }, mouth() { return maw.getWorldPosition(new THREE.Vector3()); },
    // d: dragon state from the snapshot; look: ship position
    update(t, dt, d, look, weak, threat) {
      const H = pts[0]; H.set(d.x, d.y, d.z); if (d.st === 'dead') { sink += dt * 7; H.y -= sink; H.z -= sink * 3; }
      if (!last || H.distanceTo(last) > 50) { for (let i = 0; i < N; i++) lag[i].set(H.x, H.y, H.z - i * GAP); } last = (last || new THREE.Vector3()).copy(H);
      trail += ((d.st === 'loop' ? 1 : -1) - trail) * Math.min(1, dt * 2.2); // flying away, the body streams out behind the head
      lag[0].copy(H); for (let i = 1; i < N; i++) { const k = Math.min(1, dt * 7); lag[i].x += (lag[i - 1].x - lag[i].x) * k; lag[i].y += (lag[i - 1].y - lag[i].y) * k; lag[i].z += (lag[i - 1].z + GAP * .82 * trail - lag[i].z) * Math.min(1, dt * 12); }
      for (let i = 1; i < N; i++) { const f = i / N, w = Math.min(1, i / 5); pts[i].set(lag[i].x + Math.sin(t * 1.5 - i * .3) * 4.6 * f * w * 1.7 + Math.sin(f * 5 + t * .25) * 9 * f, lag[i].y + Math.sin(f * 4.2) * 8 * w + Math.cos(t * 1.1 - i * .27) * 2.6 * f, lag[i].z); }
      for (let i = 0; i < N; i++) {
        dir.copy(pts[Math.max(0, i - 1)]).sub(pts[Math.min(N - 1, i + 1)]).normalize(); side.crossVectors(up, dir).normalize(); nrm.crossVectors(dir, side); const r = rad(i);
        for (let j = 0; j <= SIDES; j++) { const a = j / SIDES * Math.PI * 2, c = Math.cos(a) * r, s = Math.sin(a) * r * 1.08, k = (i * (SIDES + 1) + j) * 3; pos[k] = pts[i].x + side.x * c + nrm.x * s; pos[k + 1] = pts[i].y + side.y * c + nrm.y * s; pos[k + 2] = pts[i].z + side.z * c + nrm.z * s; }
      }
      geo.attributes.position.needsUpdate = true; geo.computeVertexNormals();
      for (const [i, s, rib] of spikes) { s.position.copy(pts[i]); if (rib) { s.lookAt(pts[i - 1]); s.rotateZ(Math.PI * .75); } else { s.position.y += rad(i) + .3; s.rotation.set(-.55, 0, 0); } }
      const act = threat?.live, a = threat?.a, dead = d.st === 'dead', stun = d.st === 'stun';
      head.position.copy(H); if (d.st === 'loop') v.set(H.x, H.y - 6, H.z - 40); else v.set(look.x, look.y, Math.max(8, H.z + 30)); head.lookAt(v); if (stun || dead) head.rotateX(.6 + Math.sin(t * 6) * .12); if (stun) head.rotateZ(Math.sin(t * 4) * .3);
      const wantOpen = dead ? .8 : stun ? .35 : act && ['breath', 'roar', 'nova', 'volley', 'grapple'].includes(a) ? 1 : threat && !act ? .3 + .45 * (1 - threat.t / threat.max) : d.st === 'enter' ? .8 : .08 + Math.max(0, Math.sin(t * .9)) * .08; open += (wantOpen - open) * Math.min(1, dt * 7); jaw.rotation.x = open * .75;
      const charge = threat && !act ? 1 - threat.t / threat.max : act ? 1 : 0; maw.scale.setScalar(.5 + charge * 7 * (.85 + Math.random() * .3)); if (threat) maw.material.color.set({ ember: '#ff6a2a', void: '#b05cff', storm: '#4fe3ff' }[threat.e]);
      flap += dt * (act && a === 'charge' ? 1 : dead ? 0 : 3); const fl = act && a === 'charge' ? -.5 : dead ? .9 : Math.sin(flap); for (const { w, o, s } of wings) { w.position.copy(pts[7]); w.position.x += s * rad(7) * .7; w.position.y += 1; w.rotation.z = s * (.2 + fl * .48); w.rotation.y = act && a === 'charge' ? s * 1 : 0; o.rotation.z = s * (Math.sin(flap - .9) * .45 - .1); }
      for (const { l, i, s } of legs) { l.position.copy(pts[i]); l.position.x += s * rad(i) * .7; l.rotation.x = act && a === 'grapple' && i === 11 ? -1.5 : -.3 + Math.sin(t * 1.4 + i) * .15; }
      tailFin.position.copy(pts[N - 1]); tailFin.lookAt(pts[N - 4]); for (const [i, o] of orbs) { o.position.copy(pts[i]); o.position.y += rad(i) * 1.1; o.scale.setScalar(2.2 + Math.random() * 1.4); }
      parts.head.p.copy(H).add(v.set(0, 2.1, 1)); parts.chest.p.copy(pts[5]).add(v.set(0, -rad(5) - .2, 2)); parts.tail.p.copy(pts[N - 7]).add(v.set(0, 1.4, 0));
      wings.forEach(({ o }, i) => o.getWorldPosition(parts[i ? 'wingL' : 'wingR'].p)); // getWorldPosition also refreshes matrices
      for (const k in parts) { const q = parts[k], on = weak?.p === k; q.o.visible = on; if (on) { q.o.position.copy(q.p); q.gem.rotation.y = t * 3; q.ring.lookAt(look.x, look.y, 0); q.ring.rotateZ(t * 1.5); const s = 1 + Math.sin(t * 7) * .15; q.ring.scale.setScalar(s * (weak.t < 3 ? weak.t / 3 + .4 : 1.15)); } }
      flash = Math.max(0, flash - dt * 7); skin.emissiveIntensity = .05 + flash * .55 + (d.stage > 1 ? .06 * d.stage * (1 + Math.sin(t * 5) * .5) : 0); if (dead) { skin.emissiveIntensity = 1; g.scale.setScalar(1); mem.opacity = Math.max(0, mem.opacity - dt * .15); }
    } };
  return g;
}
