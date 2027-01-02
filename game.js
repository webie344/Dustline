// Player, weapons, crane, cinematics, HUD and main loop.
const WEAPONS = [
  { n: 'Carbine', mag: 30, reserve: 150, rate: .09, dmg: 30, kick: .011, rl: 2.0, fov: 50, auto: 1, snd: 0 },
  { n: 'Viper SMG', mag: 36, reserve: 180, rate: .062, dmg: 21, kick: .008, rl: 1.6, fov: 55, auto: 1, snd: 2 },
  { n: 'Longshot', mag: 5, reserve: 25, rate: 1.15, dmg: 115, kick: .055, rl: 2.6, fov: 20, snd: 1 },
  { n: 'Knife', mag: 1, reserve: 0, rate: .6, fov: 66, knife: 1 }];
const P = { p: V(0, 0, 18), v: V(), yaw: 0, pitch: -.04, hp: 100, max: 100, stance: 0, slide: 0, air: false, vault: null, lit: 0, hurtAt: -9, dead: false };
const S = { mode: 'menu', t: 0, slow: 0, slowTarget: null, note: '', noteT: 0, cur: 0, cool: 0, reload: 0, recoil: 0, ads: 0, run: false, kills: 0, head: 0, env: 0, shots: 0, hits: 0, shake: 0, hitT: 0, hitHead: false, hurtA: 0, hurtDir: 0, intro: 0, endT: 0, steps: 0 };
const keys = {}, input = { x: 0, y: 0, fire: false, aim: false };
let guns, me, barrels = [], lifts = [], drops = [], composer, bloom, grade, smaa;
const hud = $('#hud'), H2 = hud.getContext('2d');
const note = (t, s = 2.8) => { S.note = t; S.noteT = s };
if (TOUCH) document.body.classList.add('touch');
document.body.classList.add('menu');

// ---------- post processing ----------
const GRADE = { uniforms: { tDiffuse: { value: null }, t: { value: 0 }, hurt: { value: 0 }, bars: { value: 0 }, scope: { value: 0 }, aspect: { value: 1 } },
  vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `uniform sampler2D tDiffuse;uniform float t,hurt,bars,scope,aspect;varying vec2 u;
  void main(){vec2 d=u-.5;float r=dot(d,d);
  vec3 c;c.r=texture2D(tDiffuse,u-d*r*.006).r;c.g=texture2D(tDiffuse,u).g;c.b=texture2D(tDiffuse,u+d*r*.006).b;
  float l=dot(c,vec3(.2126,.7152,.0722));
  c*=mix(vec3(.90,1.0,1.12),vec3(1.10,1.01,.90),smoothstep(.04,.5,l));   // teal shadows, warm highlights
  c=clamp(pow(max(c,0.),vec3(1./2.2)),0.,1.);
  c=mix(c,c*c*(3.-2.*c),.18);
  c*=1.-r*(.75+bars*2.);
  c+=(fract(sin(dot(u*vec2(917.,613.)+t,vec2(12.9898,78.233)))*43758.5)-.5)*.028;
  c=mix(c,vec3(.55,0.,0.),clamp(hurt*r*2.6,0.,.8));
  if(scope>.01){float q=length(d*vec2(aspect,1.));c*=1.-scope*smoothstep(.40,.43,q);}
  if(abs(d.y)>.5-bars) c=vec3(0.);
  gl_FragColor=vec4(c,1.);}` };
function setQuality() {
  const q = opts.quality, pr = Math.min(devicePixelRatio, [1.25, 1.5, 2][q]);
  rn.setPixelRatio(pr); rn.setSize(innerWidth, innerHeight);
  if (composer) { composer.renderTarget1.dispose(); composer.renderTarget2.dispose(); bloom.dispose() }
  RES.base = pr; RES.scale = 1;
  const opt = { minFilter: T.LinearFilter, magFilter: T.LinearFilter, format: T.RGBAFormat, type: T.HalfFloatType };
  const w = innerWidth * pr | 0, h = innerHeight * pr | 0;
  const rt = q && rn.capabilities.isWebGL2 ? new T.WebGLMultisampleRenderTarget(w, h, opt) : new T.WebGLRenderTarget(w, h, opt);
  composer = new T.EffectComposer(rn, rt); composer.setPixelRatio(1); composer.setSize(w, h);
  composer.addPass(new T.RenderPass(scene, cam));
  bloom = new T.UnrealBloomPass(new T.Vector2(w >> 1, h >> 1), .62, .5, .82); composer.addPass(bloom);
  if (!q) { const full = bloom.setSize.bind(bloom); bloom.setSize = (x, y) => full(x >> 1, y >> 1); bloom.setSize(w, h) }
  grade = new T.ShaderPass(GRADE); composer.addPass(grade); grade.uniforms.aspect.value = innerWidth / innerHeight;
  const size = [1024, 2048, 4096][q];
  if (moon.shadow.mapSize.x !== size) { moon.shadow.mapSize.set(size, size); if (moon.shadow.map) { moon.shadow.map.dispose(); moon.shadow.map = null } }
  mirror.on = q === 2; mirror.uni.mirrorOn.value = 0; mirror.rt.setSize(w >> 1, h >> 1);
  setPool([6, 9, 13][q]);
  cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix();
  const hr = Math.min(devicePixelRatio, q ? 2 : 1.5); hud.width = innerWidth * hr; hud.height = innerHeight * hr;
}
addEventListener('resize', setQuality);

// ---------- adaptive resolution: only gives up sharpness when the device cannot keep up ----------
const RES = { base: 1, scale: 1, ms: 0, n: 0, good: 0, hold: 0, fps: 0, tries: 0, before: 0, capped: false };
function setScale(s) {
  RES.scale = s; const pr = RES.base * s; rn.setPixelRatio(pr); rn.setSize(innerWidth, innerHeight);
  const w = innerWidth * pr | 0, h = innerHeight * pr | 0; composer.setSize(w, h); mirror.rt.setSize(w >> 1, h >> 1);
}
function pace(ms) {
  if (ms > 250 || document.hidden) return;               // tab switches and load hitches do not count
  RES.ms += ms; RES.n++; if (RES.ms < 1500) return;
  const avg = RES.ms / RES.n; RES.fps = Math.round(1000 / avg); RES.ms = RES.n = 0; RES.hold--;
  if (S.mode !== 'play' && S.mode !== 'crane') return;
  if (avg < 22) { RES.tries = 0; RES.capped = false }
  else if (opts.quality && RES.tries >= 3 && avg > RES.before * .92) {      // fewer pixels did not help (battery saver, slow CPU): give the sharpness back
    RES.tries = 0; RES.capped = true; RES.hold = 40; setScale(1); return }
  if (avg > 22 && RES.scale > .62 && !(RES.capped && RES.hold > 0)) { if (!RES.tries++) RES.before = avg; setScale(Math.max(.62, RES.scale * (avg > 33 ? .82 : .9))); RES.good = 0; RES.hold = 12 }
  else if (avg < 18 && RES.scale < 1) { if (++RES.good >= 3 && RES.hold <= 0) { setScale(Math.min(1, RES.scale + .08)); RES.good = 0 } }
  else RES.good = 0;
}

// ---------- setup ----------
function choose() {
  try { localStorage.dustV6 = JSON.stringify(opts) } catch (_) {}
  document.querySelectorAll('[data-o]').forEach(e => e.classList.toggle('on', opts[e.dataset.o] == e.dataset.v));
}
document.querySelectorAll('[data-o]').forEach(e => e.onclick = () => { opts[e.dataset.o] = +e.dataset.v; choose(); if (me) me.setCamo(opts.camo); if (e.dataset.o === 'quality') setQuality() });
choose(); setQuality();

async function boot() {
  const status = t => $('#load').textContent = t;
  await loadPort(status); status('Suiting up…'); await loadSoldier();
  const D = PORT.data;
  D.lamps.forEach(([x, z], i) => { const s = addSource(V(x, 10.9, z), '#ffc27a', 2.6, 27, .17, 6); s.group = PORT.groups['lamp' + i]; s.shootable = true });
  [-48, -32, -16].forEach(z => addSource(V(-31.5, 7.6, z), '#ffcf94', 1.9, 17, .13, 4));
  addSource(V(24, 24, -6), '#cfe0ff', 1.6, 44, 0); addSource(V(24, 24, -49), '#cfe0ff', 1.6, 44, 0);
  addSource(V(31, 9, -20), '#ffb45e', 1.3, 22, 0); addSource(V(-9.2, 2.2, 21), '#ffd9a0', 1.1, 9, 0); addSource(V(-2, 6, -65), '#ffd9a0', 1.4, 18, 0);
  for (const [x, z] of D.barrels) { const g = PORT.groups.barrel.clone(); g.position.set(x, 0, z); scene.add(g); const box = { a: x - .4, b: x + .4, c: z - .4, d: z + .4, lo: 0, hi: 1.17 }; PORT.boxes.push(box); const b = { g, box, x, z, hp: 40 }; box.barrel = b; barrels.push(b) }
  D.lift.forEach(([x, y, z], i) => { const g = PORT.groups['lift' + i]; g.position.set(x, y, z); scene.add(g); const box = { a: 0, b: 0, c: 0, d: 0, lo: 0, hi: 0 }; PORT.boxes.push(box); const c = { g, box }; syncBox(c); lifts.push(c) });
  guns = { x: -6.5, z: D.rtgZ, y: 11, held: null, gx: PORT.groups.gantry, tr: PORT.groups.trolley, sp: PORT.groups.spreader };
  guns.cables = [-1.1, 1.1].flatMap(dx => [-1.2, 1.2].map(dz => { const m = new T.Mesh(new T.CylinderGeometry(.025, .025, 1, 5), new T.MeshStandardMaterial({ color: 0x14161a, metalness: .8, roughness: .4 })); scene.add(m); return { m, dx, dz } }));
  placeCrane();
  buildNav();
  me = new Body(opts.camo); me.face = Math.PI; me.giveKnife();
  [[-2, -8], [5, -21], [-10, -27], [-4, -43], [12, -33], [19, -24], [6, -60], [-31, -24], [-30, -46], [22, -52]].forEach(([x, z], i) => { const c = freeNear(x, z); GUARDS.push(new Guard(c.x, c.z, i)) });
  [[295, -30], [309.5, -41], [293, 7.5], [327, -33], [63, -122], [73, -129]].forEach(([x, z], i) => { const c = freeNear(x, z), gd = new Guard(c.x, c.z, 10 + i); gd.inside = x > 200; if (gd.inside) gd.body.root.visible = false; GUARDS.push(gd) });
  GUARDS.forEach(g => g.inside = !!g.inside);
  for (const [x, y, z, hex, i, dist] of D.inlights) { const l = addSource(V(x, y, z), hex, i, dist, 0); l.parts[0].scale.setScalar(1.3); l.parts[0].material.opacity = .3; l.parts[0].visible = false; AREA.lamps.push(l.parts[0]) }
  addSource(V(D.gate[0], 5, D.gate[1] + 1.5), '#d9ffe6', 1.8, 16, 0).parts[0].visible = false;
  for (const [x, y, z] of D.isle) addSource(V(x, y, z), '#ffc27a', 2.0, 22, 0);
  status('Warming up…'); rn.setRenderTarget(composer.readBuffer); rn.compile(scene, cam); rn.setRenderTarget(null);   // build shaders now, not mid-fight
  status('Ready'); $('#deploy').disabled = false;
}
function freeNear(x, z) { for (let r = 0; r < 8; r += .5) for (let a = 0; a < 6.3; a += .5) { const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (standable(px, pz, .6)) return { x: px, z: pz } } return { x, z } }
const ready = boot().catch(e => { $('#load').textContent = 'Could not load. Serve this folder over http (see README). ' + e.message; throw e });

$('#deploy').onclick = () => {
  audio(); P.max = opts.perk === 0 ? 140 : 100; P.hp = P.max;
  const w = [opts.gun, 2, 3].map(i => ({ ...WEAPONS[i], ammo: WEAPONS[i].mag })); S.guns = w; S.cur = 0; S.nades = 3;
  me.setCamo(opts.camo); document.body.classList.remove('menu');
  S.mode = 'intro'; S.intro = 0; document.body.classList.add('cine'); sfx.horn();
  if (TOUCH) try { document.documentElement.requestFullscreen().then(() => screen.orientation.lock('landscape')).catch(() => {}) } catch (_) {}
};
$('#menu').onclick = () => location.reload();
$('#end button').onclick = () => location.reload();
function play() { S.mode = 'play'; document.body.classList.remove('cine'); note('Clear 16 guards: the berth, the ship and the island.', 4.5) }

// ---------- going aboard the ship ----------
const AREA = { inside: false, hidden: [], lamps: [], busy: false };
const near2 = (p, q, r) => Math.hypot(p.x - q[0], p.z - q[1]) < r;
function doorHere() { const S_ = PORT.data.ship; return AREA.inside ? near2(P.p, S_.exit, 2.2) : near2(P.p, S_.door, 2.4) }
function setArea(inside) {
  NADES.splice(0).forEach(n => scene.remove(n.m)); LOCK.t = null;
  AREA.inside = inside;
  AREA.hidden.forEach(o => o.visible = true); AREA.hidden = [];
  if (inside) {
    const keep = new Set([PORT.groups.inside, ...Object.values(VIEW), me.root, flashLight, moon, moon.target, hemi, ...pool, ...AREA.lamps, ...GUARDS.filter(g => g.inside).map(g => g.body.root)]);
    for (const o of scene.children) if (o.visible && !keep.has(o)) { o.visible = false; AREA.hidden.push(o) }
  }
  PORT.groups.inside.visible = inside; AREA.lamps.forEach(o => o.visible = inside);
  moon.intensity = inside ? 0 : 1.15; hemi.intensity = inside ? 1.5 : .75;
  hemi.color.copy(lin(inside ? '#c9d6e4' : '#6f8fc4')); hemi.groundColor.copy(lin(inside ? '#4a4a46' : '#2a2019'));
  GUARDS.forEach(g => { g.body.root.visible = g.inside === inside; if (g.inside !== inside) { g.state = 'patrol'; g.route = []; g.see = false; g.seen = 0 } });
}
function goThroughDoor() {
  if (AREA.busy) return; AREA.busy = true; const f = $('#fade'); f.style.opacity = 1; sfx.click(300); noise(500, 80, .6, .5);
  setTimeout(() => {
    const ship = PORT.data.ship, into = !AREA.inside, [x, z] = into ? ship.entry : ship.out;
    P.p.set(x, 0, z); P.v.set(0, 0, 0); P.yaw = into ? 0 : Math.PI / 2; P.pitch = -.05; P.air = false; P.vault = null; me.face = P.yaw + Math.PI;
    setArea(into); f.style.opacity = 0; AREA.busy = false;
    note(into ? 'Aboard the ATLAS MERIDIAN. Engine room is straight ahead.' : 'Back on the quay', 3);
  }, 280);
}

// ---------- actions ----------
function act(k) {
  if (S.mode === 'intro') { play(); return }
  if (S.mode !== 'play' && S.mode !== 'crane') return;
  if (S.mode === 'crane') { if (k === 'use') { S.mode = 'play'; note('Left the crane') } else if (k === 'fire' || k === 'jump') craneGrab(); return }
  const w = S.guns[S.cur];
  if (k === 'view') { opts.view = opts.view ? 0 : 1; choose(); note(opts.view ? 'First person' : 'Third person', 1.4); return }
  if (k === 'use' && doorHere()) { goThroughDoor(); return }
  if (k === 'use') { const c = PORT.data.console; if (Math.hypot(P.p.x - c[0], P.p.z - c[2]) < 3.2) { S.mode = 'crane'; P.v.set(0, 0, 0); input.fire = false; note('CRANE: move to steer. Fire grabs or drops. Use to leave.', 6) } else note('The crane console is west of the yard (green light on your map)') }
  if (k === 'reload' && !S.reload && w.ammo < w.mag && w.reserve > 0) { S.reload = w.rl * (opts.perk === 2 ? .65 : 1); S.reloadLen = S.reload; sfx.click(900) }
  if (k === 'swap' || k === 'knife') equip(k === 'knife' ? (S.cur === 2 ? S.lastGun || 0 : 2) : (S.cur + 1) % 3);
  if (k === 'nade') throwNade();
  if (k === 'lock') { opts.lock = opts.lock ? 0 : 1; choose(); LOCK.t = null; note(opts.lock ? 'Lock-on aim ON' : 'Lock-on aim OFF', 1.2) }
  if (k === 'crouch') { if (S.run && !P.air) { P.slide = .85; P.stance = 1; P.v.multiplyScalar(1.15); noise(1800, 300, .7, .2) } else P.stance = P.stance === 1 ? 0 : 1 }
  if (k === 'prone') P.stance = P.stance === 2 ? 0 : 2;
  if (k === 'jump') {
    if (P.stance) { P.stance = 0; P.slide = 0; return }
    const f = V(-Math.sin(P.yaw), 0, -Math.cos(P.yaw)), q = P.p.clone().addScaledVector(f, .85);
    const o = PORT.boxes.find(b => !b.off && q.x > b.a && q.x < b.b && q.z > b.c && q.z < b.d && b.hi - P.p.y > .4 && b.hi - P.p.y < 1.45 && b.lo <= P.p.y + .1);
    if (o && !P.vault) { const end = P.p.clone().addScaledVector(f, 2.0); if (standable(end.x, end.z, .3) || o.hi > .8) P.vault = { a: P.p.clone(), b: end, h: o.hi + .2, t: 0 } }
    else if (!P.air) { P.v.y = 4.6; P.air = true }
  }
}
addEventListener('keydown', e => { if (e.repeat) return; keys[e.code] = true;
  const k = { KeyR: 'reload', KeyC: 'crouch', KeyZ: 'prone', Space: 'jump', KeyE: 'use', KeyQ: 'swap', KeyV: 'view', KeyG: 'nade', KeyF: 'knife', KeyT: 'lock' }[e.code];
  if (k) act(k); else if (S.mode === 'intro' && e.code === 'Enter') play();
  const slot = ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code); if (slot >= 0 && S.mode === 'play' && slot !== S.cur) equip(slot); if (e.code === 'KeyM' && S.mode !== 'menu') location.reload() });
addEventListener('keyup', e => keys[e.code] = false);
const look = (dx, dy) => { if (S.mode !== 'play') return; if (Math.hypot(dx, dy) > 5 && LOCK.t) { LOCK.t = null; LOCK.pause = .55 } const s = (TOUCH ? .0056 : .0022) * cam.fov / 68; P.yaw -= dx * s; P.pitch = clamp(P.pitch - dy * s, -1.1, 1.0) };
let stick = null, drag = null;
const cv = rn.domElement;
cv.addEventListener('pointerdown', e => {
  if (S.mode === 'intro') { play(); return }
  if (e.pointerType === 'touch') { if (e.clientX < innerWidth * .45 && !stick) stick = { id: e.pointerId, x: e.clientX, y: e.clientY, cx: e.clientX, cy: e.clientY }; else drag = { id: e.pointerId, x: e.clientX, y: e.clientY } }
  else { if (e.button === 2) input.aim = true; else { input.fire = true; if (S.mode === 'crane') act('fire') } try { cv.requestPointerLock() } catch (_) {} }
});
addEventListener('pointermove', e => {
  if (stick && e.pointerId === stick.id) { stick.cx = e.clientX; stick.cy = e.clientY; input.x = (e.clientX - stick.x) / 52; input.y = (e.clientY - stick.y) / 52 }
  else if (document.pointerLockElement) look(e.movementX, e.movementY);
  else if (drag && e.pointerId === drag.id) { look(e.clientX - drag.x, e.clientY - drag.y); drag.x = e.clientX; drag.y = e.clientY }
  if (e.pointerType === 'mouse' && S.mode === 'play' && e.buttons !== undefined && e.button > -1) { input.fire = !!(e.buttons & 1); input.aim = !!(e.buttons & 2) }
});
const up = e => { if (stick && e.pointerId === stick.id) { stick = null; input.x = input.y = 0 } if (drag && e.pointerId === drag.id) drag = null; if (e.pointerType === 'mouse') { if (e.button === 2) input.aim = false; else input.fire = false } };
addEventListener('pointerup', up); addEventListener('pointercancel', up);
oncontextmenu = e => e.preventDefault();
document.querySelectorAll('[data-k]').forEach(b => {
  const k = b.dataset.k;
  b.onpointerdown = e => { e.preventDefault(); if (k === 'fire') { input.fire = true; if (S.mode === 'crane') act('fire') } else if (k === 'aim') input.aim = !input.aim; else act(k) };
  if (k === 'fire') b.onpointerup = b.onpointercancel = b.onlostpointercapture = () => input.fire = false;
});

// ---------- switching weapons and the knife ----------
function equip(i) {
  if (S.throwT || i === S.cur) return;
  if (S.cur < 2) S.lastGun = S.cur;
  S.cur = i; S.reload = 0; S.cool = .4; S.stabT = 0; sfx.click(i === 2 ? 2600 : 1200); input.aim = false;
  if (i < 2) { me.rifle.visible = S.guns[i].n !== 'Longshot'; me.sniper.visible = !me.rifle.visible }   // with the knife out, the last gun rides on his back
  if (i === 2) note('Knife out. Get close: it is silent.', 2);
}
function stab() {
  S.cool = S.guns[2].rate; S.stabT = .001; S.stabbed = false; noise(3000, 900, .14, .25);
}
function stabHit() {
  S.stabbed = true;
  const f = V(-Math.sin(P.yaw), 0, -Math.cos(P.yaw));
  let best = null, bd = 2.3;
  for (const e of GUARDS) { if (e.dead || e.inside !== AREA.inside) continue; const to = e.pos.clone().sub(P.p), d = Math.hypot(to.x, to.z);
    if (d < bd && (d < .9 || (to.x * f.x + to.z * f.z) / d > .45) && clear(V(P.p.x, 1.2, P.p.z), V(e.pos.x, 1.2, e.pos.z))) { best = e; bd = d } }
  if (!best) return;
  burst(V(best.pos.x, 1.25, best.pos.z), 8, 1.8, { color: 0x6a1410, size: .1, life: .4, g: 6 }); sfx.hit(); S.hitT = .2; S.hits++; S.shots++;
  killGuard(best, 'knife', f);           // no shot, so nobody else is alerted
}

// ---------- lock-on aim ----------
const LOCK = { t: null, lost: 0, pause: 0 };
const chestOf = e => e.body.point('chest');
function canSee(e) { return clear(cam.position.clone().addScaledVector(V(0, 0, -1).applyQuaternion(cam.quaternion), Math.max(0, me.point('head').sub(cam.position).dot(V(0, 0, -1).applyQuaternion(cam.quaternion)))), chestOf(e)) || clear(me.point('head'), chestOf(e)) }
function lockOn(d, real) {
  LOCK.pause -= real;
  const w = S.guns[S.cur], range = w.knife ? 5 : w.n === 'Longshot' ? 90 : 45;
  const on = opts.lock && S.mode === 'play' && LOCK.pause <= 0 && !S.run && !P.vault;
  if (!on) { LOCK.t = null; return }
  let e = LOCK.t;
  if (e && (e.dead || e.inside !== AREA.inside || e.pos.distanceTo(P.p) > range + 6)) e = LOCK.t = null;
  if (e && frame % 6 === 0) LOCK.lost = canSee(e) ? 0 : LOCK.lost + 6 * real;
  if (e && LOCK.lost > .8) e = LOCK.t = null;
  if (!e && frame % 6 === 0) {                     // nearest to the crosshair that is actually visible
    const fwd = V(0, 0, -1).applyQuaternion(cam.quaternion); let best = 1e9;
    for (const c of GUARDS) { if (c.dead || c.inside !== AREA.inside) continue; const to = chestOf(c).sub(cam.position), dist = to.length(), ang = fwd.angleTo(to);
      if (dist > range || ang > (w.knife ? 1.5 : .62)) continue; const score = ang * 40 + dist * .3; if (score < best && canSee(c)) { best = score; e = c } }
    LOCK.t = e; LOCK.lost = 0;
  }
  if (!e || LOCK.lost > 0) return;
  const to = chestOf(e).sub(cam.position), yaw = Math.atan2(-to.x, -to.z), pitch = Math.atan2(to.y, Math.hypot(to.x, to.z)), k = 1 - Math.exp(-14 * real);
  P.yaw += Math.atan2(Math.sin(yaw - P.yaw), Math.cos(yaw - P.yaw)) * k; P.pitch += (clamp(pitch, -1.1, 1.0) - P.pitch) * k;
}

// ---------- grenades ----------
const NADES = [];
const nadeGeo = new T.SphereGeometry(.07, 10, 8), nadeMat = new T.MeshStandardMaterial({ color: 0x2f3a24, metalness: .5, roughness: .5 });
function throwNade() {
  if (S.throwT || P.vault || P.stance === 2) return;
  if (!S.nades) { note('No grenades left. Take more from the fallen.'); return }
  S.nades--; S.throwT = .001; S.thrown = false; S.reload = 0; sfx.click(1800);
}
function releaseNade() {
  S.thrown = true;
  const from = me.bones.handR.getWorldPosition(V()), fwd = V(0, 0, -1).applyQuaternion(cam.quaternion);
  // if the way from the body to the hand crosses a wall, drop it from the chest instead
  const chest = me.point('chest'), out = from.clone().sub(chest); if (rayBoxes(chest, out.clone().normalize(), out.length())) from.copy(chest);
  let v = fwd.clone().multiplyScalar(15); v.y += 3.5;
  if (LOCK.t && !LOCK.t.dead) {                    // lob it onto the locked target
    const to = LOCK.t.pos.clone().add(V(0, .2, 0)).sub(from), flat = Math.hypot(to.x, to.z), time = clamp(flat / 14, .55, 1.5);
    v = V(to.x / time, to.y / time + 6 * time, to.z / time);
  }
  const m = new T.Mesh(nadeGeo, nadeMat); m.position.copy(from); m.castShadow = true; scene.add(m);
  NADES.push({ m, v, fuse: 2.1 });
}
function updateNades(d) {
  for (let i = NADES.length - 1; i >= 0; i--) {
    const n = NADES[i], p = n.m.position, steps = Math.ceil(d / .012) || 1, h = d / steps;
    for (let s = 0; s < steps; s++) {
      n.v.y -= 12 * h;
      for (const a of ['x', 'y', 'z']) {
        p[a] += n.v[a] * h;
        const hit = PORT.boxes.some(b => !b.off && p.x > b.a - .07 && p.x < b.b + .07 && p.z > b.c - .07 && p.z < b.d + .07 && p.y > b.lo - .07 && p.y < b.hi + .07) || a === 'y' && p.y < .07 && inArea(p.x, p.z);
        if (hit) { p[a] -= n.v[a] * h; if (Math.abs(n.v[a]) > 2) sfx.click(500); n.v[a] *= -.35; n.v.x *= a === 'y' ? .8 : 1; n.v.z *= a === 'y' ? .8 : 1 }
      }
    }
    n.m.rotation.x += d * 9;
    if ((n.fuse -= d) <= 0 || p.y < -2) { scene.remove(n.m); NADES.splice(i, 1); if (p.y > -2) explode(p.clone(), 7.5) }
  }
}
function explode(at, radius) {
  sfx.boom(); S.shake = Math.max(S.shake, clamp(2.4 - P.p.distanceTo(at) * .08, .3, 2));
  for (let i = 0; i < 22; i++) emit(at.clone().add(V(0, .3, 0)), { color: i % 3 ? 0xff7a1c : 0xffd27a, size: R(.5, 1.3), grow: R(1.5, 4), life: R(.2, .6), add: true, v: V(R(-5, 5), R(0, 6), R(-5, 5)) });
  for (let i = 0; i < 12; i++) emit(at.clone(), { smoke: true, color: 0x2a2c31, size: 1, grow: 1.7, life: R(1.5, 3.2), op: .8, v: V(R(-1.5, 1.5), R(.5, 2.4), R(-1.5, 1.5)) });
  burst(at, 36, 11, { color: 0xffb347, size: .08, life: 1.1, add: true, g: 12 });
  const flash = addSource(at.clone().add(V(0, 1, 0)), '#ff8a2a', 6, 26, 0); setTimeout(() => { flash.on = false; flash.parts.forEach(o => scene.remove(o)); const i = sources.indexOf(flash); if (i >= 0) sources.splice(i, 1) }, 240);
  const src = at.clone().add(V(0, .5, 0)), reaches = t => clear(src, t);
  for (const e of GUARDS) { if (e.dead || e.inside !== AREA.inside) continue; const dist = e.pos.distanceTo(at), open = dist < radius + 3 && (reaches(V(e.pos.x, 1.3, e.pos.z)) || reaches(V(e.pos.x, 1.7, e.pos.z)));
    if (open && dist < radius) killGuard(e, 'blast', e.pos.clone().sub(at)); else if (open) { e.hp -= 50; if (e.hp <= 0) killGuard(e, 'blast', e.pos.clone().sub(at)); else e.alert(at, true) } else if (dist < 35) e.alert(at, false) }
  const dist = P.p.distanceTo(at); if (dist < radius && reaches(V(P.p.x, P.p.y + 1, P.p.z))) hurt(100 * (1 - dist / radius), at);
  if (!AREA.inside) barrels.forEach(o => { if (!o.box.off && Math.hypot(o.x - at.x, o.z - at.z) < 4.5) setTimeout(() => boom(o), 150) });
}

// ---------- damage and destruction ----------
function hurt(n, from) {
  if (S.mode !== 'play' && S.mode !== 'crane' || P.dead) return;
  P.hp -= n; P.hurtAt = S.t; S.hurtA = Math.min(1, S.hurtA + .45); S.shake = Math.max(S.shake, .5);
  S.hurtDir = Math.atan2(from.x - P.p.x, from.z - P.p.z); noise(700, 120, .12, .35);
  if (P.hp <= 0) { P.hp = 0; P.dead = true; S.mode = 'dead'; S.endT = 2.6; S.slow = 1.4; S.slowTarget = null; document.body.classList.add('cine') }
}
function killGuard(g, how, dir) {
  if (g.dead) return;
  g.hp = 0; g.dead = (Math.sin(g.face) * dir.x + Math.cos(g.face) * dir.z) > 0 ? 'death_front' : 'death_back';
  g.vx = g.vz = 0; S.kills++; sfx.kill();
  if (how === 'head') S.head++; if (how === 'crush' || how === 'blast') S.env++;
  note({ knife: 'SILENT TAKEDOWN  +150', head: 'HEADSHOT', crush: 'CRUSHED  +300', blast: 'BLOWN UP  +250' }[how] || 'HOSTILE DOWN', 1.8);
  drops.push({ p: g.pos.clone(), m: null });
  const last = S.kills === GUARDS.length, left = GUARDS.filter(o => !o.dead);
  if (!last && !AREA.inside && left.every(o => o.inside)) setTimeout(() => note('The rest are aboard the ship. CREW ACCESS is on the quay.', 5), 1900);
  if (last || how === 'crush' || how === 'blast') { S.slow = last ? 2.4 : 1.1; S.slowTarget = g; document.body.classList.add('cine') }
  if (last) { S.mode = 'won'; S.endT = 3 }
}
function boom(b) {
  if (b.box.off) return; b.box.off = true; scene.remove(b.g);
  const at = V(b.x, .7, b.z); sfx.boom(); S.shake = 2;
  for (let i = 0; i < 26; i++) emit(at, { color: i % 3 ? 0xff7a1c : 0xffd27a, size: R(.6, 1.6), grow: R(1.5, 4), life: R(.25, .7), add: true, v: V(R(-5, 5), R(0, 7), R(-5, 5)) });
  for (let i = 0; i < 18; i++) emit(at, { smoke: true, color: 0x24262b, size: 1.2, grow: 1.8, life: R(2, 4), op: .85, v: V(R(-1.5, 1.5), R(.6, 3), R(-1.5, 1.5)) });
  burst(at, 40, 11, { color: 0xffb347, size: .09, life: 1.2, add: true, g: 12 });
  const flash = addSource(V(b.x, 2, b.z), '#ff8a2a', 7, 30, 0); setTimeout(() => { flash.on = false; flash.parts.forEach(p => scene.remove(p)) }, 260);
  GUARDS.forEach(g => { if (g.pos.distanceTo(at) < 6.5) killGuard(g, 'blast', g.pos.clone().sub(at)); else g.alert(at, true) });
  const d = P.p.distanceTo(at); if (d < 6.5) hurt(90 * (1 - d / 6.5), at);
  barrels.forEach(o => { if (!o.box.off && Math.hypot(o.x - b.x, o.z - b.z) < 5) setTimeout(() => boom(o), 220) });
  buildNav();
}

// ---------- shooting ----------
function shoot() {
  const w = S.guns[S.cur];
  if (!w.ammo) { if (w.reserve) act('reload'); else { sfx.click(); note('Out of ammunition. Swap, or take it from the fallen.'); S.cool = .5 } return }
  w.ammo--; S.shots++; S.cool = w.rate; S.recoil = Math.min(1.4, S.recoil + w.kick * 22); P.pitch += w.kick * (S.ads > .5 ? .55 : .8); P.yaw += R(-w.kick, w.kick) * .45;
  sfx.shot(w.snd); S.shake = Math.max(S.shake, S.cur ? .9 : .45); me.kick += w.kick * 5; if (navigator.vibrate) navigator.vibrate(S.cur ? 60 : 18);
  const speed = Math.hypot(P.v.x, P.v.z), spread = (1 - S.ads) * (.014 + speed * .0045) * [1, .55, .35][P.stance] + (P.air ? .04 : 0);
  cam.updateMatrixWorld();
  const o = cam.position.clone(), dir = V(R(-spread, spread), R(-spread, spread), .5).unproject(cam).sub(o).normalize();
  const skip = Math.max(0, me.point('head').sub(o).dot(dir)); o.addScaledVector(dir, skip);
  const first = trace(o, dir, 140), aimAt = first ? first.p : o.clone().addScaledVector(dir, 140);
  // the bullet itself leaves from the muzzle, so cover in front of the rifle stops it
  const muzzle = me.muzzle(w.n === 'Longshot'), chest = me.point('chest');
  const blocked = rayBoxes(chest, muzzle.clone().sub(chest).normalize(), chest.distanceTo(muzzle));
  const from = blocked ? chest : muzzle, md = aimAt.clone().sub(from).normalize();
  const h = trace(from, md, from.distanceTo(aimAt) + .6);
  emit(muzzle, { color: 0xffd08a, size: R(.3, .55), life: .045, add: true }); emit(muzzle.clone().addScaledVector(md, .15), { color: 0xff8a2a, size: .35, life: .05, add: true });
  emit(muzzle, { smoke: true, color: 0x9aa3b0, size: .15, grow: .9, life: .8, op: .22, v: md.clone().multiplyScalar(.8) });
  const eject = me.bones.weapon.localToWorld(V(0, .06, .06)), side = V(-Math.sin(me.face + 1.57), 0, -Math.cos(me.face + 1.57));
  emit(eject, { color: 0xc9a24a, size: .04, life: .8, g: 9.8, v: side.multiplyScalar(-1.6).add(V(0, 1.6, 0)) });
  flashLight.position.copy(muzzle); flashLight.intensity = 3.5;
  tracer(muzzle, h ? h.p : aimAt);
  GUARDS.forEach(g => { if (g.pos.distanceTo(P.p) < 48) g.alert(P.p, false) });
  if (!h) return;
  if (h.guard) {
    const g = h.guard; if (g.dead) return;
    const mult = { head: 4, chest: 1, abdomen: .9, arm: .6, leg: .65 }[h.part];
    S.hits++; S.hitT = .16; S.hitHead = h.part === 'head'; sfx.hit(); g.body.flinch = 1;
    burst(h.p, 5, 1.6, { color: 0x6a1410, size: .09, life: .35, g: 6 });
    g.hp -= w.dmg * mult; g.state = 'fight'; g.last.copy(P.p); g.hold = R(0, .5); g.shot = Math.max(g.shot, .45);
    if (g.hp <= 0) killGuard(g, h.part === 'head' ? 'head' : 'shot', md);
  } else if (h.lamp) {
    h.lamp.on = false; h.lamp.parts.forEach(p => scene.remove(p)); h.lamp.group.visible = false; burst(h.p, 26, 5, { color: 0xfff0c8, size: .07, life: .7, add: true, g: 12 }); noise(9000, 4000, .35, .45, 0, 'highpass'); note('Light out. That corner is dark now.', 2);
  } else if (h.barrel) { h.barrel.hp -= w.dmg; impact(h.p, h.n); if (h.barrel.hp <= 0) boom(h.barrel) }
  else impact(h.p, h.n);
}
function trace(o, dir, max) {
  const w = rayBoxes(o, dir, max); let t = w ? w.t : max, out = null;
  if (w) out = { t, p: w.p, n: w.n, barrel: w.box.barrel };
  for (const g of GUARDS) { if (g.dead) continue; const h = g.body.hit(o, dir, t); if (h && h.t < t) { t = h.t; out = { t, guard: g, part: h.part, p: o.clone().addScaledVector(dir, t), n: dir.clone().negate() } } }
  for (const s of sources) if (s.on && s.shootable) { const k = s.pos.clone().sub(o).dot(dir); if (k > 0 && k < t + .6 && o.clone().addScaledVector(dir, k).distanceTo(s.pos) < .7) { t = k; out = { t, lamp: s, p: s.pos.clone() } } }
  return out;
}
const flashLight = new T.PointLight(0xffa84d, 0, 9, 1.5); scene.add(flashLight);

// ---------- crane ----------
function syncBox(c) { const p = c.g.position; Object.assign(c.box, { a: p.x - 1.22, b: p.x + 1.22, c: p.z - 3.03, d: p.z + 3.03, lo: p.y, hi: p.y + 2.59 }) }
function placeCrane() {
  const c = guns; c.gx.position.z = c.z; c.tr.position.set(c.x, 0, c.z); c.sp.position.set(c.x, c.y, c.z);
  if (c.held) { c.held.g.position.set(c.x, c.y - 2.59, c.z); syncBox(c.held) }
  for (const { m, dx, dz } of c.cables) { const top = 14.1, bot = c.y + .3; m.position.set(c.x + dx * .7, (top + bot) / 2, c.z + dz); m.scale.y = Math.max(.1, top - bot) }
}
function craneGrab() {
  const c = guns; if (c.falling) return;
  if (c.held) { c.falling = c.held; c.falling.v = 0; c.held = null; sfx.click(400); return }
  const near = lifts.find(l => Math.abs(l.g.position.x - c.x) < 1.6 && Math.abs(l.g.position.z - c.z) < 2.5);
  if (!near) { note('Position the spreader over a marked container (yellow on map)'); return }
  c.grab = near; note('Lifting…', 1.5);
}
let motorT = 0;
function updateCrane(d) {
  const c = guns;
  if (S.mode === 'crane') {
    const x = clamp(input.x + (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0), -1, 1), z = clamp(input.y + (keys.KeyS ? 1 : 0) - (keys.KeyW ? 1 : 0), -1, 1);
    if (!c.grab) { c.x = clamp(c.x + x * 5.5 * d, -15, 10); c.z = clamp(c.z + z * 7 * d, -62, 6) }
    if ((x || z) && (motorT -= d) < 0) { motorT = .22; sfx.motor() }
  }
  if (c.grab) {                                     // lower, latch, lift
    const g = c.grab, top = g.g.position.y + 2.59; c.x = damp(c.x, g.g.position.x, 5, d); c.z = damp(c.z, g.g.position.z, 5, d);
    c.y -= 7 * d; if (c.y <= top) { c.y = top; c.held = g; c.grab = null; sfx.thud() }
  } else c.y = Math.min(11, c.y + 4 * d);
  placeCrane();
  const f = c.falling;
  if (f) {
    const p = f.g.position; let floor = 0;
    for (const b of PORT.boxes) if (b !== f.box && !b.off && !b.barrel && Math.abs((b.a + b.b) / 2 - p.x) < (b.b - b.a + 2.44) / 2 - .15 && Math.abs((b.c + b.d) / 2 - p.z) < (b.d - b.c + 6.06) / 2 - .15 && b.hi <= p.y + .4) floor = Math.max(floor, b.hi);
    f.v += 14 * d; p.y -= f.v * d; syncBox(f);
    GUARDS.forEach(g => { if (!g.dead && p.y < 1.9 && floor < .5 && Math.abs(g.pos.x - p.x) < 1.6 && Math.abs(g.pos.z - p.z) < 3.4) killGuard(g, 'crush', V(0, 0, 1)) });
    barrels.forEach(b => { if (!b.box.off && p.y < 1.2 && Math.abs(b.x - p.x) < 1.4 && Math.abs(b.z - p.z) < 3.2) boom(b) });
    if (p.y <= floor) { p.y = floor; c.falling = null; S.shake = 2.2; sfx.thud(); syncBox(f);
      for (let i = 0; i < 30; i++) emit(V(p.x + R(-1.5, 1.5), floor + .15, p.z + R(-3.2, 3.2)), { smoke: true, color: 0x7d8796, size: .8, grow: 2.2, life: R(.8, 1.8), op: .55, v: V(R(-2.5, 2.5), R(.1, 1), R(-2.5, 2.5)) });
      GUARDS.forEach(g => g.alert(p, false)); buildNav() }
  }
}

// ---------- player movement ----------
function move(d) {
  let x = input.x + (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0), y = input.y + (keys.KeyS ? 1 : 0) - (keys.KeyW ? 1 : 0);
  const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l }
  S.run = (keys.ShiftLeft || keys.ShiftRight || TOUCH && l > .97) && y < -.6 && !input.aim && !input.fire && !S.reload;
  if (S.run && P.stance && !P.slide) P.stance = 0;
  const boost = opts.perk === 1 ? 1.12 : 1;
  const sp = (P.stance === 2 ? .9 : P.stance === 1 ? 1.8 : S.run ? 6.4 : input.aim ? 1.8 : 4.1) * boost * (S.cur === 2 && !P.stance ? 1.08 : 1), c = Math.cos(P.yaw), s = Math.sin(P.yaw);
  if (P.vault) { const q = P.vault; q.t += d / .55; const k = Math.min(q.t, 1); P.p.lerpVectors(q.a, q.b, k); P.p.y = q.a.y + Math.sin(k * Math.PI) * (q.h - q.a.y); P.v.set((q.b.x - q.a.x) / .55, 0, (q.b.z - q.a.z) / .55); if (q.t >= 1) { P.vault = null; P.air = true; P.v.y = 0 } return }
  const grip = P.slide ? 0 : P.air ? 2.5 : 11;
  P.slide = Math.max(0, P.slide - d); if (P.slide) P.v.multiplyScalar(Math.exp(-1.0 * d));
  P.v.x = damp(P.v.x, (x * c + y * s) * sp, grip, d); P.v.z = damp(P.v.z, (y * c - x * s) * sp, grip, d); P.v.y -= 14 * d;
  const tall = [1.75, 1.2, .5][P.stance];
  for (const a of ['x', 'z']) {
    P.p[a] += P.v[a] * d;
    if (!inArea(P.p.x, P.p.z)) { P.p[a] -= P.v[a] * d; P.v[a] = 0; continue }
    for (const b of PORT.boxes) if (!b.off && P.p.x > b.a - .34 && P.p.x < b.b + .34 && P.p.z > b.c - .34 && P.p.z < b.d + .34 && b.hi > P.p.y + .35 && b.lo < P.p.y + tall) { P.p[a] -= P.v[a] * d; P.v[a] = 0; break }
  }
  let floor = 0; for (const b of PORT.boxes) if (!b.off && P.p.x > b.a && P.p.x < b.b && P.p.z > b.c && P.p.z < b.d && b.hi <= P.p.y + .4) floor = Math.max(floor, b.hi);
  P.p.y += P.v.y * d;
  if (P.p.y <= floor) { if (P.air && P.v.y < -3) { S.shake = Math.max(S.shake, .6); sfx.step(true) } P.p.y = floor; P.v.y = 0; P.air = false } else if (P.p.y > floor + .12) P.air = true;
}

// ---------- first-person view model ----------
const VIEW = {};
function viewModel(real) {
  const on = opts.view === 1 && S.mode === 'play' && !P.dead && !(S.ads > .6 && S.cur === 1), name = S.guns && S.guns[S.cur].n === 'Longshot' ? 'Sniper' : S.cur === 2 ? 'Knife' : 'Rifle';
  for (const k in VIEW) VIEW[k].visible = false;
  if (!on) return;
  if (!VIEW[name]) {                                      // bake once, with the arms in the standing aim pose
    if (S.reload || S.run || P.stance || P.air || S.throwT || S.stabT || Math.hypot(P.v.x, P.v.z) > .2 ) return;
    VIEW[name] = buildViewModel(me, name); VIEW[name].traverse(o => o.matrixAutoUpdate = true); scene.add(VIEW[name]);
  }
  const m = VIEW[name], a = S.ads, moving = Math.min(1, Math.hypot(P.v.x, P.v.z) / 4), dip = S.reload ? Math.sin((1 - S.reload / S.reloadLen) * Math.PI) : 0;
  m.visible = true;
  const off = V(.15 * (1 - a) + Math.cos(me.phase * 6.283) * .012 * moving,
    -.225 + .075 * a - Math.abs(Math.sin(me.phase * 6.283)) * .014 * moving - dip * .16 - (S.run ? .06 : 0),
    -.43 + S.recoil * .05 + .08 * a);
  if (name === 'Knife') { const k = Math.sin(Math.PI * clamp(((S.stabT || 0) - .2) / .6, 0, 1)); off.set(.19 - .15 * k + Math.cos(me.phase * 6.283) * .014 * moving, -.17 + .05 * k, -.44 - .3 * k) }
  if (S.throwT) off.y -= .5 * Math.sin(Math.PI * S.throwT);
  m.position.copy(cam.position).add(off.applyQuaternion(cam.quaternion));
  m.quaternion.copy(cam.quaternion).multiply(new T.Quaternion().setFromEuler(new T.Euler(S.recoil * .04 - dip * .7 - (S.run && name !== 'Knife' ? .35 : 0), S.run && name !== 'Knife' ? .5 : 0, dip * .35)));
  me.root.visible = false;
}

// ---------- camera ----------
const camPos = V(), camLook = V();
const SHOTS = [ // from, to, look from, look to, seconds
  [[-24, 30, 46], [6, 19, 28], [22, 10, -28], [26, 9, -34], 4.2],
  [[-14, 13, -66], [-8, 9, -46], [4, 2, -30], [-2, 1.5, -14], 3.8],
  [[3.6, .5, 13.4], [1.9, 1.35, 20.6], [0, 1.35, 18], [-.4, 1.35, 15], 3.4]];
function cinema(d) {
  S.intro += d; let t = S.intro;
  for (const [a, b, la, lb, len] of SHOTS) {
    if (t < len) { const k = t / len, e = k * k * (3 - 2 * k) * .5 + k * .5;
      cam.position.fromArray(a).lerp(V().fromArray(b), e); cam.lookAt(V().fromArray(la).lerp(V().fromArray(lb), e)); cam.fov = 52; return }
    t -= len;
  }
  play();
}
function camera(d, real) {
  if (S.mode === 'menu') { const a = Math.sin(S.t * .16) * .6; cam.position.set(P.p.x + Math.sin(a) * 2.9, 1.25, P.p.z - Math.cos(a) * 2.9); cam.lookAt(P.p.x, 1.05, P.p.z); cam.fov = 44; return }
  if (S.mode === 'intro') { cinema(real); return }
  if (S.mode === 'dead') { const a = S.t * .5; cam.position.lerp(V(P.p.x + Math.sin(a) * 3.4, 2.6, P.p.z + Math.cos(a) * 3.4), 1 - Math.exp(-3 * real)); cam.lookAt(P.p.x, .6, P.p.z); cam.fov = damp(cam.fov, 50, 3, real); return }
  if (S.slow > 0 && S.slowTarget) {                 // kill camera
    const g = S.slowTarget, focus = V(g.pos.x, .8, g.pos.z);
    if (g.killCam === undefined) {                  // pick the angle with the clearest view, once
      const crushed = S.env && guns.falling; let best = -1;
      for (let i = 0; i < 10; i++) { const a = g.face + 2.2 + i * .628, want = V(Math.sin(a) * (crushed ? 8 : 3.6), crushed ? 3.6 : 1.0, Math.cos(a) * (crushed ? 8 : 3.6)), L = want.length(), h = rayBoxes(focus, want.normalize(), L, guns.falling && guns.falling.box);
        const room = h ? h.t : L; if (room > best + .4) { best = room; g.killCam = { a, r: crushed ? 8 : 3.6, h: crushed ? 4.4 : 1.8 } } }
    }
    const k = g.killCam, a = k.a + (2.4 - S.slow) * .22, dir = V(Math.sin(a) * k.r, k.h - .8, Math.cos(a) * k.r), L = dir.length(); dir.normalize();
    const h = rayBoxes(focus, dir, L, guns.falling && guns.falling.box);
    cam.position.copy(focus).addScaledVector(dir, h ? Math.max(1, h.t - .25) : L); cam.lookAt(g.pos.x, .7, g.pos.z); cam.fov = 46; return
  }
  if (S.mode === 'crane') { camPos.set(guns.x + 3, 24, guns.z + 17); cam.position.lerp(camPos, 1 - Math.exp(-5 * real)); cam.lookAt(guns.x, 1, guns.z); cam.fov = damp(cam.fov, 55, 6, real); return }
  const w = S.guns[S.cur], eyeH = [1.58, 1.08, .55][P.stance];
  camLook.y = damp(camLook.y || eyeH, eyeH, 10, d);
  const rot = new T.Euler(P.pitch, P.yaw, 0, 'YXZ');
  const eye = V(P.p.x, P.p.y + camLook.y, P.p.z);
  const scoped = S.ads > .6 && w.n === 'Longshot', first = opts.view === 1 && S.mode === 'play' && !P.dead;
  if (first && !scoped) { cam.position.copy(eye).add(V(.07 * (1 - S.ads), .06, -.16).applyEuler(new T.Euler(P.pitch * .4, P.yaw, 0, 'YXZ'))) }
  else if (scoped) { cam.position.copy(eye).add(V(0, .06, -.35).applyEuler(rot)) }
  else {
    const off = V(.62 - .14 * S.ads, .22, S.run ? 3.3 : 2.7 - 1.35 * S.ads).applyEuler(rot), len = off.length(); off.normalize();
    const h = rayBoxes(eye, off, len + .2);
    cam.position.copy(eye).addScaledVector(off, h ? Math.max(.25, h.t - .22) : len);
    if (cam.position.y < .15) cam.position.y = .15;
  }
  const sp = Math.hypot(P.v.x, P.v.z), bob = !P.air && !P.slide ? Math.min(sp / 5, 1.2) * (1 - S.ads) : 0;
  cam.position.y += Math.abs(Math.sin(me.phase * Math.PI * 2)) * .025 * bob;
  const j = S.shake * .012;
  cam.rotation.set(P.pitch + R(-j, j) + Math.sin(S.t * 1.3) * .0015, P.yaw + R(-j, j) + Math.sin(S.t * .9) * .0015, (P.slide ? .055 : 0) + R(-j, j) - input.x * .008, 'YXZ');
  cam.fov = damp(cam.fov, S.ads > .5 ? w.fov : S.run ? 78 : 66, 11, real);
}

// ---------- HUD ----------
function drawHud() {
  const k = hud.width / innerWidth, W = innerWidth, Hh = innerHeight, q = H2;
  q.setTransform(k, 0, 0, k, 0, 0); q.clearRect(0, 0, W, Hh);
  const text = (t, x, y, size, c = '#fff', al = 'center') => { q.font = `700 ${size}px system-ui,sans-serif`; q.textAlign = al; q.fillStyle = '#000b'; q.fillText(t, x + 1, y + 1.5); q.fillStyle = c; q.fillText(t, x, y) };
  const line = (a, b, c, e, col, lw = 2) => { q.strokeStyle = col; q.lineWidth = lw; q.beginPath(); q.moveTo(a, b); q.lineTo(c, e); q.stroke() };
  const cx = W / 2, cy = Hh / 2;
  if (S.mode === 'intro') { const a = clamp(Math.min(S.intro - .5, 5 - S.intro), 0, 1); q.globalAlpha = a; text('D U S T   L I N E', cx, cy - 6, Math.min(38, W / 16)); text('BERTH 7  ·  02:40', cx, cy + 22, 13, '#ffb43a'); q.globalAlpha = 1; text(TOUCH ? 'Tap to skip' : 'Enter or click to skip', W - 16, Hh - 14, 11, '#cbd3df', 'right'); return }
  if (S.mode !== 'play' && S.mode !== 'crane' || S.slow > 0) return;
  const w = S.guns[S.cur];
  if (S.mode === 'play') {
    const gap = 4 + (Math.hypot(P.v.x, P.v.z) * 1.8 + S.recoil * 16) * (1 - S.ads), col = S.onTarget ? '#ff4a3a' : '#fff';
    if (!(S.ads > .6 && S.cur === 0)) for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) line(cx + i * gap, cy + j * gap, cx + i * (gap + 6), cy + j * (gap + 6), col, 1.6);
    q.fillStyle = col; q.fillRect(cx - 1, cy - 1, 2, 2);
    if (S.hitT > 0) for (const i of [-1, 1]) for (const j of [-1, 1]) line(cx + i * 5, cy + j * 5, cx + i * 12, cy + j * 12, S.hitHead ? '#ffb43a' : '#fff', 2.5);
    if (S.hurtA > .02) { const a = S.hurtDir - (P.yaw + Math.PI), r = 70; q.strokeStyle = `rgba(255,60,40,${S.hurtA})`; q.lineWidth = 6; q.beginPath(); q.arc(cx, cy, r, -Math.PI / 2 - a - .35, -Math.PI / 2 - a + .35); q.stroke() }
  }
  if (S.mode === 'play' && LOCK.t && !LOCK.t.dead) { const p = LOCK.t.body.point('chest').project(cam); if (p.z < 1) {
    const x = (p.x + 1) / 2 * W, y = (1 - p.y) / 2 * Hh, r = clamp(200 / LOCK.t.pos.distanceTo(P.p), 8, 34);
    for (const i of [-1, 1]) for (const j of [-1, 1]) { line(x + i * r, y + j * r * 1.4, x + i * r * .45, y + j * r * 1.4, '#ff4a3a', 2); line(x + i * r, y + j * r * 1.4, x + i * r, y + j * r * .75, '#ff4a3a', 2) } } }
  if (S.noteT > 0) { q.globalAlpha = Math.min(1, S.noteT); text(S.note, cx, Math.max(64, cy - 90), W < 700 ? 13 : 16, '#ffd27a'); q.globalAlpha = 1 }
  text(`HOSTILES ${GUARDS.length - S.kills}`, cx, 22, 14);
  if (opts.fps) text(`${RES.fps} fps · ${Math.round(RES.scale * 100)}% res`, W - 14, 58, 11, '#46ffa8', 'right');
  // how exposed you are
  const vis = clamp(P.lit * [1, .6, .35][P.stance] + .08, 0, 1);
  q.fillStyle = '#0009'; q.fillRect(cx - 45, 30, 90, 4); q.fillStyle = vis > .6 ? '#ffb43a' : '#6fa8ff'; q.fillRect(cx - 45, 30, 90 * vis, 4);
  text(vis > .6 ? 'LIT' : 'HIDDEN', cx, 46, 9, vis > .6 ? '#ffb43a' : '#9dc2ff');
  const bx = TOUCH ? cx - 40 : cx;
  q.fillStyle = '#0009'; q.fillRect(bx - 90, Hh - 22, 180, 6); q.fillStyle = P.hp > P.max * .35 ? '#e9e4d8' : '#ff4a3a'; q.fillRect(bx - 90, Hh - 22, 180 * P.hp / P.max, 6);
  const ax = TOUCH ? bx : W - 24, al = TOUCH ? 'center' : 'right';
  text(w.knife ? 'KNIFE' : S.reload ? 'RELOADING' : `${w.ammo} / ${w.reserve}`, ax, Hh - (TOUCH ? 38 : 30), 22, w.ammo < w.mag * .25 ? '#ff7a5a' : '#fff', al); text(`${w.n.toUpperCase()}  ·  GRENADES ${S.nades}`, ax, Hh - (TOUCH ? 58 : 14), 10, '#ffb43a', al);
  // map
  const R0 = 58, mx = R0 + 12, my = R0 + 12, sc = 1.35;
  q.save(); q.beginPath(); q.arc(mx, my, R0, 0, 7); q.fillStyle = '#060b14c8'; q.fill(); q.clip(); q.translate(mx, my); q.rotate(P.yaw); q.scale(sc, sc); q.translate(-P.p.x, -P.p.z);
  q.fillStyle = '#5c6b80aa'; for (const b of PORT.boxes) if (!b.off && b.hi > .8 && b.lo < 3 && b.b - b.a > .9) q.fillRect(b.a, b.c, b.b - b.a, b.d - b.c);
  q.fillStyle = '#d9a313'; for (const l of lifts) q.fillRect(l.box.a, l.box.c, 2.4, 6);
  const dot = (x, z, c, r) => { q.fillStyle = c; q.beginPath(); q.arc(x, z, r, 0, 7); q.fill() };
  dot(PORT.data.console[0], PORT.data.console[2], '#46ffa8', 1.8); const dr = AREA.inside ? PORT.data.ship.exit : PORT.data.ship.door; dot(dr[0], dr[1], '#4ad2ff', 2.6); for (const d of drops) dot(d.p.x, d.p.z, '#fff', 1);
  for (const g of GUARDS) if (!g.dead && g.inside === AREA.inside && (g.state !== 'patrol' || g.pos.distanceTo(P.p) < 16)) dot(g.pos.x, g.pos.z, g.state === 'fight' ? '#ff4a3a' : '#ffa03a', 1.9);
  if (!AREA.inside) { const isle = P.p.z > -68 ? PORT.data.gate : [66, -126];     // sand-coloured marker pointing the way to the island
    let dx = (isle[0] - P.p.x) * sc, dz = (isle[1] - P.p.z) * sc; const k = Math.min(1, (R0 - 7) / Math.hypot(dx, dz)); dx *= k; dz *= k;
    const co = Math.cos(P.yaw), si = Math.sin(P.yaw), ux = dx * co - dz * si, uz = dx * si + dz * co;
    q.restore(); q.save(); q.fillStyle = '#ffd27a'; q.beginPath(); q.arc(mx + ux, my + uz, 5, 0, 7); q.fill(); q.fillStyle = '#000'; q.font = '700 8px system-ui,sans-serif'; q.textAlign = 'center'; q.fillText('I', mx + ux, my + uz + 3) }
  q.restore(); q.fillStyle = '#4ad2ff'; q.beginPath(); q.moveTo(mx, my - 6); q.lineTo(mx + 4, my + 4); q.lineTo(mx - 4, my + 4); q.fill();
  if (S.mode === 'play' && doorHere()) text((TOUCH ? 'USE: ' : 'E: ') + (AREA.inside ? 'leave the ship' : 'go aboard the ship'), cx, cy + 70, 14, '#4ad2ff');
  const c = PORT.data.console; if (S.mode === 'play' && Math.hypot(P.p.x - c[0], P.p.z - c[2]) < 3.2) text(TOUCH ? 'USE: drive the yard crane' : 'E: drive the yard crane', cx, cy + 70, 14, '#46ffa8');
  if (stick) { q.strokeStyle = '#fff5'; q.lineWidth = 2; q.beginPath(); q.arc(stick.x, stick.y, 52, 0, 7); q.stroke(); const dx = stick.cx - stick.x, dy = stick.cy - stick.y, l = Math.min(1, 52 / (Math.hypot(dx, dy) || 1)); q.fillStyle = '#fff6'; q.beginPath(); q.arc(stick.x + dx * l, stick.y + dy * l, 20, 0, 7); q.fill() }
}
function finish(won) {
  const score = S.kills * 100 + S.head * 50 + S.env * 200 + (won ? Math.max(0, 1500 - Math.round(S.t - S.began) * 5) : 0);
  $('#end h2').textContent = won ? 'Berth secured' : 'You went down';
  $('#end p').textContent = `Hostiles ${S.kills} / ${GUARDS.length}\nHeadshots ${S.head}   Crane and drum kills ${S.env}\nAccuracy ${S.shots ? Math.round(S.hits / S.shots * 100) : 0}%   Time ${Math.round(S.t - S.began)} s\nScore ${score}`;
  $('#end').hidden = false; S.mode = 'end'; if (document.exitPointerLock) document.exitPointerLock();
}

// ---------- loop ----------
let last = 0, frame = 0;
function step(real) {
  let d = real;
  if (S.slow > 0) { S.slow -= real; d = real * .28; if (S.slow <= 0) { S.slowTarget = null; if (S.mode !== 'dead' && S.mode !== 'won') document.body.classList.remove('cine') } }
  S.t += d;
  const live = S.mode === 'play' || S.mode === 'crane' || S.mode === 'won' || S.mode === 'dead';
  if (live && S.began === undefined) S.began = S.t;
  const w = S.guns && S.guns[S.cur];
  if (S.mode === 'play') {
    for (let n = Math.ceil(d / .02), i = 0; i < n; i++) move(d / n);
    const sp = Math.hypot(P.v.x, P.v.z), st = Math.floor(me.phase * 2); if (st !== S.steps && sp > .8 && !P.air && !P.slide) { sfx.step(sp > 3); if (sp > 3) emit(P.p.clone().add(V(0, .06, 0)), { smoke: true, color: 0x9fb0c4, size: .2, grow: 1.1, life: .4, op: .35 }) } S.steps = st;
    S.cool -= d;
    if (S.stabT) { S.stabT += d / .5; if (S.stabT > .42 && !S.stabbed) stabHit(); if (S.stabT >= 1) S.stabT = 0 }
    if (S.throwT) { S.throwT += d / .75; if (S.throwT > .52 && !S.thrown) releaseNade(); if (S.throwT >= 1) { S.throwT = 0; S.cool = .15 } }
    lockOn(d, real);
    if (S.reload && (S.reload -= d) <= 0) { S.reload = 0; const n = Math.min(w.mag - w.ammo, w.reserve); w.ammo += n; w.reserve -= n; sfx.click(2200) }
    if (TOUCH && opts.auto && frame % 5 === 0) { const dir = V(0, 0, -1).applyQuaternion(cam.quaternion), o = cam.position.clone(); o.addScaledVector(dir, Math.max(0, me.point('head').sub(o).dot(dir))); const h = trace(o, dir, 45); S.onTarget = !!(h && h.guard) }
    else if (!TOUCH && frame % 5 === 0) { const dir = V(0, 0, -1).applyQuaternion(cam.quaternion), o = cam.position.clone().addScaledVector(dir, 2); const h = trace(o, dir, 60); S.onTarget = !!(h && h.guard) }
    const ready = S.cool <= 0 && !S.reload && !S.run && !P.vault && !P.slide && !S.throwT;
    if (w.knife) { const close = TOUCH && opts.auto && LOCK.t && LOCK.t.pos.distanceTo(P.p) < 2; if ((input.fire || close) && ready && P.stance !== 2) { stab(); input.fire = false } }
    else if ((input.fire || TOUCH && opts.auto && S.onTarget && S.cur === 0) && ready) { shoot(); if (!w.auto) input.fire = false }
    if (S.t - P.hurtAt > 6) P.hp = Math.min(P.max, P.hp + d * 12);        // recover only after a lull
    for (let i = drops.length - 1; i >= 0; i--) if (drops[i].p.distanceTo(P.p) < 1.4) { S.guns.forEach(g => g.knife || (g.reserve += g.mag)); const nade = S.nades < 3 && Math.random() < .5; if (nade) S.nades++; drops.splice(i, 1); sfx.click(1500); note(nade ? 'Ammunition and a grenade taken' : 'Ammunition taken', 1.2) }
    P.lit = litAt(P.p);
  }
  if (guns && live) { updateCrane(d); updateNades(d) }
  if (S.mode === 'play' || S.mode === 'crane' || S.mode === 'won') GUARDS.forEach(g => g.inside === AREA.inside && g.update(d, P)); else if (S.mode === 'dead') GUARDS.forEach(g => g.dead && g.inside === AREA.inside && g.update(d, P));
  else if (me) GUARDS.forEach(g => !g.inside && g.body.update({ pos: g.pos, face: g.face, vx: 0, vz: 0, stance: 0, pitch: 0 }, d));
  S.ads = damp(S.ads, input.aim && !S.reload && !S.run && S.mode === 'play' ? 1 : 0, 12, d); S.recoil = damp(S.recoil, 0, 10, d); S.shake *= Math.exp(-9 * d); S.hitT -= real; S.noteT -= real; S.hurtA *= Math.exp(-1.6 * real);
  flashLight.intensity *= Math.exp(-28 * d);
  if (me) {
    const rl = S.reload ? clamp(1 - S.reload / S.reloadLen, .001, 1) : 0;
    const shooting = input.fire || S.cool > -.6 || input.aim;
    const face = S.mode !== 'play' ? (S.mode === 'menu' ? Math.PI : me.face) : (S.run || P.slide) && opts.view !== 1 ? Math.atan2(P.v.x, P.v.z) : P.stance === 2 && !shooting && opts.view !== 1 && Math.hypot(P.v.x, P.v.z) > .2 ? Math.atan2(P.v.x, P.v.z) : P.yaw + Math.PI;
    me.update({ pos: P.p, face, vx: S.mode === 'play' ? P.v.x : 0, vz: S.mode === 'play' ? P.v.z : 0, stance: P.stance, sprint: S.run, slide: P.slide > 0, air: P.air || !!P.vault, pitch: S.mode === 'play' ? P.pitch : 0, reload: rl, knife: !!S.guns && S.cur === 2, stabK: S.stabT || 0, throwK: S.throwT || 0, dead: P.dead ? 'death_back' : null }, d);
  }
  camera(d, real);
  // the camera being inside the character looks broken, so hide him when very close or scoped
  if (me) me.root.visible = !(S.mode === 'play' && (S.ads > .6 && S.cur === 1 || opts.view !== 1 && cam.position.distanceTo(me.point('neck')) < .6)) && S.mode !== 'crane' || S.mode === 'crane';
  cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  viewModel(real);
  sky.position.copy(cam.position); skyMat.uniforms.t.value = S.t;
  rain.position.set(Math.round(cam.position.x), -(S.t * 13 % 7), Math.round(cam.position.z));
  water.offset.x = S.t * .006; water.offset.y = S.t * .011; streaks.forEach((s, i) => { s.scale.x = 1 + Math.sin(S.t * 2.1 + i) * .18; s.material.opacity = .45 + Math.sin(S.t * 3.3 + i * 2) * .1 });
  if (frame % 9 === 0 && !AREA.inside) emit(V(44 + R(-.5, .5), 31.5, 39.5), { smoke: true, color: 0x3c4352, size: 2.5, grow: 1.4, life: 7, op: .55, v: V(-.9, 1.5, -.5) });
  updateParts(d); updateTracers(d);
  const focus = S.mode === 'intro' || S.mode === 'crane' ? V(cam.position.x * .4, 0, cam.position.z - 12) : P.p;
  updateLights(focus);
  moon.target.position.copy(focus); moon.position.copy(focus).add(MOONDIR);
  if (S.mode === 'won' || S.mode === 'dead') { S.endT -= real; if (S.endT <= 0) finish(S.mode === 'won') }
  const g = grade.uniforms; g.t.value = S.t % 10; g.hurt.value = Math.max(S.hurtA * .55, S.mode === 'play' && P.hp < P.max * .3 ? .35 : 0);
  g.bars.value = damp(g.bars.value, document.body.classList.contains('cine') ? .11 : 0, 7, real);
  g.scope.value = S.mode === 'play' && S.cur === 1 && S.ads > .6 ? 1 : 0;
}
// Phone graphics, outdoors: drop the most expensive effects. Indoors and High/Cinematic are unchanged.
function lighten(fast) {
  moon.castShadow = !fast; bloom.enabled = !fast;
  for (const s of sources) if (s.parts[1]) s.parts[1].visible = !fast && !AREA.inside;   // see-through light cones
}
function loop(t) {
  requestAnimationFrame(loop);
  const ms = t - last, real = Math.min(.1, ms / 1000) || 0; last = t; frame++;
  if (!PORT.data || !SOLDIER.gltf || !me) return;
  const lite = opts.quality === 0;
  step(real); pace(ms); lighten(lite && !AREA.inside);
  rn.shadowMap.autoUpdate = !lite && !AREA.inside; if (lite && !AREA.inside && frame % 2 === 0) rn.shadowMap.needsUpdate = true;
  renderMirror(); composer.render(); if (!lite || frame % 2 === 0) drawHud();
}
ready.then(() => requestAnimationFrame(loop));
