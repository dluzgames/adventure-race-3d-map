import * as THREE from 'three';

/**
 * Shared Procedural 3D Obstacle & Environment Engine for Adventure Race 2027 (RUNPSO)
 * Used by both the live interactive 3D web map (app.js) and the 3D video renderer (render-video.html).
 * Every single one of the 25 waypoints gets a bespoke 3D PBR diorama structure that
 * rises/pops up with spring interaction on click, hover, or camera proximity, plus
 * real-time animations (bobbing floating bridge & buoys, swinging rings & rope ladder, waving summit flag, shimmering water).
 */

export function createMaterials() {
  return {
    wood: new THREE.MeshStandardMaterial({ color: '#7a4f2d', roughness: 0.85, metalness: 0.05 }),
    woodLight: new THREE.MeshStandardMaterial({ color: '#a87447', roughness: 0.82, metalness: 0.04 }),
    tire: new THREE.MeshStandardMaterial({ color: '#1b1d22', roughness: 0.72, metalness: 0.14 }),
    steel: new THREE.MeshStandardMaterial({ color: '#9aa4b2', roughness: 0.35, metalness: 0.78 }),
    steelDark: new THREE.MeshStandardMaterial({ color: '#3b424d', roughness: 0.45, metalness: 0.72 }),
    rope: new THREE.MeshStandardMaterial({ color: '#d4b483', roughness: 0.9, metalness: 0.0 }),
    water: new THREE.MeshStandardMaterial({
      color: '#1b7f9e', emissive: '#082c3a', emissiveIntensity: 0.35,
      roughness: 0.14, metalness: 0.35, transparent: true, opacity: 0.86,
    }),
    mud: new THREE.MeshStandardMaterial({ color: '#4a311e', roughness: 0.38, metalness: 0.12 }),
    dirt: new THREE.MeshStandardMaterial({ color: '#7c5333', roughness: 0.92, metalness: 0.0 }),
    rock: new THREE.MeshStandardMaterial({ color: '#8a7a68', roughness: 0.9, metalness: 0.06 }),
    accent: new THREE.MeshStandardMaterial({
      color: '#ff6a1a', emissive: '#ff4d00', emissiveIntensity: 0.45, roughness: 0.35, metalness: 0.15,
    }),
    buoyWhite: new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.35, metalness: 0.1 }),
    grassMat: new THREE.MeshStandardMaterial({ color: '#2b5e2e', roughness: 0.9 }),
    archBlack: new THREE.MeshStandardMaterial({ color: '#151820', roughness: 0.48, metalness: 0.2 }),
    archWhite: new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.4, metalness: 0.1 }),
  };
}

function makeTire(mat, r = 0.42, tube = 0.17) {
  const m = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 10, 18), mat);
  m.rotation.x = Math.PI / 2;
  return m;
}

function makeTimberPost(mat, h = 2.4, r = 0.11) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.12, h, 8), mat);
  m.position.y = h / 2;
  return m;
}

function makeGantryFrame(mat, w = 4.2, h = 2.6, d = 0.9) {
  const g = new THREE.Group();
  for (const sx of [-w / 2, w / 2]) {
    const p = makeTimberPost(mat, h, 0.12);
    p.position.set(sx, 0, 0);
    g.add(p);
    // Diagonal side braces
    for (const sz of [-d / 2, d / 2]) {
      const brace = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 1.35, 6), mat);
      brace.position.set(sx, 0.52, sz * 0.65);
      brace.rotation.x = sz > 0 ? -0.45 : 0.45;
      g.add(brace);
    }
  }
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, w + 0.5, 8), mat);
  top.rotation.z = Math.PI / 2;
  top.position.y = h;
  g.add(top);
  return g;
}

function makeArchBannerTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#13161d';
  ctx.fillRect(0, 0, 512, 128);
  // Checkered sides
  for (let r = 0; r < 4; r++) {
    for (let col = 0; col < 3; col++) {
      ctx.fillStyle = (r + col) % 2 === 0 ? '#ffffff' : '#111111';
      ctx.fillRect(col * 28, r * 32, 28, 32);
      ctx.fillRect(512 - (col + 1) * 28, r * 32, 28, 32);
    }
  }
  ctx.fillStyle = '#ff6a1a';
  ctx.fillRect(88, 0, 336, 10);
  ctx.fillRect(88, 118, 336, 10);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 40px Inter, Segoe UI, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('LARGADA · CHEGADA', 256, 66);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildObstacle3DModel(obs, mats) {
  const root = new THREE.Group();
  const anim = { type: 'none', parts: [] };
  const id = obs.id;

  // Subtle grounded base ring pad for clean 3D silhouette
  const pad = new THREE.Mesh(
    new THREE.CylinderGeometry(1.75, 2.0, 0.14, 24),
    new THREE.MeshStandardMaterial({ color: '#1a2018', roughness: 0.95, transparent: true, opacity: 0.45 })
  );
  pad.position.y = 0.04;
  root.add(pad);

  if (id === '00_largada' || id === '24_chegada') {
    if (id === '24_chegada') {
      // Avoid duplicate arch on same spot; add subtle finisher ribbon arch offset slightly
      const pillarL = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 2.0, 8), mats.accent);
      pillarL.position.set(-1.9, 1.0, 0.7);
      const pillarR = pillarL.clone();
      pillarR.position.x = 1.9;
      const ribbon = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.28, 0.06), mats.accent);
      ribbon.position.set(0, 1.3, 0.7);
      root.add(pillarL, pillarR, ribbon);
      anim.type = 'wave';
      anim.parts.push(ribbon);
    } else {
      // Iconic Inflatable Largada/Chegada Arch in full 3D!
      const legGeo = new THREE.CylinderGeometry(0.36, 0.44, 2.8, 14);
      const legL = new THREE.Mesh(legGeo, mats.archBlack);
      legL.position.set(-2.2, 1.4, 0);
      const legR = new THREE.Mesh(legGeo, mats.archBlack);
      legR.position.set(2.2, 1.4, 0);
      // Orange accent stripes on legs
      const stripeGeo = new THREE.CylinderGeometry(0.39, 0.39, 0.45, 14);
      for (const lx of [-2.2, 2.2]) {
        const st = new THREE.Mesh(stripeGeo, mats.accent);
        st.position.set(lx, 1.1, 0);
        root.add(st);
      }
      const header = new THREE.Mesh(
        new THREE.BoxGeometry(5.0, 1.05, 0.78),
        new THREE.MeshStandardMaterial({ map: makeArchBannerTexture(), roughness: 0.45 })
      );
      header.position.set(0, 3.05, 0);
      root.add(legL, legR, header);
      root.rotation.y = 0.25;
      anim.type = 'breathe';
      anim.parts.push(header);
    }
  } else if (id === '01_arrasto_grama') {
    // Low crawling wooden pergola + stretched crossing ropes over grass
    const turf = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.14, 2.4), mats.grassMat);
    turf.position.y = 0.08;
    root.add(turf);
    for (const x of [-1.7, 0, 1.7]) {
      for (const z of [-1.05, 1.05]) {
        const p = makeTimberPost(mats.wood, 0.95, 0.08);
        p.position.set(x, 0, z);
        root.add(p);
      }
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 2.25), mats.woodLight);
      beam.position.set(x, 0.95, 0);
      root.add(beam);
    }
    for (let i = -3; i <= 3; i++) {
      const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 3.6, 6), mats.rope);
      rope.rotation.z = Math.PI / 2;
      rope.position.set(0, 0.88, i * 0.28);
      root.add(rope);
    }
  } else if (id === '02_muro_pneu' || id === '15_muro_pneus') {
    // Stacked 3D Tire Wall framed by heavy wooden posts
    const rows = id === '15_muro_pneus' ? 4 : 3;
    const cols = 4;
    const w = cols * 0.82 + 0.5;
    const h = rows * 0.52 + 0.35;
    for (const sx of [-w / 2, w / 2]) {
      const post = makeTimberPost(mats.wood, h + 0.25, 0.13);
      post.position.set(sx, 0, 0);
      root.add(post);
    }
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.18, 0.24), mats.woodLight);
    topBar.position.y = h + 0.12;
    root.add(topBar);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const t = makeTire(mats.tire, 0.34, 0.15);
        t.rotation.x = 0; // vertical tire wall face!
        t.position.set((c - (cols - 1) / 2) * 0.78, 0.36 + r * 0.52, (r % 2) * 0.06);
        root.add(t);
      }
    }
    root.rotation.y = id === '15_muro_pneus' ? -0.35 : 0.15;
  } else if (id === '03_ponte_flutuante') {
    // REAL 3D Floating Pontoon Bridge bobbing on shimmering 3D lake water!
    const waterDisc = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 3.8, 0.16, 32), mats.water);
    waterDisc.position.y = 0.08;
    root.add(waterDisc);

    // 7 floating modular wooden/barrel pontoons spanning across the lake!
    const pontoons = [];
    for (let i = 0; i < 7; i++) {
      const pg = new THREE.Group();
      const plank = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.18, 1.85), mats.woodLight);
      plank.position.y = 0.34;
      pg.add(plank);
      // Two bright orange flotation drums underneath each plank
      for (const dz of [-0.62, 0.62]) {
        const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.66, 12), mats.accent);
        drum.rotation.z = Math.PI / 2;
        drum.position.set(0, 0.18, dz);
        pg.add(drum);
      }
      pg.position.set((i - 3) * 0.86, 0.05, 0);
      root.add(pg);
      pontoons.push(pg);
    }
    // Side guide ropes on poles
    for (const sx of [-3.1, 3.1]) {
      const p = makeTimberPost(mats.wood, 1.3, 0.09);
      p.position.set(sx, 0, -1.05);
      root.add(p);
    }
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 6.2, 6), mats.rope);
    cable.rotation.z = Math.PI / 2;
    cable.position.set(0, 1.1, -1.05);
    root.add(cable);
    root.rotation.y = -0.45;
    anim.type = 'pontoons';
    anim.parts = pontoons;
  } else if (id === '04_pantano') {
    // Mud bog basin with glossy dark mud + wooden swamp posts + dynamic mud splash arcs
    const mudPool = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.9, 0.22, 24), mats.mud);
    mudPool.position.y = 0.12;
    root.add(mudPool);
    const splashes = [];
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const drop = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.68, 7), mats.mud);
      drop.position.set(Math.cos(ang) * 0.95, 0.45, Math.sin(ang) * 0.95);
      drop.rotation.z = -Math.cos(ang) * 0.45;
      drop.rotation.x = Math.sin(ang) * 0.45;
      root.add(drop);
      splashes.push(drop);
    }
    for (const sx of [-2.1, 2.1]) {
      const post = makeTimberPost(mats.wood, 1.35, 0.09);
      post.position.set(sx, 0, -0.8);
      root.add(post);
    }
    anim.type = 'bob';
    anim.parts = splashes;
  } else if (id === '05_travessia_agua' || id === '11_vala_agua') {
    // 3D Shimmering Water Trench / Flooded Crossing with earthen banks & ripple rings
    const bankGeo = new THREE.TorusGeometry(2.45, 0.42, 10, 26);
    bankGeo.rotateX(Math.PI / 2);
    const bank = new THREE.Mesh(bankGeo, mats.dirt);
    bank.position.y = 0.25;
    root.add(bank);
    const pool = new THREE.Mesh(new THREE.CylinderGeometry(2.25, 2.25, 0.24, 24), mats.water);
    pool.position.y = 0.18;
    root.add(pool);
    const rip = new THREE.Mesh(
      new THREE.RingGeometry(0.6, 0.85, 24),
      new THREE.MeshBasicMaterial({ color: '#c4f1ff', side: THREE.DoubleSide, transparent: true, opacity: 0.7 })
    );
    rip.rotation.x = -Math.PI / 2;
    rip.position.y = 0.34;
    root.add(rip);
    anim.type = 'ripple';
    anim.parts.push(rip);
  } else if (id === '06_descida_tanque') {
    // 3D Water Slide Ramp plunging directly into a shimmering water tank!
    const tank = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.65, 2.2), mats.steelDark);
    tank.position.set(1.0, 0.32, 0);
    root.add(tank);
    const waterTop = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.14, 1.95), mats.water);
    waterTop.position.set(1.0, 0.62, 0);
    root.add(waterTop);
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.16, 1.45), mats.woodLight);
    ramp.position.set(-1.05, 1.15, 0);
    ramp.rotation.z = -0.52;
    root.add(ramp);
    const slideSheet = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.06, 1.15), mats.water);
    slideSheet.position.set(-1.02, 1.25, 0);
    slideSheet.rotation.z = -0.52;
    root.add(slideSheet);
    // Support posts under high end of ramp
    for (const dz of [-0.6, 0.6]) {
      const post = makeTimberPost(mats.wood, 1.85, 0.1);
      post.position.set(-2.2, 0, dz);
      root.add(post);
    }
    root.rotation.y = 0.4;
    anim.type = 'bob';
    anim.parts.push(waterTop);
  } else if (id === '07_cratera' || id === '12_buraco' || id === '21_abismo') {
    // 3D Sculpted Earthen Crater / Deep Abyss with jagged rock boulders around the rim!
    const isAbyss = id === '21_abismo';
    const rOuter = isAbyss ? 2.7 : 2.15;
    const rimGeo = new THREE.TorusGeometry(rOuter, isAbyss ? 0.58 : 0.44, 12, 26);
    rimGeo.rotateX(Math.PI / 2);
    const rimMesh = new THREE.Mesh(rimGeo, mats.dirt);
    rimMesh.position.y = 0.36;
    root.add(rimMesh);
    const pitFloor = new THREE.Mesh(new THREE.CylinderGeometry(rOuter - 0.35, rOuter - 0.8, 0.18, 24), mats.mud);
    pitFloor.position.y = 0.08;
    root.add(pitFloor);
    // Sculpted rocks around crater edge
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2 + 0.3;
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32 + (i % 3) * 0.12, 0), mats.rock);
      rock.position.set(Math.cos(ang) * (rOuter + 0.1), 0.58, Math.sin(ang) * (rOuter + 0.1));
      rock.rotation.set(i, i * 1.4, 0);
      root.add(rock);
    }
    if (isAbyss) {
      // Climbing helper rope hanging into the deep Abyss!
      const post = makeTimberPost(mats.wood, 1.5, 0.1);
      post.position.set(rOuter + 0.2, 0, 0);
      root.add(post);
      const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.2, 6), mats.rope);
      rope.position.set(rOuter - 0.45, 0.85, 0);
      rope.rotation.z = 0.52;
      root.add(rope);
    }
  } else if (id === '08_travessia_represa') {
    // 3D Reservoir Crossing with shimmering open water, dock border, & 6 bobbing orange/white buoys!
    const basePlinth = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.75, 3.2), mats.dirt);
    basePlinth.position.y = 0.20;
    root.add(basePlinth);
    const basin = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.25, 3.0), mats.water);
    basin.position.y = 0.62;
    root.add(basin);
    // Concrete/wood side walls
    for (const dz of [-1.52, 1.52]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.42, 0.20), mats.woodLight);
      wall.position.set(0, 0.68, dz);
      root.add(wall);
    }
    // Guide line cable across water
    const guide = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 5.6, 6), mats.rope);
    guide.rotation.z = Math.PI / 2;
    guide.position.set(0, 0.92, 0);
    root.add(guide);
    // 6 Bobbing 3D Buoys sitting cleanly above the water!
    const buoys = [];
    for (let i = 0; i < 6; i++) {
      const bg = new THREE.Group();
      const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 14), i % 2 === 0 ? mats.accent : mats.buoyWhite);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.045, 8, 14), mats.buoyWhite);
      ring.rotation.x = Math.PI / 2;
      bg.add(sphere, ring);
      bg.position.set((i - 2.5) * 0.92, 0.92, (i % 2 === 0 ? 0.16 : -0.16));
      bg.userData.baseY = 0.92;
      root.add(bg);
      buoys.push(bg);
    }
    root.rotation.y = 0.18;
    anim.type = 'pontoons';
    anim.parts = buoys;
  } else if (id === '09_montanha') {
    // Dramatic 3D Rocky Summit Crags + Waving RUNPSO / Adventure Race Peak Flag!
    const peak = new THREE.Mesh(new THREE.ConeGeometry(2.2, 2.8, 7), mats.rock);
    peak.position.y = 1.25;
    root.add(peak);
    const sideCrag = new THREE.Mesh(new THREE.ConeGeometry(1.4, 1.9, 6), mats.dirt);
    sideCrag.position.set(-1.35, 0.85, 0.6);
    root.add(sideCrag);
    // Summit Flagpole + Waving Orange Pennant
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 3.2, 8), mats.steel);
    pole.position.set(0, 3.8, 0);
    root.add(pole);
    const flag = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.72, 0.05), mats.accent);
    flag.position.set(0.74, 4.95, 0);
    root.add(flag);
    anim.type = 'wave';
    anim.parts.push(flag);
  } else if (id === '10_carregar_pneu') {
    // Giant Heavy 3D Tractor Tires (one upright hero tire + two stacked)
    const bigTire = makeTire(mats.tire, 1.05, 0.42);
    bigTire.rotation.x = 0.22;
    bigTire.rotation.y = 0.5;
    bigTire.position.set(0, 1.15, 0);
    root.add(bigTire);
    const t2 = makeTire(mats.tire, 0.62, 0.24);
    t2.position.set(-1.35, 0.26, 0.85);
    const t3 = makeTire(mats.tire, 0.58, 0.22);
    t3.position.set(1.3, 0.24, 0.75);
    root.add(t2, t3);
    anim.type = 'breathe';
    anim.parts.push(bigTire);
  } else if (id === '13_arrasto_lama') {
    // Mud Pit + Low Timber Crawl Beams
    const mud = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.2, 2.3), mats.mud);
    mud.position.y = 0.1;
    root.add(mud);
    for (const x of [-1.5, 0, 1.5]) {
      for (const z of [-1.0, 1.0]) {
        const p = makeTimberPost(mats.wood, 0.92, 0.09);
        p.position.set(x, 0, z);
        root.add(p);
      }
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.2, 8), mats.woodLight);
      b.rotation.x = Math.PI / 2;
      b.position.set(x, 0.82, 0);
      root.add(b);
    }
  } else if (id === '14_pneus' || id === '17_saltar_pneus') {
    // Agility Tire Course / Jump Tires in crisp 3D staggered layout
    const coords = id === '17_saltar_pneus'
      ? [[-1.5, -0.5, 0.48], [-0.45, 0.55, 0.52], [0.6, -0.45, 0.52], [1.65, 0.45, 0.48]]
      : [[-1.6, -0.45, 0.38], [-0.8, 0.45, 0.38], [0, -0.45, 0.38], [0.8, 0.45, 0.38], [1.6, -0.45, 0.38]];
    coords.forEach(([x, z, r]) => {
      const t = makeTire(mats.tire, r, r * 0.42);
      t.position.set(x, r * 0.42, z);
      root.add(t);
    });
  } else if (id === '16_rampa_muro') {
    // Combo: Sloped Wooden Ramp leading straight into a Tall Tire Wall!
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.18, 2.1), mats.woodLight);
    ramp.position.set(-1.35, 1.05, 0);
    ramp.rotation.z = 0.48;
    root.add(ramp);
    // Support trestle under ramp
    for (const dz of [-0.9, 0.9]) {
      const p = makeTimberPost(mats.wood, 1.75, 0.1);
      p.position.set(-0.05, 0, dz);
      root.add(p);
    }
    // Tire wall at top of ramp
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        const t = makeTire(mats.tire, 0.34, 0.14);
        t.rotation.x = 0;
        t.rotation.y = Math.PI / 2;
        t.position.set(0.42, 0.4 + r * 0.54, (c - 1) * 0.72);
        root.add(t);
      }
    }
    root.rotation.y = -0.3;
  } else if (id === '18_escada_suspensa') {
    // High Timber Gantry + Swinging Suspended Wooden Rung Ladder!
    root.add(makeGantryFrame(mats.wood, 4.4, 2.9, 1.0));
    const swings = [];
    for (let i = 0; i < 6; i++) {
      const sg = new THREE.Group();
      const x = (i - 2.5) * 0.68;
      sg.position.set(x, 2.9, 0);
      for (const dz of [-0.36, 0.36]) {
        const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.85, 6), mats.rope);
        rope.position.set(0, -0.92, dz);
        sg.add(rope);
      }
      const step = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.09, 0.85), mats.woodLight);
      step.position.set(0, -1.85, 0);
      sg.add(step);
      root.add(sg);
      swings.push(sg);
    }
    anim.type = 'swing';
    anim.parts = swings;
  } else if (id === '19_falsa_baiana') {
    // Military Dual Parallel Tightropes suspended between heavy timber posts!
    for (const sx of [-2.4, 2.4]) {
      const p = makeTimberPost(mats.wood, 2.5, 0.14);
      p.position.set(sx, 0, 0);
      root.add(p);
    }
    const upperRope = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 4.9, 8), mats.rope);
    upperRope.rotation.z = Math.PI / 2;
    upperRope.position.y = 2.15;
    const lowerRope = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 4.9, 8), mats.rope);
    lowerRope.rotation.z = Math.PI / 2;
    lowerRope.position.y = 0.95;
    // Orange vertical tension marker ties
    for (let i = -2; i <= 2; i++) {
      const tie = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.2, 6), mats.accent);
      tie.position.set(i * 0.85, 1.55, 0);
      root.add(tie);
    }
    root.add(upperRope, lowerRope);
    anim.type = 'sway';
    anim.parts.push(upperRope, lowerRope);
  } else if (id === '20_muro_grade') {
    // Tall Metallic Climbing Steel Grid Wall!
    const w = 3.4, h = 2.8;
    for (const sx of [-w / 2, w / 2]) {
      const p = makeTimberPost(mats.steelDark, h + 0.15, 0.11);
      p.position.set(sx, 0, 0);
      root.add(p);
    }
    // Horizontal & vertical steel bars forming crisp 3D lattice grid
    for (let y = 0.35; y <= h; y += 0.42) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, w, 6), mats.steel);
      bar.rotation.z = Math.PI / 2;
      bar.position.y = y;
      root.add(bar);
    }
    for (let x = -w / 2 + 0.4; x < w / 2 - 0.1; x += 0.42) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, h, 6), mats.steel);
      bar.position.set(x, h / 2, 0);
      root.add(bar);
    }
  } else if (id === '22_teia_escalada') {
    // Tall Cargo Net Climbing Frame with woven 3D rope mesh!
    const w = 3.6, h = 3.1;
    root.add(makeGantryFrame(mats.wood, w, h, 1.1));
    for (let y = 0.4; y < h; y += 0.45) {
      const r = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, w - 0.1, 6), mats.rope);
      r.rotation.z = Math.PI / 2;
      r.position.y = y;
      root.add(r);
    }
    for (let x = -w / 2 + 0.45; x < w / 2 - 0.2; x += 0.45) {
      const r = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, h, 6), mats.rope);
      r.position.set(x, h / 2, 0);
      root.add(r);
    }
  } else if (id === '23_monkey_argolas') {
    // Grand Finale Monkey Bars with 6 Swinging Hanging Gymnastics Rings!
    root.add(makeGantryFrame(mats.wood, 4.6, 3.1, 1.0));
    const rings = [];
    for (let i = 0; i < 6; i++) {
      const rg = new THREE.Group();
      rg.position.set((i - 2.5) * 0.72, 3.1, 0);
      const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.95, 6), mats.rope);
      strap.position.y = -0.48;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.048, 10, 20), i % 2 === 0 ? mats.accent : mats.steel);
      ring.position.y = -1.12;
      rg.add(strap, ring);
      root.add(rg);
      rings.push(rg);
    }
    anim.type = 'swing';
    anim.parts = rings;
  }

  return { group: root, anim };
}

/**
 * Scatter lightweight instanced 3D stylized trees across forested patches (avoiding obstacles & lakes)
 * so the terrain reads as a genuine lush 3D diorama even when zoomed close!
 */
export function buildInstancedForest(scene, obstacles, mapToWorld, mapW, mapH) {
  let seed = 908172;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  // Exclusion zones (lakes, houses, road strip, mountain rocky summit)
  const avoid = [
    ...obstacles.map((o) => ({ x: o.x, y: o.y, r: 105 })),
    { x: 310, y: 660, r: 220 },  // main lake
    { x: 1010, y: 440, r: 155 }, // reservoir
    { x: 760, y: 1200, r: 200 }, // village houses
    { x: 1490, y: 330, r: 175 }, // rocky mountain peak
    { x: 1590, y: 800, r: 120 }, // small pond
  ];

  const treeSpots = [];
  for (let i = 0; i < 620 && treeSpots.length < 210; i++) {
    const px = 70 + rand() * (mapW - 140);
    const py = 240 + rand() * (mapH - 320);
    let ok = true;
    for (const z of avoid) {
      if (Math.hypot(px - z.x, py - z.y) < z.r) {
        ok = false;
        break;
      }
    }
    if (!ok) continue;
    const pos = mapToWorld(px, py, 0);
    treeSpots.push({ pos, scale: 0.72 + rand() * 0.85, rot: rand() * Math.PI * 2 });
  }

  const trunkGeo = new THREE.CylinderGeometry(0.10, 0.16, 0.85, 6);
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#4a3220', roughness: 0.95 });
  const crownGeo = new THREE.DodecahedronGeometry(0.72, 1);
  const crownMat = new THREE.MeshStandardMaterial({ color: '#1f4d26', roughness: 0.88 });

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeSpots.length);
  const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treeSpots.length);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  treeSpots.forEach((t, i) => {
    dummy.position.set(t.pos.x, t.pos.y + 0.42 * t.scale, t.pos.z);
    dummy.scale.set(t.scale, t.scale, t.scale);
    dummy.rotation.set(0, t.rot, 0);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);

    dummy.position.set(t.pos.x, t.pos.y + 1.15 * t.scale, t.pos.z);
    dummy.scale.set(t.scale * 1.08, t.scale * 0.92, t.scale * 1.08);
    dummy.updateMatrix();
    crowns.setMatrixAt(i, dummy.matrix);

    // Subtle organic Cerrado foliage variation
    color.setHSL(0.28 + (i % 7) * 0.012, 0.46, 0.18 + (i % 5) * 0.022);
    crowns.setColorAt(i, color);
  });

  trunks.instanceMatrix.needsUpdate = true;
  crowns.instanceMatrix.needsUpdate = true;
  if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
  scene.add(trunks, crowns);
}

/**
 * Animate all 25 3D obstacle models per frame:
 * - DRAMATIC 3D SPRING RISE OUT OF THE MAP when clicked, hovered, or zoomed near!
 *   - Far overview: low sleek 3D footprint nestled cleanly into the terrain (keeps map uncluttered).
 *   - On click / hover / camera zoom-in: rises smoothly out of the ground in full 3D with spring overshoot,
 *     expanding shockwave ring, and animated moving parts (bobbing floating bridge/buoys, swinging rings/ladder, waving flag, water ripples).
 */
export function updateObstacles3D(items, t, activeIdx, cameraPos, dt = 0.033, deterministic = false) {
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const isActive = i === activeIdx;
    const dist = cameraPos.distanceTo(item.basePos);
    // Proximity ramps smoothly from 0 (dist >= 44) to 1 (dist <= 20) as you zoom in!
    const proximity = Math.max(0, Math.min(1, (44 - dist) / 24));
    const targetPop = isActive ? 1.0 : proximity * 0.92;

    if (deterministic) {
      item.pop = targetPop;
      item.vel = 0;
    } else {
      // Real damped spring physics (stiffness + damping) so obstacles pop/rise with tactile weight!
      if (item.vel === undefined) item.vel = 0;
      const stiffness = 68;
      const damping = 11.5;
      const force = (targetPop - item.pop) * stiffness;
      item.vel += force * dt;
      item.vel *= Math.max(0, 1 - damping * dt);
      item.pop += item.vel * dt;
      item.pop = Math.max(0, Math.min(1.18, item.pop));
    }

    const p = item.pop;
    // Dramatic 3D rise from ground:
    // - At rest (p=0): flat low silhouette (scaleXZ=0.62, scaleY=0.14) nestled seamlessly on the map
    // - Interacting/Zoomed (p=1): full sculpted 3D diorama rises tall (scaleXZ=1.42, scaleY=1.48) + lifts smoothly!
    const scaleXZ = 0.62 + p * 0.80;
    const scaleY = 0.14 + Math.pow(Math.max(0, p), 0.78) * 1.34;
    item.group.scale.set(scaleXZ, scaleY, scaleXZ);
    item.group.position.set(
      item.basePos.x,
      item.basePos.y - (1 - Math.min(1, p)) * 0.18 + p * 0.52,
      item.basePos.z
    );

    const a = item.anim;
    const motionAmp = 0.25 + Math.min(1, p) * 0.75;
    if (a.type === 'pontoons') {
      a.parts.forEach((part, k) => {
        const by = part.userData.baseY ?? 0.05;
        part.position.y = by + Math.sin(t * 3.4 + k * 0.85) * (0.12 * motionAmp);
        part.rotation.z = Math.sin(t * 2.8 + k * 0.9) * (0.07 * motionAmp);
      });
    } else if (a.type === 'swing') {
      a.parts.forEach((part, k) => {
        part.rotation.z = Math.sin(t * 2.9 + k * 0.7) * (0.16 + Math.min(1, p) * 0.16);
      });
    } else if (a.type === 'wave') {
      a.parts.forEach((part) => {
        part.rotation.y = Math.sin(t * 4.6) * (0.28 * motionAmp);
      });
    } else if (a.type === 'sway') {
      a.parts.forEach((part, k) => {
        part.position.z = Math.sin(t * 3.2 + k * 1.4) * (0.09 * motionAmp);
      });
    } else if (a.type === 'bob') {
      a.parts.forEach((part, k) => {
        part.position.y = 0.42 + Math.sin(t * 3.6 + k * 0.7) * (0.09 * motionAmp);
      });
    } else if (a.type === 'ripple') {
      a.parts.forEach((part) => {
        const u = (t * 0.85) % 1;
        const sc = 0.7 + u * 2.1;
        part.scale.set(sc, sc, 1);
        part.material.opacity = (1 - u) * 0.78 * motionAmp;
      });
    } else if (a.type === 'breathe') {
      a.parts.forEach((part) => {
        const sc = 1 + Math.sin(t * 2.6) * (0.05 * motionAmp);
        part.scale.set(sc, sc, sc);
      });
    }
  }
}
