import * as THREE from 'https://unpkg.com/three@0.160.0/build/three.module.js';
import { VRButton } from 'https://unpkg.com/three@0.160.0/examples/jsm/webxr/VRButton.js';
import { RoomEnvironment } from 'https://unpkg.com/three@0.160.0/examples/jsm/environments/RoomEnvironment.js';

const CONFIG = {
  maxHealth: 5,
  maxZombies: 7,
  zombieSpawnInterval: 2.2,
  zombieSpawnX: 26,
  zombieSpeed: [0.6, 1.3],
  spitInterval: 3,
  spitAimTime: 1.4,
  vomitSpeed: 7,
  hitRadius: 0.4,
  gameOverDelay: 5,
  tracerDuration: 0.05,
  muzzleDuration: 0.06,
  targetShots: 10,
  targetRoundPause: 2.5,
  targetDistance: 12,
  cansCount: 10,
  cansPause: 2.5,
  canPoints: 10,
  unicornChance: 0.35,
  cansMinDistance: 6,
  cansMaxDistance: 16,
};

const rand = (a, b) => a + Math.random() * (b - a);

// ---------- Renderer ----------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.xr.enabled = true;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
document.body.appendChild(renderer.domElement);
document.body.appendChild(VRButton.createButton(renderer));

// ---------- Scene, night and moon ----------
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x05070f);
scene.fog = new THREE.FogExp2(0x0a1020, 0.028);
// Generated studio-style environment, used only for reflections and highlights on materials.
const envMap = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;

const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.05, 200);
camera.position.set(0, 1.6, 0);
// The player rig moves the camera; in VR the headset pose is applied relative to it.
const player = new THREE.Group();
player.add(camera);
scene.add(player);

const hemiLight = new THREE.HemisphereLight(0x33466e, 0x0a0f08, 0.8);
scene.add(hemiLight);
const moonLight = new THREE.DirectionalLight(0xa9c4ff, 1.4);
moonLight.position.set(-15, 30, -20);
moonLight.target.position.set(0, 0, -15);
moonLight.castShadow = true;
moonLight.shadow.mapSize.set(2048, 2048);
Object.assign(moonLight.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, far: 100 });
scene.add(moonLight, moonLight.target);

function makeCanvasTexture(size, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function loadTexture(path, repeat = 1) {
  const tex = new THREE.TextureLoader().load(path, undefined, undefined, (e) => {
    console.error(`No se pudo cargar la textura ${path}`, e);
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.repeat.set(repeat, repeat);
  return tex;
}

const groundTex = loadTexture('./assets/textures/hierba.png', 40);

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(200, 200),
  new THREE.MeshStandardMaterial({ map: groundTex, bumpMap: groundTex, bumpScale: 2, roughness: 0.9, envMap, envMapIntensity: 0.15 })
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

const glowTex = makeCanvasTexture(128, (g, s) => {
  const grd = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  grd.addColorStop(0, 'rgba(200,220,255,0.9)');
  grd.addColorStop(0.3, 'rgba(160,190,255,0.25)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, s, s);
});
const moon = new THREE.Mesh(
  new THREE.SphereGeometry(4, 32, 16),
  new THREE.MeshBasicMaterial({ color: 0xf2f5ff, fog: false })
);
moon.position.set(-60, 70, -140);
scene.add(moon);
const moonGlow = new THREE.Sprite(
  new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending })
);
moonGlow.scale.set(55, 55, 1);
moonGlow.position.copy(moon.position);
scene.add(moonGlow);

const starPos = [];
for (let i = 0; i < 1500; i++) {
  const th = rand(0, Math.PI * 2);
  const ph = rand(0.1, Math.PI / 2);
  const r = 170;
  starPos.push(r * Math.sin(ph) * Math.cos(th), r * Math.cos(ph), r * Math.sin(ph) * Math.sin(th));
}
const starGeo = new THREE.BufferGeometry();
starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.9, sizeAttenuation: false, fog: false }));
scene.add(stars);

// Night (default) or day lighting for the zombies mode. Moon, stars and sun share the directional light.
function applyTimeOfDay(day) {
  scene.background.set(day ? 0x8fcaf0 : 0x05070f);
  scene.fog.color.set(day ? 0xbfe2f5 : 0x0a1020);
  scene.fog.density = day ? 0.012 : 0.028;
  hemiLight.color.set(day ? 0xdcefff : 0x33466e);
  hemiLight.groundColor.set(day ? 0x4f6b2a : 0x0a0f08);
  hemiLight.intensity = day ? 1.4 : 0.8;
  moonLight.color.set(day ? 0xfff1d6 : 0xa9c4ff);
  moonLight.intensity = day ? 2.6 : 1.4;
  moonLight.position.set(...(day ? [20, 35, 10] : [-15, 30, -20]));
  moon.visible = moonGlow.visible = stars.visible = !day;
}

// ---------- Scenery ----------
const stoneMat = new THREE.MeshStandardMaterial({ map: loadTexture('./assets/textures/piedra.png'), roughness: 0.95 });
const barkMat = new THREE.MeshStandardMaterial({ color: 0x2a1f16, roughness: 1 });

function addTombstone(x, z) {
  const s = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.9, 0.15), stoneMat);
  s.position.set(x, 0.45, z);
  s.rotation.y = rand(-0.3, 0.3);
  s.castShadow = true;
  s.receiveShadow = true;
  scene.add(s);
}
for (let i = 0; i < 30; i++) addTombstone(rand(-22, 22), rand(-40, -28));
for (let i = 0; i < 12; i++) addTombstone((Math.random() < 0.5 ? -1 : 1) * rand(4, 22), rand(-10, -5));

function addDeadTree(x, z) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.22, 4, 7), barkMat);
  trunk.position.y = 2;
  g.add(trunk);
  for (let i = 0; i < 4; i++) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.06, 1.6, 5), barkMat);
    b.position.set(0, 2.5 + i * 0.4, 0);
    b.rotation.set(rand(-1, 1), rand(0, 6), rand(-1, 1));
    g.add(b);
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  g.position.set(x, 0, z);
  scene.add(g);
}
for (let i = 0; i < 8; i++) addDeadTree((Math.random() < 0.5 ? -1 : 1) * rand(14, 26), rand(-30, -8));

// ---------- Shared geometry and helpers ----------
const geoCache = new Map();
function cachedGeo(key, make) {
  if (!geoCache.has(key)) geoCache.set(key, make());
  return geoCache.get(key);
}
function makeLine(color) {
  const line = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
    new THREE.LineBasicMaterial({ color })
  );
  line.frustumCulled = false;
  line.visible = false;
  scene.add(line);
  return line;
}

function setLine(line, a, b) {
  const p = line.geometry.attributes.position;
  p.setXYZ(0, a.x, a.y, a.z);
  p.setXYZ(1, b.x, b.y, b.z);
  p.needsUpdate = true;
}

// ---------- Player: two controllers, two pistols, hands and forearms ----------
const controllers = [renderer.xr.getController(0), renderer.xr.getController(1)];
const grips = [renderer.xr.getControllerGrip(0), renderer.xr.getControllerGrip(1)];

const gunMetal = new THREE.MeshPhysicalMaterial({ color: 0x2b2e33, metalness: 0.9, roughness: 0.32, clearcoat: 0.5, clearcoatRoughness: 0.2, envMap, envMapIntensity: 1.4 });
const gunSteel = new THREE.MeshPhysicalMaterial({ color: 0xa8b0ba, metalness: 1, roughness: 0.18, clearcoat: 0.8, clearcoatRoughness: 0.08, envMap, envMapIntensity: 1.6 });
const gunPolymer = new THREE.MeshPhysicalMaterial({ color: 0x161616, roughness: 0.55, clearcoat: 0.4, clearcoatRoughness: 0.35, envMap, envMapIntensity: 0.6 });
const gloveMat = new THREE.MeshStandardMaterial({ color: 0x1f1f24, roughness: 0.6, envMap, envMapIntensity: 0.5 });
const sleeveMat = new THREE.MeshStandardMaterial({ color: 0x3d4a3a, roughness: 0.85, envMap, envMapIntensity: 0.3 });
const muzzleFlashMat = new THREE.MeshBasicMaterial({ color: 0xffc04a });

function makePistol() {
  const g = new THREE.Group();
  const add = (geo, mat, x, y, z, rx = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.x = rx;
    m.castShadow = true;
    g.add(m);
    return m;
  };
  add(new THREE.BoxGeometry(0.034, 0.042, 0.1), gunMetal, 0, 0, -0.06);
  add(new THREE.BoxGeometry(0.03, 0.03, 0.14), gunSteel, 0, 0.034, -0.07);
  add(new THREE.CylinderGeometry(0.008, 0.008, 0.04, 8), gunSteel, 0, 0.034, -0.16, Math.PI / 2);
  add(new THREE.BoxGeometry(0.008, 0.012, 0.01), gunSteel, 0, 0.056, -0.13);
  add(new THREE.BoxGeometry(0.02, 0.01, 0.01), gunSteel, 0, 0.052, -0.01);
  add(new THREE.BoxGeometry(0.03, 0.09, 0.04), gunPolymer, 0, -0.065, 0.005, 0.25);
  add(new THREE.BoxGeometry(0.024, 0.006, 0.06), gunPolymer, 0, -0.028, -0.04);
  add(new THREE.BoxGeometry(0.012, 0.018, 0.012), gunPolymer, 0, -0.018, -0.045);
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0.034, -0.19);
  const flash = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), muzzleFlashMat);
  flash.position.copy(muzzle.position);
  flash.visible = false;
  g.add(muzzle, flash);
  return { group: g, flash, muzzle, timer: 0 };
}

function makeHand() {
  const g = new THREE.Group();
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 0.08), gloveMat);
  palm.position.set(0, -0.05, 0.0);
  g.add(palm);
  return g;
}

const guns = [];
for (let i = 0; i < 2; i++) {
  const pistol = makePistol();
  // The grip pose is tilted up by about 45°; this levels the barrel so shots go forward.
  pistol.group.rotation.x = -Math.PI / 4;
  grips[i].add(pistol.group, makeHand());
  player.add(controllers[i], grips[i]);
  guns.push(pistol);
}

// Forearms run from a shoulder point (following head yaw) to each hand, so they always point the right way.
const armSleeves = [0, 1].map(() => {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 1, 10), sleeveMat);
  scene.add(m);
  return m;
});
const _yawQ = new THREE.Quaternion();
const _camQ = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _right = new THREE.Vector3();
const _shoulder = new THREE.Vector3();
const _hand = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
function updateArms() {
  camera.getWorldQuaternion(_camQ);
  _euler.setFromQuaternion(_camQ, 'YXZ');
  _yawQ.setFromAxisAngle(_up, _euler.y);
  _right.set(1, 0, 0).applyQuaternion(_yawQ);
  for (let i = 0; i < 2; i++) {
    grips[i].getWorldPosition(_hand);
    const side = Math.sign(_dir.subVectors(_hand, headPos).dot(_right)) || (i === 0 ? 1 : -1);
    _shoulder.set(side * 0.2, -0.4, 0.05).applyQuaternion(_yawQ).add(headPos);
    _dir.subVectors(_hand, _shoulder);
    const len = _dir.length();
    const m = armSleeves[i];
    m.position.copy(_shoulder).addScaledVector(_dir, 0.5);
    m.quaternion.setFromUnitVectors(_up, _dir.normalize());
    m.scale.set(1, len, 1);
  }
}

// Red vignette shown when hit.
const flashMat = new THREE.MeshBasicMaterial({ color: 0x990000, transparent: true, opacity: 0, depthTest: false, depthWrite: false });
const flash = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), flashMat);
flash.position.set(0, 0, -0.2);
flash.renderOrder = 999;
camera.add(flash);

// ---------- Game state ----------
const raycaster = new THREE.Raycaster();
const zombies = [];
const vomits = [];
const particles = [];
const headPos = new THREE.Vector3();
const vomitGeo = new THREE.SphereGeometry(0.14, 8, 6);
const vomitMat = new THREE.MeshStandardMaterial({ color: 0x9bd13a, emissive: 0x3a6a00, roughness: 0.4 });
const particleGeo = new THREE.SphereGeometry(0.05, 5, 4);
const gorePartMat = new THREE.MeshStandardMaterial({ color: 0x4a8a20, emissive: 0x0d2a05, roughness: 0.6 });

let health = CONFIG.maxHealth;
let score = 0;
let gameOver = false;
let gameOverTimer = 0;
let spawnTimer = 0;
let flashAlpha = 0;
let mode = null; // 'zombies' | 'target' | null while the menu is open
let menuOpen = true;
let vomitEnabled = false;
let dayTime = false; // zombies mode only; other modes always use the night scene

const tracer = makeLine(0xffff66);
let tracerTimer = 0;

// ---------- Particles ----------
function burst(pos, count) {
  for (let i = 0; i < count; i++) {
    const mesh = new THREE.Mesh(particleGeo, gorePartMat);
    mesh.position.copy(pos);
    scene.add(mesh);
    const vel = new THREE.Vector3(rand(-1, 1), rand(0.5, 2.5), rand(-1, 1)).multiplyScalar(rand(1, 3));
    particles.push({ mesh, vel, life: 0.8 });
  }
}

function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.vel.y -= 9 * dt;
    p.mesh.position.addScaledVector(p.vel, dt);
    p.life -= dt;
    if (p.mesh.position.y < 0) {
      p.mesh.position.y = 0;
      p.vel.set(0, 0, 0);
    }
    if (p.life <= 0) {
      scene.remove(p.mesh);
      particles.splice(i, 1);
    }
  }
}

// ---------- Audio (synthesized with WebAudio, no files) ----------
let audioCtx = null;
let sfxOut = null;
let noiseBuf = null;

function initAudio() {
  if (!audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    audioCtx = new AC();
    sfxOut = audioCtx.createGain();
    sfxOut.gain.value = 0.8;
    sfxOut.connect(audioCtx.destination);
    noiseBuf = audioCtx.createBuffer(1, audioCtx.sampleRate * 2, audioCtx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (audioCtx.state === 'suspended') audioCtx.resume();
}
addEventListener('pointerdown', initAudio);

const audioReady = () => audioCtx && audioCtx.state === 'running';

function envelope(gain, t, peak, attack, decay) {
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(peak, t + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
}

function noise(t, dur, filterType, freq, q = 1) {
  const src = audioCtx.createBufferSource();
  src.buffer = noiseBuf;
  const f = audioCtx.createBiquadFilter();
  f.type = filterType;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = audioCtx.createGain();
  src.connect(f).connect(g).connect(sfxOut);
  src.start(t, Math.random(), dur);
  return { g, f };
}

function tone(type, f0, f1, t, dur, peak) {
  const o = audioCtx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = audioCtx.createGain();
  envelope(g, t, peak, 0.005, dur);
  o.connect(g).connect(sfxOut);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function playShot() {
  if (!audioReady()) return;
  const t = audioCtx.currentTime;
  const n = noise(t, 0.3, 'lowpass', 2500);
  envelope(n.g, t, 1.0, 0.002, 0.25);
  tone('sine', 150, 40, t, 0.25, 0.9);
}

function playZombieHit() {
  if (!audioReady()) return;
  const t = audioCtx.currentTime;
  tone('sawtooth', 260, 70, t, 0.35, 0.5);
  const n = noise(t, 0.2, 'bandpass', 900, 2);
  envelope(n.g, t, 0.7, 0.002, 0.2);
}

function playHurt() {
  if (!audioReady()) return;
  const t = audioCtx.currentTime;
  tone('sawtooth', 180, 90, t, 0.45, 0.6);
  const n = noise(t, 0.4, 'lowpass', 700);
  envelope(n.g, t, 0.8, 0.005, 0.35);
}

// Wet gurgling retch, about 1.4 s.
function playVomit() {
  if (!audioReady()) return;
  const t = audioCtx.currentTime;
  const n = noise(t, 1.4, 'bandpass', 350, 3);
  n.f.frequency.setValueAtTime(350, t);
  n.f.frequency.linearRampToValueAtTime(900, t + 0.5);
  n.f.frequency.linearRampToValueAtTime(250, t + 1.3);
  n.g.gain.setValueAtTime(0.0001, t);
  n.g.gain.exponentialRampToValueAtTime(0.8, t + 0.08);
  n.g.gain.setValueAtTime(0.8, t + 1.0);
  n.g.gain.exponentialRampToValueAtTime(0.0001, t + 1.35);

  const o = audioCtx.createOscillator();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(70, t);
  o.frequency.linearRampToValueAtTime(40, t + 1.3);
  const og = audioCtx.createGain();
  og.gain.setValueAtTime(0.0001, t);
  og.gain.exponentialRampToValueAtTime(0.4, t + 0.08);
  og.gain.setValueAtTime(0.4, t + 1.0);
  og.gain.exponentialRampToValueAtTime(0.0001, t + 1.35);
  o.connect(og).connect(sfxOut);
  o.start(t);
  o.stop(t + 1.4);
}

// ---------- Zombies ----------
const skinMat = new THREE.MeshStandardMaterial({ color: 0x8fb06a, emissive: 0x1d2b10, roughness: 0.55, envMap, envMapIntensity: 0.35 });
const shirtMat = new THREE.MeshStandardMaterial({ map: loadTexture('./assets/textures/tela.png', 2), emissive: 0x1a1410, roughness: 0.85, envMap, envMapIntensity: 0.2 });
const pantsMat = new THREE.MeshStandardMaterial({ color: 0x3d4766, emissive: 0x0c1019, roughness: 0.8 });
const bootMat = new THREE.MeshStandardMaterial({ color: 0x1c1714, roughness: 0.5, envMap, envMapIntensity: 0.6 });
const hairMat = new THREE.MeshStandardMaterial({ color: 0x2a211b, roughness: 0.6 });
const uniSkinMat = new THREE.MeshStandardMaterial({ color: 0xd8c2ee, emissive: 0x2a1a40, roughness: 0.5, envMap, envMapIntensity: 0.4 });
const uniShirtMat = new THREE.MeshStandardMaterial({ color: 0xf7b8df, emissive: 0x3a1430, roughness: 0.7 });
const uniPantsMat = new THREE.MeshStandardMaterial({ color: 0x6d4fa6, emissive: 0x1a0f2e, roughness: 0.7 });
const uniManeMat = new THREE.MeshStandardMaterial({ color: 0xe0479e, emissive: 0x4a0f2e, roughness: 0.4, envMap, envMapIntensity: 0.6 });
const uniHornMat = new THREE.MeshPhysicalMaterial({ color: 0xffe08a, metalness: 0.6, roughness: 0.25, emissive: 0x3a2a00, envMap, envMapIntensity: 1.2 });
const ZOMBIE_MATS = { skin: skinMat, shirt: shirtMat, pants: pantsMat, boot: bootMat, hair: hairMat };
const UNICORN_MATS = { skin: uniSkinMat, shirt: uniShirtMat, pants: uniPantsMat, boot: bootMat, hair: uniManeMat };

// Original zombie face on canvas: grey mottled skin, sunken sockets, pale eyes, forehead wound, broken teeth.
function makeFaceTexture() {
  return makeCanvasTexture(512, (g, s) => {
    const c = s / 2;
    g.beginPath();
    g.arc(c, c, c, 0, Math.PI * 2);
    g.clip();

    const skin = g.createRadialGradient(c, s * 0.4, s * 0.08, c, c, c);
    skin.addColorStop(0, '#a9b98a');
    skin.addColorStop(0.7, '#72854f');
    skin.addColorStop(1, '#36452a');
    g.fillStyle = skin;
    g.fillRect(0, 0, s, s);

    for (let i = 0; i < 160; i++) {
      const dark = i % 3 !== 0;
      g.fillStyle = dark ? 'rgba(40, 52, 30, 0.22)' : 'rgba(200, 200, 140, 0.16)';
      g.beginPath();
      g.ellipse(Math.random() * s, Math.random() * s, s * (0.01 + Math.random() * 0.04), s * (0.01 + Math.random() * 0.03), Math.random() * Math.PI, 0, Math.PI * 2);
      g.fill();
    }

    g.strokeStyle = 'rgba(60, 25, 70, 0.45)';
    g.lineWidth = s * 0.006;
    for (const [x0, y0, x1, y1] of [[0.12, 0.5, 0.26, 0.42], [0.88, 0.52, 0.74, 0.44], [0.3, 0.84, 0.42, 0.72]]) {
      g.beginPath();
      g.moveTo(s * x0, s * y0);
      g.quadraticCurveTo(s * (x0 + x1) / 2 * 1.02, s * (y0 + y1) / 2, s * x1, s * y1);
      g.stroke();
    }

    for (const x of [0.34, 0.66]) {
      g.fillStyle = 'rgba(40, 30, 60, 0.55)';
      g.beginPath();
      g.ellipse(s * x, s * 0.52, s * 0.13, s * 0.06, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#0d0905';
      g.beginPath();
      g.ellipse(s * x, s * 0.43, s * 0.135, s * 0.09, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#d9d3a4';
      g.beginPath();
      g.ellipse(s * x, s * 0.43, s * 0.058, s * 0.04, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = 'rgba(120, 110, 60, 0.7)';
      g.beginPath();
      g.arc(s * x, s * 0.435, s * 0.02, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#1a1410';
      g.lineWidth = s * 0.012;
      g.beginPath();
      g.ellipse(s * x, s * 0.43, s * 0.135, s * 0.09, 0, Math.PI * 1.1, Math.PI * 1.9);
      g.stroke();
    }

    g.strokeStyle = '#2a1a10';
    g.lineWidth = s * 0.02;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(s * 0.2, s * 0.28);
    g.lineTo(s * 0.44, s * 0.31);
    g.moveTo(s * 0.8, s * 0.28);
    g.lineTo(s * 0.56, s * 0.31);
    g.stroke();

    g.fillStyle = '#2a1e12';
    g.beginPath();
    g.moveTo(s * 0.46, s * 0.5);
    g.lineTo(s * 0.5, s * 0.6);
    g.lineTo(s * 0.54, s * 0.5);
    g.closePath();
    g.fill();
    g.fillStyle = '#120a06';
    g.beginPath();
    g.ellipse(s * 0.47, s * 0.6, s * 0.012, s * 0.008, 0, 0, Math.PI * 2);
    g.ellipse(s * 0.53, s * 0.6, s * 0.012, s * 0.008, 0, 0, Math.PI * 2);
    g.fill();

    g.strokeStyle = '#8a1c1c';
    g.lineWidth = s * 0.03;
    g.beginPath();
    g.moveTo(s * 0.5, s * 0.1);
    g.lineTo(s * 0.58, s * 0.2);
    g.lineTo(s * 0.54, s * 0.26);
    g.stroke();
    g.strokeStyle = 'rgba(200, 180, 150, 0.5)';
    g.lineWidth = s * 0.008;
    g.beginPath();
    g.moveTo(s * 0.47, s * 0.12);
    g.lineTo(s * 0.55, s * 0.22);
    g.stroke();

    g.fillStyle = '#2a0404';
    g.beginPath();
    g.ellipse(s * 0.5, s * 0.72, s * 0.19, s * 0.09, 0, 0, Math.PI * 2);
    g.fill();
    for (let i = 0; i < 6; i++) {
      const x = s * (0.34 + i * 0.065);
      const h = s * (0.035 + Math.random() * 0.035);
      g.fillStyle = Math.random() < 0.3 ? '#6b5a2e' : '#cfc39a';
      g.fillRect(x, s * 0.66, s * 0.045, h);
    }
    g.fillStyle = '#7a0e0e';
    g.beginPath();
    g.moveTo(s * 0.33, s * 0.66);
    g.lineTo(s * 0.31, s * 0.84);
    g.lineTo(s * 0.35, s * 0.84);
    g.closePath();
    g.fill();
    g.fillStyle = '#5a0808';
    g.fillRect(s * 0.66, s * 0.74, s * 0.012, s * 0.22);
    g.fillRect(s * 0.61, s * 0.82, s * 0.012, s * 0.14);
  });
}

// Plane bent onto the head sphere so the face sits flush on the skull.
const faceGeo = (() => {
  const R = 0.172;
  const geo = new THREE.PlaneGeometry(0.3, 0.3, 16, 16);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const a = p.getX(i) / R;
    const b = p.getY(i) / R;
    p.setXYZ(i, Math.sin(a) * Math.cos(b) * R, Math.sin(b) * R, Math.cos(a) * Math.cos(b) * R);
  }
  geo.computeVertexNormals();
  return geo;
})();
const faceMat = new THREE.MeshStandardMaterial({
  roughness: 0.6,
  envMap,
  envMapIntensity: 0.3,
  map: makeFaceTexture(),
  alphaTest: 0.5,
  polygonOffset: true,
  polygonOffsetFactor: -2,
  polygonOffsetUnits: -2,
});
const hairGeo = cachedGeo('hair', () => new THREE.SphereGeometry(0.18, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5));

const Z = {
  torso: new THREE.CylinderGeometry(0.17, 0.2, 0.62, 12),
  pelvis: new THREE.CylinderGeometry(0.19, 0.16, 0.22, 12),
  neck: new THREE.CylinderGeometry(0.06, 0.07, 0.14, 8),
  head: new THREE.SphereGeometry(0.17, 16, 12),
  joint: new THREE.SphereGeometry(0.075, 10, 8),
  armUp: new THREE.CylinderGeometry(0.05, 0.045, 0.32, 8),
  armLow: new THREE.CylinderGeometry(0.045, 0.035, 0.3, 8),
  hand: new THREE.SphereGeometry(0.05, 8, 6),
  thigh: new THREE.CylinderGeometry(0.08, 0.06, 0.42, 8),
  shin: new THREE.CylinderGeometry(0.06, 0.05, 0.4, 8),
  foot: new THREE.BoxGeometry(0.13, 0.09, 0.27),
  horn: new THREE.ConeGeometry(0.035, 0.34, 10),
  mane: new THREE.SphereGeometry(0.2, 12, 8),
  tail: new THREE.SphereGeometry(0.1, 10, 8),
};

function part(geo, mat, x, y, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  return m;
}

function limb(px, py, pieces) {
  const pivot = new THREE.Group();
  pivot.position.set(px, py, 0);
  pivot.add(...pieces);
  return pivot;
}

function makeZombie(x, dir, zPos, unicorn = false) {
  const M = unicorn ? UNICORN_MATS : ZOMBIE_MATS;
  const g = new THREE.Group();
  const torso = part(Z.torso, M.shirt, 0, 1.2);
  torso.scale.z = 0.7;
  const pelvis = part(Z.pelvis, M.pants, 0, 0.86);
  pelvis.scale.z = 0.7;
  const neck = part(Z.neck, M.skin, 0, 1.58);
  const head = part(Z.head, M.skin, 0, 1.72);
  const face = part(faceGeo, faceMat, 0, 1.72);
  const hair = part(hairGeo, M.hair, 0, 1.76);

  const hand = () => {
    const h = part(Z.hand, M.skin, 0, -0.66);
    h.scale.set(1, 1.4, 0.7);
    return h;
  };
  const armL = limb(-0.25, 1.45, [part(Z.joint, M.shirt, 0, 0), part(Z.armUp, M.shirt, 0, -0.16), part(Z.armLow, M.skin, 0, -0.47), hand()]);
  const armR = limb(0.25, 1.45, [part(Z.joint, M.shirt, 0, 0), part(Z.armUp, M.shirt, 0, -0.16), part(Z.armLow, M.skin, 0, -0.47), hand()]);
  armL.rotation.x = -Math.PI / 2;
  armR.rotation.x = -Math.PI / 2;
  const legL = limb(-0.12, 0.86, [part(Z.joint, M.pants, 0, 0), part(Z.thigh, M.pants, 0, -0.21), part(Z.shin, M.pants, 0, -0.62), part(Z.foot, M.boot, 0, -0.815, 0.05)]);
  const legR = limb(0.12, 0.86, [part(Z.joint, M.pants, 0, 0), part(Z.thigh, M.pants, 0, -0.21), part(Z.shin, M.pants, 0, -0.62), part(Z.foot, M.boot, 0, -0.815, 0.05)]);
  g.add(torso, pelvis, neck, head, face, hair, armL, armR, legL, legR);
  if (unicorn) {
    const horn = part(Z.horn, uniHornMat, 0, 2.02, 0.02);
    const mane = part(Z.mane, M.hair, 0, 1.7, -0.1);
    mane.scale.set(0.95, 1.25, 0.8);
    const tail = part(Z.tail, M.hair, 0, 1.2, -0.3);
    tail.scale.set(1, 2.4, 1);
    g.add(horn, mane, tail);
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  g.position.set(x, 0, zPos);
  scene.add(g);

  const z = {
    group: g,
    legL,
    legR,
    armL,
    armR,
    mouthLocal: new THREE.Vector3(0, 1.6, 0.22),
    dir,
    speed: rand(CONFIG.zombieSpeed[0], CONFIG.zombieSpeed[1]),
    phase: Math.random() * 10,
    fireTimer: rand(1, CONFIG.spitInterval),
    aiming: false,
    aimTimer: 0,
    dead: false,
    fall: 0,
  };
  g.userData.zombie = z;
  return z;
}

function aliveZombies() {
  return zombies.filter((z) => !z.dead).length;
}

function spawnZombie() {
  const side = Math.random() < 0.5 ? 1 : -1;
  const unicorn = Math.random() < CONFIG.unicornChance;
  zombies.push(makeZombie(-side * CONFIG.zombieSpawnX, side, rand(-25, -12), unicorn));
}

function removeZombie(i) {
  const z = zombies[i];
  scene.remove(z.group);
  zombies.splice(i, 1);
}

function findZombie(object) {
  let o = object;
  while (o && !o.userData.zombie) o = o.parent;
  return o ? o.userData.zombie : null;
}

function killZombie(z, point) {
  z.dead = true;
  z.fall = 0;
  z.aiming = false;
  score++;
  playZombieHit();
  burst(point, 16);
}

function updateZombies(dt, t) {
  for (let i = zombies.length - 1; i >= 0; i--) {
    const z = zombies[i];
    if (z.dead) {
      z.fall += dt;
      z.group.rotation.x = -Math.min(z.fall * 3, Math.PI / 2);
      if (z.fall > 1.2) removeZombie(i);
      continue;
    }

    z.group.position.x += z.dir * z.speed * dt;
    if (Math.abs(z.group.position.x) > CONFIG.zombieSpawnX + 5) {
      removeZombie(i);
      continue;
    }

    const swing = Math.sin(t * 5 + z.phase);
    z.legL.rotation.x = swing * 0.5;
    z.legR.rotation.x = -swing * 0.5;
    z.armL.rotation.x = -Math.PI / 2 + 0.08 * Math.sin(t * 3 + z.phase);
    z.armR.rotation.x = -Math.PI / 2 + 0.08 * Math.cos(t * 3 + z.phase);
    z.group.position.y = Math.abs(swing) * 0.04;

    if (gameOver || !vomitEnabled) continue;

    const mouth = z.group.localToWorld(z.mouthLocal.clone());
    if (!z.aiming) {
      z.fireTimer -= dt;
      if (z.fireTimer <= 0) {
        z.aiming = true;
        z.aimTimer = CONFIG.spitAimTime;
        z.fireTimer = CONFIG.spitInterval;
      }
    } else {
      z.aimTimer -= dt;
      if (z.aimTimer <= 0) {
        z.aiming = false;
        spawnVomit(mouth, headPos.clone());
        playVomit();
      }
    }
  }
}

// ---------- Vomit projectiles ----------
function spawnVomit(origin, target) {
  const dir = target.clone().sub(origin).normalize();
  const mesh = new THREE.Mesh(vomitGeo, vomitMat);
  mesh.position.copy(origin);
  scene.add(mesh);
  vomits.push({ mesh, dir, life: 8 });
}

function removeVomit(i) {
  scene.remove(vomits[i].mesh);
  vomits.splice(i, 1);
}

function updateVomits(dt) {
  for (let i = vomits.length - 1; i >= 0; i--) {
    const v = vomits[i];
    v.mesh.position.addScaledVector(v.dir, CONFIG.vomitSpeed * dt);
    v.life -= dt;
    if (v.mesh.position.distanceTo(headPos) < CONFIG.hitRadius) {
      damagePlayer();
      removeVomit(i);
    } else if (v.mesh.position.y <= 0) {
      burst(new THREE.Vector3(v.mesh.position.x, 0, v.mesh.position.z), 8);
      removeVomit(i);
    } else if (v.life <= 0) {
      removeVomit(i);
    }
  }
}

// ---------- Shooting ----------
const tmpPos = new THREE.Vector3();
const tmpQuat = new THREE.Quaternion();
// Fire from the visible barrel tip along the pistol's own axis, not the controller ray.
function getGunAim(gun) {
  gun.muzzle.getWorldPosition(tmpPos);
  gun.group.getWorldQuaternion(tmpQuat);
  return { origin: tmpPos.clone(), dir: new THREE.Vector3(0, 0, -1).applyQuaternion(tmpQuat) };
}

function getCameraAim() {
  return {
    origin: camera.getWorldPosition(new THREE.Vector3()),
    dir: camera.getWorldDirection(new THREE.Vector3()),
  };
}

function shoot({ origin, dir }, gun) {
  if (menuOpen) return;
  initAudio();
  playShot();
  gun.flash.visible = true;
  gun.timer = CONFIG.muzzleDuration;
  if (mode === 'target' && targetState !== 'active') return;
  if (mode === 'cans' && cansState !== 'active') return;

  raycaster.set(origin, dir);
  raycaster.far = 80;
  let end = origin.clone().addScaledVector(dir, 80);

  if (mode === 'target') {
    const hits = raycaster.intersectObject(dianaDisc);
    if (hits.length) end = hits[0].point;
    registerTargetShot(hits[0]);
  } else if (mode === 'cans') {
    const hits = raycaster.intersectObjects(cans.filter((c) => !c.down).map((c) => c.body), false);
    if (hits.length) {
      end = hits[0].point;
      knockCan(hits[0].object.userData.can);
    }
  } else {
    const targets = zombies.filter((z) => !z.dead).map((z) => z.group);
    const hits = raycaster.intersectObjects(targets, true);
    if (hits.length) {
      end = hits[0].point;
      const z = findZombie(hits[0].object);
      if (z && !z.dead) killZombie(z, hits[0].point);
    }
  }

  setLine(tracer, origin, end);
  tracer.visible = true;
  tracerTimer = CONFIG.tracerDuration;
}

controllers.forEach((ctrl, i) => ctrl.addEventListener('selectstart', () => {
  const aim = getGunAim(guns[i]);
  if (menuOpen) menuClick(aim);
  else if (!clickHudButton(aim)) shoot(aim, guns[i]);
}));
renderer.domElement.addEventListener('mousedown', () => {
  if (renderer.xr.isPresenting) return;
  if (menuOpen) menuClick(getCameraAim());
  else if (!clickHudButton(getCameraAim())) shoot(getCameraAim(), guns[0]);
});

// ---------- Player damage and restart ----------
function damagePlayer() {
  if (gameOver) return;
  health = Math.max(0, health - 1);
  playHurt();
  flashAlpha = 0.55;
  if (health === 0) {
    gameOver = true;
    gameOverTimer = CONFIG.gameOverDelay;
    for (const z of zombies) z.aiming = false;
  }
}

function clearWorld() {
  for (let i = zombies.length - 1; i >= 0; i--) removeZombie(i);
  for (let i = vomits.length - 1; i >= 0; i--) removeVomit(i);
  for (let i = particles.length - 1; i >= 0; i--) {
    scene.remove(particles[i].mesh);
    particles.splice(i, 1);
  }
}

function restart() {
  clearWorld();
  score = 0;
  health = CONFIG.maxHealth;
  gameOver = false;
  spawnTimer = 0;
  flashAlpha = 0;
}

// ---------- HUD ----------
// HUD drawn on a plane attached to the camera so it is visible in VR.
const hudCanvas = document.createElement('canvas');
hudCanvas.width = 1024;
hudCanvas.height = 256;
const hudCtx = hudCanvas.getContext('2d');
const hudTexture = new THREE.CanvasTexture(hudCanvas);
const hud = new THREE.Mesh(
  new THREE.PlaneGeometry(0.6, 0.15),
  new THREE.MeshBasicMaterial({ map: hudTexture, transparent: true })
);
hud.position.set(0, 0.25, -0.8);
camera.add(hud);

let hudKey = '';
function updateHud() {
  hud.visible = !menuOpen;
  for (const b of hudButtons) b.mesh.visible = !menuOpen && b.visible();
  if (menuOpen) return;
  let line1;
  let line2 = '';
  if (mode === 'target') {
    line1 = `Ronda ${targetRound}   Tiros: ${targetShotsLeft}/${CONFIG.targetShots}   Puntos: ${targetTotal}`;
    if (targetState === 'ended') line2 = `Ronda terminada: ${targetRoundPts} puntos`;
    else if (targetLast !== null) line2 = `+${targetLast}`;
  } else if (mode === 'cans') {
    line1 = `Ronda ${cansRound}   Latas: ${cansDown}/${CONFIG.cansCount}   Puntos: ${cansTotal}`;
    line2 = cansState === 'ended' ? '¡Todas derribadas!' : '';
  } else {
    line1 = `Zombis: ${score}   Vida: ${health}`;
    line2 = gameOver ? '¡Te han vomitado!' : '';
  }
  const key = `${line1}|${line2}`;
  if (key === hudKey) return;
  hudKey = key;
  hudCtx.fillStyle = 'rgba(0,0,0,0.55)';
  hudCtx.fillRect(0, 0, 1024, 256);
  hudCtx.textAlign = 'center';
  hudCtx.textBaseline = 'middle';
  hudCtx.fillStyle = '#ffffff';
  hudCtx.font = 'bold 56px sans-serif';
  hudCtx.fillText(line1, 512, 90);
  hudCtx.fillStyle = '#ffe066';
  hudCtx.font = 'bold 48px sans-serif';
  hudCtx.fillText(line2, 512, 190);
  hudTexture.needsUpdate = true;
}

// ---------- Menu: mode select, shown at start, on Escape, or on grip ----------
const MENU_W = 1024;
const MENU_H = 720;
const menuCanvas = document.createElement('canvas');
menuCanvas.width = MENU_W;
menuCanvas.height = MENU_H;
const menuCtx = menuCanvas.getContext('2d');
const menuTexture = new THREE.CanvasTexture(menuCanvas);
menuTexture.colorSpace = THREE.SRGBColorSpace;
const menuMesh = new THREE.Mesh(
  new THREE.PlaneGeometry(1.6, 1.12),
  new THREE.MeshBasicMaterial({ map: menuTexture, transparent: true })
);
menuMesh.position.set(0, -0.05, -1.4);
camera.add(menuMesh);

const MENU_BUTTONS = [
  { id: 'zombies', x: 120, y: 105, w: 784, h: 90, label: 'Modo 1: Zombis' },
  { id: 'target', x: 120, y: 210, w: 784, h: 90, label: 'Modo 2: Diana (10 tiros por ronda)' },
  { id: 'cans', x: 120, y: 315, w: 784, h: 90, label: 'Modo 3: Latas (derriba las 10)' },
  { id: 'daynight', x: 120, y: 420, w: 784, h: 90 },
  { id: 'vomit', x: 120, y: 525, w: 784, h: 90 },
];

function drawMenu() {
  const g = menuCtx;
  g.fillStyle = 'rgba(5, 8, 18, 0.94)';
  g.fillRect(0, 0, MENU_W, MENU_H);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#e8ecff';
  g.font = 'bold 62px sans-serif';
  g.fillText('ZOMBIS - QUEST', MENU_W / 2, 70);
  for (const btn of MENU_BUTTONS) {
    g.fillStyle = btn.id === 'vomit' && vomitEnabled ? '#5a1f1f' : '#1d2a4a';
    g.fillRect(btn.x, btn.y, btn.w, btn.h);
    g.strokeStyle = '#7fa2ff';
    g.lineWidth = 4;
    g.strokeRect(btn.x, btn.y, btn.w, btn.h);
    g.fillStyle = '#ffffff';
    g.font = 'bold 40px sans-serif';
    const label = btn.id === 'vomit' ? `Vómito de zombis: ${vomitEnabled ? 'SÍ' : 'NO'}`
      : btn.id === 'daynight' ? `Ambiente de zombis: ${dayTime ? 'DÍA' : 'NOCHE'}`
      : btn.label;
    g.fillText(label, btn.x + btn.w / 2, btn.y + btn.h / 2);
  }
  g.fillStyle = '#aab4d4';
  g.font = '32px sans-serif';
  g.fillText('Apunta y pulsa el gatillo. Agarre o Esc: volver al menú.', MENU_W / 2, 680);
  menuTexture.needsUpdate = true;
}

function menuClick({ origin, dir }) {
  raycaster.set(origin, dir);
  raycaster.far = 10;
  const hit = raycaster.intersectObject(menuMesh)[0];
  if (!hit) return;
  const x = hit.uv.x * MENU_W;
  const y = (1 - hit.uv.y) * MENU_H;
  const btn = MENU_BUTTONS.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
  if (!btn) return;
  if (btn.id === 'vomit') {
    vomitEnabled = !vomitEnabled;
    drawMenu();
  } else if (btn.id === 'daynight') {
    dayTime = !dayTime;
    drawMenu();
  } else {
    startMode(btn.id);
  }
}

function startMode(id) {
  clearWorld();
  mode = id;
  menuOpen = false;
  menuMesh.visible = false;
  applyTimeOfDay(id === 'zombies' && dayTime);
  if (id === 'zombies') restart();
  else if (id === 'cans') startCansGame();
  else startTargetGame();
}

function openMenu() {
  if (menuOpen) return;
  clearWorld();
  if (dianaGroup) dianaGroup.visible = false;
  cansGroup.visible = false;
  mode = null;
  menuOpen = true;
  menuMesh.visible = true;
  drawMenu();
}

addEventListener('keydown', (e) => {
  if (e.code === 'Escape') openMenu();
});
controllers.forEach((ctrl) => ctrl.addEventListener('squeezestart', () => openMenu()));
drawMenu();

// ---------- Target mode: one diana, 10 shots per round, points accumulate ----------
const dianaTex = makeCanvasTexture(512, (g, s) => {
  const c = s / 2;
  for (let i = 10; i >= 1; i--) {
    g.beginPath();
    g.arc(c, c, (c * i) / 10, 0, Math.PI * 2);
    g.fillStyle = i >= 9 ? '#f4f4f4' : i >= 7 ? '#1c1c1c' : i >= 5 ? '#2f7fd6' : i >= 3 ? '#d6342f' : '#ffd23a';
    g.fill();
    g.strokeStyle = '#111';
    g.lineWidth = 3;
    g.stroke();
  }
});
const dianaGroup = new THREE.Group();
const dianaDisc = new THREE.Mesh(
  new THREE.CircleGeometry(0.5, 48),
  new THREE.MeshPhysicalMaterial({ map: dianaTex, roughness: 0.35, clearcoat: 0.7, clearcoatRoughness: 0.1, envMap, envMapIntensity: 0.8 })
);
const dianaPole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1, 8), gunMetal);
dianaPole.position.z = -0.03;
dianaGroup.add(dianaDisc, dianaPole);
dianaGroup.visible = false;
scene.add(dianaGroup);

let targetRound = 1;
let targetShotsLeft = CONFIG.targetShots;
let targetTotal = 0;
let targetRoundPts = 0;
let targetLast = null;
let targetState = 'active'; // 'active' | 'ended' (round finished, waiting before the next one)
let targetTimer = 0;

function placeDiana() {
  const y = rand(1.1, 2.4);
  dianaGroup.position.set(rand(-4, 4), y, -CONFIG.targetDistance);
  dianaPole.scale.y = y;
  dianaPole.position.y = -y / 2;
}

function resetTargetRound() {
  targetShotsLeft = CONFIG.targetShots;
  targetRoundPts = 0;
  targetLast = null;
  targetState = 'active';
}

function startTargetGame() {
  targetRound = 1;
  targetTotal = 0;
  resetTargetRound();
  placeDiana();
  cansGroup.visible = false;
  dianaGroup.visible = true;
}

// Ring 10 is the centre; outer ring scores 1. The disc UV radius is 0.5 at its edge.
function dianaPoints(hit) {
  const r = Math.hypot(hit.uv.x - 0.5, hit.uv.y - 0.5) / 0.5;
  if (r > 1) return 0;
  return Math.max(1, 10 - Math.floor(r * 10));
}

function registerTargetShot(hit) {
  const pts = hit ? dianaPoints(hit) : 0;
  targetShotsLeft--;
  targetRoundPts += pts;
  targetTotal += pts;
  targetLast = pts;
  if (pts > 0) playZombieHit();
  if (targetShotsLeft === 0) {
    targetState = 'ended';
    targetTimer = CONFIG.targetRoundPause;
  }
}

function updateTarget(dt) {
  if (targetState !== 'ended') return;
  targetTimer -= dt;
  if (targetTimer > 0) return;
  targetRound++;
  resetTargetRound();
  placeDiana();
}

// ---------- Cans mode: 10 cans on posts across the view, knock them all down ----------
const canLabelTex = makeCanvasTexture(256, (g, s) => {
  g.fillStyle = '#c9ced6';
  g.fillRect(0, 0, s, s);
  g.fillStyle = '#c0282d';
  g.fillRect(0, s * 0.2, s, s * 0.45);
  g.fillStyle = '#ffffff';
  g.font = 'bold 56px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('LATA', s / 2, s / 2);
  g.fillStyle = '#7a8290';
  g.fillRect(0, 0, s, s * 0.05);
  g.fillRect(0, s * 0.95, s, s * 0.05);
});
const canGeo = new THREE.CylinderGeometry(0.035, 0.033, 0.12, 24);
const canMat = new THREE.MeshPhysicalMaterial({ map: canLabelTex, metalness: 0.5, roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.15, envMap, envMapIntensity: 1 });
const cansGroup = new THREE.Group();
cansGroup.visible = false;
scene.add(cansGroup);

const cans = [];
let cansRound = 1;
let cansDown = 0;
let cansTotal = 0;
let cansState = 'active'; // 'active' | 'ended' (all down, waiting before the next round)
let cansTimer = 0;

function spawnCans() {
  for (const c of cans) cansGroup.remove(c.pivot, c.post);
  cans.length = 0;
  const spots = [];
  while (spots.length < CONFIG.cansCount) {
    // Screen-space position (x/distance, y/distance) keeps cans from overlapping on screen.
    const d = rand(CONFIG.cansMinDistance, CONFIG.cansMaxDistance);
    const sx = rand(-0.45, 0.45);
    const y = rand(0.8, 2.5);
    const sy = y / d;
    if (spots.some((p) => Math.hypot(p.sx - sx, p.sy - sy) < 0.05)) continue;
    spots.push({ x: sx * d, y, z: -d, sx, sy });
  }
  for (const { x, y, z } of spots) {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, z);
    const body = new THREE.Mesh(canGeo, canMat);
    body.position.y = 0.06;
    pivot.add(body);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1, 6), gunMetal);
    post.scale.y = y;
    post.position.set(x, y / 2, z);
    const can = { pivot, body, post, down: false, falling: false, fall: 0, dir: Math.random() < 0.5 ? -1 : 1 };
    body.userData.can = can;
    cans.push(can);
    cansGroup.add(pivot, post);
  }
}

function startCansRound() {
  cansDown = 0;
  cansState = 'active';
  spawnCans();
}

function startCansGame() {
  cansRound = 1;
  cansTotal = 0;
  startCansRound();
  dianaGroup.visible = false;
  cansGroup.visible = true;
}

function knockCan(can) {
  if (!can || can.down) return;
  can.down = true;
  can.falling = true;
  cansDown++;
  cansTotal += CONFIG.canPoints;
  playZombieHit();
  if (cansDown === CONFIG.cansCount) {
    cansState = 'ended';
    cansTimer = CONFIG.cansPause;
  }
}

function updateCans(dt) {
  for (const c of cans) {
    if (!c.falling) continue;
    c.fall = Math.min(1, c.fall + dt * 4);
    c.pivot.rotation.z = c.dir * c.fall * (Math.PI / 2);
    if (c.fall >= 1) c.falling = false;
  }
  if (cansState !== 'ended') return;
  cansTimer -= dt;
  if (cansTimer > 0) return;
  cansRound++;
  startCansRound();
}

// HUD buttons, fixed in the view. Each one is clickable only while its `visible` check passes.
function makeHudButton(label, x) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(20, 28, 52, 0.92)';
  g.fillRect(0, 0, 512, 128);
  g.strokeStyle = '#7fa2ff';
  g.lineWidth = 6;
  g.strokeRect(3, 3, 506, 122);
  g.fillStyle = '#ffffff';
  g.font = 'bold 48px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(label, 256, 66);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.36, 0.09),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true })
  );
  mesh.position.set(x, -0.28, -0.8);
  camera.add(mesh);
  return mesh;
}

const backMesh = makeHudButton('MENÚ PRINCIPAL', -0.45);
const regenMesh = makeHudButton('NUEVAS POSICIONES', 0.45);
const hudButtons = [
  { mesh: backMesh, visible: () => true, action: () => openMenu() },
  { mesh: regenMesh, visible: () => mode === 'cans', action: () => startCansRound() },
];

// Runs the action of the first visible HUD button hit by the aim ray.
function clickHudButton({ origin, dir }) {
  raycaster.set(origin, dir);
  raycaster.far = 10;
  for (const b of hudButtons) {
    if (!b.mesh.visible) continue;
    if (raycaster.intersectObject(b.mesh).length) {
      b.action();
      return true;
    }
  }
  return false;
}

// ---------- Desktop test controls (arrows/WASD move, click shoots). Not used in VR. ----------
const keys = new Set();
addEventListener('keydown', (e) => keys.add(e.code));
addEventListener('keyup', (e) => keys.delete(e.code));

function updateDesktopMove(dt) {
  const s = 2.5 * dt;
  if (keys.has('ArrowUp') || keys.has('KeyW')) player.position.z -= s;
  if (keys.has('ArrowDown') || keys.has('KeyS')) player.position.z += s;
  if (keys.has('ArrowLeft') || keys.has('KeyA')) player.position.x -= s;
  if (keys.has('ArrowRight') || keys.has('KeyD')) player.position.x += s;
  player.position.x = Math.max(-15, Math.min(15, player.position.x));
  player.position.z = Math.max(-10, Math.min(10, player.position.z));
}

addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---------- Main loop ----------
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;
  camera.getWorldPosition(headPos);

  if (!renderer.xr.isPresenting) updateDesktopMove(dt);

  if (!menuOpen && mode === 'zombies') {
    if (gameOver) {
      gameOverTimer -= dt;
      if (gameOverTimer <= 0) restart();
    } else {
      spawnTimer -= dt;
      if (spawnTimer <= 0 && aliveZombies() < CONFIG.maxZombies) {
        spawnZombie();
        spawnTimer = CONFIG.zombieSpawnInterval;
      }
    }
    updateZombies(dt, t);
  } else if (!menuOpen && mode === 'cans') {
    updateCans(dt);
  } else if (!menuOpen) {
    updateTarget(dt);
  }
  updateVomits(dt);
  updateParticles(dt);

  if (tracerTimer > 0) {
    tracerTimer -= dt;
    if (tracerTimer <= 0) tracer.visible = false;
  }
  for (const g of guns) {
    if (g.timer > 0) {
      g.timer -= dt;
      if (g.timer <= 0) g.flash.visible = false;
    }
  }
  if (flashAlpha > 0) {
    flashAlpha = Math.max(0, flashAlpha - dt * 1.8);
    flashMat.opacity = flashAlpha;
  }

  updateArms();
  updateHud();
  renderer.render(scene, camera);
});
