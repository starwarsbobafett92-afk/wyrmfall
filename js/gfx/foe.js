// Enemy ships: built from the same parts as ours, flown side-on so bow, stern, top and underside are easy to tell apart.
import { THREE, glow, shellMat, put } from './kit.js';
import { buildShip } from './ship.js';
import { DEFAULT_SHIP, FOES } from '../data.js';

export function buildFoe(k) {
  const F = FOES[k], g = new THREE.Group(), ship = buildShip({ ...DEFAULT_SHIP(), frame: F.frame, weapon: F.weapon, engine: 'en_quad', paintc: F.paint, trail: 't_blue', lv: { [F.frame]: 2 } }), U = ship.userData; g.add(ship);
  U.bubble.visible = false; const box = new THREE.Box3(), one = new THREE.Box3(); ship.updateMatrixWorld(true); ship.traverse(m => { if (m.isMesh && m !== U.bubble && m.material.blending !== THREE.AdditiveBlending) { m.geometry.computeBoundingBox(); box.union(one.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld)); } });
  const mid = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3()), K = 34 / size.z; ship.scale.setScalar(K); ship.position.copy(mid).multiplyScalar(-K);
  const hz = size.z * K / 2, hy = Math.max(5, size.y * K / 2), at = { head: [0, 0, -hz * .8, 4], tail: [0, 0, hz * .78, 4.2], chest: [0, 0, -hz * .05, 3.6], wingL: [0, hy * .85, hz * .1, 4], wingR: [0, -hy * .85, hz * .1, 4] }, parts = {}; for (const p in at) parts[p] = { p: new THREE.Vector3(), r: at[p][3] };
  const shell = put(g, new THREE.SphereGeometry(1, 22, 14), shellMat(F.glow)); shell.scale.set(hz * .62, hy * 1.6, hz * 1.12); const eye = glow(F.glow, 1, 1); eye.position.set(0, 0, -hz * .95); g.add(eye); const fires = [0, 1, 2].map(() => { const f = glow('#ff7a2a', 5, 0); g.add(f); return f; });
  const lamp = new THREE.PointLight('#cfe4ff', 900, 70); lamp.position.set(-20, 14, -6); g.add(lamp); const pts = Array.from({ length: 34 }, () => new THREE.Vector3()), v = new THREE.Vector3(); let flash = 0, px = null, lean = 0;
  g.userData = {
    parts, pts, rad: () => 3, hurt() { flash = 1; }, mouth() { return eye.getWorldPosition(new THREE.Vector3()); }, foe: 1,
    update(t, dt, d, look, weak, threat, S) {
      const vx = px == null ? 0 : (d.x - px) / Math.max(dt, .001); px = d.x; lean += (Math.max(-1, Math.min(1, vx / 20)) - lean) * Math.min(1, dt * 3); g.position.set(d.x, d.y + Math.sin(t * .9) * .5, d.z); g.rotation.set(lean * .12, Math.PI / 2 + .38 + lean * .22, d.st === 'stun' ? Math.sin(t * 9) * .07 : Math.sin(t * .6) * .04); g.updateMatrixWorld(true);
      for (const p in at) g.localToWorld(parts[p].p.set(at[p][0], at[p][1], at[p][2])); pts.forEach((q, i) => g.localToWorld(q.set(0, 0, hz * (i / 33 * 2 - 1))));
      flash = Math.max(0, flash - dt * 5); const up = S?.foe?.sh > 0; U.flash = 0; ship.userData.update(t, dt, { thrust: .5 }); shell.visible = up; shell.material.uniforms.o.value = up ? .16 + S.foe.sh * .16 + flash * .8 : 0;
      const w = threat && !threat.live ? 1 - threat.t / threat.max : threat?.live ? 1 : 0; eye.scale.setScalar(.8 + w * 8 * (.85 + Math.random() * .3)); const hurt = 1 - d.hp / d.max; fires.forEach((f, i) => { f.position.set(0, (i - 1) * hy * .5, (i - 1) * hz * .55); f.material.opacity = hurt > .25 + i * .25 ? .5 + Math.random() * .5 : 0; f.scale.setScalar(4 + Math.random() * 3); });
    } };
  return g;
}
