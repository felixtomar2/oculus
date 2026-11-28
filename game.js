import * as THREE from 'https://unpkg.com/three@0.160.0/build/three.module.js';
import { VRButton } from 'https://unpkg.com/three@0.160.0/examples/jsm/webxr/VRButton.js';

const CONFIG = {
  maxHealth: 5,
  maxDucks: 8,
  duckSpawnInterval: 1.5,
  duckSpawnX: 30,
  hunterFireInterval: 2.5,
  hunterAimTime: 1.5,
  bulletSpeed: 6,
  hitRadius: 0.35,
  gameOverDelay: 4,
  tracerDuration: 0.05,
};

const rand = (a, b) => a + Math.random() * (b - a);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(window.devicePixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.xr.enabled = true;
document.body.appendChild(renderer.domElement);
document.body.appendChild(VRButton.createButton(renderer));

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9fd8ff);
scene.fog = new THREE.Fog(0x9fd8ff, 40, 90);

const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.05, 200);
camera.position.set(0, 1.6, 0);
// The player rig moves the camera; in VR the headset pose is applied relative to it.
const player = new THREE.Group();
player.add(camera);
scene.add(player);

scene.add(new THREE.HemisphereLight(0xffffff, 0x446644, 1.2));
const sun = new THREE.DirectionalLight(0xffffff, 1.0);
sun.position.set(5, 10, 5);
scene.add(sun);

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(200, 200),
  new THREE.MeshLambertMaterial({ color: 0x3f7a3f })
);
ground.rotation.x = -Math.PI / 2;
scene.add(ground);

// Gun in the right hand.
const controller = renderer.xr.getController(0);
const grip = renderer.xr.getControllerGrip(0);
player.add(controller, grip);
const gun = new THREE.Mesh(
  new THREE.BoxGeometry(0.06, 0.08, 0.22),
  new THREE.MeshLambertMaterial({ color: 0x333333 })
);
gun.position.z = -0.1;
grip.add(gun);

const raycaster = new THREE.Raycaster();
const ducks = [];
const bullets = [];
const hunters = [];
const headPos = new THREE.Vector3();
const bulletGeo = new THREE.SphereGeometry(0.08, 8, 6);
const bulletMat = new THREE.MeshBasicMaterial({ color: 0xff8800 });
const duckMat = new THREE.MeshLambertMaterial({ color: 0xffd81a });
const beakMat = new THREE.MeshLambertMaterial({ color: 0xff7a00 });

let health = CONFIG.maxHealth;
let score = 0;
let gameOver = false;
let gameOverTimer = 0;
let spawnTimer = 0;

function makeLine(color) {
  const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -1)]);
  const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color }));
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

const tracer = makeLine(0xffff66);
let tracerTimer = 0;

// Hunters
function makeHunter(x, z) {
  const group = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.3, 0.3, 1.2, 10),
    new THREE.MeshLambertMaterial({ color: 0x7a3b1e })
  );
  body.position.y = 0.6;
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.2, 10, 8),
    new THREE.MeshLambertMaterial({ color: 0xf0c8a0 })
  );
  head.position.y = 1.4;
  group.add(body, head);
  group.position.set(x, 0, z);
  scene.add(group);

  return {
    group,
    eye: new THREE.Vector3(x, 1.4, z),
    fireTimer: rand(1, CONFIG.hunterFireInterval),
    aiming: false,
    aimTimer: 0,
    line: makeLine(0xff3333),
  };
}
hunters.push(makeHunter(-8, -14), makeHunter(8, -14));

// Ducks
function makeDuck() {
  const group = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 8), duckMat);
  body.scale.set(1.3, 0.8, 1.0);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8), duckMat);
  head.position.set(0.3, 0.25, 0);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.15, 8), beakMat);
  beak.rotation.z = -Math.PI / 2;
  beak.position.set(0.44, 0.25, 0);
  group.add(body, head, beak);
  group.userData.isDuck = true;
  return group;
}

function aliveDucks() {
  return ducks.filter((d) => !d.userData.dead).length;
}

function spawnDuck() {
  const side = Math.random() < 0.5 ? 1 : -1;
  const duck = makeDuck();
  duck.position.set(-side * CONFIG.duckSpawnX, rand(2, 5), rand(-25, -12));
  duck.rotation.y = side > 0 ? 0 : Math.PI;
  duck.userData.vx = side * rand(3, 5);
  duck.userData.bobOffset = Math.random() * 10;
  duck.userData.dead = false;
  scene.add(duck);
  ducks.push(duck);
}

function removeDuck(i) {
  scene.remove(ducks[i]);
  ducks.splice(i, 1);
}

function killDuck(duck) {
  duck.userData.dead = true;
  duck.userData.fall = 0;
  score++;
}

function findDuck(object) {
  let o = object;
  while (o && !o.userData.isDuck) o = o.parent;
  return o;
}

function updateDucks(dt, t) {
  for (let i = ducks.length - 1; i >= 0; i--) {
    const d = ducks[i];
    const u = d.userData;
    if (u.dead) {
      u.fall += dt;
      d.position.y -= 6 * dt;
      d.rotation.z += 8 * dt;
      if (u.fall > 1.2) removeDuck(i);
      continue;
    }
    d.position.x += u.vx * dt;
    d.position.y += Math.sin(t * 6 + u.bobOffset) * 0.4 * dt;
    if (Math.abs(d.position.x) > CONFIG.duckSpawnX + 5) removeDuck(i);
  }
}

// Shooting
function shoot({ origin, dir }) {
  raycaster.set(origin, dir);
  raycaster.far = 80;
  const targets = ducks.filter((d) => !d.userData.dead);
  const hits = raycaster.intersectObjects(targets, true);

  let end = origin.clone().addScaledVector(dir, 80);
  if (hits.length) {
    end = hits[0].point;
    const duck = findDuck(hits[0].object);
    if (duck && !duck.userData.dead) killDuck(duck);
  }

  setLine(tracer, origin, end);
  tracer.visible = true;
  tracerTimer = CONFIG.tracerDuration;
}

const tmpPos = new THREE.Vector3();
const tmpQuat = new THREE.Quaternion();
function getControllerAim() {
  controller.getWorldPosition(tmpPos);
  controller.getWorldQuaternion(tmpQuat);
  return { origin: tmpPos.clone(), dir: new THREE.Vector3(0, 0, -1).applyQuaternion(tmpQuat) };
}

function getCameraAim() {
  return {
    origin: camera.getWorldPosition(new THREE.Vector3()),
    dir: camera.getWorldDirection(new THREE.Vector3()),
  };
}

controller.addEventListener('selectstart', () => shoot(getControllerAim()));
renderer.domElement.addEventListener('mousedown', () => {
  if (!renderer.xr.isPresenting) shoot(getCameraAim());
});

// Hunters fire at the player's head position at the end of the aim time.
function spawnBullet(origin, target) {
  const dir = target.clone().sub(origin).normalize();
  const mesh = new THREE.Mesh(bulletGeo, bulletMat);
  mesh.position.copy(origin);
  scene.add(mesh);
  bullets.push({ mesh, dir, life: 10 });
}

function updateHunter(h, dt) {
  h.group.lookAt(headPos.x, 0, headPos.z);

  if (!h.aiming) {
    h.fireTimer -= dt;
    if (h.fireTimer <= 0) {
      h.aiming = true;
      h.aimTimer = CONFIG.hunterAimTime;
      h.fireTimer = CONFIG.hunterFireInterval;
      h.line.visible = true;
    }
    return;
  }

  // The aim line follows the player while charging; the shot locks at the end.
  setLine(h.line, h.eye, headPos);
  h.aimTimer -= dt;
  if (h.aimTimer <= 0) {
    h.aiming = false;
    h.line.visible = false;
    spawnBullet(h.eye, headPos.clone());
  }
}

function removeBullet(i) {
  scene.remove(bullets[i].mesh);
  bullets.splice(i, 1);
}

function updateBullets(dt) {
  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i];
    b.mesh.position.addScaledVector(b.dir, CONFIG.bulletSpeed * dt);
    b.life -= dt;
    if (b.mesh.position.distanceTo(headPos) < CONFIG.hitRadius) {
      damagePlayer(1);
      removeBullet(i);
    } else if (b.life <= 0) {
      removeBullet(i);
    }
  }
}

function damagePlayer(amount) {
  if (gameOver) return;
  health = Math.max(0, health - amount);
  if (health === 0) {
    gameOver = true;
    gameOverTimer = CONFIG.gameOverDelay;
    for (const h of hunters) {
      h.aiming = false;
      h.line.visible = false;
    }
  }
}

function restart() {
  for (let i = ducks.length - 1; i >= 0; i--) removeDuck(i);
  for (let i = bullets.length - 1; i >= 0; i--) removeBullet(i);
  score = 0;
  health = CONFIG.maxHealth;
  gameOver = false;
  spawnTimer = 0;
}

// HUD drawn on a plane attached to the camera so it is visible in VR.
const hudCanvas = document.createElement('canvas');
hudCanvas.width = 512;
hudCanvas.height = 128;
const hudCtx = hudCanvas.getContext('2d');
const hudTexture = new THREE.CanvasTexture(hudCanvas);
const hud = new THREE.Mesh(
  new THREE.PlaneGeometry(0.6, 0.15),
  new THREE.MeshBasicMaterial({ map: hudTexture, transparent: true })
);
hud.position.set(0, 0.25, -0.8);
camera.add(hud);

let hudText = '';
function updateHud() {
  const text = `Patos: ${score}   Vida: ${health}` + (gameOver ? '   ¡Te han abatido!' : '');
  if (text === hudText) return;
  hudText = text;
  hudCtx.fillStyle = 'rgba(0,0,0,0.5)';
  hudCtx.fillRect(0, 0, 512, 128);
  hudCtx.fillStyle = '#ffffff';
  hudCtx.font = 'bold 38px sans-serif';
  hudCtx.textAlign = 'center';
  hudCtx.textBaseline = 'middle';
  hudCtx.fillText(text, 256, 64);
  hudTexture.needsUpdate = true;
}

// Desktop test controls (arrows/WASD move, click shoots). Not used in VR.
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

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;
  camera.getWorldPosition(headPos);

  if (!renderer.xr.isPresenting) updateDesktopMove(dt);

  if (gameOver) {
    gameOverTimer -= dt;
    if (gameOverTimer <= 0) restart();
  } else {
    spawnTimer -= dt;
    if (spawnTimer <= 0 && aliveDucks() < CONFIG.maxDucks) {
      spawnDuck();
      spawnTimer = CONFIG.duckSpawnInterval;
    }
    for (const h of hunters) updateHunter(h, dt);
  }

  updateDucks(dt, t);
  updateBullets(dt);

  if (tracerTimer > 0) {
    tracerTimer -= dt;
    if (tracerTimer <= 0) tracer.visible = false;
  }

  updateHud();
  renderer.render(scene, camera);
});
