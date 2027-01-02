// The soldier (Blender model + animation blending) and guard behaviour.
const SOLDIER = { gltf: null, clips: {}, gait: null, camo: [] };
const LOWER = /^(hips|thigh|shin|foot|toe)/;

// collapse the many flat-colour materials of one part into one vertex-coloured mesh per finish
function mergeFlat(group) {
  if (!group || group.isMesh) return;
  const buckets = {};
  for (const m of [...group.children]) {
    if (!m.isSkinnedMesh || m.material.map) continue;
    const k = m.material.metalness > .4 ? 'metal' : 'matte'; (buckets[k] = buckets[k] || []).push(m);
  }
  for (const [k, list] of Object.entries(buckets)) {
    const names = ['position', 'normal', 'skinIndex', 'skinWeight'], data = {}, color = [], index = []; let base = 0;
    names.forEach(n => data[n] = []);
    for (const m of list) {
      const g = m.geometry, n = g.attributes.position.count, c = m.material.color;
      for (const a of names) { const at = g.attributes[a]; for (let i = 0; i < n; i++) for (let j = 0; j < at.itemSize; j++) data[a].push(j === 0 ? at.getX(i) : j === 1 ? at.getY(i) : j === 2 ? at.getZ(i) : at.getW(i)) }
      for (let i = 0; i < n; i++) color.push(c.r, c.g, c.b);
      for (const i of g.index.array) index.push(i + base);
      base += n;
    }
    const geo = new T.BufferGeometry();
    names.forEach(a => geo.setAttribute(a, a === 'skinIndex' ? new T.Uint16BufferAttribute(data[a], 4) : new T.Float32BufferAttribute(data[a], list[0].geometry.attributes[a].itemSize)));
    geo.setAttribute('color', new T.Float32BufferAttribute(color, 3)); geo.setIndex(index);
    const mat = new T.MeshStandardMaterial({ vertexColors: true, skinning: true, roughness: k === 'metal' ? .34 : .68, metalness: k === 'metal' ? .8 : .05 });
    const mesh = new T.SkinnedMesh(geo, mat); mesh.name = group.name + '_' + k;
    group.add(mesh); mesh.bind(list[0].skeleton, list[0].bindMatrix); list.forEach(m => group.remove(m));
  }
}

async function loadSoldier() {
  SOLDIER.gait = await (await fetch('assets/gait.json')).json();
  const gltf = await new Promise((ok, no) => new T.GLTFLoader().load('assets/soldier.glb', ok, undefined, no));
  SOLDIER.gltf = gltf;
  for (const n of ['Soldier', 'Rifle', 'Sniper', 'Mag']) mergeFlat(gltf.scene.getObjectByName(n));
  for (const c of gltf.animations) {
    const low = c.tracks.filter(t => LOWER.test(t.name)), up = c.tracks.filter(t => !LOWER.test(t.name));
    SOLDIER.clips[c.name] = { low: new T.AnimationClip(c.name + ':low', c.duration, low), up: new T.AnimationClip(c.name + ':up', c.duration, up), duration: c.duration };
  }
  for (let i = 0; i < 4; i++) { const t = texLoader.load('assets/camo' + i + '.jpg'); t.flipY = false; t.encoding = T.sRGBEncoding; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; SOLDIER.camo.push(t) }
}

const _sphere = new T.Sphere(), _view = new T.Frustum(), _m = new T.Matrix4();
const _q = new T.Quaternion(), _p = new T.Quaternion(), _w = new T.Quaternion();
function rotateWorld(bone, axis, angle) {           // turn a bone about a world axis
  bone.parent.updateWorldMatrix(true, false);
  bone.parent.matrixWorld.decompose(V(), _p, V());
  _w.setFromAxisAngle(axis, angle);
  bone.quaternion.premultiply(_q.copy(_p).invert().multiply(_w).multiply(_p));
}

class Body {
  constructor(camo) {
    this.root = T.SkeletonUtils.clone(SOLDIER.gltf.scene); this.root.rotation.order = 'YXZ'; scene.add(this.root);
    this.bones = {}; this.meshes = [];
    this.root.traverse(o => {
      if (o.isBone) this.bones[o.name] = o;
      if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; this.meshes.push(o);
        if (o.material.name === 'fatigue') { o.material = o.material.clone(); this.cloth = o.material } }
    });
    this.setCamo(camo);
    this.rifle = this.root.getObjectByName('Rifle'); this.sniper = this.root.getObjectByName('Sniper'); this.mag = this.root.getObjectByName('Mag');
    this.sniper.visible = false;
    this.mixer = new T.AnimationMixer(this.root); this.act = {}; this.w = { low: {}, up: {} };
    for (const [n, c] of Object.entries(SOLDIER.clips)) for (const layer of ['low', 'up']) {
      const a = this.mixer.clipAction(c[layer]); a.play(); a.setEffectiveWeight(0); (this.act[n] = this.act[n] || {})[layer] = a;
    }
    this.phase = Math.random(); this.t = R(0, 5); this.deadT = 0; this.flinch = 0; this.kick = 0; this.face = 0;
  }
  setCamo(i) { if (this.cloth) { this.cloth.map = SOLDIER.camo[i]; this.cloth.needsUpdate = true } }
  // s: {pos, face, vx, vz, stance, sprint, slide, air, pitch, reload (0..1 or 0), dead: name}
  update(s, d) {
    const G = SOLDIER.gait, want = { low: {}, up: {} }, times = {};
    this.t += d; this.face += Math.atan2(Math.sin(s.face - this.face), Math.cos(s.face - this.face)) * Math.min(1, d * 14);
    const sin = Math.sin(this.face), cos = Math.cos(this.face);
    const fw = s.vx * sin + s.vz * cos, lf = s.vx * cos - s.vz * sin, sp = Math.hypot(fw, lf);
    let mix = {}, stride = 0;
    const add = (n, w) => { if (w > .001) mix[n] = (mix[n] || 0) + w };
    if (s.dead) { add(s.dead, 1); this.deadT = Math.min(SOLDIER.clips[s.dead].duration - .001, this.deadT + d); times[s.dead] = this.deadT }
    else if (s.slide) add('slide', 1);
    else if (s.air) add('air', 1);
    else if (s.stance === 2) add(sp > .25 ? 'crawl' : 'prone', 1);
    else {
      const m = clamp(sp / .7, 0, 1), ax = Math.abs(fw), ay = Math.abs(lf), sum = ax + ay || 1;
      if (s.stance === 1) { add('crouch', 1 - m); add('crouchwalk', m) }
      else {
        add('idle', 1 - m);
        const spr = s.sprint ? clamp((sp - 4.4) / 1.2, 0, 1) : 0, run = clamp((sp - 1.7) / 1.6, 0, 1);
        add('sprint', m * spr);
        const rest = m * (1 - spr), fb = fw >= 0 ? '' : '_b', side = lf >= 0 ? '_l' : '_r';
        add('walk' + fb, rest * (1 - run) * ax / sum); add('walk' + side, rest * (1 - run) * ay / sum);
        add('run' + fb, rest * run * ax / sum); add('run' + side, rest * run * ay / sum);
      }
    }
    // one shared stride phase, advanced by distance travelled, so planted feet stay planted
    let gw = 0; for (const n in mix) if (G[n]) { stride += G[n][0] * G[n][1] * mix[n]; gw += mix[n] }
    if (gw) this.phase = (this.phase + sp * d / (stride / gw)) % 1;
    for (const n in mix) if (times[n] === undefined) times[n] = G[n] ? this.phase * SOLDIER.clips[n].duration : this.t % SOLDIER.clips[n].duration;
    Object.assign(want.low, mix); Object.assign(want.up, mix);
    if (s.reload > 0 && !s.dead) { want.up = { reload: 1 }; times.reload = s.reload * (SOLDIER.clips.reload.duration - .001) }
    if (!s.dead && (s.knife || s.throwK)) {                  // gun slung on the back, arms free
      const clip = s.throwK ? 'throw' : s.stabK ? 'stab' : 'knife';
      want.up = { [clip]: 1 }; times[clip] = clip === 'knife' ? this.t % SOLDIER.clips.knife.duration : (s.throwK || s.stabK) * (SOLDIER.clips[clip].duration - .001);
    }
    if (this.knife) this.knife.visible = !!s.knife && !s.throwK && !s.dead;
    const rate = s.dead ? 18 : s.throwK || s.stabK ? 22 : 11;
    for (const layer of ['low', 'up']) {
      const cur = this.w[layer]; let total = 0;
      for (const n in SOLDIER.clips) { cur[n] = damp(cur[n] || 0, want[layer][n] || 0, rate, d); if (cur[n] < .002) cur[n] = 0; total += cur[n] }
      for (const n in SOLDIER.clips) {
        const a = this.act[n][layer]; a.setEffectiveWeight(total ? cur[n] / total : 0);
        if (times[n] !== undefined) a.time = times[n];
      }
    }
    _sphere.center.set(s.pos.x, s.pos.y + 1, s.pos.z); _sphere.radius = 2.5;
    _view.setFromProjectionMatrix(_m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const dist2 = cam.position.distanceToSquared(_sphere.center), seen = _view.intersectsSphere(_sphere);
    const near = dist2 < 900, drawn = near || seen && dist2 < 12100, cast = dist2 < 676;   // past 110 m a guard is a few hazy pixels
    this.meshes.forEach(m => { m.visible = drawn; m.castShadow = cast });
    // nobody can tell if someone unseen or far away is posed every third frame
    this.tick = (this.tick || 0) + 1;
    if (!s.dead && this.tick > 2 && (!seen && dist2 > 100 || dist2 > 1600) && this.tick % 3) {
      this.root.position.copy(s.pos); this.root.rotation.set(0, this.face, 0); return;
    }
    // Put the bones we lean by hand back to their pure animation pose first. The mixer only rewrites a bone when
    // its animation value changes, so without this the lean piles up frame after frame and folds the body over.
    const leaned = ['spine', 'chest', 'head'];
    if (this.rest) leaned.forEach((n, i) => this.bones[n].quaternion.copy(this.rest[i]));
    this.mixer.update(0);
    this.rest = this.rest || leaned.map(() => new T.Quaternion()); leaned.forEach((n, i) => this.rest[i].copy(this.bones[n].quaternion));
    this.root.position.copy(s.pos); this.root.rotation.set(0, this.face, 0); this.root.updateMatrixWorld(true);
    if (!s.dead) {
      this.flinch *= Math.exp(-7 * d); this.kick *= Math.exp(-13 * d);
      const right = V(cos, 0, -sin);
      const aim = (s.sprint || s.knife ? 0 : -s.pitch) * (s.stance === 2 ? .35 : 1);
      rotateWorld(this.bones.spine, right, aim * .45 - this.flinch * .25);
      rotateWorld(this.bones.chest, right, aim * .5 - this.kick * .5 - this.flinch * .2);
      rotateWorld(this.bones.head, right, aim * .05);
      this.root.updateMatrixWorld(true);
    }
    this.mag.visible = this.rifle.visible;
    this.aimKnife();
  }
  // a fighting knife held in the right hand, pointed forward
  giveKnife() {
    const k = new T.Group(), mat = (color, metalness, roughness) => new T.MeshStandardMaterial({ color, metalness, roughness, envMapIntensity: 1.4 });
    const part = (geo, m, z) => { const o = new T.Mesh(geo, m); o.position.z = z; o.castShadow = true; o.frustumCulled = false; k.add(o) };
    const blade = new T.Shape(); blade.moveTo(-.024, 0); blade.lineTo(.02, 0); blade.lineTo(.02, .15); blade.quadraticCurveTo(.012, .2, -.008, .235); blade.lineTo(-.024, .17);
    const bg = new T.ExtrudeGeometry(blade, { depth: .006, bevelEnabled: false }); bg.translate(0, 0, -.003); bg.rotateX(Math.PI / 2); bg.rotateZ(Math.PI / 2);
    part(bg, mat(0xc4ccd4, .95, .22), .06); part(new T.BoxGeometry(.018, .075, .016), mat(0x2a2d31, .8, .4), .055); part(new T.BoxGeometry(.028, .036, .12), mat(0x14151a, .2, .8), -.005);
    k.visible = false; this.bones.handR.add(k); k.position.set(0, .075, 0); this.knife = k; this.knifeSet = false;
  }
  // point the blade forward once, in the settled knife pose; after that it follows the hand
  aimKnife() {
    if (this.knifeSet || !this.knife || this.w.up.knife < .98) return; this.knifeSet = true;
    const q = this.bones.handR.getWorldQuaternion(new T.Quaternion()).invert();
    this.knife.quaternion.copy(q).multiply(new T.Quaternion().setFromEuler(new T.Euler(-.22, this.face, 0, 'YXZ')));
  }
  muzzle(sniper) { return this.bones.weapon.localToWorld(V(0, sniper ? .94 : .62, .052)) }
  point(name) { return this.bones[name].getWorldPosition(V()) }
  // capsule hit test along a ray; returns {t, part}
  hit(o, dir, max) {
    const b = this.bones; let best = null;
    const cap = (p0, p1, r, part) => {
      const u = p1.clone().sub(p0), w = o.clone().sub(p0), a = dir.dot(dir), bb = dir.dot(u), c = u.dot(u) || 1e-6, dd = dir.dot(w), e = u.dot(w), den = a * c - bb * bb;
      let s = den < 1e-6 ? 0 : clamp((a * e - bb * dd) / den, 0, 1); const t = (bb * s - dd) / a;
      if (t < 0 || t > max) return;
      if (o.clone().addScaledVector(dir, t).distanceTo(p0.clone().addScaledVector(u, s)) < r && (!best || t < best.t)) best = { t, part };
    };
    const P = n => this.point(n), head = P('head'), neck = P('neck');
    const up = head.clone().sub(neck).normalize();
    cap(head.clone().addScaledVector(up, .06), head.clone().addScaledVector(up, .15), .13, 'head');
    cap(P('spine'), neck, .21, 'chest'); cap(P('hips'), P('spine'), .19, 'abdomen');
    for (const s of ['L', 'R']) { cap(P('thigh' + s), P('shin' + s), .10, 'leg'); cap(P('shin' + s), P('foot' + s), .08, 'leg'); cap(P('uarm' + s), P('farm' + s), .075, 'arm'); cap(P('farm' + s), P('hand' + s), .065, 'arm') }
    return best;
  }
}

// ---------- first-person arms and gun, cut from the posed soldier so they match what others see ----------
function buildViewModel(body, gun) {
  const holder = new T.Group(), weapon = body.bones.weapon, mag = body.mag, v = V();
  body.root.updateMatrixWorld(true);
  const toWeapon = new T.Matrix4().copy(weapon.matrixWorld).invert();
  const take = (mesh, keep) => {
    if (gun === 'Knife' && keep) return;
    const g = mesh.geometry, idx = g.index.array, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, map = new Map(), out = [];
    const bones = mesh.skeleton.bones;
    const armish = i => { let w = 0, b = 0; for (let k = 0; k < 4; k++) if (sw.array[i * 4 + k] > w) { w = sw.array[i * 4 + k]; b = si.array[i * 4 + k] } return (gun === 'Knife' ? /^(hand|farm)R/ : /^(hand|farm)/).test(bones[b].name) };
    for (let t = 0; t < idx.length; t += 3) { const tri = [idx[t], idx[t + 1], idx[t + 2]]; if (keep || tri.every(armish)) for (const i of tri) { if (!map.has(i)) map.set(i, map.size); out.push(map.get(i)) } }
    if (!out.length) return;
    const pos = new Float32Array(map.size * 3), geo = new T.BufferGeometry();
    for (const [i, j] of map) { mesh.boneTransform(i, v); v.applyMatrix4(mesh.matrixWorld).applyMatrix4(toWeapon); v.toArray(pos, j * 3) }
    geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    for (const name of ['uv', 'color']) { const a = g.attributes[name]; if (!a) continue; const arr = new a.array.constructor(map.size * a.itemSize); for (const [i, j] of map) for (let k = 0; k < a.itemSize; k++) arr[j * a.itemSize + k] = a.array[i * a.itemSize + k]; geo.setAttribute(name, new T.BufferAttribute(arr, a.itemSize, a.normalized)) }
    geo.setIndex(out); geo.computeVertexNormals();
    const mat = mesh.material.clone(); mat.skinning = false;
    const m = new T.Mesh(geo, mat); m.frustumCulled = false; holder.add(m);
  };
  body.root.traverse(o => {
    if (!o.isSkinnedMesh) return;
    let p = o, part = 'Soldier'; while (p && p !== body.root) { if (['Rifle', 'Sniper', 'Mag'].includes(p.name)) part = p.name; p = p.parent }
    if (part === 'Soldier') take(o, false); else if (part === gun || part === 'Mag') take(o, true);
  });
  if (gun === 'Knife') {                   // right forearm coming in from the lower right, blade up and forward
    const toRoot = new T.Matrix4().copy(body.root.matrixWorld).invert().multiply(weapon.matrixWorld);
    const at = b => body.root.worldToLocal(b.getWorldPosition(V())), hand = at(body.bones.handR), elbow = at(body.bones.farmR);
    const q = new T.Quaternion().setFromUnitVectors(elbow.sub(hand).normalize(), V(.42, -.5, .76).normalize());
    for (const m of holder.children) { m.geometry.applyMatrix4(toRoot); m.geometry.translate(-hand.x, -hand.y, -hand.z); m.geometry.applyMatrix4(new T.Matrix4().makeRotationFromQuaternion(q)); m.geometry.computeVertexNormals() }
    const k = body.knife.clone(); k.visible = true; k.position.set(-.035, .025, -.05);
    k.quaternion.setFromUnitVectors(V(0, 0, 1), V(-.3, .55, -.78).normalize()); k.scale.setScalar(1.15); holder.add(k);
    const root = new T.Group(); root.add(holder); return root;
  }
  holder.rotation.x = -Math.PI / 2;        // barrel runs along +Y on the weapon bone
  const root = new T.Group(); root.add(holder); return root;
}

// ---------- navigation grid ----------
const NAVS = [{ x0: -40.5, z0: -150, w: 128, h: 175 }, { x0: 288, z0: -48, w: 48, h: 63 }];      // outdoors, inside the ship
const navAt = x => NAVS[x > 200 ? 1 : 0];
function inArea(x, z) { for (const [a, b, c, d] of x > 200 ? PORT.data.walkIn : PORT.data.walkOut) if (x > a && x < b && z > c && z < d) return true; return false }
function buildNav() {
  for (const N of NAVS) { N.blocked = new Uint8Array(N.w * N.h);
    for (let j = 0; j < N.h; j++) for (let i = 0; i < N.w; i++) N.blocked[j * N.w + i] = standable(N.x0 + i + .5, N.z0 + j + .5, .4) ? 0 : 1 }
}
function standable(x, z, r) { for (const b of PORT.boxes) if (!b.off && b.lo < 1.4 && b.hi > .35 && x > b.a - r && x < b.b + r && z > b.c - r && z < b.d + r) return false; return inArea(x, z) }
const cellOf = (N, x, z) => [clamp(Math.floor(x - N.x0), 0, N.w - 1), clamp(Math.floor(z - N.z0), 0, N.h - 1)];
function path(from, to) {                             // A* on the 1 m grid
  const NAV = navAt(from.x), W = NAV.w, [sx, sz] = cellOf(NAV, from.x, from.z), [tx, tz] = cellOf(NAV, to.x, to.z), start = sz * W + sx, goal = tz * W + tx;
  const open = [[0, start]], came = new Map(), cost = new Map([[start, 0]]);
  let found = false, guard = 0;
  while (open.length && guard++ < 2500) {
    let bi = 0; for (let i = 1; i < open.length; i++) if (open[i][0] < open[bi][0]) bi = i;
    const c = open[bi][1]; open[bi] = open[open.length - 1]; open.pop();
    if (c === goal) { found = true; break }
    const cx = c % W, cz = c / W | 0;
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      if (!dx && !dz) continue; const nx = cx + dx, nz = cz + dz; if (nx < 0 || nz < 0 || nx >= W || nz >= NAV.h) continue;
      const n = nz * W + nx; if (NAV.blocked[n] && n !== goal) continue; if (dx && dz && (NAV.blocked[cz * W + nx] || NAV.blocked[nz * W + cx])) continue;
      const g = cost.get(c) + (dx && dz ? 1.414 : 1);
      if (!cost.has(n) || g < cost.get(n)) { cost.set(n, g); came.set(n, c); open.push([g + Math.hypot(nx - tx, nz - tz), n]) }
    }
  }
  if (!found) return null;
  const out = []; for (let c = goal; c !== start; c = came.get(c)) out.push(V(NAV.x0 + c % W + .5, 0, NAV.z0 + (c / W | 0) + .5));
  return out.reverse();
}

// ---------- guards ----------
class Guard {
  constructor(x, z, i) {
    this.body = new Body(1); this.pos = V(x, 0, z); this.home = V(x, 0, z); this.hp = 100; this.dead = null; this.state = 'patrol';
    this.face = R(-3, 3); this.vx = this.vz = 0; this.think = R(0, 1); this.route = []; this.stance = 0; this.burst = 0; this.shot = R(.6, 1.2); this.see = false; this.seen = 0; this.last = V(x, 0, z); this.i = i; this.hold = 0;
    this.body.face = this.face;
  }
  alert(where, fight) { if (this.dead) return; this.last.copy(where); if (this.state === 'patrol') { this.state = 'search'; this.route = []; this.think = fight ? .2 : R(.4, 1) } }
  goto(p) { this.route = path(this.pos, p) || [] }
  coverSpot(player) {
    let best = null, score = -1e9; const head = V(player.p.x, player.p.y + 1.5, player.p.z);
    for (let k = 0; k < 22; k++) {
      const a = R(0, 6.28), r = R(2, 12), x = this.pos.x + Math.cos(a) * r, z = this.pos.z + Math.sin(a) * r;
      if (!standable(x, z, .45)) continue;
      const d = Math.hypot(x - player.p.x, z - player.p.z); if (d < 7 || d > 32) continue;
      const low = clear(V(x, .9, z), head), high = clear(V(x, 1.6, z), head);
      const s = (!low && high ? 20 : high ? 6 : 0) - r * .5 - Math.abs(d - 15) * .3 + R(0, 3);
      if (s > score) { score = s; best = V(x, 0, z) }
    }
    return best;
  }
  update(d, player) {
    if (this.dead) { this.body.update({ pos: this.pos, face: this.face, vx: 0, vz: 0, dead: this.dead }, d); return }
    const dx = player.p.x - this.pos.x, dz = player.p.z - this.pos.z, dist = Math.hypot(dx, dz);
    if ((this.think -= d) < 0) {
      this.think = R(.18, .3);
      // sight depends on light, stance and movement: darkness and crouching are real cover
      const lit = player.lit, crouch = [1, .72, .45][player.stance], moving = Math.hypot(player.v.x, player.v.z);
      let range = (13 + 31 * lit) * crouch + (moving > 5 ? 6 : 0); if (this.state === 'fight') range += 14;
      const facing = (Math.sin(this.face) * dx + Math.cos(this.face) * dz) / (dist || 1);
      const eye = V(this.pos.x, this.stance ? 1.1 : 1.65, this.pos.z), target = V(player.p.x, player.p.y + [1.5, 1.0, .35][player.stance], player.p.z);
      this.see = dist < range && (this.state !== 'patrol' || facing > .3 || dist < 4) && clear(eye, target);
      if (this.see) {
        this.seen += .25 * (dist < 10 ? 2.5 : .8 + lit);
        if (this.seen > .7 || this.state === 'fight') { if (this.state !== 'fight') { this.state = 'fight'; this.route = []; this.hold = R(.2, 1) } this.last.copy(player.p);
          for (const g of GUARDS) if (g !== this && g.pos.distanceTo(this.pos) < 18) g.alert(player.p, true) }
      } else this.seen = Math.max(0, this.seen - .08);
      if (this.state === 'search' && !this.route.length) { if (this.pos.distanceTo(this.last) > 2) { this.goto(this.last); if (!this.route.length) this.state = 'patrol' } else { this.state = 'patrol' } }
      if (this.state === 'patrol' && !this.route.length && Math.random() < .08) this.goto(V(this.home.x + R(-7, 7), 0, this.home.z + R(-7, 7)));
    }
    let speed = 0;
    if (this.state === 'fight') {
      if (!this.route.length && (this.hold -= d) < 0) {
        const spot = this.see ? this.coverSpot(player) : this.last;
        if (spot) this.goto(spot); this.hold = R(3, 6);
        if (!this.see && this.pos.distanceTo(this.last) < 3) this.state = 'search';
      }
      speed = this.route.length ? 3.9 : 0;
      this.stance = !this.route.length && (this.hold % 2.6) > 1.7 ? 1 : 0;      // duck behind cover, pop up to fire
    } else { speed = this.route.length ? (this.state === 'search' ? 2.6 : 1.3) : 0; this.stance = 0 }
    let mx = 0, mz = 0;
    if (speed && this.route.length) {
      const w = this.route[0], wx = w.x - this.pos.x, wz = w.z - this.pos.z, l = Math.hypot(wx, wz);
      if (l < .35) this.route.shift(); else { mx = wx / l * speed; mz = wz / l * speed }
    }
    this.vx = damp(this.vx, mx, 9, d); this.vz = damp(this.vz, mz, 9, d);
    this.pos.x += this.vx * d; this.pos.z += this.vz * d;
    const look = this.state === 'fight' && (this.see || !this.route.length) ? Math.atan2(this.last.x - this.pos.x, this.last.z - this.pos.z) : speed ? Math.atan2(mx, mz) : this.face + Math.sin(this.body.t * .4 + this.i) * d * .5;
    this.face += Math.atan2(Math.sin(look - this.face), Math.cos(look - this.face)) * Math.min(1, d * 8);
    const pitch = this.see ? Math.atan2(player.p.y + 1.2 - (this.stance ? 1 : 1.45), dist) : 0;
    this.body.update({ pos: this.pos, face: this.face, vx: this.vx, vz: this.vz, stance: this.stance, pitch }, d);
    if (this.state === 'fight' && this.see && !this.stance && (this.shot -= d) < 0) {
      if (this.burst <= 0) this.burst = 3 + (Math.random() * 3 | 0);
      this.burst--; this.shot = this.burst ? .11 : R(.8, 1.7);
      const muzzle = this.body.muzzle(false), speedP = Math.hypot(player.v.x, player.v.z);
      const chance = clamp(.62 - dist * .012 - speedP * .03 - player.stance * .09 - (1 - player.lit) * .1, .08, .7);
      const aim = V(player.p.x, player.p.y + [1.2, .8, .25][player.stance], player.p.z);
      const hit = Math.random() < chance && clear(muzzle, aim);
      if (!hit) aim.add(V(R(-1.2, 1.2), R(-.5, 1), R(-1.2, 1.2)));
      const dir = aim.clone().sub(muzzle).normalize(), w = rayBoxes(muzzle, dir, hit ? muzzle.distanceTo(aim) : 60);
      tracer(muzzle, w ? w.p : aim); if (w && !hit) impact(w.p, w.n);
      emit(muzzle, { color: 0xffc66a, size: .45, life: .05, add: true }); this.body.kick += .08; sfx.far(dist);
      if (hit && !w) hurt(9, this.pos);
    }
  }
}
const GUARDS = [];
