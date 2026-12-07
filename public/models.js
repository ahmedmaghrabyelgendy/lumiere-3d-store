// Procedural 3D product models built from Three.js geometry.
// Each builder returns { group, setColor(hex), tick(t) } — setColor recolors
// the product's primary materials live (color variants), tick animates
// moving parts (watch hands, lamp glow, gentle bobbing).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const GOLD = () => new THREE.MeshStandardMaterial({ color: 0xc9a227, metalness: 1, roughness: 0.28 });
const STEEL = () => new THREE.MeshStandardMaterial({ color: 0xc9ced6, metalness: 1, roughness: 0.22 });
const DARK = () => new THREE.MeshStandardMaterial({ color: 0x17181d, metalness: 0.4, roughness: 0.5 });
const primary = (hex, opts = {}) => new THREE.MeshStandardMaterial({ color: hex, metalness: 0.25, roughness: 0.42, ...opts });

function shade(hex, f) {
  const c = new THREE.Color(hex);
  c.multiplyScalar(f);
  return c;
}
// Register primary materials with a shade factor so one color drives a family.
function colorFamily(entries) {
  return {
    setColor(hex) { for (const [mat, f] of entries) mat.color.copy(shade(hex, f)); },
  };
}
function mesh(geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
const RB = (w, h, d, r = 0.06) => new RoundedBoxGeometry(w, h, d, 4, r);
const CYL = (rt, rb, h, seg = 40) => new THREE.CylinderGeometry(rt, rb, h, seg);
const TOR = (r, t, arc = Math.PI * 2) => new THREE.TorusGeometry(r, t, 20, 64, arc);
const SPH = (r) => new THREE.SphereGeometry(r, 36, 28);

/* ---------------- WATCH ---------------- */
function buildWatch() {
  const g = new THREE.Group();
  const strapMat = primary(0xc9a227, { metalness: 0.85, roughness: 0.32 });
  const dialMat = primary(0x8a6d14, { metalness: 0.6, roughness: 0.35 });
  const gold = GOLD(), steel = STEEL();

  const strap = mesh(TOR(0.86, 0.15), strapMat, 0, 1.15, -0.14);
  strap.scale.set(0.8, 1.1, 0.5);
  g.add(strap);
  // strap links texture feel: thin rings around the band
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    if (Math.abs(Math.sin(a)) < 0.35) continue;
    const link = mesh(new THREE.BoxGeometry(0.30, 0.035, 0.20), gold,
      Math.cos(a) * 0.7, 1.15 + Math.sin(a) * 0.96, -0.14);
    link.rotation.z = a + Math.PI / 2;
    g.add(link);
  }

  const caseMesh = mesh(CYL(0.84, 0.84, 0.26, 64), steel, 0, 1.15, 0);
  caseMesh.rotation.x = Math.PI / 2;
  g.add(caseMesh);
  const bezel = mesh(TOR(0.78, 0.08), gold, 0, 1.15, 0.13);
  g.add(bezel);
  const dial = mesh(CYL(0.74, 0.74, 0.05, 64), dialMat, 0, 1.15, 0.12);
  dial.rotation.x = Math.PI / 2;
  g.add(dial);
  // sub-dials
  for (const [x, y] of [[-0.3, 1.15], [0.3, 1.15], [0, 0.88]]) {
    const sub = mesh(CYL(0.15, 0.15, 0.03, 32), DARK(), x, y, 0.15);
    sub.rotation.x = Math.PI / 2;
    const ring = mesh(TOR(0.15, 0.018), gold, x, y, 0.16);
    g.add(sub, ring);
  }
  // hour markers
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const big = i % 3 === 0;
    const mk = mesh(new THREE.BoxGeometry(big ? 0.055 : 0.03, big ? 0.15 : 0.09, 0.03),
      new THREE.MeshStandardMaterial({ color: 0xf5ecd2, metalness: 0.7, roughness: 0.3 }),
      Math.sin(a) * 0.55, 1.15 + Math.cos(a) * 0.55, 0.15);
    mk.rotation.z = -a;
    g.add(mk);
  }
  const handMat = new THREE.MeshStandardMaterial({ color: 0xf8f2dd, metalness: 0.9, roughness: 0.25 });
  const mkHand = (len, w, mat) => {
    const pivot = new THREE.Group();
    pivot.position.set(0, 1.15, 0.18);
    const h = mesh(new THREE.BoxGeometry(w, len, 0.02), mat, 0, len / 2 - 0.06, 0);
    pivot.add(h);
    g.add(pivot);
    return pivot;
  };
  const hourH = mkHand(0.36, 0.07, handMat);
  const minH = mkHand(0.54, 0.05, handMat);
  const secH = mkHand(0.6, 0.018, gold);
  const pin = mesh(SPH(0.05), gold, 0, 1.15, 0.19);
  g.add(pin);
  const crown = mesh(CYL(0.09, 0.09, 0.14, 24), gold, 0.86, 1.15, 0);
  crown.rotation.z = Math.PI / 2;
  g.add(crown);
  for (const dy of [-0.34, 0.34]) {
    const pusher = mesh(CYL(0.05, 0.05, 0.12, 20), steel, 0.82, 1.15 + dy, 0);
    pusher.rotation.z = Math.PI / 2 - dy * 0.7;
    g.add(pusher);
  }
  const glass = mesh(CYL(0.7, 0.7, 0.02, 64),
    new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.10, roughness: 0.05, metalness: 0 }), 0, 1.15, 0.17);
  glass.rotation.x = Math.PI / 2;
  g.add(glass);

  const fam = colorFamily([[strapMat, 1], [dialMat, 0.42]]);
  return {
    group: g, setColor: fam.setColor,
    tick() {
      const now = new Date();
      const s = now.getSeconds() + now.getMilliseconds() / 1000;
      const m = now.getMinutes() + s / 60;
      const h = (now.getHours() % 12) + m / 60;
      secH.rotation.z = -(s / 60) * Math.PI * 2;
      minH.rotation.z = -(m / 60) * Math.PI * 2;
      hourH.rotation.z = -(h / 12) * Math.PI * 2;
    },
  };
}

/* ---------------- HEADPHONES ---------------- */
function buildHeadphones() {
  const g = new THREE.Group();
  const shellMat = new THREE.MeshPhysicalMaterial({ color: 0x23252b, metalness: 0.35, roughness: 0.32, clearcoat: 0.9, clearcoatRoughness: 0.25 });
  const bandMat = new THREE.MeshPhysicalMaterial({ color: 0x23252b, metalness: 0.2, roughness: 0.5, clearcoat: 0.5, clearcoatRoughness: 0.4 });
  const cushionMat = new THREE.MeshPhysicalMaterial({ color: 0x101116, roughness: 0.95, sheen: 1, sheenRoughness: 0.6, sheenColor: 0x8a7a5a });
  const gold = GOLD();

  const band = mesh(TOR(1.02, 0.11, Math.PI), bandMat, 0, 1.32, 0);
  band.scale.set(1, 1.06, 1.9);
  g.add(band);
  const bandPad = mesh(TOR(0.94, 0.085, Math.PI * 0.62), cushionMat, 0, 1.32, 0);
  bandPad.rotation.z = Math.PI * 0.19;
  bandPad.scale.set(1, 1.06, 1.7);
  g.add(bandPad);

  for (const side of [-1, 1]) {
    const yoke = mesh(new THREE.BoxGeometry(0.09, 0.52, 0.09), gold, side * 1.03, 1.28, 0);
    yoke.rotation.z = side * 0.1;
    g.add(yoke);
    const cup = mesh(CYL(0.52, 0.55, 0.34, 48), shellMat, side * 1.06, 0.82, 0);
    cup.rotation.z = Math.PI / 2;
    g.add(cup);
    const cap = mesh(SPH(0.5), shellMat, side * 1.22, 0.82, 0);
    cap.scale.set(0.32, 1, 1);
    g.add(cap);
    const ring = mesh(TOR(0.4, 0.028), gold, side * 1.27, 0.82, 0);
    ring.rotation.y = Math.PI / 2;
    g.add(ring);
    const logo = mesh(CYL(0.13, 0.13, 0.03, 32), gold, side * 1.3, 0.82, 0);
    logo.rotation.z = Math.PI / 2;
    g.add(logo);
    const cushion = mesh(TOR(0.4, 0.14), cushionMat, side * 0.86, 0.82, 0);
    cushion.rotation.y = Math.PI / 2;
    g.add(cushion);
    const driver = mesh(CYL(0.38, 0.38, 0.04, 40), DARK(), side * 0.88, 0.82, 0);
    driver.rotation.z = Math.PI / 2;
    g.add(driver);
  }
  g.position.y = 0.12;
  const fam = colorFamily([[shellMat, 1], [bandMat, 0.8]]);
  return { group: g, setColor: fam.setColor, tick(t) { g.position.y = 0.12 + Math.sin(t * 1.1) * 0.045; g.rotation.z = Math.sin(t * 0.6) * 0.02; } };
}

/* ---------------- PERFUME ---------------- */
function buildPerfume() {
  const g = new THREE.Group();
  const liquidMat = new THREE.MeshPhysicalMaterial({ color: 0x17181c, roughness: 0.15, metalness: 0.1, clearcoat: 1 });
  const gold = GOLD();

  const liquid = mesh(RB(1.06, 1.5, 0.62, 0.1), liquidMat, 0, 0.82, 0);
  g.add(liquid);
  const glass = mesh(RB(1.18, 1.62, 0.72, 0.12),
    new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.16, roughness: 0.06, metalness: 0, clearcoat: 1 }), 0, 0.86, 0);
  g.add(glass);
  const base = mesh(RB(1.26, 0.14, 0.8, 0.05), gold, 0, 0.07, 0);
  g.add(base);
  const shoulder = mesh(CYL(0.3, 0.46, 0.2, 4), gold, 0, 1.74, 0);
  shoulder.rotation.y = Math.PI / 4;
  g.add(shoulder);
  const neck = mesh(CYL(0.16, 0.16, 0.22, 32), gold, 0, 1.92, 0);
  g.add(neck);
  const cap = mesh(RB(0.62, 0.58, 0.62, 0.07),
    new THREE.MeshStandardMaterial({ color: 0x141519, metalness: 0.85, roughness: 0.3 }), 0, 2.3, 0);
  g.add(cap);
  const capBand = mesh(RB(0.66, 0.09, 0.66, 0.03), gold, 0, 2.04, 0);
  g.add(capBand);
  const gem = mesh(new THREE.OctahedronGeometry(0.11), gold, 0, 2.66, 0);
  g.add(gem);

  // canvas label
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 640;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#f3ead3'; ctx.fillRect(0, 0, 512, 640);
  ctx.strokeStyle = '#b08d3e'; ctx.lineWidth = 6; ctx.strokeRect(26, 26, 460, 588);
  ctx.fillStyle = '#1a1405'; ctx.textAlign = 'center';
  ctx.font = '600 44px Georgia, serif'; ctx.fillText('LUMIÈRE', 256, 150);
  ctx.font = '92px Georgia, serif'; ctx.fillText('NOIR', 256, 330);
  ctx.font = 'italic 40px Georgia, serif'; ctx.fillText('Impérial', 256, 410);
  ctx.font = '30px Georgia, serif'; ctx.fillStyle = '#6b5a2a';
  ctx.fillText('EXTRAIT DE PARFUM', 256, 510);
  ctx.fillText('100 ml ℮', 256, 565);
  const labelTex = new THREE.CanvasTexture(cv);
  labelTex.colorSpace = THREE.SRGBColorSpace;
  const label = mesh(new THREE.PlaneGeometry(0.78, 0.98),
    new THREE.MeshStandardMaterial({ map: labelTex, roughness: 0.6 }), 0, 0.86, 0.375);
  g.add(label);

  const fam = colorFamily([[liquidMat, 1]]);
  return { group: g, setColor: fam.setColor, tick(t) { gem.rotation.y = t * 1.4; gem.position.y = 2.66 + Math.sin(t * 2) * 0.02; } };
}

/* ---------------- SNEAKER ---------------- */
function buildSneaker() {
  const g = new THREE.Group();
  const upperMat = primary(0xf2b705, { metalness: 0.05, roughness: 0.62 });
  const soleMat = new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.5 });
  const darkMat = DARK();

  const sole = mesh(RB(2.5, 0.3, 0.92, 0.14), soleMat, 0, 0.18, 0);
  g.add(sole);
  const midStripe = mesh(RB(2.52, 0.09, 0.94, 0.04), darkMat, 0, 0.3, 0);
  g.add(midStripe);
  const bubble = mesh(RB(0.62, 0.2, 0.7, 0.09),
    new THREE.MeshPhysicalMaterial({ color: 0xffd34d, transparent: true, opacity: 0.75, roughness: 0.15, clearcoat: 1 }), -0.82, 0.17, 0);
  g.add(bubble);

  const body = mesh(SPH(1), upperMat, -0.08, 0.34, 0);
  body.scale.set(1.22, 0.52, 0.46);
  g.add(body);
  const toe = mesh(SPH(0.52), upperMat, 0.98, 0.34, 0);
  toe.scale.set(1.05, 0.62, 0.88);
  g.add(toe);
  const heel = mesh(RB(0.72, 0.95, 0.84, 0.2), upperMat, -0.92, 0.72, 0);
  heel.rotation.z = 0.1;
  g.add(heel);
  const collar = mesh(TOR(0.3, 0.11), darkMat, -0.86, 1.22, 0);
  collar.rotation.x = Math.PI / 2 - 0.25;
  collar.scale.set(1.25, 1, 1);
  g.add(collar);
  const tongue = mesh(RB(0.85, 0.16, 0.5, 0.07), upperMat, -0.28, 0.86, 0);
  tongue.rotation.z = 0.52;
  g.add(tongue);
  // laces
  const laceMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 });
  for (let i = 0; i < 5; i++) {
    const t = i / 4;
    const lace = mesh(CYL(0.035, 0.035, 0.52, 12), laceMat, 0.32 - t * 0.78, 0.72 + t * 0.4, 0);
    lace.rotation.x = Math.PI / 2;
    lace.rotation.y = (i % 2 ? 1 : -1) * 0.16;
    g.add(lace);
  }
  // side swoosh stripes
  for (const side of [-1, 1]) {
    const stripe = mesh(RB(1.15, 0.17, 0.03, 0.08), darkMat, -0.05, 0.52, side * 0.45);
    stripe.rotation.z = 0.34;
    g.add(stripe);
    const stripe2 = mesh(RB(0.7, 0.1, 0.03, 0.05),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 }), 0.28, 0.4, side * 0.46);
    stripe2.rotation.z = 0.34;
    g.add(stripe2);
  }
  const fam = colorFamily([[upperMat, 1]]);
  return { group: g, setColor: fam.setColor, tick(t) { g.position.y = Math.abs(Math.sin(t * 1.6)) * 0.07; g.rotation.z = Math.sin(t * 1.6) * 0.025; } };
}

/* ---------------- SUNGLASSES ---------------- */
function buildSunglasses() {
  const g = new THREE.Group();
  const frameMat = primary(0xc9a227, { metalness: 0.95, roughness: 0.25 });
  const lensMat = new THREE.MeshPhysicalMaterial({ color: 0x10131c, transparent: true, opacity: 0.82, roughness: 0.08, metalness: 0.4, clearcoat: 1 });

  for (const side of [-1, 1]) {
    const rim = mesh(TOR(0.52, 0.045), frameMat, side * 0.62, 1.05, 0);
    rim.scale.set(1.18, 0.92, 1);
    g.add(rim);
    const lens = mesh(CYL(0.5, 0.5, 0.03, 48), lensMat, side * 0.62, 1.05, 0);
    lens.rotation.x = Math.PI / 2;
    lens.scale.set(1.18, 1, 0.92);
    g.add(lens);
    const brow = mesh(RB(1.16, 0.07, 0.07, 0.03), frameMat, side * 0.62, 1.52, 0.02);
    brow.rotation.z = side * -0.04;
    g.add(brow);
    const temple = mesh(RB(0.07, 0.07, 1.55, 0.03), frameMat, side * 1.22, 1.38, -0.78);
    g.add(temple);
    const ear = mesh(RB(0.07, 0.5, 0.07, 0.03), frameMat, side * 1.22, 1.16, -1.52);
    ear.rotation.x = 0.35;
    g.add(ear);
    const pad = mesh(SPH(0.07), DARK(), side * 0.16, 0.92, -0.1);
    pad.scale.set(0.7, 1.3, 0.5);
    g.add(pad);
  }
  const bridge = mesh(CYL(0.035, 0.035, 0.34, 16), frameMat, 0, 1.34, 0.02);
  bridge.rotation.z = Math.PI / 2;
  g.add(bridge);
  const bridge2 = mesh(CYL(0.03, 0.03, 0.3, 16), frameMat, 0, 1.5, 0.02);
  bridge2.rotation.z = Math.PI / 2;
  g.add(bridge2);
  g.position.y = -0.35;
  const fam = colorFamily([[frameMat, 1]]);
  return { group: g, setColor: fam.setColor, tick(t) { g.position.y = -0.35 + (Math.sin(t * 1.2) + 1) * 0.025; } };
}

/* ---------------- CHAIR ---------------- */
function buildChair() {
  const g = new THREE.Group();
  const upMat = primary(0x7a4a26, { metalness: 0.05, roughness: 0.72 });
  const cushionMat = primary(0x8a5830, { metalness: 0.05, roughness: 0.8 });
  const wood = new THREE.MeshStandardMaterial({ color: 0x4a3220, roughness: 0.55, metalness: 0.1 });

  const seatBase = mesh(RB(1.7, 0.5, 1.55, 0.12), upMat, 0, 0.72, 0);
  g.add(seatBase);
  const seatCushion = mesh(RB(1.42, 0.34, 1.3, 0.14), cushionMat, 0, 1.08, 0.06);
  g.add(seatCushion);
  const back = mesh(RB(1.7, 1.5, 0.42, 0.14), upMat, 0, 1.62, -0.68);
  back.rotation.x = -0.1;
  g.add(back);
  const backCushion = mesh(RB(1.38, 1.1, 0.3, 0.14), cushionMat, 0, 1.66, -0.42);
  backCushion.rotation.x = -0.1;
  g.add(backCushion);
  // tufting buttons
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) {
    const b = mesh(SPH(0.035), GOLD(), -0.48 + c * 0.32, 1.32 + r * 0.34, -0.26 - r * 0.034);
    g.add(b);
  }
  for (const side of [-1, 1]) {
    const arm = mesh(RB(0.36, 0.85, 1.5, 0.13), upMat, side * 0.86, 1.05, 0);
    g.add(arm);
    const armTop = mesh(RB(0.4, 0.16, 1.54, 0.07), cushionMat, side * 0.86, 1.52, 0);
    g.add(armTop);
  }
  for (const [x, z] of [[-0.72, 0.6], [0.72, 0.6], [-0.72, -0.6], [0.72, -0.6]]) {
    const leg = mesh(CYL(0.055, 0.04, 0.52, 16), wood, x, 0.26, z);
    leg.rotation.z = x > 0 ? -0.07 : 0.07;
    leg.rotation.x = z > 0 ? 0.07 : -0.07;
    g.add(leg);
    const foot = mesh(CYL(0.06, 0.06, 0.07, 16), GOLD(), x * 1.05, 0.035, z * 1.06);
    g.add(foot);
  }
  const fam = colorFamily([[upMat, 1], [cushionMat, 1.18]]);
  return { group: g, setColor: fam.setColor, tick() {} };
}

/* ---------------- LAMP ---------------- */
function buildLamp() {
  const g = new THREE.Group();
  const metalMat = primary(0xb08d57, { metalness: 0.95, roughness: 0.3 });
  const innerMat = new THREE.MeshStandardMaterial({ color: 0xfff2d8, roughness: 0.4, side: THREE.DoubleSide });

  const base = mesh(CYL(0.52, 0.58, 0.12, 48), metalMat, 0, 0.06, 0);
  g.add(base);
  const stem = mesh(CYL(0.045, 0.045, 1.5, 20), metalMat, -0.28, 0.86, 0);
  stem.rotation.z = 0.1;
  g.add(stem);
  const joint = mesh(SPH(0.11), GOLD(), -0.36, 1.62, 0);
  g.add(joint);
  const arm = mesh(CYL(0.04, 0.04, 1.25, 20), metalMat, 0.12, 1.86, 0);
  arm.rotation.z = -1.05;
  g.add(arm);
  const joint2 = mesh(SPH(0.1), GOLD(), 0.58, 2.12, 0);
  g.add(joint2);

  const shadeGroup = new THREE.Group();
  shadeGroup.position.set(0.72, 2.02, 0);
  shadeGroup.rotation.z = 0.5;
  const shade = mesh(new THREE.CylinderGeometry(0.2, 0.52, 0.62, 48, 1, true),
    new THREE.MeshStandardMaterial({ color: 0xb08d57, metalness: 0.9, roughness: 0.32, side: THREE.DoubleSide }), 0, 0, 0);
  shadeGroup.add(shade);
  const shadeTop = mesh(SPH(0.2), metalMat, 0, 0.31, 0);
  shadeTop.scale.y = 0.55;
  shadeGroup.add(shadeTop);
  const bulbMat = new THREE.MeshStandardMaterial({ color: 0xffe9bb, emissive: 0xffc46b, emissiveIntensity: 2.4, roughness: 0.3 });
  const bulb = mesh(SPH(0.15), bulbMat, 0, -0.18, 0);
  shadeGroup.add(bulb);
  const glow = new THREE.PointLight(0xffc46b, 14, 7, 1.8);
  glow.position.set(0, -0.3, 0);
  shadeGroup.add(glow);
  g.add(shadeGroup);

  const fam = colorFamily([[metalMat, 1], [shade.material, 1]]);
  return {
    group: g, setColor: fam.setColor,
    tick(t) { bulbMat.emissiveIntensity = 2.3 + Math.sin(t * 2.2) * 0.25; glow.intensity = 13 + Math.sin(t * 2.2) * 1.6; },
  };
}

/* ---------------- BACKPACK ---------------- */
function buildBackpack() {
  const g = new THREE.Group();
  const bodyMat = primary(0x6e4525, { metalness: 0.05, roughness: 0.68 });
  const flapMat = primary(0x7d5130, { metalness: 0.05, roughness: 0.62 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x2a1c10, roughness: 0.85 });
  const gold = GOLD();

  const body = mesh(RB(1.35, 1.85, 0.78, 0.3), bodyMat, 0, 1.0, 0);
  g.add(body);
  const flap = mesh(RB(1.42, 0.72, 0.86, 0.28), flapMat, 0, 1.78, 0.02);
  g.add(flap);
  const pocket = mesh(RB(0.92, 0.85, 0.3, 0.16), flapMat, 0, 0.78, 0.48);
  g.add(pocket);
  const pocketZip = mesh(RB(0.8, 0.05, 0.04, 0.02), gold, 0, 1.14, 0.64);
  g.add(pocketZip);
  for (const side of [-1, 1]) {
    const sidePocket = mesh(RB(0.24, 0.62, 0.55, 0.12), bodyMat, side * 0.74, 0.66, 0);
    g.add(sidePocket);
    const strap = mesh(TOR(0.52, 0.09, Math.PI), darkMat, side * 0.36, 1.28, -0.44);
    strap.rotation.y = Math.PI / 2;
    strap.rotation.z = Math.PI;
    strap.scale.set(1, 1.35, 1);
    g.add(strap);
    const buckle = mesh(TOR(0.11, 0.028), gold, side * 0.36, 1.52, 0.47);
    g.add(buckle);
    const strapFront = mesh(RB(0.14, 0.85, 0.04, 0.02), darkMat, side * 0.36, 1.18, 0.45);
    g.add(strapFront);
  }
  const handle = mesh(TOR(0.24, 0.045, Math.PI), darkMat, 0, 2.14, 0);
  g.add(handle);
  const logoPlate = mesh(RB(0.44, 0.13, 0.03, 0.02), gold, 0, 1.78, 0.47);
  g.add(logoPlate);
  const fam = colorFamily([[bodyMat, 1], [flapMat, 1.14]]);
  return { group: g, setColor: fam.setColor, tick(t) { g.position.y = (Math.sin(t * 1.3) + 1) * 0.015; } };
}

/* ---------------- REAL GLB MODELS ----------------
   Realistic glTF models (free-licensed, credits in README) served from
   /models/*.glb. `variant` = KHR_materials_variants default matching the
   product photo; `variantByHex` maps store color swatches to variants;
   `tint` = material-name patterns recolored live by the swatches
   (mode 'set' replaces color, 'blend' lerps from white so textures show).
   Products without a good free realistic model keep the procedural
   builder above as their model (and as instant placeholder while a GLB
   loads). */
export const GLB_MODELS = {
  watch: {
    // Rolex Datejust (Sketchfab CC BY, Yevhen Artamonov) — dial tint only.
    url: '/models/watch.glb',
    tint: [/^tablo_rolex/], tintMode: 'blend', tintStrength: 0.85,
  },
  headphones: {
    // AirPods Pro with charging case (Sketchfab CC BY, Jed Falcone).
    url: '/models/headphones.glb', float: true, animate: true,
  },
  phone: {
    // iPhone 14 Pro (Sketchfab CC BY, mister dude) — single textured
    // material, no tint; lighting presets provide the variants.
    url: '/models/phone.glb', float: true,
  },
  perfume: {
    url: '/models/perfume.glb',
    tint: [/Perfume_Amber/], tintMode: 'set', float: true,
  },
  sneaker: {
    url: '/models/sneaker.glb', variant: 'beach',
    tint: [/phong1SG/], tintMode: 'blend', tintStrength: 0.8,
  },
  sunglasses: {
    url: '/models/sunglasses.glb',
    tint: [/temples/, /earhooks/], tintMode: 'set', float: true,
  },
  chair: {
    url: '/models/chair.glb',
    tint: [/pillow/], tintMode: 'blend', tintStrength: 0.72,
  },
  lamp: {
    url: '/models/lamp.glb',
    tint: [/^desk_lamp_arm_01$/], tintMode: 'blend', tintStrength: 0.85, glow: true, yOffset: -0.38,
  },
  backpack: {
    url: '/models/backpack.glb',
    tint: [/^Nylon_/], tintMode: 'set',
  },
  // headphones/phone/watch: Sketchfab CC BY models above; procedural
  // builders remain as instant placeholders while GLBs load.
  // Photogrammetry-scanned real products (Poly Haven CC0): no tint —
  // the model must stay exactly the real item, photos are its renders.
  camera: { url: '/models/camera.glb' },
  chess: { url: '/models/chess.glb' },
  vase: { url: '/models/vase.glb' },
  mantelclock: { url: '/models/mantelclock.glb' },
  ukulele: { url: '/models/ukulele.glb' },
  pocketwatch: { url: '/models/pocketwatch.glb', float: true },
};

// Neutral loading placeholder for GLB-only products (never a wrong product).
function buildPlaceholder() {
  const g = new THREE.Group();
  const ring = mesh(TOR(0.72, 0.07), GOLD(), 0, 1.05, 0);
  g.add(ring);
  return { group: g, setColor() {}, tick(t) { ring.rotation.y = t * 1.4; ring.rotation.x = Math.sin(t) * 0.35; } };
}

export const BUILDERS = {
  watch: buildWatch,
  headphones: buildHeadphones,
  perfume: buildPerfume,
  sneaker: buildSneaker,
  sunglasses: buildSunglasses,
  chair: buildChair,
  lamp: buildLamp,
  backpack: buildBackpack,
  camera: buildPlaceholder,
  chess: buildPlaceholder,
  vase: buildPlaceholder,
  mantelclock: buildPlaceholder,
  ukulele: buildPlaceholder,
  pocketwatch: buildPlaceholder,
  phone: buildPlaceholder,
};
