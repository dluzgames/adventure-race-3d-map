import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createMaterials, buildObstacle3DModel, buildInstancedForest, updateObstacles3D } from './obstacles3d.js';

const MAP_W = 2048;
const MAP_H = 1366;
const WORLD_W = 90;
const WORLD_D = WORLD_W * (MAP_H / MAP_W); // 60.02
const MAX_HEIGHT = 11.5;

const container = document.getElementById('canvas-container');
const pinsLayer = document.getElementById('pins-layer');
const loadingEl = document.getElementById('loading-screen');
const hintEl = document.getElementById('hint-badge');

// Scene + Warm Sunset Atmosphere
const scene = new THREE.Scene();
scene.background = new THREE.Color('#0c0f14');
scene.fog = new THREE.FogExp2('#0e1217', 0.0062);

const camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.2, 400);
camera.position.set(0, 46, 56);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
container.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.065;
controls.maxPolarAngle = Math.PI * 0.44;
controls.minPolarAngle = 0.22;
controls.minDistance = 12;
controls.maxDistance = 118;
controls.target.set(0, 1.5, 2);

// Golden-hour outdoor lighting
const hemi = new THREE.HemisphereLight('#ffd8b0', '#18241d', 1.25);
scene.add(hemi);

const sun = new THREE.DirectionalLight('#fff0d8', 1.9);
sun.position.set(-45, 55, -35);
scene.add(sun);

const rim = new THREE.DirectionalLight('#ff8438', 0.65);
rim.position.set(42, 24, 38);
scene.add(rim);

// Ground pedestal skirt so edges feel grounded in 3D space
const skirtGeo = new THREE.PlaneGeometry(420, 420);
const skirtMat = new THREE.MeshStandardMaterial({ color: '#0a0d11', roughness: 0.96, metalness: 0.0 });
const skirt = new THREE.Mesh(skirtGeo, skirtMat);
skirt.rotation.x = -Math.PI / 2;
skirt.position.y = -0.35;
scene.add(skirt);

// State
let courseData = null;
let obstacles = [];
let heightPixels = null;
let hmW = 0;
let hmH = 0;
let activeIndex = -1;
let hoveredIndex = -1;
let activeSector = 'all';
let pinElements = [];
let obstacle3DItems = [];
let beaconGroup = null;
let beaconRing = null;
let beaconOuter = null;
let routeCurve = null;
let runnerOrb = null;
let embers = null;

// Smooth Camera Tween
let camAnim = null;
function flyCameraTo(targetPos, camPos, durationMs = 900) {
  camAnim = {
    startTime: performance.now(),
    duration: durationMs,
    fromCam: camera.position.clone(),
    toCam: camPos.clone(),
    fromTarget: controls.target.clone(),
    toTarget: targetPos.clone(),
  };
}

function easeOutExpo(t) {
  return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
}

// Convert 2048x1366 pixel coord -> 3D world position on displaced terrain
function mapToWorld(px, py, yOffset = 0) {
  const u = px / MAP_W;
  const v = py / MAP_H;
  const wx = (u - 0.5) * WORLD_W;
  const wz = (v - 0.5) * WORLD_D;
  let wy = 0;
  if (heightPixels && hmW > 0) {
    const hx = Math.max(0, Math.min(hmW - 1, Math.round(u * (hmW - 1))));
    const hy = Math.max(0, Math.min(hmH - 1, Math.round(v * (hmH - 1))));
    const val = heightPixels[(hy * hmW + hx) * 4] / 255;
    wy = val * MAX_HEIGHT;
  }
  return new THREE.Vector3(wx, wy + yOffset, wz);
}

async function loadImagePixels(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0);
      resolve({ data: ctx.getImageData(0, 0, img.width, img.height).data, w: img.width, h: img.height });
    };
    img.onerror = reject;
    img.src = url;
  });
}

function createTerrain(colorTex, dispTex) {
  const geo = new THREE.PlaneGeometry(WORLD_W, WORLD_D, 192, 128);
  geo.rotateX(-Math.PI / 2);

  // Displace vertices directly on CPU for exact pin alignment & crisp normals
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const u = (x / WORLD_W) + 0.5;
    const v = (z / WORLD_D) + 0.5;
    const hx = Math.max(0, Math.min(hmW - 1, Math.round(u * (hmW - 1))));
    const hy = Math.max(0, Math.min(hmH - 1, Math.round(v * (hmH - 1))));
    const hVal = heightPixels[(hy * hmW + hx) * 4] / 255;
    pos.setY(i, hVal * MAX_HEIGHT);
  }
  geo.computeVertexNormals();

  colorTex.colorSpace = THREE.SRGBColorSpace;
  colorTex.anisotropy = renderer.capabilities.getMaxAnisotropy();

  const mat = new THREE.MeshStandardMaterial({
    map: colorTex,
    roughness: 0.86,
    metalness: 0.04,
  });
  const mesh = new THREE.Mesh(geo, mat);
  scene.add(mesh);

  // Subtle rim border plinth around the 3D terrain slab
  const borderGeo = new THREE.BoxGeometry(WORLD_W + 0.8, 1.4, WORLD_D + 0.8);
  const borderMat = new THREE.MeshStandardMaterial({ color: '#141920', roughness: 0.9, metalness: 0.15 });
  const border = new THREE.Mesh(borderGeo, borderMat);
  border.position.y = -0.7;
  scene.add(border);
}

function createRoute3D() {
  const pts = obstacles.map((o) => mapToWorld(o.x, o.y, 0.55));
  routeCurve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.35);

  // Core luminous amber route tube
  const tubeGeo = new THREE.TubeGeometry(routeCurve, 340, 0.22, 10, false);
  const tubeMat = new THREE.MeshStandardMaterial({
    color: '#ff7a22',
    emissive: '#ff5d0a',
    emissiveIntensity: 1.55,
    roughness: 0.25,
    metalness: 0.1,
  });
  const tube = new THREE.Mesh(tubeGeo, tubeMat);
  scene.add(tube);

  // Soft wider outer halo tube
  const haloGeo = new THREE.TubeGeometry(routeCurve, 260, 0.48, 8, false);
  const haloMat = new THREE.MeshBasicMaterial({
    color: '#ff7a22',
    transparent: true,
    opacity: 0.22,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  scene.add(new THREE.Mesh(haloGeo, haloMat));

  // Runner energy orb zipping along the course
  const orbGeo = new THREE.SphereGeometry(0.55, 20, 20);
  const orbMat = new THREE.MeshBasicMaterial({ color: '#fff3d6' });
  runnerOrb = new THREE.Mesh(orbGeo, orbMat);
  const orbLight = new THREE.PointLight('#ff8428', 4.5, 16);
  runnerOrb.add(orbLight);
  scene.add(runnerOrb);

  // Build full 3D PBR diorama structures for ALL 25 waypoints + instanced Cerrado forest!
  const mats = createMaterials();
  obstacle3DItems = obstacles.map((o, idx) => {
    const base = mapToWorld(o.x, o.y, 0.14);
    const { group, anim } = buildObstacle3DModel(o, mats);
    group.position.copy(base);
    group.userData.obstacleIndex = idx;
    group.traverse((child) => {
      if (child.isMesh) child.userData.obstacleIndex = idx;
    });
    scene.add(group);
    o._pos3D = base;
    o._labelPos3D = new THREE.Vector3(base.x, base.y + 4.2, base.z);
    return { group, anim, basePos: base.clone(), pop: 0 };
  });

  buildInstancedForest(scene, obstacles, mapToWorld, MAP_W, MAP_H);

  // Small 3D ground waypoint rings under each 3D structure
  const ringGeo = new THREE.RingGeometry(0.9, 1.25, 28);
  ringGeo.rotateX(-Math.PI / 2);

  obstacles.forEach((o) => {
    const base = o._pos3D;
    const ringMat = new THREE.MeshBasicMaterial({
      color: o.num === 'START' || o.num === 'FIM' ? '#ffffff' : '#ff7b24',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.set(base.x, base.y + 0.08, base.z);
    scene.add(ring);
  });

  // Active Obstacle Pulsing 3D Beacon
  beaconGroup = new THREE.Group();
  beaconGroup.visible = false;

  const bInnerGeo = new THREE.RingGeometry(1.15, 1.48, 48);
  bInnerGeo.rotateX(-Math.PI / 2);
  beaconRing = new THREE.Mesh(bInnerGeo, new THREE.MeshBasicMaterial({
    color: '#fff6e8', side: THREE.DoubleSide, transparent: true, opacity: 0.95,
  }));
  beaconGroup.add(beaconRing);

  const bOuterGeo = new THREE.RingGeometry(1.75, 2.35, 48);
  bOuterGeo.rotateX(-Math.PI / 2);
  beaconOuter = new THREE.Mesh(bOuterGeo, new THREE.MeshBasicMaterial({
    color: '#ff6a1a', side: THREE.DoubleSide, transparent: true, opacity: 0.72,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  beaconGroup.add(beaconOuter);

  const beamGeo = new THREE.CylinderGeometry(0.18, 0.85, 8.5, 20, 1, true);
  const beamMat = new THREE.MeshBasicMaterial({
    color: '#ff7a22', transparent: true, opacity: 0.16,
    side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const beam = new THREE.Mesh(beamGeo, beamMat);
  beam.position.y = 4.25;
  beaconGroup.add(beam);

  scene.add(beaconGroup);
}

function createAtmosphericEmbers() {
  const count = 140;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * WORLD_W * 1.1;
    positions[i * 3 + 1] = 2 + Math.random() * 18;
    positions[i * 3 + 2] = (Math.random() - 0.5) * WORLD_D * 1.1;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color: '#ffb070',
    size: 0.32,
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  embers = new THREE.Points(geo, mat);
  scene.add(embers);
}

// Build Projected Interactive Pins
function buildPins() {
  pinsLayer.innerHTML = '';
  pinElements = obstacles.map((o, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'map-pin';
    btn.innerHTML = `<span class="pin-num">${o.num}</span><span class="pin-name">${o.title}</span>`;
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      stopTour();
      selectObstacle(idx, true);
    });
    btn.addEventListener('mouseenter', () => { hoveredIndex = idx; });
    btn.addEventListener('mouseleave', () => { if (hoveredIndex === idx) hoveredIndex = -1; });
    pinsLayer.appendChild(btn);
    return btn;
  });

  // Also allow clicking directly on any 3D obstacle model in the Three.js canvas!
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let downPos = null;
  renderer.domElement.addEventListener('pointerdown', (e) => {
    downPos = { x: e.clientX, y: e.clientY };
  });
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (!downPos || Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 6) return;
    pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(obstacle3DItems.map((it) => it.group), true);
    if (hits.length > 0) {
      const idx = hits[0].object.userData.obstacleIndex;
      if (typeof idx === 'number') {
        stopTour();
        selectObstacle(idx, true);
      }
    }
  });
}

// Inspector UI
const inspectorEl = document.getElementById('inspector');
const insSector = document.getElementById('ins-sector');
const insNum = document.getElementById('ins-num');
const insTitle = document.getElementById('ins-title');
const insPhoto = document.getElementById('ins-photo');
const insDiff = document.getElementById('ins-diff');
const insTags = document.getElementById('ins-tags');
const insDesc = document.getElementById('ins-desc');
const insTip = document.getElementById('ins-tip');
const insVideoWrap = document.getElementById('ins-video-wrap');
const insVideoCaption = document.getElementById('ins-video-caption');

function selectObstacle(idx, openSheet = true) {
  if (idx < 0 || idx >= obstacles.length) return;
  activeIndex = idx;
  const o = obstacles[idx];
  hintEl.classList.add('is-hidden');

  // Position 3D Beacon
  beaconGroup.visible = true;
  beaconGroup.position.copy(o._pos3D);
  beaconGroup.position.y += 0.15;

  // Smooth cinematic 3D camera swoop
  const offset = new THREE.Vector3(o.x > 1400 ? -13 : 11, 16.5, 19.5);
  flyCameraTo(
    new THREE.Vector3(o._pos3D.x, o._pos3D.y + 1.0, o._pos3D.z),
    new THREE.Vector3(o._pos3D.x + offset.x, o._pos3D.y + offset.y, o._pos3D.z + offset.z),
    880
  );

  // Highlight active pin & list item
  pinElements.forEach((el, i) => el.classList.toggle('is-active', i === idx));
  document.querySelectorAll('.list-item').forEach((el, i) => el.classList.toggle('is-active', i === idx));

  if (openSheet) {
    insSector.textContent = o.sector;
    insNum.textContent = o.num;
    insTitle.textContent = o.title;
    insPhoto.src = `assets/obstacles/${o.id}.jpg`;
    insPhoto.alt = o.title;

    insDiff.innerHTML = Array.from({ length: 5 }, (_, k) =>
      `<span class="diff-bar ${k < o.difficulty ? 'is-on' : ''}"></span>`
    ).join('');

    insTags.innerHTML = o.focus.map((f) => `<span class="focus-tag">${f}</span>`).join('');
    insDesc.textContent = o.fullDesc;
    insTip.textContent = o.tip;

    insVideoWrap.innerHTML = `
      <iframe
        src="https://www.youtube-nocookie.com/embed/${o.videoId}?rel=0&modestbranding=1"
        title="${o.videoTitle}"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        allowfullscreen
        loading="lazy"
      ></iframe>`;
    insVideoCaption.textContent = o.videoTitle;

    inspectorEl.classList.add('is-open');
    if (window.innerWidth <= 768) {
      document.getElementById('list-drawer').classList.remove('is-open');
    }
  }
}

function closeInspector() {
  inspectorEl.classList.remove('is-open');
  insVideoWrap.innerHTML = ''; // stop embedded video playback cleanly
}

// Build Sector Pills & Left List
function buildNavigation() {
  const pillsWrap = document.getElementById('sector-pills');
  pillsWrap.innerHTML = '';
  courseData.sectors.forEach((sec) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `sector-pill ${sec.id === 'all' ? 'is-active' : ''}`;
    b.textContent = sec.short;
    b.addEventListener('click', () => {
      activeSector = sec.id;
      document.querySelectorAll('.sector-pill').forEach((p) => p.classList.remove('is-active'));
      b.classList.add('is-active');
      applySectorFilter();
    });
    pillsWrap.appendChild(b);
  });

  const listWrap = document.getElementById('list-items');
  listWrap.innerHTML = '';
  obstacles.forEach((o, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'list-item';
    btn.innerHTML = `
      <span class="list-item-num">${o.num}</span>
      <div class="list-item-info">
        <div class="list-item-title">${o.title}</div>
        <div class="list-item-sub">${o.shortDesc}</div>
      </div>
    `;
    btn.addEventListener('click', () => {
      stopTour();
      selectObstacle(idx, true);
    });
    listWrap.appendChild(btn);
  });
}

function applySectorFilter() {
  const matches = [];
  obstacles.forEach((o, i) => {
    const ok = activeSector === 'all' || o.sectorId === activeSector;
    pinElements[i].classList.toggle('is-dimmed', !ok);
    if (ok) matches.push(o);
  });
  if (activeSector === 'all') {
    resetCamera();
  } else if (matches.length > 0) {
    const avg = new THREE.Vector3();
    matches.forEach((m) => avg.add(m._pos3D));
    avg.divideScalar(matches.length);
    flyCameraTo(avg, new THREE.Vector3(avg.x, avg.y + 28, avg.z + 32), 900);
  }
}

function resetCamera() {
  activeIndex = -1;
  beaconGroup.visible = false;
  pinElements.forEach((p) => p.classList.remove('is-active'));
  flyCameraTo(new THREE.Vector3(0, 1.5, 2), new THREE.Vector3(0, 46, 56), 950);
}

// Guided 3D Tour synced to DLuz's Real Voice Narration!
const tourAudio = document.getElementById('tour-audio');
const btnTour = document.getElementById('btn-tour');
const tourIcon = document.getElementById('tour-icon');
const tourLabel = document.getElementById('tour-label');
const tourSubEl = document.getElementById('tour-subtitle');
const tourSubKicker = document.getElementById('tour-sub-kicker');
const tourSubText = document.getElementById('tour-sub-text');

let tourRunning = false;
let lastTourIdx = -1;

function startTour() {
  closeInspector();
  document.getElementById('list-drawer').classList.remove('is-open');
  hintEl.classList.add('is-hidden');
  activeSector = 'all';
  applySectorFilter();

  tourRunning = true;
  lastTourIdx = -1;
  btnTour.classList.add('is-playing');
  tourIcon.textContent = '■';
  tourLabel.textContent = 'Parar Tour';
  tourSubEl.classList.add('is-visible');
  tourSubKicker.textContent = 'ADVENTURE RACE 2027 · TOUR 3D COM VOZ DLUZ';
  tourSubText.textContent = 'Olha só o tamanho desse percurso: 23 obstáculos na ordem oficial da prova!';

  // Sweeping intro aerial shot
  flyCameraTo(new THREE.Vector3(0, 2, 0), new THREE.Vector3(-28, 36, 48), 1400);
  tourAudio.currentTime = 0;
  tourAudio.play().catch(() => {});
}

function stopTour() {
  if (!tourRunning) return;
  tourRunning = false;
  tourAudio.pause();
  btnTour.classList.remove('is-playing');
  tourIcon.textContent = '▶';
  tourLabel.textContent = 'Tour 3D Narrado';
  tourSubEl.classList.remove('is-visible');
}

btnTour.addEventListener('click', () => (tourRunning ? stopTour() : startTour()));
tourAudio.addEventListener('ended', () => {
  resetCamera();
  setTimeout(stopTour, 1200);
});

// Wire UI Buttons
document.getElementById('btn-reset').addEventListener('click', () => {
  stopTour();
  closeInspector();
  resetCamera();
});
document.getElementById('btn-close-inspector').addEventListener('click', closeInspector);
document.getElementById('btn-list').addEventListener('click', () => {
  document.getElementById('list-drawer').classList.toggle('is-open');
});
document.getElementById('btn-close-list').addEventListener('click', () => {
  document.getElementById('list-drawer').classList.remove('is-open');
});
document.getElementById('btn-prev').addEventListener('click', () => {
  const prev = activeIndex <= 0 ? obstacles.length - 1 : activeIndex - 1;
  selectObstacle(prev, true);
});
document.getElementById('btn-next').addEventListener('click', () => {
  const next = (activeIndex + 1) % obstacles.length;
  selectObstacle(next, true);
});
controls.addEventListener('start', () => {
  camAnim = null;
  hintEl.classList.add('is-hidden');
});

// Main Render Loop
const projVec = new THREE.Vector3();
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, clock.getDelta());
  const elapsed = clock.elapsedTime;

  // Camera smooth tween
  if (camAnim) {
    const rawT = (performance.now() - camAnim.startTime) / camAnim.duration;
    const e = easeOutExpo(Math.min(1, rawT));
    camera.position.lerpVectors(camAnim.fromCam, camAnim.toCam, e);
    controls.target.lerpVectors(camAnim.fromTarget, camAnim.toTarget, e);
    if (rawT >= 1) camAnim = null;
  }

  // Guided Tour Synchronization with DLuz Voice Audio
  if (tourRunning && !tourAudio.paused) {
    const t = tourAudio.currentTime;
    // Gentle aerial orbit during intro (0..8.6s)
    if (t < 8.6) {
      const ang = -0.6 + (t / 8.6) * 0.85;
      camera.position.set(Math.sin(ang) * 56, 36 - (t / 8.6) * 8, Math.cos(ang) * 54);
      controls.target.set(0, 2.0, 0);
    } else {
      const idx = obstacles.findIndex((o) => t >= o.tStart && t < o.tEnd);
      if (idx !== -1 && idx !== lastTourIdx) {
        lastTourIdx = idx;
        selectObstacle(idx, false);
        const o = obstacles[idx];
        tourSubKicker.textContent = `${o.sector} · OBSTÁCULO ${o.num}`;
        tourSubText.textContent = `${o.title} — ${o.shortDesc}`;
      }
    }
  }

  controls.update();

  // Animate ALL 25 3D obstacles (spring pop-up on click/hover/zoom + bobbing water/buoys/rings!)
  if (obstacle3DItems.length > 0) {
    const focusIdx = activeIndex >= 0 ? activeIndex : hoveredIndex;
    updateObstacles3D(obstacle3DItems, elapsed, focusIdx, camera.position, dt, false);
  }

  // Animate runner orb along 3D route
  if (routeCurve && runnerOrb) {
    const u = (elapsed * 0.042) % 1;
    routeCurve.getPointAt(u, runnerOrb.position);
  }

  // Pulse active 3D beacon
  if (beaconGroup && beaconGroup.visible) {
    const pulse = 1 + Math.sin(elapsed * 4.8) * 0.14;
    beaconRing.scale.set(pulse, pulse, 1);
    const outerP = 1 + ((elapsed * 0.9) % 1) * 0.85;
    beaconOuter.scale.set(outerP, outerP, 1);
    beaconOuter.material.opacity = (1 - ((elapsed * 0.9) % 1)) * 0.72;
  }

  // Gentle floating embers
  if (embers) {
    embers.rotation.y = elapsed * 0.015;
    embers.position.y = Math.sin(elapsed * 0.7) * 0.4;
  }

  renderer.render(scene, camera);

  // Project 3D Pins to 2D Screen Space
  const camDist = camera.position.distanceTo(controls.target);
  const compact = camDist > 64;
  const w = window.innerWidth;
  const h = window.innerHeight;

  // Dynamic pin height follows the 3D structure as it rises out of the map!
  for (let i = 0; i < obstacles.length; i++) {
    const o = obstacles[i];
    const el = pinElements[i];
    if (!el) continue;
    const pop = obstacle3DItems[i] ? obstacle3DItems[i].pop : 0;
    projVec.set(o._pos3D.x, o._pos3D.y + 1.65 + pop * 3.4, o._pos3D.z).project(camera);
    if (projVec.z > 1) {
      el.style.display = 'none';
      continue;
    }
    const sx = (projVec.x * 0.5 + 0.5) * w;
    const sy = (-projVec.y * 0.5 + 0.5) * h;
    el.style.display = 'flex';
    el.style.left = `${sx}px`;
    el.style.top = `${sy}px`;
    el.classList.toggle('is-compact', compact && i !== activeIndex);
  }
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Boot
async function boot() {
  const [courseRes, hm, colorTex] = await Promise.all([
    fetch('data/course.json').then((r) => r.json()),
    loadImagePixels('assets/terrain_heightmap.png'),
    new THREE.TextureLoader().loadAsync('assets/terrain_bg.jpg'),
  ]);
  courseData = courseRes;
  obstacles = courseRes.obstacles;
  heightPixels = hm.data;
  hmW = hm.w;
  hmH = hm.h;

  createTerrain(colorTex);
  createRoute3D();
  createAtmosphericEmbers();
  buildPins();
  buildNavigation();
  animate();

  setTimeout(() => loadingEl.classList.add('is-done'), 350);
}

boot().catch((err) => {
  console.error('Boot error:', err);
  loadingEl.innerHTML = `<p style="color:#f87171">Erro ao carregar mapa 3D: ${err.message}</p>`;
});
