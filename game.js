const T=THREE,V=(x,y,z)=>new T.Vector3(x,y,z),$=i=>document.getElementById(i),R=(a,b)=>a+Math.random()*(b-a),touch=matchMedia('(pointer:coarse)').matches;
if(!touch)document.querySelectorAll('button[data-k]').forEach(b=>b.style.display='none');
const rn=new T.WebGLRenderer({antialias:true});rn.setPixelRatio(Math.min(devicePixelRatio,touch?1.15:2));rn.setSize(innerWidth,innerHeight);
rn.shadowMap.enabled=true;rn.shadowMap.type=T.PCFSoftShadowMap;rn.outputEncoding=T.sRGBEncoding;rn.toneMapping=T.ACESFilmicToneMapping;document.body.prepend(rn.domElement);
const sc=new T.Scene(),cam=new T.PerspectiveCamera(75,innerWidth/innerHeight,.05,500);sc.add(cam);
const col=h=>new T.Color(h).convertSRGBToLinear();sc.background=col('#c9b99a');sc.fog=new T.Fog(col('#101b2b'),22,120);
let port=false;const fit=()=>{port=touch&&innerHeight>innerWidth;const w=port?innerHeight:innerWidth,h=port?innerWidth:innerHeight;
Object.assign(document.body.style,{width:w+'px',height:h+'px',position:'fixed',transformOrigin:'0 0',transform:port?`translateX(${innerWidth}px) rotate(90deg)`:'none'});cam.aspect=w/h;cam.updateProjectionMatrix();rn.setSize(w,h)};
const local=e=>port?[e.clientY,innerWidth-e.clientX]:[e.clientX,e.clientY];onresize=fit;fit();
sc.add(new T.HemisphereLight(col('#8fb0e0'),col('#2a2a33'),.9));
const sky=new T.Mesh(new T.SphereGeometry(380,32,20),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{day:{value:1}},vertexShader:'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
fragmentShader:'uniform float day;varying vec3 p;float h(vec2 v){return fract(sin(dot(v,vec2(12.7,31.1)))*43758.5);}float n(vec2 v){vec2 i=floor(v),f=fract(v);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}void main(){float y=max(p.y,0.);vec3 c=mix(mix(vec3(.10,.17,.27),vec3(.02,.03,.08),pow(y,.55)),mix(vec3(.74,.84,.93),vec3(.24,.49,.82),pow(y,.55)),day);vec2 u=p.xz/(y+.15)*2.;c=mix(c,mix(vec3(.16,.21,.3),vec3(1.),day),smoothstep(.5,.85,n(u)*.65+n(u*3.)*.35)*smoothstep(0.,.2,y));float s=max(dot(p,normalize(vec3(30,45,20))),0.);c+=vec3(.3,.4,.6)*(pow(s,600.)+pow(s,12.)*.25);gl_FragColor=vec4(c,1.);}'}));
sc.add(sky);
const sun=new T.DirectionalLight(col('#b9ccff'),1.3);sun.position.set(30,45,20);sun.castShadow=true;sun.shadow.mapSize.set(touch?1024:2048,touch?1024:2048);
Object.assign(sun.shadow.camera,{left:-55,right:55,top:55,bottom:-55,far:130});sun.shadow.bias=-.0004;sc.add(sun);
function tex(base,n,rep){const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d');g.fillStyle=base;g.fillRect(0,0,256,256);
for(let i=0;i<7000;i++){const k=Math.random()<.5?0:235;g.fillStyle=`rgba(${k},${k},${k},${R(0,n)})`;g.fillRect(R(0,256),R(0,256),R(1,4),R(1,4))}
const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(rep,rep);t.encoding=T.sRGBEncoding;t.anisotropy=8;return t}
const M=(h,r=.85,m=0)=>new T.MeshStandardMaterial({color:col(h),roughness:r,metalness:m});
const mesh=(g,m,p,x=0,y=0,z=0)=>{const o=new T.Mesh(g,m);o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;p.add(o);return o};
const solid=[],boxes=[];
const mats={},geos={};
function model(name,parent,paint){const g=new T.Group();parent.add(g);for(const k in MODELS[name]){const id=name+k;if(!geos[id]){geos[id]=new T.BufferGeometry();for(const[a,key]of[['position','p'],['normal','n']])geos[id].setAttribute(a,new T.Float32BufferAttribute(MODELS[name][k][key],3))}
const[c,r,m]=MAT[k];mesh(geos[id],k=='paint'&&paint?paint:mats[k]||(mats[k]=M(c,r,m)),g)}return g}
// limbs: tapered rounded solids hanging from a joint
function limb(a,b,l){const p=[V(0,-l-b*.7)];for(let i=0;i<=8;i++){const t=i/8;p.push(V(b+(a-b)*t+Math.sin(t*3.14)*a*.12,-l+l*t))}p.push(V(0,a*.7));return new T.LatheGeometry(p.map(v=>new T.Vector2(v.x,v.y)),14)}
const ball=(r,m,p,x,y,z,sx=1,sy=1,sz=1)=>{const o=mesh(new T.SphereGeometry(r,18,14),m,p,x,y,z);o.scale.set(sx,sy,sz);return o};
const joint=(p,x,y,z)=>{const g=new T.Bone();g.position.set(x,y,z);p.add(g);return g};
const gunM=M('#1c1e20',.35,.8),poly=M('#2b2a26',.6,.2),glove=M('#25231f'),boot=M('#3a2e22');
function gun(p,sniper){const g=joint(p,0,0,0);model(sniper?'sniper':'rifle',g);g.mag=model('mag',g);g.mag.position.set(0,-.11,-.05);return g}
// ---- CARGO PORT ----
let isDay=true;const hemi=sc.children.find(o=>o.isHemisphereLight);
function setTime(day){isDay=day;sky.material.uniforms.day.value=day?1:0;const f=col(day?'#bcd2e6':'#101b2b');sc.fog.color.copy(f);sc.background=f;sc.fog.near=day?45:22;sc.fog.far=day?220:120;
hemi.color.copy(col(day?'#dcebff':'#8fb0e0'));hemi.groundColor.copy(col(day?'#8a7d68':'#2a2a33'));hemi.intensity=day?.75:.9;sun.color.copy(col(day?'#fff0d6':'#b9ccff'));sun.intensity=day?2.3:1.3;rain.visible=!day}
const flat=(w,d,m,x,y,z)=>{const o=mesh(new T.PlaneGeometry(w,d),m,sc,x,y,z);o.rotation.x=-Math.PI/2;o.castShadow=false;return o};
const gr=flat(76,110,new T.MeshStandardMaterial({map:tex('#77726a',.22,30),roughness:.92,metalness:0}),0,0,-28);solid.push(gr);
flat(500,500,M('#071422',.15,.7),0,-1.2,-28);
for(let x=-30;x<=30;x+=10)flat(.15,100,M('#b9912c',.6),x,.01,-28);
const unit=(x,z,w,h,d,m,y=0)=>{const g=new T.Group();g.position.set(x,y,z);sc.add(g);const c=mesh(new T.BoxGeometry(w,h,d),m,g,0,h/2,0);solid.push(c);const b={lo:y,hi:y+h};const sync=()=>Object.assign(b,{a:g.position.x-w/2,b:g.position.x+w/2,c:g.position.z-d/2,d:g.position.z+d/2,lo:g.position.y,hi:g.position.y+h});sync();boxes.push(b);return{g,c,b,w,h,d,sync}};
const steel=M('#39424c',.4,.8),hazard=M('#e2a51d',.5,.3),glow=c=>new T.MeshBasicMaterial({color:c}),boxesC=[];
const paint=['#8c2f27','#1f5873','#c07d1f','#3d6b4a','#6a6f76'].map(c=>M(c,.45,.55));
function container(x,z,i,y=0){const u=unit(x,z,2.6,2.9,8,paint[i%5],y);u.c.visible=false;model('container',u.g,paint[i%5]);boxesC.push(u);return u}
[[-12,-8],[12,-10],[-20,-25],[-26,-30],[9,-37],[20,-22],[-22,-45],[5,-56],[18,-50],[-6,-52]].forEach(([x,z],i)=>container(x,z,i));container(-20,-25,3,2.9);container(18,-50,1,2.9);
const wall=(x,y,z,w,h,d,m)=>unit(x,z,w,h,d,m,y);
const stairs=(x,z,n,m)=>{for(let i=1;i<=n;i++)wall(x,0,z-(i-.5)*.65,1.6,i*.3,.65,m)};
// walk-in containers, open at both ends
for(const[x,z,i]of[[24,-33,2],[-2,-44,1]]){for(const k of[-1,1])wall(x+k*1.4,0,z,.16,2.9,9,paint[i]);wall(x,2.9,z,2.96,.16,9,paint[i])}
// warehouse: two doorways, crates inside, stairs to the roof
const cn=new T.MeshStandardMaterial({map:tex('#8b8f93',.14,3),roughness:.9}),wd=new T.MeshStandardMaterial({map:tex('#8a663d',.2,1),roughness:.8});
for(const z of[-3,7]){for(const k of[-1,1])wall(-15+k*3.25,0,z,3.5,4,.3,cn);wall(-15,3,z,3,1,.3,cn)}
for(const x of[-20,-10])wall(x,0,2,.3,4,10,cn);wall(-15,4,2,10.3,.3,10.3,cn);stairs(-9,7,14,cn);
for(const[x,z]of[[-18.5,-1.5],[-17,-1.5],[-11.5,5]]){const u=wall(x,0,z,1.2,1.2,1.2,wd);u.c.visible=false;model('crate',u.g)}
for(const x of[-20,-10])wall(x,4.3,2,.2,.5,10,hazard);
// watchtower you can climb
stairs(14,14.5,20,steel);wall(14,5.7,-1,5,.3,5,steel);
for(const x of[-2.3,2.3])for(const z of[-2.3,2.3]){wall(14+x,0,-1+z,.3,5.7,.3,hazard);wall(14+x,6,-1+z,.15,2.8,.15,hazard)}
wall(14,8.8,-1,5.6,.2,5.6,paint[0]);wall(14,6,-3.45,5,1,.12,hazard);for(const x of[11.55,16.45])wall(x,6,-1,.12,1,5,hazard);
// control tower, crane console and gantry
for(const x of[-2,2])for(const z of[-2,2])mesh(new T.CylinderGeometry(.18,.22,9,8),steel,sc,24+x,4.5,-40+z);unit(24,-40,6,2.6,6,steel,9);mesh(new T.BoxGeometry(6.1,.8,6.1),glow(0x8fe8ff),sc,24,10.6,-40);
const desk=unit(3,-6,1.4,1,.8,hazard);mesh(new T.BoxGeometry(1,.5,.08),glow(0x39ffb0),desk.g,0,1.3,0);
for(const x of[-32,32])for(const z of[-6,-48])unit(x,z,1.2,12,1.2,hazard);
const beam=mesh(new T.BoxGeometry(65,.9,1.4),hazard,sc,0,12.4,-27),trolley=mesh(new T.BoxGeometry(2.4,1,2.4),steel,sc,0,11.6,-27),cable=mesh(new T.CylinderGeometry(.05,.05,1,6),steel,sc);
let crane=null,falling=null;
function kill(s,why){if(s.dead)return;s.dead=.001;s.fall=-1;s.side=R(-.5,.5);kills++;note=why}
function useCrane(){if(crane){falling=crane;falling.v=0;crane=null;return}if(falling||Math.hypot(P.p.x-3,P.p.z+6)>4){note='Stand at the green crane console';return}
crane=boxesC.filter(u=>!boxesC.some(o=>o!==u&&o.g.position.y>u.g.position.y&&Math.abs(o.g.position.x-u.g.position.x)<2&&Math.abs(o.g.position.z-u.g.position.z)<4)).sort((a,b)=>a.g.position.distanceTo(P.p)-b.g.position.distanceTo(P.p))[0];note='Steer the container, press Use to drop'}
// conveyor, forklift, fuel tanks, floodlights
const belt=tex('#202226',.1,1);belt.repeat.set(14,1);flat(28,2,new T.MeshStandardMaterial({map:belt,roughness:.6}),-10,.03,-18);for(const z of[-19.1,-16.9])mesh(new T.BoxGeometry(28,.18,.18),hazard,sc,-10,.1,z);
const lift=unit(0,-32,1.6,1.3,2.6,hazard);mesh(new T.BoxGeometry(1.3,1.1,1),glow(0x14202c),lift.g,0,1.85,.3);for(const x of[-.5,.5]){mesh(new T.BoxGeometry(.12,2.6,.12),steel,lift.g,x,1.3,-1.4);mesh(new T.BoxGeometry(.18,.08,1.2),steel,lift.g,x,.2,-1.9)}lift.g.rotation.y=Math.PI/2;lift.w=1;
function boom(p){spark(p,0xff7a18,60,9,.14);spark(p,0x333333,25,4,.3);blast.position.copy(p);blast.intensity=8;bang(1);soldiers.forEach(s=>{if(s.root.position.distanceTo(p)<7)kill(s,'Explosion kill')});const q=p.distanceTo(P.p);if(q<7)P.hp-=80*(1-q/7)}
const blast=new T.PointLight(0xff7a22,0,30);sc.add(blast);
for(const[x,z]of[[-15,-24],[14,-44],[-16,-40],[8,-14]]){const u=unit(x,z,1.5,1.8,1.5,M('#b3261e',.35,.6));u.c.visible=false;const t=mesh(new T.CylinderGeometry(.75,.75,1.8,20),M('#b3261e',.35,.6),u.g,0,.9,0);t.material.visible=false;model('barrel',u.g);solid.push(t);
t.userData.hit=()=>{sc.remove(u.g);for(const o of[t,u.c])solid.splice(solid.indexOf(o),1);boxes.splice(boxes.indexOf(u.b),1);boom(V(x,1,z))}}
for(const[x,z]of[[-26,-8],[26,-14],[-26,-44],[20,-58]]){mesh(new T.CylinderGeometry(.14,.2,9,8),steel,sc,x,4.5,z);const lamp=mesh(new T.BoxGeometry(1.6,.7,.4),glow(0xfff3d0),sc,x,9,z),l=new T.PointLight(0xffe2ab,1.6,32);l.position.set(x,8.6,z+1);sc.add(l);solid.push(lamp);lamp.userData.hit=p=>{l.intensity=0;lamp.material.color.set(0x111111);spark(p,0xfff3d0,20,4)}}
for(const[n,x,z,w,h]of[['sandbags',-3,1,3,.8],['sandbags',9,-6,3,.8],['sandbags',-9,-46,3,.8],['barrier',4,-13,2.4,1],['barrier',-17,-14,2.4,1],['barrier',13,-25,2.4,1],['barrier',2,-34,2.4,1]]){const u=unit(x,z,w,h,.6,steel);u.c.visible=false;model(n,u.g)}
// ---- TWO STOREY HQ ----
{const trim=M('#3c434b',.5,.6),floorM=M('#6d675c',.9);
// run along x (ax=1) or z: openings are [start,end,sill,top]
const run=(ax,fix,from,to,y,holes)=>{const put=(a,b,lo,hi,m=cn)=>{if(b-a>.01&&hi>lo)ax?wall((a+b)/2,y+lo,fix,b-a,hi-lo,.3,m):wall(fix,y+lo,(a+b)/2,.3,hi-lo,b-a,m)};let at=from;
for(const[a,b,s,t]of holes){put(at,a,0,3.9);put(a,b,0,s);put(a,b,t,3.9);at=b}put(at,to,0,3.9);put(from,to,3.9,4.2,trim)};
const win=a=>[a,a+2.4,1.15,2.7];
for(const y of[0,4.2]){run(1,-21,-11,11,y,[win(-8),y?[-1.7,1.7,1.15,2.7]:[-1.8,1.8,0,3],win(5.6)]);run(1,-40,-11,11,y,[win(-8),y?win(-1.2):[-1.5,1.5,0,3],win(5.6)]);
run(0,11,-39.85,-21.15,y,[win(-37),y?win(-31.5):[-32,-29,0,3],win(-26)]);run(0,-11,-39.85,-21.15,y,[win(-39),win(-28)])}
wall(1.75,3.9,-30.5,18.5,.3,19,floorM);wall(-9.25,3.9,-36.55,3.5,.3,6.9,floorM);wall(-9.25,3.9,-22.5,3.5,.3,3,floorM);
for(let i=1;i<=14;i++)wall(-9.3,0,-24-(i-.5)*.65,2.8,i*.3,.65,cn);
wall(-7.45,4.2,-28.5,.15,1,9,hazard);
run(1,-31,-4,11,4.2,[[1,4,0,3]]);wall(3,0,-30,.5,3.9,.5,trim);wall(-3,0,-30,.5,3.9,.5,trim);
wall(0,8.4,-30.5,22.3,.3,19.3,trim);
for(const[x,y,z]of[[8,0,-37],[9,0,-23],[-4,4.2,-38],[8,4.2,-24],[6,4.2,-37]]){const u=wall(x,y,z,1.2,1.2,1.2,wd);u.c.visible=false;model('crate',u.g)}
for(const y of[3.3,7.5]){const l=new T.PointLight(0xffe2ab,.7,18);l.position.set(1,y,-30);sc.add(l)}}
// drones
const drones=[0,1,2].map(i=>{const g=new T.Group();sc.add(g);const body=ball(.3,steel,g,0,0,0,1,.5,1);ball(.09,glow(0xff2a1a),g,0,-.13,.2);const rot=[];for(const[x,z]of[[-1,-1],[1,-1],[-1,1],[1,1]]){mesh(new T.BoxGeometry(.5,.05,.07),steel,g,x*.3,0,z*.3).rotation.y=-x*z*.78;rot.push(mesh(new T.BoxGeometry(.5,.01,.04),M('#9aa4ad'),g,x*.48,.08,z*.48))}
const cone=mesh(new T.ConeGeometry(1.4,5,20,1,true),new T.MeshBasicMaterial({color:0xff3a2a,transparent:true,opacity:.07,depthWrite:false,side:T.DoubleSide}),g,0,-2.6,0);cone.castShadow=false;
const d={g,rot,t:i*2,hp:2,home:V((i-1)*16,5,-25-i*12),zap:0};g.position.copy(d.home);solid.push(body);body.userData.hit=p=>{spark(p,0x66ccff,15,4);if(!--d.hp){g.visible=false;solid.splice(solid.indexOf(body),1);d.dead=1;note='Drone down'}};return d});
const rn_=new Float32Array(1400*6);for(let i=0;i<1400;i++){const x=R(-20,20),y=R(0,16),z=R(-20,20);rn_.set([x,y,z,x+.04,y+.45,z],i*6)}
const rainG=new T.BufferGeometry();rainG.setAttribute('position',new T.BufferAttribute(rn_,3));const rain=new T.LineSegments(rainG,new T.LineBasicMaterial({color:0x8fb4d8,transparent:true,opacity:.35}));rain.frustumCulled=false;sc.add(rain);
let still=0,clock=0;
function world(d){clock+=d;rain.position.set(cam.position.x,-(clock*16%8),cam.position.z);belt.offset.x-=d*1.5;blast.intensity*=Math.exp(-6*d);
if(!crane&&P.p.y<.2&&Math.abs(P.p.z+18)<1&&P.p.x>-24&&P.p.x<4)P.p.x+=d*3;
const lx=-29;const nx=P.p.x>lx-1.8&&P.p.x<lx+1.8&&P.p.z>-33.3&&P.p.z<-30.7&&P.p.y<1.3;if(!nx){lift.g.position.x=lx;Object.assign(lift.b,{a:lx-1.3,b:lx+1.3,c:-32.8,d:-31.2})}
const h=crane||falling;if(crane){const p=h.g.position;p.y=damp(p.y,6,4,d);p.x=Math.max(-28,Math.min(28,p.x+in_.x*9*d+((keys.KeyD?1:0)-(keys.KeyA?1:0))*9*d));p.z=Math.max(-55,Math.min(-4,p.z+in_.y*9*d+((keys.KeyS?1:0)-(keys.KeyW?1:0))*9*d));h.sync()}
if(falling){const p=h.g.position;let floor=0;for(const b of boxes)if(b!==h.b&&Math.abs((b.a+b.b)/2-p.x)<(b.b-b.a+h.w)/2-.1&&Math.abs((b.c+b.d)/2-p.z)<(b.d-b.c+h.d)/2-.1&&b.hi<=p.y+.5)floor=Math.max(floor,b.hi);h.v+=20*d;p.y-=h.v*d;
soldiers.forEach(s=>{const r=s.root.position;if(p.y<2&&Math.abs(r.x-p.x)<1.6&&Math.abs(r.z-p.z)<3)kill(s,'Container crush')});if(p.y<=floor){p.y=floor;falling=null;shake=2;bang(1);spark(p,0x99a4ad,30,5,.08)}h.sync()}
if(h){const p=h.g.position,top=p.y+h.h;trolley.position.set(p.x,11.6,p.z);beam.position.z=p.z;cable.position.set(p.x,(11.2+top)/2,p.z);cable.scale.y=Math.max(.1,11.2-top)}cable.visible=!!h;
still=Math.hypot(P.v.x,P.v.z)<.5&&!crane?still+d:0;
for(const o of drones){if(o.dead)continue;o.t+=d;o.rot.forEach(r=>r.rotation.y+=d*40);const p=o.g.position,hid=Math.abs(P.p.x)<11.2&&P.p.z>-40.2&&P.p.z<-20.8,near=!hid&&p.distanceTo(P.p)<22,tx=near?P.p.x+Math.sin(o.t)*3:o.home.x+Math.sin(o.t*.5)*8,tz=near?P.p.z+Math.cos(o.t)*3:o.home.z+Math.cos(o.t*.4)*6;p.set(damp(p.x,tx,.8,d),10.5+Math.sin(o.t*3)*.15,damp(p.z,tz,.8,d));
if(Math.hypot(p.x-P.p.x,p.z-P.p.z)<2&&!hid&&(still>3||o.zap>0)){o.zap+=d;if(o.zap>1){o.zap=.01;P.hp-=12;soldiers.forEach(s=>s.alert=1);note='Drone spotted you. Keep moving';spark(P.p.clone().add(V(0,1.4,0)),0x66ccff,12,2)}}else o.zap=0}}
const soldiers=[];
function camo(c){const t=tex(c[0],.12,1),g=t.image.getContext('2d');for(let i=0;i<150;i++){g.fillStyle=c[1+i%3];const x=R(0,256),y=R(0,256);g.beginPath();for(let k=0;k<7;k++){const q=k*.9,r=R(5,19);g.lineTo(x+Math.cos(q)*r*1.4,y+Math.sin(q)*r)}g.fill()}return t}
const CAMO=[['#77714e','#4c5134','#8d7c55','#35321f'],['#8a7a58','#66553a','#a39270','#4a4130'],['#59604f','#363d33','#6f735c','#24291f']];
// loft: ring = [y, halfWidth, halfDepth, zOffset, boneA, boneB, blendToB]
function loft(rings,cx,m,sq=.85){const p=[],uv=[],si=[],sw=[],ix=[],N=28,sg=v=>Math.sign(v)*Math.pow(Math.abs(v),sq),all=[];
for(let i=0;i<rings.length-1;i++)for(let k=0;k<4;k++){const A=rings[i],B=rings[i+1],t=k/4;const r=[0,1,2,3].map(n=>A[n]+(B[n]-A[n])*t);const w=new Map();for(const[q,f]of[[A,1-t],[B,t]]){w.set(q[4],(w.get(q[4])||0)+f*(1-q[6]));w.set(q[5],(w.get(q[5])||0)+f*q[6])}all.push([r,[...w].sort((x,y)=>y[1]-x[1]).slice(0,4)])}
const L=rings[rings.length-1];all.push([L,[[L[4],1-L[6]],[L[5],L[6]]]]);
all.forEach(([r,w],i)=>{for(let j=0;j<=N;j++){const q=j/N*Math.PI*2,fold=1+.035*Math.sin(r[0]*75+q*3)*Math.sin(q*2+r[0]*23);p.push(cx+sg(Math.cos(q))*r[1]*fold,r[0],r[3]+sg(Math.sin(q))*r[2]*fold);uv.push(j/N*2,r[0]*2.6);
for(let n=0;n<4;n++){si.push(w[n]?w[n][0]:0);sw.push(w[n]?w[n][1]:0)}
if(i<all.length-1&&j<N){const v=i*(N+1)+j,u=v+N+1;ix.push(v,v+1,u,v+1,u+1,u)}}});
const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setAttribute('skinIndex',new T.Uint16BufferAttribute(si,4));g.setAttribute('skinWeight',new T.Float32BufferAttribute(sw,4));g.setIndex(ix);g.computeVertexNormals();const nm=g.attributes.normal;for(let i=0;i<all.length;i++){const a=i*(N+1),b=a+N,v=V(nm.getX(a)+nm.getX(b),nm.getY(a)+nm.getY(b),nm.getZ(a)+nm.getZ(b)).normalize();nm.setXYZ(a,v.x,v.y,v.z);nm.setXYZ(b,v.x,v.y,v.z)}
const o=new T.SkinnedMesh(g,m);o.castShadow=o.receiveShadow=true;o.frustumCulled=false;return o}
function rbox(w,h,d,m,p,x,y,z){const r=Math.min(w,h,d)*.3,a=w/2-r,c=h/2-r,q=new T.Shape();q.moveTo(-a,-c);q.lineTo(a,-c);q.lineTo(a,c);q.lineTo(-a,c);
const g=new T.ExtrudeGeometry(q,{depth:d-2*r,bevelThickness:r,bevelSize:r,bevelSegments:3});g.translate(0,0,-(d-2*r)/2);return mesh(g,m,p,x,y,z)}
function sculptFace(m,p){const g=new T.SphereGeometry(.105,40,32),a=g.attributes.position,v=V(0,0,0),bump=(x,y,cx,cy,rx,ry)=>Math.exp(-(((x-cx)/rx)**2+((y-cy)/ry)**2));
for(let i=0;i<a.count;i++){v.fromBufferAttribute(a,i);let{x,y,z}=v;if(y<0)x*=1+y*2.6*(z>0?1:.6);y*=1.2;
if(z>0){z+=.026*bump(x,y,0,-.012,.012,.024)+.008*bump(x,y,0,.012,.011,.03)+.009*bump(Math.abs(x),y,.034,.035,.03,.01)-.013*bump(Math.abs(x),y,.034,.015,.019,.012)+.007*bump(Math.abs(x),y,.055,-.01,.02,.018)+.007*bump(x,y,0,-.055,.03,.008)+.012*bump(x,y,0,-.105,.03,.02)}a.setXYZ(i,x,y,z)}
g.computeVertexNormals();return mesh(g,m,p,0,.12,0)}
const HIT=new T.MeshBasicMaterial({visible:false});
// two-bone IK so each hand sits exactly on the rifle
function arm(a,i,target){const S=a.sh.position,v=target.clone().sub(S),d=Math.min(.572,Math.max(.08,v.length()));v.normalize();
const pole=V(i*.85,-1,-.35);pole.addScaledVector(v,-pole.dot(v)).normalize();const c=Math.max(-1,Math.min(1,(.29*.29+d*d-.285*.285)/(.58*d)));
const u=v.clone().multiplyScalar(c).addScaledVector(pole,Math.sqrt(1-c*c));a.sh.quaternion.setFromUnitVectors(V(0,-1,0),u);
const f=S.clone().addScaledVector(v,d).sub(S.clone().addScaledVector(u,.29)).normalize().applyQuaternion(a.sh.quaternion.clone().invert());a.el.quaternion.setFromUnitVectors(V(0,-1,0),f)}
const basis=(x,y,z)=>new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(V(...x),V(...y),V(...z)));
const GRIP=basis([0,-1,0],[0,0,1],[-1,0,0]),UNDER=basis([0,0,-1],[-1,0,0],[0,1,0]);
// magazine change keyframes: progress, then left hand position on the gun
const KEYS=[[0,-.025,-.066,-.17],[.18,-.05,-.13,-.05],[.36,-.07,-.33,-.04],[.54,-.16,-.36,.14],[.7,-.05,-.27,-.04],[.8,-.05,-.12,-.05],[.9,-.055,.06,.12],[1,-.025,-.066,-.17]];
function hold(s,st,pitch,kick,d,yaw=0,p=0){const g=s.gun,[x,y,z,b,q]=[[-.05,.24,.28,.5,-.6],[-.075,.39,.28,0,pitch],[-.05,.27,.28,1,.45]][st],tilt=p?Math.min(1,Math.sin(p*Math.PI)*2):0;
g.rotation.order='YXZ';g.position.set(damp(g.position.x,x,16,d),damp(g.position.y,y-tilt*.04,16,d),damp(g.position.z,z-kick,30,d));g.rotation.set(damp(g.rotation.x,q+kick+tilt*.25,16,d),damp(g.rotation.y,Math.PI+b+yaw,16,d),damp(g.rotation.z,tilt*.5,16,d));
g.scale.x=g.scale.y=.92;s.arms[1].sh.position.z=.07;const at=v=>v.multiply(g.scale).applyQuaternion(g.quaternion).add(g.position);
let n=1;while(n<KEYS.length-1&&KEYS[n][0]<p)n++;const A=KEYS[n-1],B=KEYS[n],t=Math.max(0,Math.min(1,(p-A[0])/(B[0]-A[0]))),e=t*t*(3-2*t),L=V(A[1],A[2],A[3]).lerp(V(B[1],B[2],B[3]),e);
if(g.mag){const held=p>.18&&p<.8;g.mag.position.set(held?L.x+.05:0,held?L.y+.02:-.11,held?L.z:-.05)}
[[V(.035,-.095,.105),GRIP],[L,UNDER]].forEach(([v,o],i)=>{const a=s.arms[i];arm(a,i?1:-1,at(v));a.hand.quaternion.copy(a.sh.quaternion).multiply(a.el.quaternion).invert().multiply(g.quaternion).multiply(o)})}
function hair(head,color){const m=M(color,.55),line=(y,z)=>y>(z>.03?.066:z>-.03?.035:-.045);
const g=new T.SphereGeometry(.109,32,24),a=g.attributes.position;for(let i=0;i<a.count;i++){const v=V(0,0,0).fromBufferAttribute(a,i);if(!line(v.y,v.z))v.multiplyScalar(.82);a.setXYZ(i,v.x,v.y*1.2,v.z)}g.computeVertexNormals();mesh(g,m,head,0,.121,-.003);
const st=new T.ConeGeometry(.0017,.055,3);st.translate(0,.0275,0);const n=touch?1800:4200,inst=new T.InstancedMesh(st,m,n),o=new T.Object3D();inst.castShadow=true;
for(let i=0;i<n;){const v=V(R(-1,1),R(-.5,1),R(-1,1));if(v.length()>1)continue;v.normalize().multiplyScalar(.108);if(!line(v.y,v.z))continue;
const nrm=v.clone().normalize(),top=Math.max(0,nrm.y),flow=V(R(-.2,.2)+.25,-.35,-1);flow.addScaledVector(nrm,-flow.dot(nrm)).normalize().addScaledVector(nrm,.18+(v.z>.02?.5*top:0)).normalize();
o.position.set(v.x,v.y*1.2+.121,v.z-.003);o.quaternion.setFromUnitVectors(V(0,1,0),flow);o.scale.set(1,.45+top*top*R(.6,1.1),1);o.updateMatrix();inst.setMatrixAt(i++,o.matrix)}head.add(inst)}
function strand(p,m,r,pts){return mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(q=>V(...q))),12,r,8),m,p)}
function side(pts,w,m,p,bev=.014){const q=new T.Shape();q.moveTo(...pts[0]);for(let i=1;i<pts.length;i++)q.quadraticCurveTo(...pts[i]);
const g=new T.ExtrudeGeometry(q,{depth:w-2*bev,bevelThickness:bev,bevelSize:bev*.7,bevelSegments:4,curveSegments:10});g.translate(0,0,-(w-2*bev)/2);g.rotateY(-Math.PI/2);return mesh(g,m,p)}
function bootFor(o){const k=new T.Group();k.scale.set(.86,1,.88);o.add(k);const leather=M('#2b2621',.55),sole=M('#171512',.95),lace=M('#2a2118',.8);
side([[-.07,-.475],[-.085,-.43,-.066,-.39],[-.062,-.34,-.058,-.315],[0,-.3,.055,-.318],[.052,-.37,.075,-.405],[.11,-.425,.165,-.44],[.21,-.455,.2,-.478],[.06,-.48,-.07,-.475]],.118,leather,k);
side([[-.082,-.474],[.06,-.47,.205,-.474],[.222,-.488,.19,-.501],[.11,-.502,.08,-.49],[.04,-.49,.015,-.501],[-.08,-.503,-.082,-.474]],.134,sole,k,.008);
for(let i=0;i<5;i++){const y=-.335-i*.022,z=.062+i*.017;rbox(.066,.007,.012,lace,k,0,y,z).rotation.x=.65;for(const x of[-.036,.036])ball(.0045,gunM,k,x,y,z)}
mesh(new T.TorusGeometry(.058,.011,8,24),sole,k,0,-.315,-.002).rotation.x=1.5708}
function soldier(x,z,bare){const i0=soldiers.length%3,cloth=new T.MeshStandardMaterial({map:camo(CAMO[i0]),roughness:.95,skinning:true}),skin=M(['#b98262','#8a5a3c','#d6a583'][i0],.6),vest=M(['#4a4632','#6b5a3e','#2f342c'][i0],.9),dark=M('#1d1d1b',.6);
const root=joint(sc,x,0,z),hips=joint(root,0,.98,0),spine=joint(hips,0,.05,0),head=joint(spine,0,.56,0);head.scale.setScalar(1.06);
const s={cloth,root,hips,spine,head,hp:100,flinch:{},dead:0,t:R(0,9),shot:R(1,3),home:V(x,0,z),legs:[],arms:[]};
for(const i of[-1,1]){const hip=joint(hips,i*.1,-.04,0),knee=joint(hip,0,-.44,0),sh=joint(spine,i*.215,.45,0),el=joint(sh,0,-.29,0);s.legs.push({hip,knee});s.arms.push({sh,el})}
const bones=[hips,spine,head,...s.legs.flatMap(l=>[l.hip,l.knee]),...s.arms.flatMap(a=>[a.sh,a.el])];root.updateMatrixWorld(true);const skel=new T.Skeleton(bones),B=o=>bones.indexOf(o),H=B(hips),S=B(spine);
const skinned=o=>{root.add(o);o.updateMatrixWorld(true);o.bind(skel)};
const BI=bones.map(o=>o.getWorldPosition(V(0,0,0)).sub(root.position));
const SEG=[[0,.9,0,0,1.05,0],[1,1.1,0,0,1.45,0],[2,1.6,0,0,1.75,0],...[-1,1].flatMap((i,n)=>[[3+n*2,.9,i*.1,i*.1,.54,0],[4+n*2,.46,i*.1,i*.1,.05,0],[7+n*2,1.44,i*.215,i*.215,1.23,0],[8+n*2,1.15,i*.215,i*.215,.82,0]])].map(a=>a[0]<3?[a[0],V(0,a[1],0),V(0,a[4],0)]:[a[0],V(a[2],a[1],0),V(a[3],a[4],0)]);
for(const part of['body','arms'])for(const k in MODELS[part]){const src=MODELS[part][k],P0=src.p,g=new T.BufferGeometry(),uv=[],si=[],sw=[],q=V(0,0,0),line=new T.Line3(),c=V(0,0,0);
for(let v=0;v<P0.length;v+=3){q.set(P0[v],P0[v+1],P0[v+2]);uv.push((q.x+q.z)*2.5,q.y*2.6);const arm=part=='arms';
const near=SEG.filter(([b])=>arm?b>6&&(q.x<0)==(b<9):b<3||(b<7&&(q.x<0)==(b<5))).map(([b,a,z])=>{line.set(a,z).closestPointToPoint(q,true,c);return[b,1/Math.pow(c.distanceTo(q)+.01,6)]}).sort((x,y)=>y[1]-x[1]).slice(0,2),t=near[0][1]+near[1][1];
si.push(near[0][0],near[1][0],0,0);sw.push(near[0][1]/t,near[1][1]/t,0,0)}
g.setAttribute('position',new T.Float32BufferAttribute(P0,3));g.setAttribute('normal',new T.Float32BufferAttribute(src.n,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setAttribute('skinIndex',new T.Uint16BufferAttribute(si,4));g.setAttribute('skinWeight',new T.Float32BufferAttribute(sw,4));
let m=cloth;if(k!='cloth'){const[h,r,mt]=MAT[k];m=M(h,r,mt);m.skinning=true}const o=new T.SkinnedMesh(g,m);o.castShadow=o.receiveShadow=true;o.frustumCulled=false;skinned(o)}
s.arms.forEach(a=>{a.hand=joint(a.el,0,-.285,0)});
if(bare){const sk=M('#b98262',.55);sculptFace(sk,head);mesh(new T.CylinderGeometry(.052,.06,.13,16),sk,spine,0,.55,-.005);
for(const i of[-1,1]){ball(.0105,M('#e9e2d6',.3),head,i*.033,.136,.086,1.2,.7,.6);ball(.0056,M('#35210f',.15),head,i*.033,.136,.093);
strand(head,M('#1c120b',.8),.0042,[[i*.013,.154,.101],[i*.034,.163,.103],[i*.057,.155,.09]]);ball(.022,sk,head,i*.1,.115,-.005,.45,1.2,.8)}
strand(head,M('#8c4f46',.45),.0046,[[-.023,.062,.092],[0,.061,.104],[.023,.062,.092]]);hair(head,'#2a1a10')}else{model('head',head);model('helmet',head)}model('vest',spine);
for(const i of[-1,1]){rbox(.065,.05,.27,vest,spine,i*.11,.5,0);rbox(.07,.11,.13,vest,spine,i*.165,.16,0)}
mesh(new T.TorusGeometry(.155,.025,10,32),dark,hips,0,.06,0).rotation.x=1.5708;hips.children[hips.children.length-1].scale.y=.72;
const hb=(p,r,h,y,n)=>{const o=new T.Mesh(new T.CylinderGeometry(r,r,h,8),HIT);o.position.y=y;p.add(o);o.userData={part:n,s};solid.push(o)};
hb(spine,.2,.44,.3,'chest');hb(hips,.17,.26,0,'abdomen');hb(head,.14,.3,.14,'head');s.legs.forEach(l=>{hb(l.hip,.095,.44,-.22,'leg');hb(l.knee,.075,.46,-.23,'leg')});s.arms.forEach(a=>{hb(a.sh,.07,.29,-.145,'arm');hb(a.el,.055,.32,-.16,'arm')});
const g=gun(spine);s.gun=g;g.position.set(-.05,.28,.34);g.rotation.y=Math.PI;
s.arms[0].sh.rotation.set(-.55,0,.3);s.arms[0].el.rotation.set(-1.25,.3,0);s.arms[1].sh.rotation.set(-1,0,-.55);s.arms[1].el.rotation.set(-.75,-.4,0);s.base=s.arms.map(a=>a.sh.rotation.clone());soldiers.push(s)}
[[-5,-16],[6,-22],[-14,-20],[14,-30],[0,-42],[-10,-35],[9,-50]].forEach(p=>soldier(...p));
const SUIT=[['#6b6a4c','#3f4230','#8a7f5c','#2c2e22'],['#4a1620','#2e0d14','#641f2b','#1c080c'],['#9aa3ad','#7d8792','#b6bec6','#5d6670']];
const n0=solid.length;soldier(0,8,true);const me=soldiers.pop();solid.length=n0;me.cloth.map=camo(SUIT[0]);me.root.rotation.order='YXZ';
let face=Math.PI,step=0;
function pose(d,w,rl){const v=Math.hypot(P.v.x,P.v.z),r=me.root,L=me.legs,A=me.arms,sprint=run&&v>6,k=Math.min(v/6,1);
step+=d*(sprint?11.5:v>.5?9:0);
const want=sprint||P.slide?Math.atan2(P.v.x,P.v.z):P.yaw+Math.PI;face+=Math.atan2(Math.sin(want-face),Math.cos(want-face))*Math.min(1,d*16);
const prone=P.stance==2,crouch=P.stance==1&&!P.slide;
r.position.set(P.p.x,P.p.y+(prone?.2:0),P.p.z);r.rotation.set(prone?1.5:0,face,0);
L.forEach((l,i)=>{const q=step+i*Math.PI;let h=(Math.sin(q)*(sprint?.95:.62)-(sprint?.15:0))*k,n=(Math.max(0,-Math.cos(q))*(sprint?1.7:1)+.2)*k;
if(crouch){h=h*.5-1.1;n=n*.4+1.9}if(P.slide){h=i?-.5:-1.45;n=i?1.7:.15}if(P.air){h=i?.15:-.9;n=i?1.2:1.4}if(prone){h*=.25;n*=.25}
if(k<.1&&!crouch&&!P.slide&&!P.air&&!prone){h=i?-.24:.13;n=i?.24:.16}l.hip.rotation.z=prone?0:(i?.055:-.055);l.hip.rotation.x=damp(l.hip.rotation.x,h,30,d);l.knee.rotation.x=damp(l.knee.rotation.x,n,30,d)});
me.hips.position.y=damp(me.hips.position.y,P.slide?.4:crouch?.63:.955+Math.abs(Math.cos(step))*.055*k-P.dip,18,d);
me.spine.rotation.set(P.slide?-.55:sprint?.42:crouch?.3:prone?-.25:.09-P.pitch*.7,sprint?Math.sin(step)*.07:prone?0:-.28,0);
me.head.rotation.y=sprint||prone?0:.25;me.head.rotation.x=prone?-1.1:sprint?-.3:0;
me.gun.scale.z=cur?1.15:.92;hold(me,sprint?2:played&&(in_.aim||in_.fire||(cool>-.7&&cool!=0))?1:0,P.pitch*(prone?1:.3),recoil*.4,d,sprint||prone?0:.28,rl);
if(!sprint&&(in_.aim||in_.fire))me.head.rotation.z=.1;else me.head.rotation.z=0}
// first-person rig, used only for the sniper scope
const vm=new T.Scene(),vc=new T.PerspectiveCamera(60,1,.02,10);vm.add(new T.HemisphereLight(0xdde6ff,0x665544,.9));{const l=new T.DirectionalLight(0xffdcae,1.6);l.position.set(1,2,1);vm.add(l)}
const rig=joint(vm,0,0,0),W=[{n:'Carbine',mag:30,ammo:30,rate:.085,dmg:28,kick:.014,fov:52,rl:1.8,auto:1,ads:-.1},{n:'Longshot',mag:5,ammo:5,rate:1.1,dmg:105,kick:.07,fov:18,rl:2.7,ads:-.09}];
const sleeve=M('#6b6a48');
W.forEach((w,i)=>{w.g=gun(rig,i);for(const [x,y,z,ex,ey,ez] of[[.02,-.1,.11,.2,-.35,.5],[-.04,-.05,-.3,-.34,-.3,.12]]){const h=V(x,y,z),e=V(ex,ey,ez),d=h.clone().sub(e),a=mesh(limb(.055,.032,d.length()),sleeve,w.g,e.x,e.y,e.z);a.quaternion.setFromUnitVectors(V(0,-1,0),d.normalize());ball(.04,glove,w.g,x,y,z,1,.9,1.3);for(let f=0;f<4;f++)ball(.012,glove,w.g,x-.035,y+.015,z-.035+f*.024,2.2,1,1)}w.g.visible=!i});
W.forEach((w,i)=>{[...w.g.children].forEach(c=>{const p=c.geometry&&c.geometry.parameters;if(p&&(p.radiusTop==.034||p.radiusTop==.046))w.g.remove(c)});
const o=joint(w.g,0,.11,.02),r=i?.078:.066,body=new T.MeshStandardMaterial({color:col('#232527'),roughness:.35,metalness:.8,side:T.DoubleSide});
mesh(new T.TorusGeometry(r,.011,12,48),body,o,0,0,.035);mesh(new T.TorusGeometry(r,.008,12,48),body,o,0,0,-.035);mesh(new T.CylinderGeometry(r,r,.07,48,1,true),body,o).rotation.x=Math.PI/2;
mesh(new T.CylinderGeometry(.02,.02,.04,16),body,o,r+.022,0,0).rotation.z=Math.PI/2;mesh(new T.BoxGeometry(.035,.06,.08),body,o,0,-r-.028,0);
const red=new T.MeshBasicMaterial({color:0xff2a1a,depthTest:false});
if(i){mesh(new T.PlaneGeometry(r*2,.0012),red,o);mesh(new T.PlaneGeometry(.0012,r*2),red,o)}else{mesh(new T.CircleGeometry(.0028,16),red,o);mesh(new T.RingGeometry(.016,.0176,32),red,o)}});
const vflash=ball(.035,new T.MeshBasicMaterial({color:0xffc060}),vm,0,0,0);vflash.visible=false;
const flash=ball(.05,new T.MeshBasicMaterial({color:0xffd27a}),sc,0,0,0);flash.visible=false;const fl=new T.PointLight(0xffaa55,0,9);sc.add(fl);
let AC;function snd(f,d,v){if(!AC)return;const n=AC.sampleRate*d|0,b=AC.createBuffer(1,n,AC.sampleRate),a=b.getChannelData(0);for(let i=0;i<n;i++)a[i]=(Math.random()*2-1)*Math.pow(1-i/n,3);const s=AC.createBufferSource(),q=AC.createBiquadFilter(),g=AC.createGain();s.buffer=b;q.frequency.value=f;g.gain.value=v;s.connect(q).connect(g).connect(AC.destination);s.start()}
let comp,shake=0;
function bang(type){if(!AC)return;AC.resume();if(!comp){comp=AC.createDynamicsCompressor();comp.connect(AC.destination)}
const t=AC.currentTime,[hz,len,low,vol]=[[3800,.22,150,.9],[2200,.8,90,1.2],[5200,.14,190,.7]][type];
const noise=(f0,f1,d,v,delay=0)=>{const n=AC.sampleRate*d|0,b=AC.createBuffer(1,n,AC.sampleRate),a=b.getChannelData(0);for(let i=0;i<n;i++)a[i]=(Math.random()*2-1)*Math.pow(1-i/n,2.5);
const src=AC.createBufferSource(),q=AC.createBiquadFilter(),g=AC.createGain();src.buffer=b;q.frequency.setValueAtTime(f0,t+delay);q.frequency.exponentialRampToValueAtTime(f1,t+delay+d);g.gain.value=v;src.connect(q).connect(g).connect(comp);src.start(t+delay)};
noise(12000,3000,.035,vol*1.3);noise(hz,300,len,vol);noise(900,150,len*2,vol*.3,.09);
const o=AC.createOscillator(),g=AC.createGain();o.frequency.setValueAtTime(low,t);o.frequency.exponentialRampToValueAtTime(40,t+.12);g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.001,t+.14);o.connect(g).connect(comp);o.start(t);o.stop(t+.15)}
const fx=[];function spark(p,c,n,sp,sz=.025){for(let i=0;i<n;i++){const o=mesh(new T.BoxGeometry(sz,sz,sz),new T.MeshBasicMaterial({color:c}),sc);o.position.copy(p);o.castShadow=false;fx.push({o,v:V(R(-sp,sp),R(0,sp),R(-sp,sp)),t:.6})}}
const P={p:V(0,0,8),v:V(0,0,0),yaw:0,pitch:0,h:1.65,hp:100,max:100,spd:1,rlm:1,stance:0,slide:0,air:false,vault:null,dip:0,bob:0},keys={},in_={x:0,y:0,fire:false,aim:false};
let cur=0,cool=0,reload=0,recoil=0,ads=0,run=false,kills=0,note='',played=false;
function act(k){const w=W[cur];if(k=='use'){useCrane();return}if(k=='time'){setTime(!isDay);return}if(crane)return;
if(k=='reload'&&!reload&&w.ammo<w.mag){reload=w.rl*P.rlm;snd(1800,.08,.3)}
if(k=='swap'){w.g.visible=false;cur^=1;W[cur].g.visible=true;reload=0;cool=.4;recoil=.12}
if(k=='crouch'){if(run&&!P.air){P.slide=.8;P.stance=1;P.v.multiplyScalar(1.3);snd(500,.6,.25)}else P.stance=P.stance==1?0:1}
if(k=='prone')P.stance=P.stance==2?0:2;
if(k=='jump'){const f=V(-Math.sin(P.yaw),0,-Math.cos(P.yaw)),q=P.p.clone().addScaledVector(f,.9),o=boxes.find(b=>q.x>b.a&&q.x<b.b&&q.z>b.c&&q.z<b.d&&b.hi-P.p.y>.4&&b.hi-P.p.y<1.4&&b.lo<=P.p.y+.1);
if(P.stance){P.stance=0;return}if(o&&!P.vault){P.vault={a:P.p.clone(),b:P.p.clone().addScaledVector(f,2.1),h:o.hi+.15,t:0}}else if(!P.air){P.v.y=5.6;P.air=true;P.slide=0}}}
addEventListener('keydown',e=>{if(e.repeat)return;keys[e.code]=true;const k={KeyR:'reload',KeyC:'crouch',KeyZ:'prone',Space:'jump',KeyE:'use',KeyN:'time'}[e.code];if(k)act(k);if(e.code=='Digit1'&&cur||e.code=='Digit2'&&!cur)act('swap')});
addEventListener('keyup',e=>keys[e.code]=false);
const look=(dx,dy)=>{const s=(touch?.0055:.0023)*cam.fov/75;P.yaw-=dx*s;P.pitch=Math.max(-1.4,Math.min(1.4,P.pitch-dy*s))};
let mv,lk;const cv=rn.domElement;
cv.addEventListener('pointerdown',e=>{const[px,py]=local(e);if(e.pointerType=='touch'){if(px<(port?innerHeight:innerWidth)/2&&!mv)mv={id:e.pointerId,x:px,y:py};else lk={id:e.pointerId,x:px,y:py}}else{if(e.button==2)in_.aim=true;else in_.fire=true;lk={id:e.pointerId,x:px,y:py};try{cv.requestPointerLock()}catch(_){}}});
addEventListener('pointermove',e=>{const[px,py]=local(e);if(mv&&e.pointerId==mv.id){in_.x=(px-mv.x)/55;in_.y=(py-mv.y)/55}else if(document.pointerLockElement)look(e.movementX,e.movementY);else if(lk&&e.pointerId==lk.id){look(px-lk.x,py-lk.y);lk.x=px;lk.y=py}});
const up=e=>{if(mv&&e.pointerId==mv.id){mv=null;in_.x=in_.y=0}if(e.pointerType=='mouse'){if(e.button==2)in_.aim=false;else in_.fire=false}if(lk&&e.pointerId==lk.id)lk=null};addEventListener('pointerup',up);addEventListener('pointercancel',up);
addEventListener('pointermove',e=>{if(e.pointerType=='mouse'&&e.button>-1&&played){in_.fire=!!(e.buttons&1);in_.aim=!!(e.buttons&2)}});
oncontextmenu=e=>e.preventDefault();
document.querySelectorAll('button[data-k]').forEach(b=>{const k=b.dataset.k;b.onpointerdown=e=>{e.preventDefault();if(k=='fire')in_.fire=true;else if(k=='aim')in_.aim=!in_.aim;else act(k)};if(k=='fire')b.onpointerup=b.onpointercancel=b.onlostpointercapture=()=>in_.fire=false});
const PRIM=[{n:'Carbine',mag:30,rate:.085,dmg:28,kick:.014,fov:52,rl:1.8},{n:'Viper SMG',mag:36,rate:.058,dmg:19,kick:.01,fov:58,rl:1.4}];
const pick={gun:0,start:0,perk:0,camo:0};
function bars(){const w=pick.start?W[1]:PRIM[pick.gun];$('stats').innerHTML=[['Damage',w.dmg/105],['Fire rate',.058/w.rate],['Control',1-w.kick/.08],['Handling',1.4/w.rl]].map(([n,v])=>`<p>${n}<i><b style="width:${Math.min(100,v*100)|0}%"></b></i></p>`).join('')}
try{Object.assign(pick,JSON.parse(localStorage.dustPick))}catch(_){}
me.cloth.map=camo(SUIT[pick.camo]);
function choose(){try{localStorage.dustPick=JSON.stringify(pick)}catch(_){}document.querySelectorAll('[data-o]').forEach(e=>e.classList.toggle('on',pick[e.dataset.o]==e.dataset.v));bars()}
document.querySelectorAll('[data-o]').forEach(e=>e.onclick=()=>{pick[e.dataset.o]=+e.dataset.v;if(e.dataset.o=='camo'){me.cloth.map=camo(SUIT[pick.camo]);me.cloth.needsUpdate=true}if(e.dataset.o=='gun')pick.start=0;choose()});
setTime(true);
$('deploy').onclick=()=>{Object.assign(W[0],PRIM[pick.gun]);W[0].ammo=W[0].mag;W[1].ammo=W[1].mag;W[cur].g.visible=false;cur=pick.start;W[cur].g.visible=true;reload=0;
P.max=pick.perk==0?140:100;P.spd=pick.perk==1?1.15:1;P.rlm=pick.perk==2?.65:1;P.hp=P.max;
$('start').style.display='none';document.body.classList.remove('menu');played=true;try{AC=AC||new AudioContext()}catch(_){}
if(touch)try{document.documentElement.requestFullscreen().then(()=>screen.orientation.lock('landscape')).catch(()=>{})}catch(_){}};
$('menu').onclick=()=>location.reload();
addEventListener('keydown',e=>{if(e.code=='KeyM'&&played)$('menu').onclick()});
document.body.classList.add('menu');choose();
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
const ray=new T.Raycaster();
function shoot(){const w=W[cur];if(!w.ammo){act('reload');return}w.ammo--;cool=w.rate;recoil+=w.kick*4;P.pitch+=w.kick;P.yaw+=R(-w.kick,w.kick)*.4;bang(cur?1:pick.gun?2:0);shake=1;if(navigator.vibrate)navigator.vibrate(cur?70:25);fl.intensity=3;flash.visible=true;
const sp=(1-ads)*(.02+P.v.length()*.004)*(P.stance?.5:1);cam.updateMatrixWorld();ray.setFromCamera({x:R(-sp,sp),y:R(-sp,sp)},cam);
ray.near=cam.position.distanceTo(me.head.getWorldPosition(V(0,0,0)));const h=ray.intersectObjects(solid)[0];ray.near=0;spark(me.gun.localToWorld(V(0,.05,0)),0xc9a24a,1,1.5);
tracer(h?h.point:ray.ray.at(70,V(0,0,0)));if(h&&h.object.userData.hit)h.object.userData.hit(h.point);else if(h){const s=h.object.userData.s;if(s){spark(h.point,0x8a1c14,7,2);if(!s.dead){const n=h.object.userData.part;s.hp-=w.dmg*({head:4,chest:1,abdomen:.9,arm:.6,leg:.6}[n])*Math.max(.6,1-h.distance/200);s.flinch[n]=1;mark(n,s.hp<=0);s.alert=1;note=n+' hit';if(s.hp<=0){s.dead=.001;s.fall=n=='head'?-1:n=='leg'?1:Math.random()<.5?-1:1;s.side=R(-.5,.5);kills++;note=n=='head'?'Headshot kill':'Kill'}}}else spark(h.point,0xd8cbb0,8,2.5)}}
const damp=(a,b,k,d)=>a+(b-a)*(1-Math.exp(-k*d));
function move(d){if(crane){P.v.set(0,0,0);return}let x=in_.x+(keys.KeyD?1:0)-(keys.KeyA?1:0),y=in_.y+(keys.KeyS?1:0)-(keys.KeyW?1:0);const l=Math.hypot(x,y);if(l>1){x/=l;y/=l}
run=(keys.ShiftLeft||l>.92)&&y<-.5&&!in_.aim;if(run&&P.stance&&!P.slide)P.stance=0;
const sp=P.stance==2?1:P.stance==1?2.2:(run?11.5:in_.aim?4:8.5)*P.spd,c=Math.cos(P.yaw),s=Math.sin(P.yaw);
if(P.vault){const q=P.vault;q.t+=d/.38;P.p.lerpVectors(q.a,q.b,Math.min(q.t,1));P.p.y=q.a.y+Math.sin(Math.min(q.t,1)*3.14)*(q.h-q.a.y);if(q.t>=1){P.vault=null;P.air=true;P.v.y=0}return}
const k=P.slide?0:P.air?4:24;P.slide=Math.max(0,P.slide-d);if(P.slide)P.v.multiplyScalar(Math.exp(-1.1*d));
P.v.x=damp(P.v.x,(x*c+y*s)*sp,k,d);P.v.z=damp(P.v.z,(y*c-x*s)*sp,k,d);P.v.y-=14*d;
for(const a of['x','z']){P.p[a]+=P.v[a]*d;for(const b of boxes)if(P.p.x>b.a-.35&&P.p.x<b.b+.35&&P.p.z>b.c-.35&&P.p.z<b.d+.35&&b.hi>P.p.y+.35&&b.lo<P.p.y+1.5){P.p[a]-=P.v[a]*d;P.v[a]=0;break}}
let floor=0;for(const b of boxes)if(P.p.x>b.a&&P.p.x<b.b&&P.p.z>b.c&&P.p.z<b.d&&b.hi<=P.p.y+.4)floor=Math.max(floor,b.hi);
P.p.y+=P.v.y*d;if(P.p.y<=floor){if(P.air&&P.v.y<-3){P.dip=-P.v.y*.035;snd(300,.2,.5)}P.p.y=floor;P.v.y=0;P.air=false}else if(P.p.y>floor+.1)P.air=true}
function ai(s,d){s.t+=d;for(const n in s.flinch)s.flinch[n]*=Math.exp(-6*d);const f=s.flinch;
if(s.dead){s.dead=Math.min(1,s.dead+d*(.6+s.dead*4));const e=s.dead*s.dead;s.root.rotation.x=s.fall*1.5*e;s.root.rotation.z=s.side*e;s.root.position.y=.13*e;s.legs.forEach((l,i)=>l.knee.rotation.x=Math.sin(e*3.14)*1.2+i*.3*e);s.arms.forEach((a,i)=>a.sh.rotation.z=(i?1:-1)*1.1*e);s.head.rotation.x=s.fall*.4*e;return}
const r=s.root.position,dx=P.p.x-r.x,dz=P.p.z-r.z,dist=Math.hypot(dx,dz);let see=false;
if(dist<45&&(s.look=(s.look||0)-d)<0){s.look=R(.2,.35);const o=V(r.x,1.5,r.z),to=V(P.p.x,P.p.y+P.h,P.p.z).sub(o),L=to.length();ray.set(o,to.normalize());see=!ray.intersectObjects(solid).some(h=>!h.object.userData.s&&h.distance<L);s.see=see}see=s.see&&dist<45;
if(see&&played)s.alert=1;const tx=s.alert?P.p.x:s.home.x+Math.sin(s.t*.3)*3,tz=s.alert?P.p.z:s.home.z+Math.cos(s.t*.3)*3,a=Math.atan2(tx-r.x,tz-r.z);
let turn=a-s.root.rotation.y;turn=Math.atan2(Math.sin(turn),Math.cos(turn));s.root.rotation.y+=turn*Math.min(1,d*5);
const speed=see&&dist<14?0:(s.alert?2.4:1)*(f.leg>.1?.3:1);
if(speed&&played){const nx=r.x+Math.sin(a)*speed*d,nz=r.z+Math.cos(a)*speed*d;if(!boxes.some(b=>b.lo<1&&nx>b.a-.3&&nx<b.b+.3&&nz>b.c-.3&&nz<b.d+.3)){r.x=nx;r.z=nz}s.step=(s.step||0)+speed*d*3.6}
const w=speed?Math.min(1,speed/1.5):0,ph=s.step||0;
s.legs.forEach((l,i)=>{const q=ph+i*3.14;l.hip.rotation.x=Math.sin(q)*.6*w;l.knee.rotation.x=Math.max(0,Math.cos(q+3.14))*1.1*w});
s.hips.position.y=.98+Math.abs(Math.cos(ph))*.035*w-(f.leg||0)*.15;s.spine.rotation.set(.08*w-(f.chest||0)*.4+(f.abdomen||0)*.5,(f.arm||0)*.5,0);s.head.rotation.x=-(f.head||0)*.8;
hold(s,s.alert?1:0,0,(f.arm||0)*.25,d);
if(see&&played&&(s.shot-=d)<0){s.shot=R(.5,1.6);snd(1200,.15,Math.min(.4,5/dist));spark(V(r.x+Math.sin(a)*.6,1.3,r.z+Math.cos(a)*.6),0xffc060,3,.5,.05);if(Math.random()<.45-dist*.007-(P.stance*.1)){P.hp-=8;$('hurt').style.opacity=1}}}
let last=0;function sparks(d){for(let i=fx.length-1;i>=0;i--){const f=fx[i];f.v.y-=9.8*d;f.o.position.addScaledVector(f.v,d);if((f.t-=d)<=0){sc.remove(f.o);f.o.geometry.dispose();f.o.material.dispose();fx.splice(i,1)}}}
function loop(t){requestAnimationFrame(loop);const d=Math.min(.1,(t-last)/1000)||0;last=t;const w=W[cur];sparks(d);
if(played){for(let n=Math.ceil(d/.025),i=0;i<n;i++)move(d/n);soldiers.forEach(s=>ai(s,d));world(d);cool-=d;if(reload&&(reload-=d)<=0){reload=0;w.ammo=w.mag;snd(2500,.06,.4)}
if((in_.fire||touch&&onTarget())&&!crane&&cool<=0&&!reload&&!run&&!P.vault){shoot();if(!w.auto)in_.fire=false}
if(P.hp<=0){P.hp=P.max;P.p.set(0,0,8);P.v.set(0,0,0);P.stance=0;note='You went down';soldiers.forEach(s=>{if(!s.dead){s.alert=0;s.root.position.copy(s.home)}})}P.hp=Math.min(P.max,P.hp+d*3)}
ads=damp(ads,in_.aim&&!reload&&!run?1:0,14,d);recoil=damp(recoil,0,12,d);P.dip=damp(P.dip,0,9,d);fl.intensity*=Math.exp(-30*d);flash.visible=fl.intensity>.6;
const speed=Math.hypot(P.v.x,P.v.z),old=P.bob;if(!P.air&&!P.slide)P.bob+=speed*d*1.8;if(Math.floor(old/3.14)!=Math.floor(P.bob/3.14))snd(run?700:450,.07,run?.3:.15);
P.h=damp(P.h,[1.65,1.05,.4][P.stance],10,d);const amp=Math.min(speed/5,1.4)*(1-ads*.85),by=Math.abs(Math.sin(P.bob))*.05*amp,bx=Math.cos(P.bob)*.03*amp;
const rl=reload?Math.sin((1-reload/(w.rl*P.rlm))*3.14):0,scoped=ads>.5,prone=P.stance==2;
pose(d,w,reload?1-reload/(w.rl*P.rlm):0);me.root.visible=!scoped;
cam.rotation.set(P.pitch,P.yaw,P.slide?.06:0,'YXZ');
const eye=V(P.p.x,P.p.y+(prone?.7:P.h),P.p.z);
if(scoped)cam.position.copy(eye);else{const off=V(.75-.15*ads,.25+(run?by*.5:0),run?3.1:2.5-1.2*ads).applyQuaternion(cam.quaternion),len=off.length();off.normalize();
ray.set(eye,off);const h=ray.intersectObjects(solid).find(h=>!h.object.userData.s&&h.distance<len);cam.position.copy(eye).addScaledVector(off,h?Math.max(.3,h.distance-.25):len)}
cam.fov=damp(cam.fov,ads>.5?(cur?18:w.fov-10):run?80:64,14,d);cam.updateProjectionMatrix();
me.root.updateMatrixWorld(true);flash.position.copy(me.gun.localToWorld(V(0,.01,cur?-.95:-.68)));fl.position.copy(flash.position);
shake*=Math.exp(-14*d);const j=()=>R(-1,1)*shake;
w.g.position.set(j()*.004+bx*.3*(1-ads),-.11+j()*.004-rl*.2,-.36+recoil*.35);w.g.rotation.set(recoil*.55+rl*.5,j()*.012,j()*.025);
me.gun.position.x+=j()*.012;me.gun.position.y+=j()*.012;cam.rotation.z+=j()*.012;cam.rotation.x+=j()*.006;
vflash.position.set(0,-.1,cur?-1.05:-.85);vflash.visible=flash.visible&&scoped;vflash.scale.setScalar(R(.6,1.3));if(scoped)flash.visible=false;

$('scope').style.display='none';rig.visible=scoped;$('x').style.display=ads>.5?'none':'block';
$('hurt').style.opacity*=.93;$('hud').textContent=`${w.n} ${reload?'reloading':w.ammo+'/'+w.mag}, health ${Math.ceil(P.hp)}, kills ${kills}/${soldiers.length}. ${kills==soldiers.length?'Area clear.':note}`;
if(played&&crane){const p=crane.g.position;rig.visible=false;me.root.visible=true;cam.position.set(p.x,22,p.z+13);cam.lookAt(p.x,0,p.z)}
if(!played){const q=Math.sin(t*.0004)*.8;me.root.visible=true;rig.visible=false;$('scope').style.display='none';cam.position.set(P.p.x+Math.sin(q)*2.5,P.p.y+1.35,P.p.z-Math.cos(q)*2.5);cam.lookAt(P.p.x,P.p.y+1,P.p.z);cam.fov=46;cam.updateProjectionMatrix()}
hud(d);rn.autoClear=true;rn.render(sc,cam);if(played&&rig.visible){vc.aspect=cam.aspect;vc.updateProjectionMatrix();rn.autoClear=false;rn.clearDepth();rn.render(vm,vc)}}
requestAnimationFrame(loop);

// ---- building detail ----
{const paintTex=(draw)=>{const c=document.createElement('canvas');c.width=c.height=256;const q=c.getContext('2d');draw(q);const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.encoding=T.sRGBEncoding;t.anisotropy=8;return t};
const brickT=paintTex(q=>{q.fillStyle='#b7ab98';q.fillRect(0,0,256,256);for(let r=0;r<16;r++)for(let c=-1;c<8;c++){q.fillStyle=`hsl(${R(12,22)},${R(35,50)}%,${R(30,43)}%)`;q.fillRect(c*32+(r%2)*16+1,r*16+1,30,14)}for(let i=0;i<2500;i++){q.fillStyle=`rgba(20,12,8,${R(0,.25)})`;q.fillRect(R(0,256),R(0,256),2,2)}});
const tileT=paintTex(q=>{q.fillStyle='#77736a';q.fillRect(0,0,256,256);q.strokeStyle='#4d4a44';q.lineWidth=3;for(let i=0;i<=256;i+=64){q.strokeRect(i,0,0,256);q.strokeRect(0,i,256,0)}for(let i=0;i<3000;i++){q.fillStyle=`rgba(0,0,0,${R(0,.15)})`;q.fillRect(R(0,256),R(0,256),3,3)}});
const brick=new T.MeshStandardMaterial({map:brickT,bumpMap:brickT,bumpScale:.03,roughness:.9}),tile=new T.MeshStandardMaterial({map:tileT,roughness:.7});
for(const o of solid){const q=o.geometry.parameters,p=o.parent&&o.parent.position;if(!q||!q.depth||!p||Math.abs(p.x)>11.2||p.z<-40.2||p.z>-20.8)continue;
const wallM=o.material===cn&&q.width!=2.8,floor=q.height==.3&&q.width>3;if(!wallM&&!floor)continue;const u=o.geometry.attributes.uv,dim=[[q.depth,q.height],[q.depth,q.height],[q.width,q.depth],[q.width,q.depth],[q.width,q.height],[q.width,q.height]];
for(let i=0;i<24;i++){const[a,b]=dim[i/4|0];u.setXY(i,u.getX(i)*a/2,u.getY(i)*b/2)}o.material=wallM?brick:tile}
const frame=M('#23272b',.4,.7),stone=M('#c9c2b2',.8),deco=(w,h,d,m,x,y,z)=>mesh(new T.BoxGeometry(w,h,d),m,sc,x,y,z);
for(const[z,out]of[[-21,1],[-40,-1]])for(const x of[-6.8,0,6.8])for(const y of[0,4.2]){if(y==0&&x==0){deco(4.2,.18,1.3,frame,0,3.15,z+out*.7);for(const i of[-1.9,1.9])deco(.16,3,.4,frame,i,1.5,z);continue}
const w=2.4,cy=y+1.92;for(const i of[-w/2,0,w/2])deco(.09,1.55,.38,frame,x+i,cy,z);deco(w+.1,.09,.38,frame,x,y+2.7,z);deco(w+.4,.13,.55,stone,x,y+1.12,z+out*.06);deco(w+.5,.22,.4,stone,x,y+2.85,z+out*.02)}
for(const x of[-11.1,11.1])for(const z of[-20.85,-40.15]){deco(.5,8.6,.5,stone,x,4.3,z);mesh(new T.CylinderGeometry(.07,.07,8.4,8),frame,sc,x*.95,4.2,z+(z>-30?.12:-.12))}
for(const z of[-20.95,-40.05])deco(22.4,.7,.3,stone,0,8.75,z);for(const x of[-11.05,11.05])deco(.3,.7,19.2,stone,x,8.75,-30.5);
for(const[x,z]of[[-6,-27],[5,-34],[7,-25]]){deco(1.8,.9,1.4,M('#8d949a',.45,.7),x,9,z);mesh(new T.CylinderGeometry(.5,.5,.08,16),frame,sc,x,9.5,z)}
const sign=new T.Mesh(new T.PlaneGeometry(4,.8),new T.MeshStandardMaterial({map:paintTex(q=>{q.fillStyle='#1d2a33';q.fillRect(0,0,256,256);q.fillStyle='#f2d9a0';q.font='bold 40px sans-serif';q.textAlign='center';q.save();q.translate(128,128);q.scale(1,5);q.fillText('SECTOR HQ',0,14);q.restore()})}));sign.position.set(0,3.75,-20.8);sc.add(sign)}
// ---- lighting ----
rn.toneMappingExposure=1.05;sun.shadow.mapSize.set(touch?2048:4096,touch?2048:4096);Object.assign(sun.shadow.camera,{left:-32,right:32,top:32,bottom:-32,far:160});sun.shadow.camera.updateProjectionMatrix();sun.shadow.normalBias=.03;sc.add(sun.target);
const sunDir=V(38,34,30);
// ---- HUD ----
const layer=document.createElement('canvas');layer.style.cssText='position:fixed;left:0;top:0;width:100%;height:100%;pointer-events:none';$('ui').prepend(layer);$('x').style.opacity=0;$('hud').style.display='none';
let hitT=0,hitHead=false,banner=0,aimT=0,aimed=false;
function mark(n,dead){hitT=.18;hitHead=n=='head';if(dead){banner=1.6;snd(3200,.12,.5)}else snd(4200,.03,.35)}
function tracer(to){const a=me.gun.localToWorld(V(0,.01,cur?-.95:-.66)),o=mesh(new T.BoxGeometry(.012,.012,a.distanceTo(to)),new T.MeshBasicMaterial({color:0xffdf9a}),sc);o.position.copy(a).lerp(to,.5);o.lookAt(to);o.castShadow=false;fx.push({o,v:V(0,0,0),t:.05})}
function onTarget(){if((aimT+=1)%4)return aimed;cam.updateMatrixWorld();ray.setFromCamera({x:0,y:0},cam);ray.near=cam.position.distanceTo(me.head.getWorldPosition(V(0,0,0)));const h=ray.intersectObjects(solid)[0];ray.near=0;return aimed=!!(h&&h.object.userData.s&&!h.object.userData.s.dead&&h.distance<45)}
function hud(d){if(isDay){sun.color.copy(col('#ffdcae'));sun.intensity=2.6;hemi.intensity=.45}sun.position.copy(P.p).add(sunDir);sun.target.position.copy(P.p);
const W2=parseInt(document.body.style.width)||innerWidth,H=parseInt(document.body.style.height)||innerHeight;if(layer.width!=W2||layer.height!=H){layer.width=W2;layer.height=H}const q=layer.getContext('2d');q.clearRect(0,0,W2,H);if(!played)return;
const cx=W2/2,cy=H/2,w=W[cur],line=(a,b,c,e,col_,lw=2)=>{q.strokeStyle=col_;q.lineWidth=lw;q.beginPath();q.moveTo(a,b);q.lineTo(c,e);q.stroke()},text=(t,x,y,size,c='#fff',al='left')=>{q.font=`700 ${size}px system-ui`;q.textAlign=al;q.fillStyle='#000a';q.fillText(t,x+1,y+1);q.fillStyle=c;q.fillText(t,x,y)};
const gap=(5+Math.hypot(P.v.x,P.v.z)*1.5+recoil*80)*(1-ads)+3,cc=aimed?'#ff4a3a':'#fff';for(const[i,j]of[[1,0],[-1,0],[0,1],[0,-1]])line(cx+i*gap,cy+j*gap,cx+i*(gap+7),cy+j*(gap+7),cc);
if((hitT-=d)>0)for(const i of[-1,1])for(const j of[-1,1])line(cx+i*5,cy+j*5,cx+i*13,cy+j*13,hitHead?'#ffb43a':'#fff',3);
if((banner-=d)>0)text(hitHead?'HEADSHOT  +150':'ELIMINATED  +100',cx,cy-60,20,'#ffc94a','center');
q.fillStyle='#0008';q.fillRect(12,12,110,110);const dot=(x,z,c,r)=>{const mx=67+(x-P.p.x)*1.8,my=67+(z-P.p.z)*1.8;if(mx<14||mx>120||my<14||my>120)return;q.fillStyle=c;q.beginPath();q.arc(mx,my,r,0,7);q.fill()};
q.strokeStyle='#fff6';q.lineWidth=1;const hx=67+(-11-P.p.x)*1.8,hz=67+(-40-P.p.z)*1.8;q.save();q.beginPath();q.rect(12,12,110,110);q.clip();q.strokeRect(hx,hz,39.6,34.2);q.restore();soldiers.forEach(e=>{if(!e.dead&&e.alert)dot(e.root.position.x,e.root.position.z,'#ff4a3a',3)});dot(P.p.x,P.p.z,'#4ad2ff',4);
text(`${kills} / ${soldiers.length} ELIMINATED`,cx,24,14,'#fff','center');q.fillStyle='#0008';q.fillRect(cx-100,H-26,200,8);q.fillStyle=P.hp>P.max*.35?'#e8e8e8':'#ff4a3a';q.fillRect(cx-100,H-26,200*Math.max(0,P.hp)/P.max,8);
const ax=touch?cx+115:W2-24;text(reload?'RELOADING':`${w.ammo} / ${w.mag}`,ax,H-30,24,'#fff',touch?'left':'right');text(w.n.toUpperCase(),ax,H-14,11,'#ffc94a',touch?'left':'right')}
