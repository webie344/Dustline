// Renderer, Blender-built port, lights, sky, water, weather, particles, sound.
const T = THREE, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), $ = s => document.querySelector(s);
const R = (a, b) => a + Math.random() * (b - a), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const damp = (a, b, k, d) => a + (b - a) * (1 - Math.exp(-k * d));
const TOUCH = matchMedia('(pointer:coarse)').matches;
const opts = { gun: 0, perk: 0, camo: 0, quality: TOUCH ? 0 : 1, auto: 1, fps: 0, view: 0, lock: TOUCH ? 1 : 0 };
try { Object.assign(opts, JSON.parse(localStorage.dustV6)) } catch (_) {}
opts.view = opts.view ? 1 : 0;

{ const s = T.ShaderChunk.lights_fragment_begin, a = s.indexOf('getPointDirectLightIrradiance'), b = s.indexOf('RE_Direct(', a);
  if (a > 0 && b > 0) T.ShaderChunk.lights_fragment_begin = s.slice(0, b) + 'if ( directLight.visible ) ' + s.slice(b) }
const rn = new T.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
rn.domElement.id = 'gl'; document.body.prepend(rn.domElement);
rn.shadowMap.enabled = true; rn.shadowMap.type = T.PCFSoftShadowMap;
rn.outputEncoding = T.LinearEncoding;          // the grade pass converts to sRGB
rn.toneMapping = T.ACESFilmicToneMapping; rn.toneMappingExposure = 1.25;
const scene = new T.Scene(), cam = new T.PerspectiveCamera(68, 1, .08, 900);
const lin = h => new T.Color(h).convertSRGBToLinear();
scene.fog = new T.FogExp2(lin('#1b2436'), .0085);

// ---------- sky and reflections ----------
const skyMat = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: { t: { value: 0 } },
  vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `uniform float t;varying vec3 p;
  float h(vec2 v){return fract(sin(dot(v,vec2(12.7,31.1)))*43758.5);}
  float n(vec2 v){vec2 i=floor(v),f=fract(v);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
  void main(){float y=max(p.y,0.);
  vec3 c=mix(vec3(.055,.085,.15),vec3(.006,.010,.026),pow(y,.45));
  c+=vec3(.20,.085,.022)*pow(1.-y,9.)*(.55+.45*n(p.xz*3.));          // sodium glow over the city
  vec2 u=p.xz/(y+.18)*1.6+t*.004;float cl=n(u)*.55+n(u*2.7)*.3+n(u*7.)*.15;
  c=mix(c,vec3(.07,.075,.10)+vec3(.10,.05,.02)*pow(1.-y,4.),smoothstep(.45,.8,cl)*smoothstep(0.,.15,y));
  vec3 m=normalize(vec3(-.45,.5,-.35));float d=max(dot(p,m),0.);
  c+=vec3(.5,.62,.85)*(pow(d,1800.)*2.+pow(d,60.)*.08)*(1.-smoothstep(.5,.8,cl)*.7);
  gl_FragColor=vec4(c,1.);}` });
const sky = new T.Mesh(new T.SphereGeometry(450, 32, 18), skyMat); sky.frustumCulled = false; scene.add(sky);
const depthKey = o => o === sky ? 1e6 : o.userData.ctr ? Math.max(0, cam.position.distanceTo(o.userData.ctr) - o.userData.r) / 12 | 0 : 0;
rn.setOpaqueSort((a, b) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || depthKey(a.object) - depthKey(b.object) ||
  (a.program && b.program ? a.program.id - b.program.id : 0) || a.material.id - b.material.id || a.id - b.id);
const envMap = (() => {                // a painted night panorama, prefiltered for reflections
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d');
  const sk = g.createLinearGradient(0, 0, 0, 256);
  [[0, '#0b1224'], [.38, '#27354f'], [.49, '#6b4a33'], [.52, '#1c1a18'], [1, '#0d0e11']].forEach(([o, h]) => sk.addColorStop(o, h));
  g.fillStyle = sk; g.fillRect(0, 0, 512, 256);
  const glow = (x, y, r, col) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, col); q.addColorStop(1, col.slice(0, 7) + '00'); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2) };
  for (const x of [30, 110, 175, 260, 330, 420, 470]) glow(x, 88 + (x % 37), 15, '#ffd9a0ff');
  glow(210, 40, 60, '#9db8ea88'); glow(380, 70, 22, '#d8ecffff');
  const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.mapping = T.EquirectangularReflectionMapping;
  const pm = new T.PMREMGenerator(rn); const tex = pm.fromEquirectangular(t).texture; pm.dispose(); t.dispose(); return tex;
})();
scene.environment = envMap;

const hemi = new T.HemisphereLight(lin('#6f8fc4'), lin('#2a2019'), .75); scene.add(hemi);
const moon = new T.DirectionalLight(lin('#9db8ea'), 1.15); moon.castShadow = true;
Object.assign(moon.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 140 });
moon.shadow.bias = -.0005; moon.shadow.normalBias = .04; scene.add(moon, moon.target);
const MOONDIR = V(-26, 34, -18);

// ---------- planar reflection for the wet ground ----------
const mirror = { on: false, rt: new T.WebGLRenderTarget(512, 256), cam: new T.PerspectiveCamera(), matrix: new T.Matrix4(), uni: { tMirror: { value: null }, mirrorMatrix: { value: null }, mirrorOn: { value: 0 } } };
mirror.uni.tMirror.value = mirror.rt.texture; mirror.uni.mirrorMatrix.value = mirror.matrix;
function renderMirror() {
  if (!mirror.on) return;
  const c = mirror.cam, dir = V(0, 0, -1).applyQuaternion(cam.quaternion), up = V(0, 1, 0).applyQuaternion(cam.quaternion);
  c.position.set(cam.position.x, -cam.position.y, cam.position.z);
  c.up.set(up.x, -up.y, up.z); c.lookAt(c.position.x + dir.x, c.position.y - dir.y, c.position.z + dir.z);
  c.projectionMatrix.copy(cam.projectionMatrix); c.updateMatrixWorld();
  mirror.matrix.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
  PORT.grounds.forEach(g => g.visible = false); mirror.uni.mirrorOn.value = 0;
  const auto = rn.shadowMap.autoUpdate; rn.shadowMap.autoUpdate = false;
  rn.clippingPlanes = [new T.Plane(V(0, 1, 0), 0)];
  rn.setRenderTarget(mirror.rt); rn.clear(); rn.render(scene, c); rn.setRenderTarget(null);
  rn.clippingPlanes = []; rn.shadowMap.autoUpdate = auto; PORT.grounds.forEach(g => g.visible = true); mirror.uni.mirrorOn.value = 1;
}
function wet(m) {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, mirror.uni);
    s.vertexShader = 'uniform mat4 mirrorMatrix;varying vec4 vMirror;\n' + s.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\nvMirror=mirrorMatrix*modelMatrix*vec4(transformed,1.);');
    s.fragmentShader = 'uniform sampler2D tMirror;uniform float mirrorOn;varying vec4 vMirror;\n' + s.fragmentShader.replace('#include <tonemapping_fragment>',
      `if(mirrorOn>0.5){float w=1.-smoothstep(.06,.55,roughnessFactor);
       vec4 q=vMirror; q.xy+=(normal.xz)*.02*q.w;
       vec3 r=texture2DProj(tMirror,q).rgb*.5+texture2DProj(tMirror,q+vec4(.006*q.w,0,0,0)).rgb*.25+texture2DProj(tMirror,q-vec4(.006*q.w,0,0,0)).rgb*.25;
       float f=.22+.78*pow(1.-abs(dot(normalize(vViewPosition),normal)),3.);
       gl_FragColor.rgb+=r*w*f*.9;}\n#include <tonemapping_fragment>`);
  };
}

// ---------- port geometry from Blender ----------
const PORT = { groups: {}, data: null, grounds: [], boxes: [], mats: {} };
const texLoader = new T.TextureLoader();
async function loadPort(progress) {
  const meta = await (await fetch('assets/port.json')).json();
  const buf = await (await fetch('assets/port.bin')).arrayBuffer(); progress('Building the port…');
  const cache = {}, waits = [];
  const tex = (f, srgb) => {
    if (!f) return null; const k = f + srgb;
    if (!cache[k]) { let done; waits.push(new Promise(r => done = r)); const t = texLoader.load('assets/' + f, done, undefined, done);
      t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; if (srgb) t.encoding = T.sRGBEncoding; cache[k] = t }
    return cache[k];
  };
  for (const [name, d] of Object.entries(meta.materials)) {
    let m;
    if (name.startsWith('glow')) m = new T.MeshBasicMaterial({ color: lin(d.emit).multiplyScalar(d.ei * .75), vertexColors: true, fog: true });
    else {
      m = new T.MeshStandardMaterial({ color: lin(d.color), roughness: d.orm ? 1 : d.rough, metalness: d.orm ? 1 : d.metal, vertexColors: true, envMapIntensity: .8 });
      m.map = tex(d.map, true);
      if (d.normalMap) { m.normalMap = tex(d.normalMap); m.normalScale.set(d.ns, d.ns) }
      if (d.orm) m.roughnessMap = m.metalnessMap = tex(d.orm);
      if (d.emap) { m.emissiveMap = tex(d.emap, true); m.emissive = new T.Color(1, 1, 1); m.emissiveIntensity = .8 }
    }
    if (name === 'ground') { wet(m); m.envMapIntensity = .75 }
    PORT.mats[name] = m;
  }
  for (const [gname, list] of Object.entries(meta.groups)) {
    const g = new T.Group(); PORT.groups[gname] = g;
    for (const e of list) {
      const geo = new T.BufferGeometry(), n = e.count;
      const qp = new Int16Array(buf, e.pos, n * 3), p = new Float32Array(n * 3);
      for (let i = 0; i < n * 3; i++) p[i] = e.c[i % 3] + qp[i] / 32767 * e.s;
      const qc = new Uint8Array(buf, e.col, n * 3), col = new Uint16Array(n * 3);
      for (let i = 0; i < n * 3; i++) col[i] = (qc[i] / 255) ** 2 * 65535;
      geo.setAttribute('position', new T.BufferAttribute(p, 3));
      geo.setAttribute('normal', new T.BufferAttribute(new Int8Array(buf, e.nrm, n * 3), 3, true));
      geo.setAttribute('color', new T.BufferAttribute(col, 3, true));
      geo.setAttribute('uv', new T.BufferAttribute(new Float32Array(buf, e.uv, n * 2), 2));
      geo.setIndex(new T.BufferAttribute(new Uint32Array(buf, e.idx, e.icount), 1));
      const mesh = new T.Mesh(geo, PORT.mats[e.m]);
      mesh.castShadow = meta.materials[e.m].cast && !e.m.startsWith('glow'); mesh.receiveShadow = !e.m.startsWith('glow');
      if (gname !== 'static') { g.add(mesh); continue }
      // split the big static meshes into 48 m tiles so off-screen parts are skipped
      const tiles = {}, idx = geo.index.array;
      for (let i = 0; i < idx.length; i += 3) { const k = Math.floor(p[idx[i] * 3] / 48) + ',' + Math.floor(p[idx[i] * 3 + 2] / 48); (tiles[k] = tiles[k] || []).push(idx[i], idx[i + 1], idx[i + 2]) }
      for (const list of Object.values(tiles)) {
        const tg = new T.BufferGeometry(); for (const a in geo.attributes) tg.setAttribute(a, geo.attributes[a]); tg.setIndex(new T.BufferAttribute(new Uint32Array(list), 1));
        const bb = new T.Box3(), v = V(); for (const i of list) bb.expandByPoint(v.fromArray(p, i * 3));
        tg.boundingBox = bb; tg.boundingSphere = bb.getBoundingSphere(new T.Sphere());
        const m = new T.Mesh(tg, mesh.material); m.matrixAutoUpdate = false; m.userData.ctr = tg.boundingSphere.center; m.userData.r = tg.boundingSphere.radius;
        m.castShadow = mesh.castShadow; m.receiveShadow = mesh.receiveShadow; g.add(m);
        if (e.m === 'ground') PORT.grounds.push(m);
      }
    }
    if (!/^(barrel|lift)/.test(gname)) scene.add(g);
    if (gname === 'inside') g.visible = false;
  }
  PORT.data = meta; PORT.boxes = meta.boxes.map(([a, b, c, d, lo, hi]) => ({ a, b, c, d, lo, hi }));
  await Promise.all(waits);
}

// ---------- ray against collision boxes ----------
function rayBoxes(o, d, max, skip) {
  let best = max, hit = null, axis = 0;
  const ix = 1 / (d.x || 1e-9), iy = 1 / (d.y || 1e-9), iz = 1 / (d.z || 1e-9);
  for (const b of PORT.boxes) {
    if (b === skip || b.off) continue;
    let x0 = (b.a - o.x) * ix, x1 = (b.b - o.x) * ix, y0 = (b.lo - o.y) * iy, y1 = (b.hi - o.y) * iy, z0 = (b.c - o.z) * iz, z1 = (b.d - o.z) * iz, t;
    if (x0 > x1) { t = x0; x0 = x1; x1 = t } if (y0 > y1) { t = y0; y0 = y1; y1 = t } if (z0 > z1) { t = z0; z0 = z1; z1 = t }
    const near = Math.max(x0, y0, z0), far = Math.min(x1, y1, z1);
    if (near <= far && far > 0 && near < best && near > 0) { best = near; hit = b; axis = near === x0 ? 0 : near === y0 ? 1 : 2 }
  }
  if (d.y < 0) { const t = -o.y / d.y; if (t < best) { best = t; hit = 'ground'; axis = 1 } }
  if (!hit) return null;
  const n = V(); n.setComponent(axis, -Math.sign(d.getComponent(axis)));
  return { t: best, box: hit, n, p: o.clone().addScaledVector(d, best) };
}
const clear = (a, b) => { const d = b.clone().sub(a), L = d.length(); return !rayBoxes(a, d.divideScalar(L), L - .1) };

// ---------- lamps: sources, light pool, cones, halos ----------
const sources = [];
function radial(stops) { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  stops.forEach(([o, col]) => r.addColorStop(o, col)); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new T.CanvasTexture(c) }
const DOT = radial([[0, '#fff'], [.25, '#ffffff99'], [1, '#fff0']]);
function smokeTex() { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  for (let i = 0; i < 60; i++) { const a = R(0, 6.3), r = R(0, 34), x = 64 + Math.cos(a) * r, y = 64 + Math.sin(a) * r, s = R(12, 30);
    const q = g.createRadialGradient(x, y, 0, x, y, s); q.addColorStop(0, '#ffffff22'); q.addColorStop(1, '#fff0'); g.fillStyle = q; g.fillRect(0, 0, 128, 128) } return new T.CanvasTexture(c) }
const SMOKE = smokeTex();
const coneMat = (hex, a) => new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, fog: false,
  uniforms: { c: { value: lin(hex) }, a: { value: a } },
  vertexShader: 'varying float h;varying vec3 n,v;void main(){h=uv.y;vec4 m=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);v=-m.xyz;gl_Position=projectionMatrix*m;}',
  fragmentShader: 'uniform vec3 c;uniform float a;varying float h;varying vec3 n,v;void main(){float f=pow(abs(dot(normalize(n),normalize(v))),2.2);float near=smoothstep(1.,7.,length(v));gl_FragColor=vec4(c,a*f*h*h*near);}' });
function addSource(pos, hex, intensity, dist, cone, coneR, alive = true) {
  const s = { pos, color: lin(hex), intensity, dist, on: alive, parts: [] };
  const halo = new T.Sprite(new T.SpriteMaterial({ map: DOT, color: lin(hex), transparent: true, opacity: .7, blending: T.AdditiveBlending, depthWrite: false }));
  halo.position.copy(pos); halo.scale.setScalar(cone ? 2.6 : 5); scene.add(halo); s.parts.push(halo);
  if (cone) { const h = pos.y; const m = new T.Mesh(new T.ConeGeometry(coneR, h, 28, 1, true), coneMat(hex, cone)); m.position.set(pos.x, h / 2, pos.z); scene.add(m); s.parts.push(m) }
  sources.push(s); return s;
}
let pool = [];
function setPool(n) { pool.forEach(l => scene.remove(l)); pool = []; for (let i = 0; i < n; i++) { const l = new T.PointLight(0xffffff, 0, 20, 1.4); scene.add(l); pool.push(l) } }
function updateLights(focus) {
  const live = sources.filter(s => s.on).sort((a, b) => a.pos.distanceToSquared(focus) - b.pos.distanceToSquared(focus));
  pool.forEach((l, i) => { const s = live[i]; if (!s) { l.intensity = 0; return } l.position.copy(s.pos); l.color.copy(s.color); l.intensity = s.intensity; l.distance = s.dist });
}
// how brightly a point on the ground is lit: drives how far guards can see you
function litAt(p) { let v = 0; for (const s of sources) if (s.on) { const d = Math.hypot(p.x - s.pos.x, p.z - s.pos.z); v = Math.max(v, clamp(1.35 - d / (s.dist * .45), 0, 1)) } return v }

// ---------- water, rain ----------
const water = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), img = g.createImageData(256, 256);
  const H = (x, y) => Math.sin((x * 3 + y) * Math.PI / 64) * .5 + Math.sin((x - y * 4) * Math.PI / 64) * .35 + Math.sin((x * 7 + y * 5) * Math.PI / 128) * .4;
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) { const dx = H(x + 1, y) - H(x - 1, y), dy = H(x, y + 1) - H(x, y - 1), i = (y * 256 + x) * 4, n = V(-dx * 2.4, dy * 2.4, 1).normalize();
    img.data.set([(n.x * .5 + .5) * 255, (n.y * .5 + .5) * 255, (n.z * .5 + .5) * 255, 255], i) }
  g.putImageData(img, 0, 0); const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(70, 90);
  const m = new T.Mesh(new T.PlaneGeometry(500, 700), new T.MeshStandardMaterial({ color: lin('#06121c'), roughness: .16, metalness: .85, normalMap: t, normalScale: new T.Vector2(.5, .5), envMapIntensity: 1.6 }));
  m.rotation.x = -Math.PI / 2; m.position.set(280, -2.4, -20); scene.add(m); return t;
})();
const streaks = [];
[[-52, '#ffb45e'], [-34, '#ffb45e'], [-16, '#cfe0ff'], [-6, '#ffb45e'], [10, '#ff8a4a'], [26, '#ffb45e']].forEach(([z, hex]) => {
  const m = new T.Mesh(new T.PlaneGeometry(9, .7), new T.MeshBasicMaterial({ map: DOT, color: lin(hex), transparent: true, opacity: .55, blending: T.AdditiveBlending, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.set(34, -2.35, z); scene.add(m); streaks.push(m) });
const rain = (() => {
  const N = TOUCH ? 900 : 2200, a = new Float32Array(N * 6);
  for (let i = 0; i < N; i++) { const x = R(-18, 18), y = R(0, 14), z = R(-18, 18); a.set([x, y, z, x + .02, y + .38, z + .01], i * 6); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(a, 3));
  const m = new T.LineSegments(g, new T.LineBasicMaterial({ color: 0x8ea9c8, transparent: true, opacity: .16, depthWrite: false })); m.frustumCulled = false; scene.add(m); return m;
})();

// ---------- pooled particles ----------
const parts = [], free = [];
function emit(pos, o) {
  let s = free.pop();
  if (!s) { if (parts.length > 260) return; s = new T.Sprite(new T.SpriteMaterial({ transparent: true, depthWrite: false })); }
  const m = s.material; m.map = o.smoke ? SMOKE : DOT; m.color.set(o.color); m.blending = o.add ? T.AdditiveBlending : T.NormalBlending; m.rotation = R(0, 6.3);
  s.position.copy(pos); s.scale.setScalar(o.size); scene.add(s);
  parts.push({ s, v: o.v ? o.v.clone() : V(), t: 0, life: o.life, size: o.size, grow: o.grow || 0, g: o.g || 0, op: o.op === undefined ? 1 : o.op });
}
function burst(pos, n, sp, o) { for (let i = 0; i < n; i++) emit(pos, { ...o, v: V(R(-sp, sp), R(-sp * .2, sp), R(-sp, sp)) }) }
function updateParts(d) {
  for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.t += d;
    if (p.t >= p.life) { scene.remove(p.s); free.push(p.s); parts.splice(i, 1); continue }
    p.v.y -= p.g * d; p.s.position.addScaledVector(p.v, d); if (p.s.position.y < .02) { p.s.position.y = .02; p.v.multiplyScalar(.4) }
    const k = p.t / p.life; p.s.scale.setScalar(p.size + p.grow * p.t); p.s.material.opacity = p.op * (1 - k * k) }
}
const tracers = [], decals = [];
const tracerGeo = new T.BoxGeometry(.012, .012, 1), tracerMat = new T.MeshBasicMaterial({ color: new T.Color(4, 2.6, 1.1), transparent: true, opacity: .85, blending: T.AdditiveBlending, depthWrite: false });
function tracer(a, b) {
  const L = a.distanceTo(b); if (L < 1) return; const m = new T.Mesh(tracerGeo, tracerMat);
  const len = Math.min(L, 7); m.scale.z = len; m.position.copy(a).lerp(b, len / 2 / L); m.lookAt(b); scene.add(m);
  tracers.push({ m, dir: b.clone().sub(a).normalize(), left: L - len });
}
function updateTracers(d) { for (let i = tracers.length - 1; i >= 0; i--) { const t = tracers[i], s = Math.min(t.left, 260 * d); t.m.position.addScaledVector(t.dir, s); t.left -= s; if (t.left <= .01) { scene.remove(t.m); tracers.splice(i, 1) } } }
const holeGeo = new T.PlaneGeometry(.09, .09), holeMat = new T.MeshBasicMaterial({ map: radial([[0, '#000'], [.35, '#000c'], [.6, '#3338'], [1, '#0000']]), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
function hole(p, n) { const m = decals.length >= 60 ? decals.shift() : new T.Mesh(holeGeo, holeMat); m.position.copy(p).addScaledVector(n, .05); m.lookAt(p.clone().add(n)); scene.add(m); decals.push(m) }
function impact(p, n) { hole(p, n); burst(p, 6, 3, { color: 0xffc070, size: .06, life: .25, add: true, g: 9 }); emit(p.clone().addScaledVector(n, .1), { smoke: true, color: 0x8a8f99, size: .25, grow: 1.4, life: .7, op: .5, v: n.clone().multiplyScalar(.7) }) }

// ---------- sound (synthesised) ----------
let AC, master, noiseBuf;
function audio() {
  if (AC) { AC.resume(); return }
  try { AC = new (window.AudioContext || window.webkitAudioContext)() } catch (_) { return }
  master = AC.createDynamicsCompressor(); master.connect(AC.destination);
  noiseBuf = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate); const a = noiseBuf.getChannelData(0); for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1;
  const s = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain();      // rain bed
  s.buffer = noiseBuf; s.loop = true; f.type = 'bandpass'; f.frequency.value = 3200; f.Q.value = .4; g.gain.value = .035; s.connect(f).connect(g).connect(master); s.start();
}
function noise(f0, f1, dur, vol, delay = 0, type = 'lowpass') {
  if (!AC) return; const t = AC.currentTime + delay, s = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain();
  s.buffer = noiseBuf; f.type = type; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); s.connect(f).connect(g).connect(master); s.start(t, Math.random()); s.stop(t + dur + .02);
}
function tone(f0, f1, dur, vol, type = 'sine', delay = 0) {
  if (!AC) return; const t = AC.currentTime + delay, o = AC.createOscillator(), g = AC.createGain(); o.type = type;
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
  o.connect(g).connect(master); o.start(t); o.stop(t + dur);
}
const sfx = {
  shot(kind, vol = 1) { const [hz, len, low] = [[3600, .24, 140], [2000, .75, 80], [5000, .15, 180]][kind]; noise(11000, 2500, .03, vol); noise(hz, 300, len, vol * .8); noise(800, 120, len * 2.4, vol * .25, .09); tone(low, 38, .14, vol * .8) },
  far(dist) { const v = clamp(1 - dist / 70, .08, .6); noise(1800, 200, .25, v, dist / 340) },
  step(run) { noise(run ? 1400 : 800, 200, .08, run ? .16 : .07); noise(5000, 2500, .05, run ? .05 : .02, .01, 'highpass') },
  boom() { noise(2200, 60, 1.4, 1.4); tone(90, 28, .7, 1.2); noise(6000, 1000, .25, .7) },
  thud() { tone(70, 30, .5, 1); noise(900, 80, .5, .9); tone(420, 380, .6, .12, 'triangle') },
  click(hz = 1800) { noise(hz * 2, hz, .05, .25, 0, 'bandpass') }, hit() { tone(1500, 1100, .05, .16, 'square') }, kill() { tone(900, 900, .09, .2, 'triangle'); tone(1350, 1350, .12, .18, 'triangle', .07) },
  horn() { tone(92, 88, 2.4, .35, 'sawtooth'); tone(138, 133, 2.4, .2, 'sawtooth') }, motor() { tone(62, 58, .25, .08, 'sawtooth') }
};
