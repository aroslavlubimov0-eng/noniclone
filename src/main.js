import "./style.css";
import * as THREE from "three";
import * as CANNON from "cannon-es";

const canvas = document.querySelector("#game-canvas");
const menuScreen = document.querySelector("#menu-screen");
const pauseScreen = document.querySelector("#pause-screen");
const completeScreen = document.querySelector("#complete-screen");
const regrabLabel = document.querySelector("#regrab-count");
const levelNameLabel = document.querySelector("#level-name");
const toast = document.querySelector("#toast");

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.8));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x55b9ee);
scene.fog = new THREE.Fog(0x75c9f3, 32, 115);

const camera = new THREE.PerspectiveCamera(54, window.innerWidth / window.innerHeight, 0.1, 180);
camera.position.set(3.8, 7.3, 14);
camera.lookAt(0, 3, 0);

scene.add(new THREE.HemisphereLight(0xdff5ff, 0x8c8170, 2.0));
const sun = new THREE.DirectionalLight(0xfff4dd, 3.2);
sun.position.set(-7, 15, 9);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -35;
sun.shadow.camera.right = 35;
sun.shadow.camera.top = 30;
sun.shadow.camera.bottom = -24;
sun.shadow.bias = -0.00015;
scene.add(sun);

const world = new CANNON.World({
  gravity: new CANNON.Vec3(0, -9.82, 0),
  allowSleep: true
});
world.broadphase = new CANNON.SAPBroadphase(world);
world.solver.iterations = 14;
world.defaultContactMaterial.friction = 0.68;
world.defaultContactMaterial.restitution = 0.025;

const physicsMaterial = new CANNON.Material("ragdoll");
const floorMaterial = new CANNON.Material("floor");
world.addContactMaterial(new CANNON.ContactMaterial(physicsMaterial, floorMaterial, {
  friction: 0.78,
  restitution: 0.02
}));

const palette = {
  concrete: new THREE.MeshStandardMaterial({ color: 0xd8d2c4, roughness: 0.94 }),
  concreteTop: new THREE.MeshStandardMaterial({ color: 0xf1eddf, roughness: 0.86 }),
  steel: new THREE.MeshStandardMaterial({ color: 0x737b7d, metalness: 0.68, roughness: 0.34 }),
  body: new THREE.MeshStandardMaterial({ color: 0x454c4c, metalness: 0.44, roughness: 0.45 }),
  joint: new THREE.MeshStandardMaterial({ color: 0x747c79, metalness: 0.46, roughness: 0.38 }),
  red: new THREE.MeshStandardMaterial({ color: 0xf35c54, roughness: 0.92 }),
  goal: new THREE.MeshStandardMaterial({ color: 0xffbd59, emissive: 0x5d2800, roughness: 0.44 })
};

let environmentBodies = [];
let environmentMeshes = [];
let barAnchors = [];
let ragdoll = null;
let gripConstraint = null;
let selectedLevel = 0;
let regrabs = 0;
let isRunning = false;
let isPaused = true;
let completed = false;
let pose = null;
let gripCooldown = 0;
let toastTimer = 0;
let previousTime = performance.now();

const levels = [
  {
    name: "Тренировка",
    subtitle: "Первые захваты",
    goal: 17,
    platforms: [
      [-2.0, 1.05, 0, 2.8, 2.1, 2.7],
      [4.1, 1.55, 0, 2.2, 3.1, 2.4],
      [9.4, 1.2, 0, 2.8, 2.4, 2.8],
      [14.2, 2.15, 0, 2.4, 4.3, 2.5]
    ],
    bars: [
      [-0.62, 5.02, 2.6],
      [3.15, 5.62, 2.4],
      [7.6, 5.05, 2.8],
      [12.4, 6.0, 2.7],
      [16.5, 5.55, 2.4]
    ]
  },
  {
    name: "Крыши",
    subtitle: "Прыжки между зданиями",
    goal: 22,
    platforms: [
      [-2.0, 1.05, 0, 2.8, 2.1, 2.7],
      [4.2, 1.55, 0, 2.6, 3.1, 3.1],
      [9.5, 2.05, 0, 2.7, 4.1, 2.8],
      [15.2, 1.35, 0, 3.1, 2.7, 3.3],
      [21.0, 2.25, 0, 2.9, 4.5, 3.0]
    ],
    bars: [
      [-0.62, 5.02, 2.6],
      [3.05, 6.1, 2.5],
      [8.15, 7.0, 2.6],
      [13.35, 5.9, 2.7],
      [19.25, 7.0, 2.7],
      [22.1, 5.8, 2.5]
    ]
  },
  {
    name: "Башни",
    subtitle: "Высота и точность",
    goal: 26,
    platforms: [
      [-2.0, 1.05, 0, 2.8, 2.1, 2.7],
      [4.5, 2.0, 0, 2.2, 4.0, 2.3],
      [9.1, 1.15, 0, 2.5, 2.3, 2.5],
      [14.5, 2.55, 0, 2.1, 5.1, 2.2],
      [20.0, 1.65, 0, 2.7, 3.3, 2.7],
      [26.0, 2.25, 0, 2.7, 4.5, 2.7]
    ],
    bars: [
      [-0.62, 5.02, 2.6],
      [3.0, 6.4, 2.5],
      [7.9, 5.7, 2.6],
      [12.8, 7.35, 2.5],
      [18.0, 6.0, 2.8],
      [23.9, 7.2, 2.7],
      [27.7, 6.0, 2.5]
    ]
  }
];

function addStaticBox(x, y, z, width, height, depth, material, isFloor = false) {
  const shape = new CANNON.Box(new CANNON.Vec3(width / 2, height / 2, depth / 2));
  const body = new CANNON.Body({
    mass: 0,
    shape,
    position: new CANNON.Vec3(x, y, z),
    material: isFloor ? floorMaterial : physicsMaterial
  });
  body.collisionFilterGroup = 1;
  body.collisionFilterMask = 2;
  world.addBody(body);
  environmentBodies.push(body);

  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
  mesh.position.set(x, y, z);
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  scene.add(mesh);
  environmentMeshes.push(mesh);
  return body;
}

function addPlatform([x, y, z, width, height, depth]) {
  addStaticBox(x, y, z, width, height, depth, palette.concrete);
  const top = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.985, 0.075, depth * 0.985),
    palette.concreteTop
  );
  top.position.set(x, y + height / 2 + 0.038, z);
  top.castShadow = true;
  top.receiveShadow = true;
  scene.add(top);
  environmentMeshes.push(top);
}

function addBar(x, y, length) {
  const barBody = new CANNON.Body({
    mass: 0,
    shape: new CANNON.Box(new CANNON.Vec3(length / 2, 0.075, 0.075)),
    position: new CANNON.Vec3(x, y, 0),
    material: physicsMaterial
  });
  barBody.collisionFilterGroup = 1;
  barBody.collisionFilterMask = 2;
  world.addBody(barBody);
  environmentBodies.push(barBody);

  const rod = new THREE.Mesh(
    new THREE.CylinderGeometry(0.072, 0.072, length, 14),
    palette.steel
  );
  rod.rotation.z = Math.PI / 2;
  rod.position.set(x, y, 0);
  rod.castShadow = true;
  scene.add(rod);
  environmentMeshes.push(rod);

  barAnchors.push({
    body: barBody,
    point: new CANNON.Vec3(x, y, 0),
    x,
    y,
    length
  });
}

function addGoal(x) {
  const postGeometry = new THREE.BoxGeometry(0.16, 3.3, 0.18);
  for (const z of [-1.25, 1.25]) {
    const post = new THREE.Mesh(postGeometry, palette.goal);
    post.position.set(x, 1.65, z);
    post.castShadow = true;
    scene.add(post);
    environmentMeshes.push(post);
  }
  const cap = new THREE.Mesh(
    new THREE.BoxGeometry(2.65, 0.15, 0.18),
    palette.goal
  );
  cap.position.set(x, 3.25, 0);
  scene.add(cap);
  environmentMeshes.push(cap);
}

function addClouds() {
  const cloudMaterial = new THREE.MeshBasicMaterial({ color: 0xe9f8ff, transparent: true, opacity: 0.68 });
  const cloudSets = [
    [-5, 10.5, -12, 1.2], [3, 12.5, -15, 1.0], [10, 10.8, -14, 1.35],
    [18, 12.8, -17, 1.2], [25, 10.3, -15, 1.0], [33, 12, -18, 1.4]
  ];
  for (const [x, y, z, scale] of cloudSets) {
    const group = new THREE.Group();
    for (let i = 0; i < 4; i += 1) {
      const puff = new THREE.Mesh(
        new THREE.SphereGeometry(0.62 * scale, 12, 9),
        cloudMaterial
      );
      puff.scale.set(1.7, 0.55, 0.7);
      puff.position.set((i - 1.5) * 0.75 * scale, Math.sin(i * 1.8) * 0.13, 0);
      group.add(puff);
    }
    group.position.set(x, y, z);
    scene.add(group);
    environmentMeshes.push(group);
  }
}

function clearLevel() {
  releaseGrip();
  for (const body of environmentBodies) world.removeBody(body);
  for (const mesh of environmentMeshes) scene.remove(mesh);
  environmentBodies = [];
  environmentMeshes = [];
  barAnchors = [];
  if (ragdoll) {
    for (const constraint of ragdoll.constraints) world.removeConstraint(constraint);
    for (const body of ragdoll.bodies) world.removeBody(body);
    for (const part of ragdoll.parts) scene.remove(part.mesh);
  }
  ragdoll = null;
}

function buildLevel(index) {
  clearLevel();
  const level = levels[index];

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(240, 42), palette.red);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(8, -0.09, 0);
  ground.receiveShadow = true;
  scene.add(ground);
  environmentMeshes.push(ground);
  addStaticBox(8, -0.38, 0, 240, 0.55, 42, palette.red, true);

  for (const platform of level.platforms) addPlatform(platform);
  for (const bar of level.bars) addBar(...bar);
  addGoal(level.goal);
  addClouds();
  spawnRagdoll();
  camera.position.set(-0.2, 7.4, 14.5);
  camera.lookAt(-1.0, 3.0, 0);
  regrabs = 0;
  regrabLabel.textContent = "0";
}

function makePart(body, geometry, material) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  scene.add(mesh);
  ragdoll.parts.push({ body, mesh });
  ragdoll.bodies.push(body);
  return body;
}

function makeBoxPart(position, halfExtents, mass, material) {
  const body = new CANNON.Body({
    mass,
    shape: new CANNON.Box(new CANNON.Vec3(...halfExtents)),
    position: new CANNON.Vec3(...position),
    material: physicsMaterial,
    linearDamping: 0.055,
    angularDamping: 0.17
  });
  body.collisionFilterGroup = 2;
  body.collisionFilterMask = 1;
  body.allowSleep = false;
  world.addBody(body);
  return makePart(
    body,
    new THREE.BoxGeometry(halfExtents[0] * 2, halfExtents[1] * 2, halfExtents[2] * 2),
    material
  );
}

function makeSpherePart(position, radius, mass, material) {
  const body = new CANNON.Body({
    mass,
    shape: new CANNON.Sphere(radius),
    position: new CANNON.Vec3(...position),
    material: physicsMaterial,
    linearDamping: 0.06,
    angularDamping: 0.18
  });
  body.collisionFilterGroup = 2;
  body.collisionFilterMask = 1;
  body.allowSleep = false;
  world.addBody(body);
  return makePart(body, new THREE.SphereGeometry(radius, 18, 14), material);
}

function makeLimb(start, end, radius, mass, material) {
  const a = new CANNON.Vec3(...start);
  const b = new CANNON.Vec3(...end);
  const direction = b.vsub(a);
  const length = direction.length();
  const middle = a.vadd(b).scale(0.5);
  const body = new CANNON.Body({
    mass,
    shape: new CANNON.Box(new CANNON.Vec3(radius, length / 2, radius)),
    position: middle,
    material: physicsMaterial,
    linearDamping: 0.055,
    angularDamping: 0.16
  });
  body.quaternion.setFromVectors(new CANNON.Vec3(0, 1, 0), direction.unit());
  body.collisionFilterGroup = 2;
  body.collisionFilterMask = 1;
  body.allowSleep = false;
  world.addBody(body);

  const capsule = new THREE.CapsuleGeometry(radius, Math.max(0.04, length - 2 * radius), 5, 10);
  return makePart(body, capsule, material);
}

function join(bodyA, bodyB, worldPoint) {
  const point = new CANNON.Vec3(...worldPoint);
  const pivotA = bodyA.pointToLocalFrame(point);
  const pivotB = bodyB.pointToLocalFrame(point);
  const joint = new CANNON.PointToPointConstraint(bodyA, pivotA, bodyB, pivotB, 90000);
  joint.collideConnected = false;
  world.addConstraint(joint);
  ragdoll.constraints.push(joint);
}

function attachToBar(hand, bar, countAsRegrab = true) {
  if (gripConstraint || !hand || !bar) return;
  const handPoint = hand.position;
  const anchor = new CANNON.Vec3(
    Math.max(bar.x - bar.length * 0.48, Math.min(bar.x + bar.length * 0.48, handPoint.x)),
    bar.y,
    0
  );
  const pivotHand = hand.pointToLocalFrame(handPoint);
  const pivotBar = bar.body.pointToLocalFrame(anchor);
  gripConstraint = new CANNON.PointToPointConstraint(hand, pivotHand, bar.body, pivotBar, 160000);
  gripConstraint.collideConnected = false;
  world.addConstraint(gripConstraint);
  ragdoll.grabbedHand = hand;
  gripCooldown = 0.42;
  if (countAsRegrab) {
    regrabs += 1;
    regrabLabel.textContent = String(regrabs);
    showToast("ЗАХВАТ!");
  }
}

function releaseGrip() {
  if (!gripConstraint) return;
  world.removeConstraint(gripConstraint);
  gripConstraint = null;
  if (ragdoll?.grabbedHand) {
    ragdoll.grabbedHand.applyImpulse(new CANNON.Vec3(1.05, 0.65, 0), ragdoll.grabbedHand.position);
  }
  if (ragdoll) ragdoll.grabbedHand = null;
  gripCooldown = 0.22;
}

function spawnRagdoll() {
  ragdoll = { bodies: [], parts: [], constraints: [], grabbedHand: null };

  const x = -1.7;
  const head = makeSpherePart([x, 4.48, 0], 0.27, 1.0, palette.joint);
  const torso = makeBoxPart([x, 3.63, 0], [0.29, 0.47, 0.18], 4.2, palette.body);
  const pelvis = makeBoxPart([x, 3.3, 0], [0.31, 0.2, 0.2], 2.3, palette.body);

  const rUpperArm = makeLimb([x + 0.29, 4.0, 0], [x + 0.68, 4.34, 0], 0.12, 0.85, palette.body);
  const rForearm = makeLimb([x + 0.68, 4.34, 0], [x + 1.06, 4.73, 0], 0.105, 0.65, palette.body);
  const rightHand = makeSpherePart([x + 1.06, 4.73, 0], 0.145, 0.34, palette.joint);

  const lUpperArm = makeLimb([x - 0.29, 4.0, 0], [x - 0.66, 4.34, 0], 0.12, 0.85, palette.body);
  const lForearm = makeLimb([x - 0.66, 4.34, 0], [x - 0.98, 4.7, 0], 0.105, 0.65, palette.body);
  const leftHand = makeSpherePart([x - 0.98, 4.7, 0], 0.145, 0.34, palette.joint);

  const rThigh = makeLimb([x + 0.2, 3.1, 0], [x + 0.28, 2.67, 0], 0.16, 1.25, palette.body);
  const rShin = makeLimb([x + 0.28, 2.25, 0], [x + 0.3, 2.36, 0], 0.125, 0.85, palette.body);
  const rFoot = makeSpherePart([x + 0.3, 2.26, 0], 0.15, 0.42, palette.joint);

  const lThigh = makeLimb([x - 0.2, 2.78, 0], [x - 0.28, 2.25, 0], 0.16, 1.25, palette.body);
  const lShin = makeLimb([x - 0.28, 2.25, 0], [x - 0.3, 1.88, 0], 0.125, 0.85, palette.body);
  const lFoot = makeSpherePart([x - 0.3, 1.78, 0], 0.15, 0.42, palette.joint);

  join(torso, head, [x, 4.14, 0]);
  join(torso, pelvis, [x, 3.3, 0]);
  join(torso, rUpperArm, [x + 0.29, 4.0, 0]);
  join(rUpperArm, rForearm, [x + 0.68, 4.34, 0]);
  join(rForearm, rightHand, [x + 1.06, 4.73, 0]);
  join(torso, lUpperArm, [x - 0.29, 4.0, 0]);
  join(lUpperArm, lForearm, [x - 0.66, 4.34, 0]);
  join(lForearm, leftHand, [x - 0.98, 4.7, 0]);
  join(pelvis, rThigh, [x + 0.2, 3.1, 0]);
  join(rThigh, rShin, [x + 0.28, 2.67, 0]);
  join(rShin, rFoot, [x + 0.3, 2.36, 0]);
  join(pelvis, lThigh, [x - 0.2, 2.78, 0]);
  join(lThigh, lShin, [x - 0.28, 2.25, 0]);
  join(lShin, lFoot, [x - 0.3, 1.88, 0]);

  ragdoll.torso = torso;
  ragdoll.pelvis = pelvis;
  ragdoll.rightHand = rightHand;
  ragdoll.leftHand = leftHand;
  ragdoll.upperArms = [rUpperArm, lUpperArm];
  ragdoll.thighs = [rThigh, lThigh];
  ragdoll.shins = [rShin, lShin];

  const firstBar = barAnchors[0];
  attachToBar(rightHand, firstBar, false);
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("visible");
  toastTimer = 1.15;
}

function chooseLevel(index) {
  selectedLevel = Math.max(0, Math.min(levels.length - 1, index));
  document.querySelectorAll(".map-card").forEach((card) => {
    card.classList.toggle("selected", Number(card.dataset.level) === selectedLevel);
  });
}

function startLevel(index) {
  chooseLevel(index);
  buildLevel(selectedLevel);
  isRunning = true;
  isPaused = false;
  completed = false;
  pose = null;
  gripCooldown = 0;
  menuScreen.classList.add("hidden");
  pauseScreen.classList.add("hidden");
  completeScreen.classList.add("hidden");
  levelNameLabel.textContent = levels[selectedLevel].name;
  document.querySelector(".hud").classList.add("active");
  document.querySelector(".touch-controls").classList.add("active");
  showToast(levels[selectedLevel].subtitle.toUpperCase());
}

function pauseGame() {
  if (!isRunning || completed) return;
  isPaused = true;
  pose = null;
  pauseScreen.classList.remove("hidden");
  document.querySelector(".touch-controls").classList.remove("active");
}

function resumeGame() {
  if (!isRunning || completed) return;
  isPaused = false;
  pauseScreen.classList.add("hidden");
  document.querySelector(".touch-controls").classList.add("active");
}

function returnToMenu() {
  isPaused = true;
  isRunning = false;
  pose = null;
  clearLevel();
  pauseScreen.classList.add("hidden");
  completeScreen.classList.add("hidden");
  menuScreen.classList.remove("hidden");
  document.querySelector(".touch-controls").classList.remove("active");
  document.querySelector(".hud").classList.remove("active");
}

function finishLevel() {
  if (completed) return;
  completed = true;
  isPaused = true;
  pose = null;
  document.querySelector(".touch-controls").classList.remove("active");
  document.querySelector("#complete-copy").textContent =
    `Захватов: ${regrabs}. Карта «${levels[selectedLevel].name}» покорена.`;
  document.querySelector("#next-button").textContent =
    selectedLevel === levels.length - 1 ? "СЫГРАТЬ ЕЩЁ РАЗ ↻" : "СЛЕДУЮЩАЯ КАРТА →";
  completeScreen.classList.remove("hidden");
}

function resetCurrentLevel() {
  if (!isRunning) return;
  buildLevel(selectedLevel);
  isPaused = false;
  completed = false;
  pauseScreen.classList.add("hidden");
  completeScreen.classList.add("hidden");
  document.querySelector(".touch-controls").classList.add("active");
  showToast("СБРОС");
}

function setPose(nextPose) {
  pose = nextPose;
}

function updatePhysics(dt) {
  if (!ragdoll) return;

  if (gripCooldown > 0) gripCooldown = Math.max(0, gripCooldown - dt);

  if (pose === "arch") {
    ragdoll.torso.applyTorque(new CANNON.Vec3(0, 0, -23));
    ragdoll.pelvis.applyTorque(new CANNON.Vec3(0, 0, -8));
    for (const thigh of ragdoll.thighs) {
      thigh.applyForce(new CANNON.Vec3(-1.2, -1.5, 0), thigh.position);
    }
  } else if (pose === "tuck") {
    ragdoll.torso.applyTorque(new CANNON.Vec3(0, 0, 20));
    ragdoll.pelvis.applyTorque(new CANNON.Vec3(0, 0, 11));
    for (const part of [...ragdoll.thighs, ...ragdoll.shins]) {
      part.applyForce(new CANNON.Vec3(0, 11, 0), part.position);
    }
  }

  if (!gripConstraint && gripCooldown <= 0) {
    const hands = [ragdoll.rightHand, ragdoll.leftHand];
    let best = null;
    let bestDistance = 0.52;
    for (const hand of hands) {
      for (const bar of barAnchors) {
        const point = new CANNON.Vec3(
          Math.max(bar.x - bar.length * 0.48, Math.min(bar.x + bar.length * 0.48, hand.position.x)),
          bar.y,
          0
        );
        const distance = hand.position.distanceTo(point);
        if (distance < bestDistance) {
          bestDistance = distance;
          best = { hand, bar };
        }
      }
    }
    if (best) attachToBar(best.hand, best.bar, true);
  }

  world.step(1 / 60, Math.min(dt, 0.05), 3);
  for (const part of ragdoll.parts) {
    part.mesh.position.copy(part.body.position);
    part.mesh.quaternion.copy(part.body.quaternion);
  }

  const playerPosition = ragdoll.torso.position;
  const desiredCamera = new THREE.Vector3(playerPosition.x + 4.6, playerPosition.y + 3.7, 13.5);
  camera.position.lerp(desiredCamera, 1 - Math.pow(0.001, dt));
  camera.lookAt(playerPosition.x + 1.15, playerPosition.y + 1.05, 0);

  if (playerPosition.x >= levels[selectedLevel].goal && playerPosition.y > 0.25) {
    finishLevel();
  } else if (playerPosition.y < -3.4) {
    showToast("УПАЛ! ПОВТОР");
    resetCurrentLevel();
  }
}

function bindHoldButton(id, nextPose) {
  const button = document.querySelector(id);
  const start = (event) => {
    event.preventDefault();
    if (!isRunning || isPaused) return;
    button.classList.add("pressed");
    setPose(nextPose);
  };
  const end = (event) => {
    event.preventDefault();
    button.classList.remove("pressed");
    if (pose === nextPose) setPose(null);
  };
  button.addEventListener("pointerdown", start);
  button.addEventListener("pointerup", end);
  button.addEventListener("pointercancel", end);
  button.addEventListener("pointerleave", end);
  button.addEventListener("contextmenu", (event) => event.preventDefault());
}

document.querySelectorAll(".map-card").forEach((card) => {
  card.addEventListener("click", () => chooseLevel(Number(card.dataset.level)));
});
document.querySelector("#play-button").addEventListener("click", () => startLevel(selectedLevel));
document.querySelector("#pause-button").addEventListener("click", pauseGame);
document.querySelector("#resume-button").addEventListener("click", resumeGame);
document.querySelector("#restart-button").addEventListener("click", resetCurrentLevel);
document.querySelector("#menu-button").addEventListener("click", returnToMenu);
document.querySelector("#complete-menu-button").addEventListener("click", returnToMenu);
document.querySelector("#next-button").addEventListener("click", () => {
  startLevel((selectedLevel + 1) % levels.length);
});
document.querySelector("#let-go").addEventListener("pointerdown", (event) => {
  event.preventDefault();
  if (isRunning && !isPaused) releaseGrip();
});
document.querySelector("#reset-touch").addEventListener("click", resetCurrentLevel);
bindHoldButton("#arch", "arch");
bindHoldButton("#tuck", "tuck");

window.addEventListener("keydown", (event) => {
  if (event.repeat) return;
  if (event.code === "Escape" || event.code === "KeyP") {
    if (isPaused) resumeGame();
    else pauseGame();
  }
  if (event.code === "Digit1" || event.code === "Digit2" || event.code === "Digit3") {
    const nextLevel = Number(event.code.slice(-1)) - 1;
    chooseLevel(nextLevel);
    if (isRunning) startLevel(nextLevel);
    return;
  }
  if (!isRunning || isPaused) return;
  if (event.code === "Space") {
    event.preventDefault();
    releaseGrip();
  } else if (event.code === "KeyA" || event.code === "ArrowLeft") {
    setPose("arch");
  } else if (event.code === "KeyD" || event.code === "ArrowRight") {
    setPose("tuck");
  } else if (event.code === "KeyR") {
    resetCurrentLevel();
  }
});
window.addEventListener("keyup", (event) => {
  if (event.code === "KeyA" || event.code === "ArrowLeft" || event.code === "KeyD" || event.code === "ArrowRight") {
    pose = null;
  }
  if (event.code === "Space") event.preventDefault();
});

window.addEventListener("resize", () => {
  const width = window.innerWidth;
  const height = window.innerHeight;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.8));
});

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min((now - previousTime) / 1000, 0.05);
  previousTime = now;

  if (isRunning && !isPaused && !completed) updatePhysics(dt);
  if (toastTimer > 0) {
    toastTimer -= dt;
    if (toastTimer <= 0) toast.classList.remove("visible");
  }
  renderer.render(scene, camera);
}

requestAnimationFrame(animate);
