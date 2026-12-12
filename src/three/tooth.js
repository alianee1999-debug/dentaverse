// =====================================================================
//  DentaVerse 3D — محرك إنشاء الأسنان والأمراض إجرائياً (Procedural)
//  كل سن تُبنى من طبقات حقيقية: مينا، عاج، لب، ملاط، رباط، لثة، عظم
//  ثم تُطبَّق عليها الحالة المرضية (viz) بتشويه الهندسة وتلوين الرؤوس.
// =====================================================================
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { TEETH } from '../data/teeth.js';

const DS = THREE.DoubleSide;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const C = (hex) => new THREE.Color(hex);

// ---------- ضوضاء بسيطة (Value noise) ----------
function hash(x, y, z) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
export function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  let r = 0;
  for (let dx = 0; dx < 2; dx++) for (let dy = 0; dy < 2; dy++) for (let dz = 0; dz < 2; dz++) {
    r += hash(xi + dx, yi + dy, zi + dz) * (dx ? u : 1 - u) * (dy ? v : 1 - v) * (dz ? w : 1 - w);
  }
  return r;
}

// ---------- مقاطع التاج (نصف القطر الوحدوي مقابل الارتفاع النسبي) ----------
const PROFILES = {
  incisor:  [[0.72, 0], [0.86, 0.18], [0.98, 0.5], [1.0, 0.82], [0.92, 0.96], [0.5, 1.0], [0, 1.0]],
  canine:   [[0.74, 0], [0.92, 0.25], [1.0, 0.5], [0.86, 0.74], [0.45, 0.93], [0, 1.0]],
  premolar: [[0.76, 0], [0.93, 0.2], [1.0, 0.45], [0.98, 0.7], [0.85, 0.88], [0.5, 0.97], [0, 1.0]],
  molar:    [[0.8, 0], [0.95, 0.18], [1.0, 0.42], [0.98, 0.68], [0.88, 0.86], [0.55, 0.96], [0, 0.98]],
  peg:      [[0.62, 0], [0.78, 0.25], [0.66, 0.6], [0.3, 0.9], [0, 1.0]],
};
const shapeOf = (s) => (s.peg ? 'peg' : s.kind === 'lateral' ? 'incisor' : s.kind);

function profileRadiusAt(shape, t) {
  const p = PROFILES[shape];
  for (let i = 1; i < p.length; i++) {
    if (t <= p[i][1]) { const k = (t - p[i - 1][1]) / Math.max(1e-6, p[i][1] - p[i - 1][1]); return lerp(p[i - 1][0], p[i][0], clamp(k, 0, 1)); }
  }
  return p[p.length - 1][0];
}

function finalize(g) {
  g.deleteAttribute('uv');
  if (g.getAttribute('normal')) g.deleteAttribute('normal');
  const m = mergeVertices(g, 1e-4);
  m.computeVertexNormals();
  return m;
}

function eachVertex(g, fn) {
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); fn(v, i); p.setXYZ(i, v.x, v.y, v.z); }
  p.needsUpdate = true;
}

function setColors(g, fn) {
  const p = g.attributes.position, n = p.count, arr = new Float32Array(n * 3), v = new THREE.Vector3(), c = new THREE.Color();
  for (let i = 0; i < n; i++) { v.fromBufferAttribute(p, i); fn(v, c, i); arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
}
function paint(g, fn) { // تعديل ألوان موجودة
  const p = g.attributes.position, col = g.attributes.color, v = new THREE.Vector3(), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); c.fromBufferAttribute(col, i); fn(v, c, i); col.setXYZ(i, c.r, c.g, c.b); }
  col.needsUpdate = true;
}

// ---------- هندسة التاج ----------
function crownGeo(s, { rs = 1, hs = 1, yOff = 0, amp = 1, seg = 72 } = {}) {
  const shape = shapeOf(s);
  const ctrl = PROFILES[shape].map(([r, t]) => new THREE.Vector2(r * rs, t * s.crownH * hs + yOff));
  const pts = new THREE.SplineCurve(ctrl).getPoints(56).map((p) => new THREE.Vector2(Math.max(0, p.x), p.y));
  pts[pts.length - 1].x = 0;
  let g = new THREE.LatheGeometry(pts, seg);
  const H = s.crownH * hs;
  const cusps = s.cusps;
  eachVertex(g, (v) => {
    const t = (v.y - yOff) / H;
    const ux = v.x / rs, uz = v.z / rs;
    if (shape === 'incisor') {
      v.z *= lerp(1, 0.24, smooth(0.3, 1, t));
      if (uz < 0 && t > 0.25 && t < 0.9) v.z *= 0.86; // تقعّر لساني
    } else if (shape === 'canine') {
      v.z *= lerp(1, 0.6, smooth(0.4, 1, t));
    } else if (cusps && (shape === 'premolar' || shape === 'molar')) {
      let f = 0;
      for (const [cx, cz, h] of cusps) f += h * Math.exp(-((ux - cx) ** 2 + (uz - cz) ** 2) / 0.11);
      const w = smooth(0.62, 1, t);
      v.y += s.crownH * 0.17 * amp * (Math.min(f, 1.1) - 0.62) * w;
    }
    if (s.gemination) v.y -= s.crownH * 0.12 * Math.exp(-(ux * ux) / 0.01) * smooth(0.6, 1, t);
    v.x *= s.md / 2; v.z *= s.bl / 2;
  });
  return finalize(g);
}

// ---------- هندسة الجذر ----------
const ROOT_P = [[1, 0.04], [0.97, -0.15], [0.86, -0.45], [0.62, -0.75], [0.32, -0.94], [0, -1]];
const CANAL_P = [[1, 0.04], [0.95, -0.3], [0.75, -0.7], [0.45, -0.96], [0, -0.985]];
function rootGeo(rx, rz, len, layer = 1, { canal = false, bend = 0, bulb = 0, blunt = 0, seg = 40 } = {}) {
  const prof = (canal ? CANAL_P : ROOT_P).map(([r, y]) => new THREE.Vector2(r * layer, y * len));
  if (blunt) { prof[prof.length - 2].x *= 1.8; prof[prof.length - 1].y *= 0.97; }
  const pts = new THREE.SplineCurve(prof).getPoints(seg < 40 ? 24 : 40).map((p) => new THREE.Vector2(Math.max(0, p.x), p.y));
  pts[pts.length - 1].x = 0;
  const g = new THREE.LatheGeometry(pts, seg);
  eachVertex(g, (v) => {
    const k = -v.y / len;
    const b = 1 + bulb * smooth(0.5, 0.95, k);
    v.x *= rx * b; v.z *= rz * b;
    if (bend) v.x += Math.max(0, k - 0.55) * len * bend;
  });
  return finalize(g);
}

// ---------- المواد ----------
function makeMats() {
  return {
    enamel: new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.26, clearcoat: 0.8, clearcoatRoughness: 0.2, side: DS }),
    dentin: new THREE.MeshStandardMaterial({ color: 0xe8cf9c, roughness: 0.65, side: DS }),
    pulp: new THREE.MeshStandardMaterial({ color: 0xe0525a, roughness: 0.45, emissive: 0x3a0000, side: DS }),
    cementum: new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.8, side: DS }),
    pdl: new THREE.MeshStandardMaterial({ color: 0x7fe3c4, transparent: true, opacity: 0.16, depthWrite: false, side: DS }),
    gingiva: new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.45, sheen: 0.6, sheenColor: C('#ffb3b3'), clearcoat: 0.35, side: DS }),
    bone: new THREE.MeshStandardMaterial({ color: 0xe9dcc0, roughness: 0.95, transparent: true, opacity: 0.32, depthWrite: false, side: DS }),
    lesion: new THREE.MeshStandardMaterial({ color: 0x6b3b22, roughness: 0.9, transparent: true, opacity: 0.85, side: DS }),
    periapical: new THREE.MeshStandardMaterial({ color: 0x8b2f2f, roughness: 0.6, transparent: true, opacity: 0.55, depthWrite: false, side: DS }),
    calculus: new THREE.MeshStandardMaterial({ color: 0xc9a95a, roughness: 1, side: DS }),
    metal: new THREE.MeshStandardMaterial({ color: 0x9aa7b5, roughness: 0.3, metalness: 0.9, side: DS }),
  };
}

function mesh(geo, mat, part, list) {
  const m = new THREE.Mesh(geo, mat);
  m.userData.part = part;
  m.castShadow = true;
  if (list) (list[part] ||= []).push(m);
  return m;
}

// ---------- بناء السن الكامل ----------
export function buildTooth(key, viz = {}, { mats = makeMats(), seg = 72 } = {}) {
  const s = { ...TEETH[key], key };
  const dev = viz.dev || '';
  if (dev === 'micro') { s.peg = true; s.md *= 0.72; s.bl *= 0.75; s.crownH *= 0.75; s.rootH *= 0.85; }
  if (dev === 'macro') { s.md *= 1.3; s.bl *= 1.2; s.crownH *= 1.15; s.rootH *= 1.1; }
  if (dev === 'gemination') { s.md *= 1.65; s.gemination = true; }
  const taurodont = dev === 'taurodont';
  const group = new THREE.Group();
  const parts = {};
  group.userData = { parts, spec: s, mats };

  const shape = shapeOf(s);
  const rc = PROFILES[shape][0][0];
  const isMultiRoot = s.roots > 1;
  const trunk = isMultiRoot ? (s.kind === 'premolar' ? s.rootH * 0.4 : taurodont ? 7.5 : 3.2) : 0;

  // التاج: مينا ← عاج ← لب
  const enamelG = crownGeo(s, { seg });
  const dentinG = crownGeo(s, { rs: 0.8, hs: 0.86, yOff: -0.3, amp: 0.9, seg });
  const pulpBottom = -(trunk ? trunk - 0.6 : 2.2) - (taurodont ? 1 : 0);
  const pulpScale = viz.pulp === 'enlarged' ? 0.55 : viz.pulp === 'obliterated' ? 0.12 : 0.34;
  const pulpG = crownGeo(s, { rs: pulpScale, hs: (taurodont ? 0.5 : 0.36) + (viz.pulp === 'enlarged' ? 0.15 : 0), yOff: pulpBottom, amp: 2.1, seg: 40 });
  if (taurodont) eachVertex(pulpG, (v) => { if (v.y < s.crownH * 0.1) v.y = lerp(pulpBottom, v.y, 1); });

  // ألوان المينا: أصفر عند العنق، أبيض مزرق عند الحافة القاطعة
  const isAnterior = ['incisor', 'canine'].includes(shape);
  setColors(enamelG, (v, c) => {
    const t = clamp(v.y / s.crownH, 0, 1);
    c.copy(C('#eadcb8')).lerp(C('#f5f1e6'), smooth(0, 0.55, t));
    if (isAnterior) c.lerp(C('#dfe7ee'), smooth(0.8, 1, t) * 0.7);
    const n = noise3(v.x * 2, v.y * 2, v.z * 2) * 0.04; c.offsetHSL(0, 0, n - 0.02);
  });

  // تطبيق التشوهات على طبقات التاج
  applyCrownDeform(s, viz, enamelG, dentinG, pulpG);

  const crown = new THREE.Group();
  crown.add(mesh(enamelG, mats.enamel, 'enamel', parts));
  crown.add(mesh(dentinG, mats.dentin, 'dentin', parts));
  crown.add(mesh(pulpG, mats.pulp, 'pulp', parts));
  group.add(crown);
  group.userData.crown = crown;

  // الجذور
  const rootOpts = {
    seg: Math.min(40, seg),
    bend: dev === 'dilaceration' ? 0.9 : 0,
    bulb: viz.root?.hypercementosis ? 0.55 : 0,
    blunt: viz.root?.apical ? 1 : 0,
  };
  const lenMul = viz.root?.apical ? 0.72 : taurodont ? 0.75 : 1;
  const layouts = [];
  const W = s.md / 2, B = s.bl / 2;
  if (!isMultiRoot) layouts.push({ x: 0, z: 0, rx: rc * W, rz: rc * B, len: s.rootH * lenMul, top: 0 });
  else if (s.kind === 'premolar') {
    const l = (s.rootH - trunk) * lenMul + 0.5;
    layouts.push({ x: 0, z: B * 0.42, rx: W * 0.62, rz: B * 0.36, len: l, top: -trunk + 0.6 });
    layouts.push({ x: 0, z: -B * 0.42, rx: W * 0.58, rz: B * 0.34, len: l * 0.97, top: -trunk + 0.6 });
  } else if (s.arch === 'upper') {
    const l = (s.rootH - trunk) * lenMul + 0.6;
    layouts.push({ x: W * 0.45, z: B * 0.42, rx: W * 0.33, rz: B * 0.32, len: l, top: -trunk + 0.6 });
    layouts.push({ x: -W * 0.45, z: B * 0.42, rx: W * 0.28, rz: B * 0.28, len: l * 0.9, top: -trunk + 0.6 });
    layouts.push({ x: 0, z: -B * 0.45, rx: W * 0.36, rz: B * 0.36, len: l * 1.08, top: -trunk + 0.6 });
  } else {
    const l = (s.rootH - trunk) * lenMul + 0.6;
    layouts.push({ x: W * 0.5, z: 0, rx: W * 0.3, rz: B * 0.72, len: l, top: -trunk + 0.6 });
    layouts.push({ x: -W * 0.5, z: 0, rx: W * 0.27, rz: B * 0.66, len: l * 0.93, top: -trunk + 0.6 });
  }
  const rootGroup = new THREE.Group();
  group.add(rootGroup);
  group.userData.rootGroup = rootGroup;
  const apices = [];

  if (trunk) {
    const tg = new THREE.CylinderGeometry(rc, rc * 0.95, trunk + 0.3, 48, 6, true);
    tg.translate(0, -trunk / 2 + 0.15, 0); tg.scale(W, 1, B);
    const tgF = finalize(tg);
    setColors(tgF, (v, c) => c.set('#e6d3a0'));
    rootGroup.add(mesh(tgF, mats.cementum, 'cementum', parts));
    const td = new THREE.CylinderGeometry(rc * 0.86, rc * 0.82, trunk + 0.3, 40, 1, true);
    td.translate(0, -trunk / 2 + 0.15, 0); td.scale(W, 1, B);
    rootGroup.add(mesh(td, mats.dentin, 'dentin', parts));
  }

  for (const L of layouts) {
    const pivot = new THREE.Group();
    pivot.position.set(L.x, L.top, L.z);
    pivot.rotation.z = Math.sign(L.x) * 0.11;
    pivot.rotation.x = -Math.sign(L.z) * 0.09;
    const cem = rootGeo(L.rx, L.rz, L.len, 1, rootOpts);
    setColors(cem, (v, c) => { c.set('#e6d3a0'); c.offsetHSL(0, 0, noise3(v.x * 3, v.y * 3, v.z * 3) * 0.05 - 0.025); });
    if (viz.root?.external) {
      eachVertex(cem, (v) => { const d = Math.hypot(v.y + L.len * 0.45, v.z - L.rz); if (d < 2.2) { const k = 1 - d / 2.2; v.z -= k * 0.9; } });
      cem.computeVertexNormals();
      paint(cem, (v, c) => { const d = Math.hypot(v.y + L.len * 0.45, v.z - L.rz); if (d < 2.4) c.lerp(C('#b5655a'), 1 - d / 2.4); });
    }
    const cemM = mesh(cem, mats.cementum, 'cementum', parts);
    pivot.add(cemM);
    pivot.add(mesh(rootGeo(L.rx, L.rz, L.len * 0.985, 0.86, { ...rootOpts, bulb: 0 }), mats.dentin, 'dentin', parts));
    const canalScale = viz.pulp === 'obliterated' ? 0.08 : viz.pulp === 'enlarged' ? 0.36 : 0.24;
    pivot.add(mesh(rootGeo(L.rx, L.rz, L.len * 0.98, canalScale, { ...rootOpts, canal: true, bulb: 0 }), mats.pulp, 'pulp', parts));
    // الرباط حول السني
    const pdl = mesh(cem.clone(), mats.pdl, 'pdl', parts);
    pdl.scale.setScalar(viz.pdlWide ? 1.16 : 1.07);
    pivot.add(pdl);
    rootGroup.add(pivot);
    const apex = new THREE.Vector3(L.x + (rootOpts.bend ? L.len * 0.4 * rootOpts.bend : 0), L.top - L.len, L.z);
    apex.applyAxisAngle(new THREE.Vector3(0, 0, 1), pivot.rotation.z * 0.5);
    apex.x += Math.sign(L.x) * L.len * 0.11; apex.z -= -Math.sign(L.z) * L.len * 0.09;
    apices.push(apex);
  }
  group.userData.apices = apices;
  group.userData.cervicalR = rc;
  return group;
}

// ---------- تشوهات التاج (تآكل، كسور، تسوس...) ----------
function applyCrownDeform(s, viz, enamelG, dentinG, pulpG) {
  const H = s.crownH;
  const DENTIN = C('#e3c27e'), DARK = C('#3b2414'), BROWN = C('#7a4a22'), CHALK = C('#fdfcf8'), PULPC = C('#c0303a');

  // 1) الكسر
  if (viz.fracture && viz.fracture !== 'crack' && viz.fracture !== 'root') {
    const depth = { enamel: 0.9, dentin: 0.72, pulp: 0.5 }[viz.fracture] ?? 0.7;
    const n = new THREE.Vector3(0.55, 1, 0.15).normalize();
    const p0 = new THREE.Vector3(0, H * depth, 0);
    const cut = (g, off) => eachVertex(g, (v) => {
      const d = v.clone().sub(p0).dot(n) + off;
      if (d > 0) v.sub(n.clone().multiplyScalar(d));
    });
    cut(enamelG, 0); cut(dentinG, 0.04); cut(pulpG, 0.08);
    [enamelG, dentinG, pulpG].forEach((g) => g.computeVertexNormals());
    paint(enamelG, (v, c) => {
      const d = v.clone().sub(p0).dot(n);
      if (Math.abs(d) < 0.02) {
        const ux = v.x / (s.md / 2), uz = v.z / (s.bl / 2), r = Math.hypot(ux, uz);
        const t = v.y / H;
        const dr = profileRadiusAt(shapeOf(s), t) * 0.8;
        if (viz.fracture === 'pulp' && r < 0.28) c.copy(PULPC);
        else if (r < dr && viz.fracture !== 'enamel') c.copy(DENTIN);
      }
    });
  }
  if (viz.fracture === 'crack') {
    paint(enamelG, (v, c) => { const w = Math.abs(v.x + noise3(v.y, v.z, 1) * 0.6 - 0.3); if (w < 0.12 && v.y > H * 0.35) c.lerp(C('#4b3a2a'), 0.85); });
  }

  // 2) التآكل والانسحال
  const wear = viz.wear;
  if (wear?.type === 'attrition' || wear?.type === 'erosion') {
    const amt = wear.amount ?? 0.25;
    const lim = H * (1 - amt);
    const flat = (g, off) => eachVertex(g, (v) => { if (v.y > lim - off) v.y = lim - off + (wear.type === 'erosion' ? -Math.max(0, 0.6 - Math.hypot(v.x / (s.md / 2), v.z / (s.bl / 2))) * 1.4 : 0); });
    flat(enamelG, 0); flat(dentinG, 0.05); flat(pulpG, 0.6);
    [enamelG, dentinG].forEach((g) => g.computeVertexNormals());
    paint(enamelG, (v, c) => {
      const r = Math.hypot(v.x / (s.md / 2), v.z / (s.bl / 2));
      if (v.y > lim - 1.6 && r < profileRadiusAt(shapeOf(s), (lim - 0.1) / H) * 0.78) c.copy(DENTIN).offsetHSL(0, 0, wear.type === 'erosion' ? 0.04 : -0.02);
      if (wear.type === 'erosion') c.lerp(C('#e9d39a'), 0.25);
    });
  }
  if (wear?.type === 'abrasion' || wear?.type === 'abfraction') {
    const sharp = wear.type === 'abfraction';
    const yc = 0.9, depth = 1.1 * (wear.amount ?? 1);
    const f = (v) => {
      if (v.z <= 0) return 0;
      const dy = v.y - yc;
      const prof = sharp ? Math.max(0, 1 - Math.abs(dy) / 1.0) : Math.exp(-(dy * dy) / 0.5);
      return prof * smooth(0, 0.6, v.z / (s.bl / 2)) * depth;
    };
    eachVertex(enamelG, (v) => { v.z -= f(v); });
    enamelG.computeVertexNormals();
    paint(enamelG, (v, c) => { const k = f(new THREE.Vector3(v.x, v.y, v.z + 0.001)); if (v.z > 0 && Math.abs(v.y - yc) < 1.1 && v.z < s.bl / 2 * 0.9) c.lerp(DENTIN, clamp((1.2 - Math.abs(v.y - yc)) * 0.9, 0, 1)); });
  }

  // 3) تلوين/عيوب المينا التطورية
  const en = viz.enamel || {};
  if (en.mottle) paint(enamelG, (v, c) => {
    const n = noise3(v.x * 1.3 + 7, v.y * 1.3, v.z * 1.3);
    if (n > 0.62) c.lerp(CHALK, 0.9);
    if (en.mottle > 1 && n < 0.28) c.lerp(C('#8a5a2b'), 0.7 * (en.mottle - 1));
  });
  if (en.bands) paint(enamelG, (v, c) => { const b = Math.sin(v.y * 2.2) * 0.5 + 0.5; c.lerp(C(en.bands), 0.35 + b * 0.35); });
  if (en.tint) paint(enamelG, (v, c) => c.lerp(C(en.tint), en.tintAmt ?? 0.5));
  if (en.mih) paint(enamelG, (v, c) => {
    const t = v.y / H, n = noise3(v.x * 0.8, v.y * 0.8, v.z * 0.8 + 3);
    if (t > 0.55 && n > 0.5) c.lerp(n > 0.66 ? C('#c98a3c') : C('#f1e2b0'), 0.85);
  });
  if (en.hypoplasia) {
    const yb = H * 0.55;
    eachVertex(enamelG, (v) => {
      const k = Math.exp(-((v.y - yb) ** 2) / 0.5) * (noise3(v.x * 4, v.z * 4, 0) > 0.45 ? 1 : 0.35);
      const r = Math.hypot(v.x, v.z) || 1; v.x -= (v.x / r) * k * 0.4; v.z -= (v.z / r) * k * 0.4;
    });
    enamelG.computeVertexNormals();
    paint(enamelG, (v, c) => { if (Math.abs(v.y - yb) < 1) c.lerp(C('#d8b874'), 0.7); });
  }
  if (en.ai) {
    eachVertex(enamelG, (v) => { const r = Math.hypot(v.x, v.z) || 1, k = 0.25 + noise3(v.x * 3, v.y * 3, v.z * 3) * 0.25; v.x -= (v.x / r) * k; v.z -= (v.z / r) * k; });
    enamelG.computeVertexNormals();
    paint(enamelG, (v, c) => c.lerp(C('#c99b5a'), 0.55 + noise3(v.x * 2, v.y * 2, v.z * 2) * 0.3));
  }
  if (en.di) {
    eachVertex(enamelG, (v) => { const t = v.y / H; const k = 1 + 0.12 * Math.sin(Math.PI * clamp(t * 1.4, 0, 1)) - 0.12 * smooth(0.25, 0, t); v.x *= k; v.z *= k; });
    enamelG.computeVertexNormals();
    paint(enamelG, (v, c) => { c.set('#a48b74'); c.lerp(C('#8a93a6'), noise3(v.x, v.y, v.z) * 0.5); });
  }
  if (viz.dev === 'evaginatus') eachVertex(enamelG, (v) => { const d = Math.hypot(v.x, v.z); if (v.y > H * 0.7) v.y += Math.max(0, 1 - d / 1.4) * 2.2; });
  if (viz.dev === 'invaginatus') paint(enamelG, (v, c) => { if (v.z < -s.bl * 0.2 && Math.abs(v.x) < 0.8 && Math.abs(v.y - H * 0.35) < 0.9) c.copy(DARK); });
  if (viz.dev === 'evaginatus') enamelG.computeVertexNormals();
  if (viz.pulp === 'enlarged' && viz.pinkTooth) paint(enamelG, (v, c) => { if (v.y < H * 0.6) c.lerp(C('#e6a3a3'), 0.45 * smooth(H * 0.6, H * 0.15, v.y)); });
  if (viz.pulp === 'necrotic' && !en.tint) paint(enamelG, (v, c) => c.lerp(C('#9b9488'), 0.35));

  // 4) التسوس
  const stage = viz.caries || 0;
  if (stage > 0) {
    const site = viz.cariesSite || (['premolar', 'molar'].includes(shapeOf(s)) ? 'occlusal' : 'proximal');
    const P = site === 'occlusal' ? new THREE.Vector3(0, H * 0.92, 0)
      : site === 'cervical' ? new THREE.Vector3(0, 0.9, s.bl / 2 * 0.95)
      : new THREE.Vector3(s.md / 2 * 0.9, H * 0.45, s.bl / 2 * 0.25);
    const R = [0, 1.4, 1.7, 2.2, 2.6, 2.9][stage];
    const cav = [0, 0, 0.25, 0.9, 1.6, 2.0][stage];
    if (cav) {
      eachVertex(enamelG, (v) => {
        const d = v.distanceTo(P);
        if (d < R) { const k = Math.cos((d / R) * Math.PI / 2) ** 2 * cav; const dir = v.clone().sub(new THREE.Vector3(0, H * 0.4, 0)).normalize(); v.addScaledVector(dir, -k); }
      });
      enamelG.computeVertexNormals();
    }
    paint(enamelG, (v, c) => {
      const d = v.distanceTo(P) + (noise3(v.x * 2, v.y * 2, v.z * 2) - 0.5) * 0.6;
      if (d > R * 1.25) return;
      if (stage === 1) c.lerp(CHALK, 0.95 * (1 - d / (R * 1.25)) + 0.05);
      else { const k = 1 - d / (R * 1.25); c.lerp(stage >= 3 ? DARK : BROWN, clamp(k * 1.6, 0, 1)); if (k < 0.3) c.lerp(CHALK, 0.4); }
    });
    s._cariesP = P; s._cariesR = R;
  }
}

// ---------- اللثة ----------
function buildGingiva(s, g, mats) {
  const shape = shapeOf(s);
  const rc = PROFILES[shape][0][0];
  const m = g.margin, crest = g.crest, sw = g.swell || 0;
  const ri = (y) => (y > 0 ? profileRadiusAt(shape, clamp(y / s.crownH, 0, 1)) : rc * (1 + (y / s.rootH) * 0.25)) + 0.02;
  const pts = [];
  const bottom = Math.min(crest - 1.6, m - 2);
  const steps = 8;
  for (let i = 0; i <= steps; i++) { const y = lerp(m, bottom, i / steps); pts.push(new THREE.Vector2(ri(y), y)); }
  const ro = 1.32 + sw;
  pts.push(new THREE.Vector2(ro, bottom));
  pts.push(new THREE.Vector2(ro + 0.04, lerp(bottom, m, 0.45)));
  pts.push(new THREE.Vector2(ro - 0.06 + sw * 0.2, m - 1.4));
  pts.push(new THREE.Vector2(ri(m) + 0.16 + sw * 0.75, m - 0.35));
  pts.push(new THREE.Vector2(ri(m) + 0.05, m + 0.02));
  pts.push(pts[0].clone());
  const geo0 = new THREE.LatheGeometry(new THREE.SplineCurve(pts).getPoints(90), 72);
  eachVertex(geo0, (v) => {
    // حليمات بين الأسنان (ترتفع إنسياً ووحشياً)
    const ang = Math.atan2(v.x, v.z);
    const pap = Math.abs(Math.sin(ang)) ** 3;
    if (v.y > m - 1.5) v.y += pap * (g.papilla ?? 1.6) * smooth(m - 1.5, m, v.y);
    v.x *= s.md / 2; v.z *= s.bl / 2;
  });
  const geo = finalize(geo0);
  const base = C(g.color || '#e7a1a0');
  setColors(geo, (v, c) => {
    c.copy(base);
    c.offsetHSL(0, 0, (noise3(v.x * 6, v.y * 6, v.z * 6) - 0.5) * (g.texture === 'smooth' ? 0.02 : 0.07));
    const tex = g.texture;
    const topK = smooth(m - 1.2, m + 1, v.y);
    if (tex === 'necrotic' && v.y > m - 1.2) c.lerp(C('#a8a395'), 0.6 + topK * 0.3);
    if (tex === 'desquamative') { const n = noise3(v.x * 0.9, v.y * 0.9, v.z * 0.9); if (n > 0.55) c.lerp(C('#ff3b3b'), 0.75); else if (n < 0.25) c.lerp(C('#f2ece6'), 0.6); }
    if (tex === 'lichen') { const n = noise3(v.x * 1.2, v.y * 1.2, v.z * 1.2) * 14; if (Math.abs(Math.sin(n)) < 0.18) c.lerp(C('#f7f5f0'), 0.9); }
    if (tex === 'leuko' && v.z > 0 && Math.abs(v.x) < s.md * 0.35 && v.y < m - 0.5 && v.y > crest - 1) c.lerp(C('#f4f2ea'), 0.85);
    if (tex === 'candida' && noise3(v.x * 2.4, v.y * 2.4, v.z * 2.4) > 0.68) c.lerp(C('#fbfaf3'), 0.95);
    if (tex === 'aphthous' && v.z > 0) {
      const d = Math.hypot(v.x, v.y - (crest - 0.2));
      if (d < 1.1) c.set('#efe3b0'); else if (d < 1.7) c.lerp(C('#e2302f'), 0.85);
    }
    if (tex === 'scc' && v.z > 0) {
      const d = Math.hypot(v.x - 0.5, v.y - (crest + 0.4));
      if (d < 2.6) c.lerp(noise3(v.x * 3, v.y * 3, 0) > 0.5 ? C('#b8262d') : C('#efe7dc'), 0.85);
    }
    if (tex === 'herpes' && v.z > 0 && noise3(v.x * 3.5, v.y * 3.5, v.z) > 0.72) c.lerp(C('#ff4d4d'), 0.8);
  });
  if (g.texture === 'scc') {
    const p = geo.attributes.position, n = geo.attributes.normal, v = new THREE.Vector3(), nn = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i); nn.fromBufferAttribute(n, i);
      const d = Math.hypot(v.x - 0.5, v.y - (crest + 0.4));
      if (v.z > 0 && d < 2.8) { v.addScaledVector(nn, (1 - d / 2.8) * 1.3 * noise3(v.x * 2, v.y * 2, 5)); p.setXYZ(i, v.x, v.y, v.z); }
    }
    geo.computeVertexNormals();
  }
  return mesh(geo, mats.gingiva, 'gingiva');
}

function buildBone(s, crest, mats, furcationDepth = 0) {
  const shape = shapeOf(s), rc = PROFILES[shape][0][0];
  const bottom = -s.rootH - 3.5;
  const pts = [
    [0, bottom], [1.75, bottom], [1.82, crest - 2.2], [1.5, crest], [rc + 0.14, crest], [rc + 0.08, crest - 1.2], [0.0, crest - 1.2 - furcationDepth],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const g = new THREE.LatheGeometry(pts, 64);
  eachVertex(g, (v) => { v.x *= s.md / 2; v.z *= s.bl / 2; });
  return mesh(finalize(g), mats.bone, 'bone');
}

function blob(r, mat, part, rough = 0.25, seed = 1) {
  const g = new THREE.IcosahedronGeometry(r, 3);
  eachVertex(g, (v) => { const k = 1 + (noise3(v.x * 2 + seed, v.y * 2, v.z * 2) - 0.5) * rough; v.multiplyScalar(k); });
  return mesh(finalize(g), mat, part);
}

// ---------- الغرسة السنية ----------
function buildImplant(s, mats) {
  const g = new THREE.Group();
  const pts = [];
  const top = -0.4, len = 11, r = 2.05;
  pts.push(new THREE.Vector2(0, top));
  for (let y = top; y > top - len; y -= 0.8) { pts.push(new THREE.Vector2(r, y)); pts.push(new THREE.Vector2(r - 0.42, y - 0.4)); }
  pts.push(new THREE.Vector2(r * 0.7, top - len - 0.3)); pts.push(new THREE.Vector2(0, top - len - 0.5));
  const fixture = mesh(new THREE.LatheGeometry(pts, 48), mats.metal, 'implant');
  g.add(fixture);
  const abut = mesh(new THREE.CylinderGeometry(1.55, 1.9, 3.4, 40), mats.metal, 'implant');
  abut.position.y = 1.2; g.add(abut);
  const cmat = new THREE.MeshPhysicalMaterial({ color: 0xf6f2ea, roughness: 0.18, clearcoat: 1, side: DS });
  const crown = mesh(crownGeo(s, { seg: 64 }), cmat, 'crown');
  g.add(crown);
  g.userData.parts = { implant: [fixture, abut], crown: [crown] };
  return g;
}

// =====================================================================
//  عيّنة كاملة: سن + لثة + عظم + الآفة — هذا ما يُعرض في المختبر والأطلس
// =====================================================================
export function buildSpecimen(key = 'L6', viz = {}, opts = {}) {
  const mats = makeMats();
  const root = new THREE.Group();
  const anims = [];
  const parts = {};
  const add = (m) => { root.add(m); (parts[m.userData.part] ||= []).push(m); return m; };

  let tooth;
  const spec = TEETH[key];
  const dev = viz.dev;
  if (opts.real) {
    tooth = opts.real;               // سن حقيقية (CBCT) محمّلة مسبقاً من realTooth.js
  } else if (viz.implant) {
    tooth = buildImplant(spec, mats);
  } else {
    tooth = buildTooth(key, viz, { mats });
  }
  const s = tooth.userData.spec || spec;
  const toothHolder = new THREE.Group();
  toothHolder.add(tooth);
  root.add(toothHolder);
  Object.entries(tooth.userData.parts).forEach(([k, arr]) => (parts[k] ||= []).push(...arr));

  // حالات تطورية تضيف/تحرك أسناناً
  if (dev === 'fusion' || dev === 'concrescence') {
    const twin = buildTooth(key, {}, { mats });
    const off = s.md * (dev === 'fusion' ? 0.78 : 0.92);
    tooth.position.x = -off / 2; twin.position.x = off / 2;
    toothHolder.add(twin);
    Object.entries(twin.userData.parts).forEach(([k, arr]) => (parts[k] ||= []).push(...arr));
    if (dev === 'concrescence') { const b = add(blob(1.6, mats.cementum.clone(), 'cementum', 0.3)); b.material.vertexColors = false; b.material.color.set('#e6d3a0'); b.position.set(0, -s.rootH * 0.6, 0); b.scale.set(1.6, 2.6, 1); }
  }
  if (dev === 'mesiodens') {
    const sup = buildTooth('U2', { dev: 'micro' }, { mats });
    sup.position.set(s.md * 0.95, -s.rootH * 0.35, -1.5); sup.rotation.z = Math.PI * 0.85; sup.scale.setScalar(0.85);
    root.add(sup); Object.entries(sup.userData.parts).forEach(([k, arr]) => (parts[k] ||= []).push(...arr));
  }
  if (dev === 'impacted') { tooth.rotation.z = -1.05; tooth.position.set(s.md * 0.15, -s.crownH - 4, 0); }
  if (dev === 'partial') tooth.position.y = -s.crownH * 0.45;
  if (dev === 'missing') {
    tooth.visible = false;
    const ghost = buildTooth(key, {}, {});
    ghost.traverse((o) => { if (o.isMesh) { o.material = new THREE.MeshBasicMaterial({ color: 0x3ee0c9, wireframe: true, transparent: true, opacity: 0.12 }); o.userData.part = 'ghost'; } });
    root.add(ghost);
  }
  if (viz.mobility) anims.push((t) => { toothHolder.rotation.z = Math.sin(t * 7) * 0.012 * viz.mobility; toothHolder.rotation.x = Math.cos(t * 5) * 0.006 * viz.mobility; });

  // اللثة والعظم
  const boneLoss = viz.boneLoss || 0;
  const crest = -1.8 - boneLoss;
  const recession = viz.recession || 0;
  const gv = viz.gingiva || {};
  const closedRidge = dev === 'missing' || dev === 'impacted';
  const margin = closedRidge ? s.crownH + 2 : (dev === 'partial' ? s.crownH * 0.3 : 1.3 - recession + (gv.marginUp || 0));
  if (!viz.noGingiva) {
    const gm = buildGingiva(s, {
      margin: closedRidge ? 0.6 : margin, crest: Math.min(crest, margin - 1.2), swell: gv.swell || 0,
      color: gv.color, texture: gv.texture, papilla: gv.papilla,
    }, mats);
    if (closedRidge) { gm.scale.set(1.05, 1, 1.05); }
    add(gm);
    if (closedRidge) {
      const ridge = add(blob(1, mats.gingiva, 'gingiva', 0.1));
      ridge.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(ridge.geometry.attributes.position.count * 3).fill(0.9), 3));
      const cc = C('#e7a1a0'); const ca = ridge.geometry.attributes.color; for (let i = 0; i < ca.count; i++) ca.setXYZ(i, cc.r, cc.g, cc.b);
      ridge.scale.set(s.md * 0.66, 2.2, s.bl * 0.66); ridge.position.y = 0.6;
    }
  }
  add(buildBone(s, crest, mats, 0));
  if (closedRidge && dev === 'impacted') {
    const cover = add(blob(1, mats.bone, 'bone', 0.1)); cover.scale.set(s.md * 0.7, 3, s.bl * 0.7); cover.position.y = -1.5;
  }

  // القلح
  if (viz.calculus) {
    const cg = new THREE.TorusGeometry(1, 0.075 * viz.calculus + 0.03, 10, 80);
    cg.rotateX(Math.PI / 2);
    eachVertex(cg, (v) => {
      const k = 1 + (noise3(v.x * 6, v.y * 6, v.z * 6) - 0.5) * 0.35;
      const rc = tooth.userData.cervicalR || 0.75;
      v.x *= rc * (s.md / 2) * 1.04 * k; v.z *= rc * (s.bl / 2) * 1.04 * k; v.y = v.y * 6 * k;
    });
    cg.computeVertexNormals();
    const cal = add(mesh(cg, mats.calculus, 'calculus'));
    cal.position.y = -0.2 - recession * 0.5;
    if (viz.calculus > 1) { const sub = cal.clone(); sub.material = mats.calculus.clone(); sub.material.color.set('#4d4a2a'); sub.position.y = Math.max(crest + 0.6, -2.2 - recession); sub.scale.multiplyScalar(0.97); add(sub); }
  }

  // النزف عند السبر
  if (viz.bleeding) {
    const dropMat = new THREE.MeshPhysicalMaterial({ color: 0xb3001b, roughness: 0.1, clearcoat: 1 });
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.3;
      const d = add(mesh(new THREE.SphereGeometry(0.28 + Math.random() * 0.15, 16, 12), dropMat, 'gingiva'));
      d.position.set(Math.sin(a) * s.md / 2 * 0.95, margin + 0.1, Math.cos(a) * s.bl / 2 * 0.95);
      d.scale.y = 1.4;
    }
  }

  // آفات اللثة الكتلية
  if (gv.texture === 'lobulated') {
    const m = new THREE.MeshPhysicalMaterial({ color: 0xc81e3a, roughness: 0.25, clearcoat: 0.8 });
    const g = add(blob(2.4, m, 'lesion', 0.45, 3)); g.position.set(s.md / 2 * 0.9, margin + 0.5, s.bl / 2 * 0.7);
  }
  if (gv.texture === 'herpes') {
    const vm = new THREE.MeshPhysicalMaterial({ color: 0xfdf4dc, roughness: 0.1, transmission: 0.3, transparent: true, opacity: 0.9 });
    for (let i = 0; i < 9; i++) { const v = add(mesh(new THREE.SphereGeometry(0.35, 12, 10), vm, 'lesion')); const a = -0.9 + i * 0.22; v.position.set(Math.sin(a) * s.md / 2 * 1.25, margin - 1 - (i % 3) * 0.8, Math.cos(a) * s.bl / 2 * 1.25); }
  }
  if (viz.perioAbscess) {
    const m = new THREE.MeshPhysicalMaterial({ color: 0xd2453f, roughness: 0.3, clearcoat: 0.6 });
    const a = add(blob(2.1, m, 'lesion', 0.2)); a.position.set(0, crest + 0.5, s.bl / 2 * 1.25); a.scale.set(1.2, 1.1, 0.7);
    const tip = add(blob(0.6, new THREE.MeshStandardMaterial({ color: 0xf2d36b }), 'lesion', 0.2)); tip.position.set(0, crest + 0.9, s.bl / 2 * 1.25 + 1.35);
  }
  if (viz.operculum) {
    const m = new THREE.MeshPhysicalMaterial({ color: 0xd04a4a, roughness: 0.35, side: DS });
    const f = add(blob(1, m, 'gingiva', 0.2)); f.scale.set(s.md * 0.4, 1.1, s.bl * 0.62); f.position.set(-s.md * 0.22, tooth.position.y + s.crownH + 0.4, 0);
  }

  // آفات حول الذروة
  const apices = (tooth.userData.apices || []).map((a) => a.clone().add(tooth.position));
  const pa = viz.periapical;
  if (pa && apices.length) {
    for (const ap of apices.slice(0, pa === 'cyst' ? 1 : 3)) {
      let o;
      if (pa === 'pdl') { o = blob(1.0, mats.periapical, 'periapical', 0.1); o.material.opacity = 0.3; }
      else if (pa === 'granuloma') o = blob(2.0, mats.periapical, 'periapical', 0.35);
      else if (pa === 'abscess') { o = blob(2.5, mats.periapical, 'periapical', 0.45); o.material.color.set('#a33a2a'); const pus = blob(1.1, new THREE.MeshStandardMaterial({ color: 0xe8cf5a, transparent: true, opacity: 0.85 }), 'periapical', 0.3); o.add(pus); }
      else if (pa === 'cyst') { o = blob(4.2, mats.periapical, 'periapical', 0.04); o.material.color.set('#5a2a3a'); o.material.opacity = 0.42; const rim = new THREE.Mesh(new THREE.SphereGeometry(4.35, 40, 30), new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true, transparent: true, opacity: 0.18 })); rim.userData.part = 'periapical'; o.add(rim); }
      else if (pa === 'osteitis') { o = blob(2.6, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, transparent: true, opacity: 0.85 }), 'periapical', 0.4); }
      o.position.copy(ap).add(new THREE.Vector3(0, pa === 'cyst' ? -2.2 : -0.6, 0));
      add(o);
    }
    if (viz.parulis) {
      const m = new THREE.MeshPhysicalMaterial({ color: 0xe86a5a, roughness: 0.3 });
      const p = add(blob(1.0, m, 'lesion', 0.2)); p.position.set(0, -s.rootH * 0.55, s.bl / 2 * 1.75);
      const head = add(blob(0.45, new THREE.MeshStandardMaterial({ color: 0xf2d36b }), 'lesion', 0.2)); head.position.copy(p.position).add(new THREE.Vector3(0, 0, 0.9));
    }
  }

  // آفة العاج الداخلية (التسوس)
  if ((viz.caries || 0) >= 2 && s._cariesP) {
    const depthR = [0, 0, 0.9, 2.0, 3.0, 3.6][viz.caries];
    const l = blob(depthR, mats.lesion, 'lesion', 0.35, 4);
    const c = s._cariesP.clone().lerp(new THREE.Vector3(0, s.crownH * 0.45, 0), 0.32);
    l.position.copy(c).add(tooth.position);
    l.scale.set(1, 1.25, 1);
    if (viz.caries === 2) l.material.opacity = 0.5;
    add(l);
  }

  // حالة اللب
  const pulpMat = tooth.userData.mats?.pulp;
  if (pulpMat) {
    if (viz.pulp === 'inflamed') { pulpMat.color.set('#ff1f2d'); anims.push((t) => { pulpMat.emissive.setRGB(0.45 + Math.sin(t * 4) * 0.35, 0, 0); }); }
    if (viz.pulp === 'hyperemic') { pulpMat.color.set('#ff4a55'); pulpMat.emissive.set('#5a0008'); }
    if (viz.pulp === 'necrotic') { pulpMat.color.set('#3b302c'); pulpMat.emissive.set('#000000'); }
    if (viz.pulp === 'enlarged') { pulpMat.color.set('#ff6f8a'); }
  }
  if (viz.pdlWide) { const pm = (tooth.userData.mats || mats).pdl; pm.opacity = 0.42; pm.color.set('#56d6a8'); }
  if (viz.recession) mats.cementum.color.set('#f2e2b6');
  if (viz.implant && viz.boneLoss) { /* الخيوط المكشوفة تظهر تلقائياً بانخفاض العظم */ }

  root.userData = { parts, anims, spec: s, mats };
  root.position.y = -(s.crownH - s.rootH) * 0.15;
  return root;
}

// =====================================================================
//  القوس السني الكامل (32 سناً) بترقيم FDI
// =====================================================================
export function buildArch(onTooth) {
  const group = new THREE.Group();
  const teeth = [];
  const order = [1, 2, 3, 4, 5, 6, 7, 8];
  const placeArch = (prefix, upper) => {
    // منحنى قوس تشريحي (نقاط تحكم بالمليمتر)
    const k = upper ? 1.05 : 1, oz = upper ? 1.6 : 0;
    const ctrl = [[0, 0], [9, -2.5], [17, -8], [22, -17], [25.5, -30], [28, -48], [28.6, -60]]
      .map(([x, z]) => new THREE.Vector3(x * k, 0, z * k + oz));
    const samples = new THREE.CatmullRomCurve3(ctrl).getSpacedPoints(800);
    const step = samples[0].distanceTo(samples[1]);
    for (const side of [-1, 1]) {
      let dist = 0.15;
      for (const pos of order) {
        const key = `${prefix}${pos}`; const s = TEETH[key];
        const idx = Math.min(samples.length - 2, Math.round((dist + s.md / 2) / step));
        const p = samples[idx].clone(); p.x *= side;
        const q = samples[idx + 1].clone(); q.x *= side;
        const tan = q.clone().sub(p).normalize();
        const n = new THREE.Vector3(tan.z, 0, -tan.x);
        if (n.dot(p.clone().sub(new THREE.Vector3(0, 0, -18))) < 0) n.negate();
        dist += s.md + 0.25;
        const t = buildTooth(key, {}, { seg: 40 });
        const holder = new THREE.Group();
        const inner = new THREE.Group();
        inner.add(t);
        if (upper) inner.rotation.z = Math.PI;
        holder.add(inner);
        holder.position.copy(p).add(new THREE.Vector3(0, upper ? 3 + s.crownH : -3 - s.crownH, 0));
        holder.rotation.y = Math.atan2(n.x, n.z);
        const quadrant = upper ? (side < 0 ? 1 : 2) : (side < 0 ? 4 : 3);
        const fdi = quadrant * 10 + pos;
        holder.userData = { fdi, key };
        t.traverse((o) => { if (o.isMesh) { o.userData.fdi = fdi; o.userData.key = key; } });
        group.add(holder);
        teeth.push(holder);
      }
    }
  };
  placeArch('U', true);
  placeArch('L', false);
  group.userData.teeth = teeth;
  return group;
}

export function setPartVisible(obj, part, visible) {
  obj.traverse((o) => { if (o.isMesh && o.userData.part === part) o.visible = visible; });
}
export function setPartOpacity(obj, part, op) {
  obj.traverse((o) => {
    if (o.isMesh && o.userData.part === part) {
      o.material.transparent = op < 0.999; o.material.opacity = op; o.material.depthWrite = op > 0.9; o.material.needsUpdate = true;
    }
  });
}
