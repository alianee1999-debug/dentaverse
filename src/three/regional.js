// =====================================================================
//  DentaVerse 3D — مشاهد إقليمية للأمراض التي تتجاوز السن الواحدة:
//  مقطع فك بعدة أسنان، فك سفلي كامل، مخاطية (لسان/شدق/حنك/شفة/قاع الفم)،
//  الغدد اللعابية، المفصل الفكي الصدغي، الأعصاب، والأقواس السنية.
//  كل مشهد يُبنى إجرائياً من وصف بسيط في src/data/scenes.js
// =====================================================================
import * as THREE from 'three';
import { buildTooth, noise3 } from './tooth.js';
import { TEETH } from '../data/teeth.js';

const DS = THREE.DoubleSide;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const C = (h) => new THREE.Color(h);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const gauss = (d2, s) => Math.exp(-d2 / (2 * s * s));
// ضوضاء ناعمة بطبقتين ومحاور مائلة (تتجنب مظهر المربعات)
const soft = (x, y, z = 0) => (noise3(x * 0.8 + y * 0.6, y * 0.8 - x * 0.6, z) * 0.6 + noise3(x * 1.9 - y * 0.7, y * 1.9 + x * 0.7, z + 5) * 0.4);
let SEED = 1;
const rnd = () => { SEED = (SEED * 16807) % 2147483647; return (SEED - 1) / 2147483646; };

// ---------------------------------------------------------------------
//  المواد
// ---------------------------------------------------------------------
function mats() {
  const std = (o) => new THREE.MeshStandardMaterial({ side: DS, ...o });
  const phy = (o) => new THREE.MeshPhysicalMaterial({ side: DS, ...o });
  return {
    bone: std({ color: 0xe9dcc0, roughness: 0.95, transparent: true, opacity: 0.3, depthWrite: false, vertexColors: true }),
    boneSolid: std({ color: 0xeadfc6, roughness: 0.85, transparent: true, opacity: 0.62, depthWrite: false }),
    boneOpaque: std({ color: 0xece1c8, roughness: 0.8 }),
    gum: phy({ color: 0xffffff, vertexColors: true, roughness: 0.45, sheen: 0.5, sheenColor: C('#ffb3b3'), clearcoat: 0.3 }),
    mucosa: phy({ color: 0xffffff, vertexColors: true, roughness: 0.5, sheen: 0.45, sheenColor: C('#ffc0c0'), clearcoat: 0.35, clearcoatRoughness: 0.4 }),
    lucent: std({ color: 0x2a1222, roughness: 0.6, transparent: true, opacity: 0.62, depthWrite: false, emissive: 0x12020a }),
    rim: new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true, transparent: true, opacity: 0.22 }),
    opaque: std({ color: 0xf6f0de, roughness: 0.7 }),
    inflamed: phy({ color: 0xd8322f, roughness: 0.4, transparent: true, opacity: 0.38, depthWrite: false }),
    pus: std({ color: 0xe8cf5a, roughness: 0.5 }),
    nerve: std({ color: 0xf2d04a, roughness: 0.5, emissive: 0x2a2000 }),
    artery: std({ color: 0xd2343b, roughness: 0.45 }),
    vein: std({ color: 0x3757b8, roughness: 0.45 }),
    gland: phy({ color: 0xe8b98e, roughness: 0.55, sheen: 0.4, sheenColor: C('#ffd9b0') }),
    muscle: std({ color: 0xffffff, vertexColors: true, roughness: 0.6 }),
    disc: phy({ color: 0x9fb4cf, roughness: 0.35, clearcoat: 0.6 }),
    soft: phy({ color: 0xe89aa0, roughness: 0.5, transparent: true, opacity: 0.55, depthWrite: false }),
    air: std({ color: 0x9fd3ff, roughness: 0.2, transparent: true, opacity: 0.18, depthWrite: false }),
    metal: std({ color: 0xaab4c2, roughness: 0.25, metalness: 0.9 }),
    acrylic: phy({ color: 0xe47f8f, roughness: 0.25, clearcoat: 0.9 }),
    blood: phy({ color: 0x8e0f1c, roughness: 0.15, clearcoat: 1 }),
    glow: new THREE.MeshBasicMaterial({ color: 0xff2a2a, transparent: true, opacity: 0.45, depthWrite: false }),
  };
}

function tag(o, part) { o.userData.part = part; o.traverse?.((c) => { if (c.isMesh && !c.userData.part) c.userData.part = part; }); return o; }
const meshOf = (g, m, part) => tag(new THREE.Mesh(g, m), part);

// كتلة عضوية (كيس/ورم/تورم)
function blob(r, mat, part, rough = 0.25, freq = 1.6, detail = 4) {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const p = g.attributes.position, v = V(), s = rnd() * 50;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const k = 1 + (noise3(v.x * freq + s, v.y * freq, v.z * freq) - 0.5) * 2 * rough;
    v.multiplyScalar(r * k); p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return meshOf(g, mat, part);
}
function tube(pts, r, mat, part, seg = 64, rs = 10) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => (p.isVector3 ? p : V(...p))));
  const m = meshOf(new THREE.TubeGeometry(curve, seg, r, rs, false), mat, part);
  m.userData.curve = curve;
  return m;
}
function pulse(anims, obj, speed = 3, amt = 0.08, base = 1) {
  const s0 = obj.scale.clone();
  anims.push((t) => { const k = base + Math.sin(t * speed) * amt; obj.scale.set(s0.x * k, s0.y * k, s0.z * k); });
}
function glowPulse(anims, mat, speed = 3, lo = 0.15, hi = 0.55) {
  anims.push((t) => { mat.opacity = lo + (Math.sin(t * speed) * 0.5 + 0.5) * (hi - lo); });
}
// نبضات كهربائية تسير على عصب
function sparks(anims, group, curve, color = 0xfff27a, n = 2, speed = 0.45, r = 0.9) {
  const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
  for (let i = 0; i < n; i++) {
    const s = meshOf(new THREE.SphereGeometry(r, 14, 10), m, 'nerve');
    group.add(s);
    anims.push((t) => { const u = ((t * speed + i / n) % 1); s.position.copy(curve.getPointAt(u)); s.scale.setScalar(0.6 + Math.sin(u * Math.PI) * 0.8); });
  }
}

// ---------------------------------------------------------------------
//  الرسّام: يلوّن ويشوّه أي سطح لثوي/مخاطي حسب وصف الآفة
// ---------------------------------------------------------------------
function makeSurface(geo, baseFn) {
  if (geo.index) geo = geo.toNonIndexed();
  geo = mergeClose(geo);
  geo.computeVertexNormals();
  const pos = geo.attributes.position, n = pos.count;
  const col = new Float32Array(n * 3), c = C('#fff'), v = V();
  for (let i = 0; i < n; i++) { v.fromBufferAttribute(pos, i); baseFn(v, c, i); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const N0 = geo.attributes.normal.array.slice();
  const disp = new Float32Array(n);
  return { geo, N0, disp, P0: pos.array.slice(), anims: [], extras: [] };
}
function mergeClose(g) {
  // دمج الرؤوس المتطابقة (بدون مكتبات خارجية) لتنعيم الإضاءة
  const p = g.attributes.position.array, map = new Map(), idx = [], verts = [];
  for (let i = 0; i < p.length / 3; i++) {
    const k = `${Math.round(p[i * 3] * 1e3)},${Math.round(p[i * 3 + 1] * 1e3)},${Math.round(p[i * 3 + 2] * 1e3)}`;
    let j = map.get(k);
    if (j === undefined) { j = verts.length / 3; map.set(k, j); verts.push(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]); }
    idx.push(j);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  out.setIndex(idx);
  return out;
}
function nearestVertex(S, at) {
  const p = S.P0; let best = 0, bd = Infinity;
  for (let i = 0; i < p.length / 3; i++) { const d = (p[i * 3] - at[0]) ** 2 + (p[i * 3 + 1] - at[1]) ** 2 + (p[i * 3 + 2] - at[2]) ** 2; if (d < bd) { bd = d; best = i; } }
  return best;
}
// يمرّ على الرؤوس القريبة من مركز الآفة ويعطي إحداثيات محلية (a,b) على السطح
function region(S, L, fn) {
  const ci = nearestVertex(S, L.at);
  const P = S.P0, N = S.N0;
  const c = V(P[ci * 3], P[ci * 3 + 1], P[ci * 3 + 2]);
  const n = V(N[ci * 3], N[ci * 3 + 1], N[ci * 3 + 2]).normalize();
  const d0 = L.dir ? V(...L.dir) : (Math.abs(n.x) < 0.9 ? V(1, 0, 0) : V(0, 0, 1));
  const t1 = d0.sub(n.clone().multiplyScalar(d0.dot(n))).normalize();
  const t2 = n.clone().cross(t1);
  const col = S.geo.attributes.color, cc = C('#fff'), d = V(), vn = V();
  const R = (L.r || 3) * 1.8;
  for (let i = 0; i < P.length / 3; i++) {
    d.set(P[i * 3] - c.x, P[i * 3 + 1] - c.y, P[i * 3 + 2] - c.z);
    if (d.lengthSq() > R * R * 4) continue;
    vn.set(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]);
    if (vn.dot(n) < 0.15) continue;
    const a = d.dot(t1) / (L.sx || 1), b = d.dot(t2) / (L.sy || 1), h = d.dot(n);
    if (Math.abs(h) > R) continue;
    cc.fromBufferAttribute(col, i);
    const r = Math.hypot(a, b);
    const out = fn({ a, b, r, i, c: cc, v: V(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]) });
    col.setXYZ(i, cc.r, cc.g, cc.b);
    if (out) S.disp[i] += out;
  }
  col.needsUpdate = true;
  return { c, n, t1, t2 };
}
// حافة غير منتظمة
const edge = (L, a, b, r) => r * (1 + ((noise3(a * (L.ef || 0.35) + 3.1, b * (L.ef || 0.35), L.seed || 1) - 0.5) * 2 * (L.irr ?? 0.35)));
// نقاط موزعة داخل دائرة على السطح (للحويصلات، الحبيبات، الشعيرات…)
function scatter(S, L, count, fn) {
  const fr = region(S, { ...L, r: 0.01 }, () => 0);
  const P = S.P0, N = S.N0, out = [];
  for (let k = 0; k < count; k++) {
    const ang = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()) * (L.r || 3);
    const target = fr.c.clone().addScaledVector(fr.t1, Math.cos(ang) * rr * (L.sx || 1)).addScaledVector(fr.t2, Math.sin(ang) * rr * (L.sy || 1));
    const i = nearestVertex(S, [target.x, target.y, target.z]);
    out.push(fn(V(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]), V(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]).normalize(), k));
  }
  return out;
}

const LES = {
  // لويحة بيضاء (طلوان، تقرن احتكاكي، طلوان مشعر…)
  white(S, L) {
    const col = C(L.color || '#f4f1ea');
    region(S, L, ({ a, b, r, c }) => {
      const R = edge(L, a, b, L.r);
      if (r > R * 1.15) return 0;
      let k = smooth(R * 1.15, R * 0.85, r);
      const cv = L.ax === 'a' ? a : b;
      if (L.tex === 'corrugated') k *= 0.55 + 0.45 * (Math.sin(cv * 2.6) * 0.5 + 0.5);
      if (L.tex === 'fissured') k *= noise3(a * 1.2, b * 1.2, 9) > 0.32 ? 1 : 0.35;
      if (L.tex === 'filmy') k *= 0.45;
      if (L.tex === 'verrucous') k *= 0.75 + noise3(a * 2.5, b * 2.5, 4) * 0.25;
      c.lerp(col, k * (L.amt ?? 0.95));
      let h = (L.raise ?? 0.35) * k;
      if (L.tex === 'verrucous') h += noise3(a * 2.2, b * 2.2, 1) * 1.1 * k;
      if (L.tex === 'corrugated') h += (Math.sin(cv * 2.6) * 0.5 + 0.5) * 0.35 * k;
      return h;
    });
  },
  // بقعة حمراء (طلوان أحمر، التهاب، فقد الحليمات)
  red(S, L) {
    const col = C(L.color || '#c8243a');
    region(S, L, ({ a, b, r, c }) => {
      const R = edge(L, a, b, L.r);
      if (r > R * 1.15) return 0;
      const k = smooth(R * 1.15, R * 0.8, r);
      c.lerp(col, k * (L.amt ?? 0.9));
      if (L.speckle && noise3(a * 1.6, b * 1.6, 7) > 0.62) c.lerp(C('#f6f1e6'), 0.9 * k);
      if (L.border) { const e = Math.exp(-((r - R) ** 2) / 0.35); c.lerp(C(L.border), e * 0.95); return e * 0.3; }
      return (L.raise ?? -0.15) * k;
    });
  },
  // قرحة: فوهة صفراء رمادية مع هالة حمراء وحافة مرتفعة اختيارية
  ulcer(S, L) {
    region(S, L, ({ a, b, r, c }) => {
      const R = edge(L, a, b, L.r);
      if (r > R + (L.halo ?? 1.4) + 0.5) return 0;
      const halo = smooth(R + (L.halo ?? 1.4), R, r);
      c.lerp(C(L.haloColor || '#d0313d'), halo * 0.85);
      let h = 0;
      if (r < R) {
        const k = smooth(R, R * 0.75, r);
        c.lerp(C(L.base || '#e9d9a6'), k * 0.95);
        if (L.necrotic) c.lerp(C('#7d7266'), k * noise3(a, b, 2) * 0.8);
        h -= (L.depth ?? 0.8) * k;
      }
      if (L.rolled) h += Math.exp(-((r - R) ** 2) / 0.4) * L.rolled;
      return h;
    });
  },
  // تآكلات ممزقة مع أطراف ظهارية (الفقاع)
  erosion(S, L) {
    region(S, L, ({ a, b, r, c }) => {
      if (r > L.r * 1.2) return 0;
      const n = noise3(a * 0.6 + 4, b * 0.6, 2);
      if (n < 0.45) return 0;
      const k = smooth(0.45, 0.55, n) * smooth(L.r * 1.2, L.r * 0.8, r);
      c.lerp(C('#c3142c'), k * 0.95);
      const tagE = Math.abs(n - 0.47) < 0.03;
      if (tagE) { c.lerp(C('#f0ece3'), 0.85); return 0.2; }
      return -0.35 * k;
    });
  },
  // خطوط ويكهام الشبكية
  striae(S, L) {
    region(S, L, ({ a, b, r, c }) => {
      if (r > L.r * 1.1) return 0;
      const w = smooth(L.r * 1.1, L.r * 0.7, r);
      if (L.center) c.lerp(C(L.center), smooth(L.r * 0.6, 0, r) * 0.8);
      const lace = Math.abs(Math.sin(a * 1.3 + noise3(a * 0.4, b * 0.4, 1) * 4) * Math.sin(b * 1.1 + noise3(b * 0.4, a * 0.4, 2) * 4));
      const line = L.radial ? Math.abs(Math.sin(Math.atan2(b, a) * 9)) > 0.93 && r > L.r * 0.45 : lace < 0.12;
      if (line) { c.lerp(C('#f8f6f0'), 0.92 * w); return 0.12 * w; }
      return 0;
    });
  },
  // اللسان الجغرافي
  map(S, L) {
    region(S, L, ({ a, b, r, c }) => {
      if (r > L.r) return 0;
      const n = noise3(a * 0.18 + 2, b * 0.18, 5);
      if (n > 0.56) { c.lerp(C('#d9414e'), 0.85); return -0.18; }
      if (n > 0.52) { c.lerp(C('#fbf6e8'), 0.95); return 0.22; }
      return 0;
    });
  },
  // تصبغ (وشم الأملغم، الميلانوما…)
  pigment(S, L) {
    const col = C(L.color || '#4a5262');
    region(S, L, ({ a, b, r, c }) => {
      const R = edge(L, a, b, L.r);
      if (r > R * 1.2) return 0;
      const k = smooth(R * 1.2, R * 0.7, r);
      c.lerp(col, k * (L.amt ?? 0.85));
      if (L.vari) c.lerp(C(noise3(a * 0.9, b * 0.9, 3) > 0.5 ? '#1b1010' : '#7a4a35'), k * 0.6);
      return (L.raise || 0) * k * (1 + (L.vari ? noise3(a, b, 8) : 0));
    });
  },
  // تدرّج لوني منتشر (احمرار عام، شحوب، تليف)
  tint(S, L) {
    const col = C(L.color);
    region(S, L, ({ a, b, r, c }) => {
      if (r > L.r) return 0;
      const k = smooth(L.r, L.r * 0.5, r) * (L.amt ?? 0.6);
      c.lerp(col, k);
      if (L.bands) { const band = Math.abs(Math.sin(a * 0.9 + noise3(a * 0.3, b * 0.3, 6) * 2)); if (band > 0.9) { c.lerp(C('#f5efe8'), 0.75 * k / (L.amt ?? 0.6)); return 0.25; } }
      if (L.fissures) { const f = Math.abs(noise3(a * 0.5, b * 0.5, 11) - 0.5); if (f < 0.03) { c.lerp(C('#7b1e28'), 0.8); return -0.6; } }
      if (L.lobulated) return (noise3(a * 0.6, b * 0.6, 12) - 0.5) * 0.9 * k;
      if (L.glossy) return -0.05;
      return 0;
    });
  },
  // حويصلات/فقاعات
  vesicles(S, L, group) {
    const m = new THREE.MeshPhysicalMaterial({ color: L.color || 0xfaf3df, roughness: 0.08, transmission: 0.35, transparent: true, opacity: 0.88, clearcoat: 1 });
    const ring = L.halo !== false;
    scatter(S, L, L.n || 10, (p, n) => {
      const s = (L.size || 0.6) * (0.7 + rnd() * 0.6);
      const v = meshOf(new THREE.SphereGeometry(s, 16, 12), m, 'lesion');
      v.position.copy(p).addScaledVector(n, s * 0.25); v.scale.set(1, 1, 1);
      v.lookAt(p.clone().add(n)); v.scale.z = 0.7;
      group.add(v);
      if (ring) region(S, { at: [p.x, p.y, p.z], r: s * 2 }, ({ r, c }) => { if (r < s * 1.9) c.lerp(C('#d6303e'), smooth(s * 1.9, s, r) * 0.8); return 0; });
      if (L.broken && rnd() > 0.5) { v.visible = false; region(S, { at: [p.x, p.y, p.z], r: s * 1.3 }, ({ r, c }) => { if (r < s * 1.2) { c.lerp(C('#e8d7a0'), 0.9); return -0.2; } return 0; }); }
    });
  },
  // حبيبات صغيرة (فوردايس، فتحات الغدد الملتهبة)
  dots(S, L) {
    const col = C(L.color || '#f2d36b');
    scatter(S, L, L.n || 30, (p) => {
      region(S, { at: [p.x, p.y, p.z], r: L.size || 0.4 }, ({ r, c }) => {
        const s = L.size || 0.4; if (r > s) return 0;
        const k = smooth(s, s * 0.4, r); c.lerp(col, k * 0.95);
        if (L.ring) { const e = Math.exp(-((r - s * 0.8) ** 2) / 0.05); c.lerp(C(L.ring), e); }
        return (L.raise ?? 0.12) * k;
      });
    });
  },
  // عقيدة/كتلة (ورم ليفي، ورم وعائي…)
  nodule(S, L) {
    const col = C(L.color || '#e99a9a');
    region(S, L, ({ a, b, r, c }) => {
      const R = L.lobes ? edge({ ...L, irr: 0.28, ef: 0.5 }, a, b, L.r) : L.r;
      if (r > R) return 0;
      const k = Math.sqrt(Math.max(0, 1 - (r / R) ** 2));
      c.lerp(col, smooth(R, R * 0.7, r) * (L.amt ?? 0.85));
      if (L.ulcer && r < R * 0.35) c.lerp(C('#e5d6a2'), 0.9);
      if (L.vessels && noise3(a * 1.3, b * 1.3, 5) > 0.66) c.lerp(C('#9d1630'), 0.7);
      return (L.h ?? L.r * 0.8) * k + (L.lobes ? (noise3(a * 0.9, b * 0.9, 2) - 0.5) * 0.8 * k : 0);
    });
    if (L.blanch) S.anims.push({ L, col });
  },
  // نتوءات حليمية (قرنبيطية)
  papillary(S, L, group) {
    const m = new THREE.MeshPhysicalMaterial({ color: L.color || 0xf3ece2, roughness: 0.6, sheen: 0.3 });
    region(S, L, ({ r, c }) => { if (r < L.r) { c.lerp(C(L.color || '#f3ece2'), 0.8); return 0.4; } return 0; });
    scatter(S, L, L.n || 40, (p, n) => {
      const h = (L.h || 2) * (0.6 + rnd() * 0.6);
      const f = meshOf(new THREE.ConeGeometry(0.35 + rnd() * 0.25, h, 8), m, 'lesion');
      f.position.copy(p).addScaledVector(n, h / 2);
      f.quaternion.setFromUnitVectors(V(0, 1, 0), n.clone().add(V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(0.5)).normalize());
      group.add(f);
    });
  },
  // شعيرات (اللسان الأسود المشعر)
  hairs(S, L, group) {
    const m = new THREE.MeshStandardMaterial({ color: L.color || 0x2b1d12, roughness: 0.9 });
    region(S, L, ({ r, c }) => { if (r < L.r) c.lerp(C(L.color || '#2b1d12'), smooth(L.r, L.r * 0.6, r) * 0.9); return 0; });
    const geo = new THREE.CylinderGeometry(0.07, 0.12, 1, 5);
    const inst = new THREE.InstancedMesh(geo, m, L.n || 500); inst.userData.part = 'lesion';
    const q = new THREE.Quaternion(), mat4 = new THREE.Matrix4();
    scatter(S, L, L.n || 500, (p, n, k) => {
      const h = (L.h || 2.4) * (0.5 + rnd());
      const dir = n.clone().add(V(0, 0, -0.9)).normalize();
      q.setFromUnitVectors(V(0, 1, 0), dir);
      mat4.compose(p.clone().addScaledVector(dir, h / 2), q, V(1, h, 1));
      inst.setMatrixAt(k, mat4);
    });
    group.add(inst);
  },
  // طبقة متراكمة (لسان مغطى)
  coat(S, L) {
    const col = C(L.color || '#efe6c8');
    region(S, L, ({ a, b, r, c }) => {
      if (r > L.r) return 0;
      const k = smooth(L.r, L.r * 0.4, r) * (0.6 + noise3(a * 1.5, b * 1.5, 3) * 0.4);
      c.lerp(col, k); return 0.25 * k;
    });
  },
  // قشور نزفية (الحمامى متعددة الأشكال)
  crust(S, L) {
    region(S, L, ({ a, b, r, c }) => {
      const R = edge(L, a, b, L.r);
      if (r > R) return 0;
      const n = noise3(a * 0.8, b * 0.8, 6);
      c.lerp(C(n > 0.5 ? '#5a1414' : '#8b2a1e'), 0.9);
      return 0.25 + n * 0.5;
    });
  },
  // آفة هدفية (حلقات متحدة المركز)
  target(S, L) {
    region(S, L, ({ r, c }) => {
      if (r > L.r) return 0;
      const t = r / L.r;
      c.lerp(C(t < 0.3 ? '#7a1b2a' : t < 0.6 ? '#f2c2c2' : '#d23a48'), 0.85);
      return t < 0.3 ? 0.15 : 0;
    });
  },
  // شقوق (التهاب زاوية الفم)
  fissure(S, L) {
    region(S, L, ({ a, b, r, c }) => {
      if (r > L.r) return 0;
      c.lerp(C('#c9303c'), smooth(L.r, L.r * 0.3, r) * 0.7);
      if (Math.abs(b + Math.sin(a * 0.8) * 0.3) < 0.35) { c.lerp(C('#6a1018'), 0.9); return -0.5; }
      if (L.crust && noise3(a, b, 3) > 0.6) { c.lerp(C('#e8d49a'), 0.8); return 0.15; }
      return 0;
    });
  },
};

function finishSurface(S, mat, part = 'mucosa') {
  const pos = S.geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const d = S.disp[i];
    if (d) pos.setXYZ(i, S.P0[i * 3] + S.N0[i * 3] * d, S.P0[i * 3 + 1] + S.N0[i * 3 + 1] * d, S.P0[i * 3 + 2] + S.N0[i * 3 + 2] * d);
  }
  pos.needsUpdate = true;
  S.geo.computeVertexNormals();
  const m = meshOf(S.geo, mat, part);
  return m;
}
function paintAll(S, lesions, group) {
  for (const L of lesions || []) {
    const f = LES[L.k];
    if (!f) { console.warn('lesion?', L.k); continue; }
    if (L.seed) SEED = L.seed * 7919;
    f(S, L, group);
  }
}
// وميض لوني متحرك على السطح (مثل الحرقة أو انضغاط الورم الوعائي)
function surfacePulse(S, L, anims) {
  const col = S.geo.attributes.color, base = col.array.slice(), idx = [];
  region(S, L, ({ r, i }) => { if (r < L.r) idx.push([i, smooth(L.r, L.r * 0.3, r)]); return 0; });
  const target = C(L.color || '#ff2a2a'), c = C('#fff');
  anims.push((t) => {
    const s = (Math.sin(t * (L.speed || 3)) * 0.5 + 0.5) * (L.amt ?? 0.6);
    for (const [i, w] of idx) { c.setRGB(base[i * 3], base[i * 3 + 1], base[i * 3 + 2]).lerp(target, s * w); col.setXYZ(i, c.r, c.g, c.b); }
    col.needsUpdate = true;
  });
}

// ---------------------------------------------------------------------
//  أسطح المخاطية
// ---------------------------------------------------------------------
function tongueGeo() {
  const g = new THREE.SphereGeometry(1, 120, 90);
  const p = g.attributes.position, v = V();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    let x = v.x * 21, y = v.y, z = v.z * 30;
    y = y > 0 ? y * 9 : y * 6;
    const front = smooth(-6, 30, z);
    x *= lerp(1.05, 0.48, front) * (z < -18 ? lerp(1, 0.8, smooth(-18, -30, z)) : 1);
    y *= lerp(1, 0.75, front);
    if (y > 0) y -= 1.1 * Math.exp(-(x * x) / 10) * smooth(-24, 4, z) * smooth(0, 4, y); // الأخدود الناصف
    if (y > 2) y += (noise3(x * 0.9, z * 0.9, 1) - 0.5) * 0.25;                        // الحليمات
    p.setXYZ(i, x, y, z);
  }
  return g;
}
function tongueColor(v, c) {
  c.set('#e48f93');
  if (v.y > 1) c.offsetHSL(0, 0, (noise3(v.x * 2.2, v.z * 2.2, 3) - 0.5) * 0.08);
  // الحليمات الكأسية (حرف V في الخلف)
  const vz = -17 + Math.abs(v.x) * 0.55;
  if (v.y > 3 && Math.abs(v.z - vz) < 1.1 && Math.abs(v.x) < 13 && Math.abs(((v.x + 40) % 4.3) - 2.1) < 0.9) c.set('#cf6f78');
  if (v.y < -1) c.set('#d97c8a');
  if (v.y < -1 && Math.abs(v.x) > 6 && Math.abs(v.x) < 9 && v.z > -5) c.lerp(C('#7a68a8'), 0.35); // أوردة بطنية
}
function buccalGeo() {
  const g = new THREE.PlaneGeometry(56, 36, 140, 90);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    p.setXYZ(i, x, y, (x * x) / 160 + (y * y) / 110 + (soft(x * 0.2, y * 0.2, 2) - 0.5) * 0.4);
  }
  // قصّ بيضوي ليبدو كصورة سريرية
  const ng = g.toNonIndexed(), a = ng.attributes.position.array, keep = [];
  for (let t = 0; t < a.length; t += 9) {
    const cx = (a[t] + a[t + 3] + a[t + 6]) / 3, cy = (a[t + 1] + a[t + 4] + a[t + 7]) / 3;
    if ((cx / 27) ** 2 + (cy / 17) ** 2 < 1) for (let k = 0; k < 9; k++) keep.push(a[t + k]);
  }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.Float32BufferAttribute(keep, 3));
  return out;
}
function buccalColor(v, c) {
  c.set('#e8a0a4').offsetHSL(0, 0, (soft(v.x * 0.35, v.y * 0.35, 9) - 0.5) * 0.04);
  if (Math.abs(v.y) < 0.6) c.lerp(C('#f0d6d2'), 0.3);                       // خط الإطباق
  if (Math.hypot(v.x - 9, v.y - 7) < 1.3) c.set('#d77c84');                 // حليمة النكفية
  if (Math.abs(v.y) > 15) c.lerp(C('#d98c96'), 0.5);
}
function palateGeo(cleft) {
  // قبة الحنك (نُظهرها كقالب علوي: الأسنان للأعلى والقبة إلى الداخل)
  const g = new THREE.PlaneGeometry(46, 54, 92, 108);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z0 = -p.getY(i);
    const hw = 22 * Math.sqrt(clamp(1 - ((z0 + 2) / 30) ** 2 * (z0 > 0 ? 1 : 0.15), 0.02, 1));
    const u = clamp(Math.abs(x) / hw, 0, 1.3);
    let y = -15 * Math.pow(Math.max(0, 1 - u * u), 0.65) * smooth(27, 12, z0);
    if (z0 > 8 && z0 < 22) y += Math.max(0, Math.sin((z0 - 8) * 1.3 + Math.abs(x) * 0.45)) * 0.7 * smooth(14, 2, Math.abs(x)); // التجاعيد الحنكية
    if (Math.hypot(x, z0 - 22) < 2.2) y += 1.2;   // الحليمة القاطعة
    p.setXYZ(i, x * lerp(1, 0.75, smooth(10, 28, z0)), y, z0);
  }
  {
    const ng = g.toNonIndexed(), a = ng.attributes.position.array, keep = [];
    for (let t = 0; t < a.length; t += 9) {
      const cx = (a[t] + a[t + 3] + a[t + 6]) / 3, cy = (a[t + 1] + a[t + 4] + a[t + 7]) / 3, cz = (a[t + 2] + a[t + 5] + a[t + 8]) / 3;
      const path = cleft && (cz > 12 ? Math.abs(cx - (-(cz - 12) * 0.62)) < 2 : Math.abs(cx) < 2.4 + (12 - cz) * 0.03);
      const outside = cy > -0.35;   // الجزء المسطح خارج القوس (تغطيه اللثة)
      if (!path && !outside) for (let k = 0; k < 9; k++) keep.push(a[t + k]);
    }
    const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.Float32BufferAttribute(keep, 3));
    return out;
  }
  return g;
}
function palateColor(v, c) {
  c.set('#eaa3a8').offsetHSL(0, 0, (soft(v.x * 0.4, v.z * 0.4, 4) - 0.5) * 0.04);
  if (v.z < -16) c.lerp(C('#d8737f'), smooth(-16, -24, v.z));   // الحنك الرخو
}
function lipGeo() {
  const g = new THREE.CylinderGeometry(1, 1, 1, 64, 120, false);
  g.rotateZ(Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = p.getX(i);            // -0.5..0.5 على طول الشفة
    const y = p.getY(i), z = p.getZ(i);
    const w = Math.sqrt(Math.max(0.02, 1 - (t * 2) ** 4));
    const x = t * 44;
    p.setXYZ(i, x, y * 6.5 * w, z * 7.5 * w - (x * x) / 70);
  }
  return g;
}
function lipColor(v, c) {
  const front = v.z > -(v.x * v.x) / 70 + 2.5 && v.y > -1.5;
  c.set(front ? '#cf6f73' : '#e48f97');
  if (!front && v.y < 0) c.set('#eaa2a6');
  c.offsetHSL(0, 0, (soft(v.x * 0.5, v.y * 0.5, 3) - 0.5) * 0.04);
}
function floorGeo() {
  const g = new THREE.PlaneGeometry(46, 36, 115, 90);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = -p.getY(i) + 2;
    const y = -(1 - (x / 24) ** 2) * 6 + (z > 12 ? (z - 12) * 0.6 : 0) + (Math.abs(x) > 18 ? (Math.abs(x) - 18) * 0.8 : 0);
    p.setXYZ(i, x, y, z);
  }
  return g;
}
function floorColor(v, c) {
  c.set('#e9959c');
  if (Math.hypot(v.x - 2.2, v.z - 12) < 1 || Math.hypot(v.x + 2.2, v.z - 12) < 1) c.set('#cf6d79'); // اللحيمتان تحت اللسان
  if (Math.abs(Math.abs(v.x) - 6) < 1.2 && v.z > -4 && v.z < 10) c.lerp(C('#e0b4b0'), 0.4);         // الطيات تحت اللسان
  c.offsetHSL(0, 0, (soft(v.x * 0.5, v.z * 0.5, 2) - 0.5) * 0.04);
}

function lowerIncisorsArc(group, opts = {}) {
  ['L3', 'L2', 'L1', 'L1', 'L2', 'L3'].forEach((k, i) => {
    const t = buildTooth(k, {}, { seg: 18 }); const a = (i - 2.5) * 0.3;
    t.position.set(Math.sin(a) * 20, opts.y ?? -3, Math.cos(a) * 20 - 6 + (opts.z || 0)); t.rotation.y = a; t.scale.setScalar(0.9);
    group.add(t);
  });
}

function mucosaScene(o, healthy, anims) {
  const g = new THREE.Group(); const M = mats();
  let S, main;
  if (o.site === 'tongue') {
    S = makeSurface(tongueGeo(), tongueColor);
  } else if (o.site === 'buccal') {
    S = makeSurface(buccalGeo(), buccalColor);
  } else if (o.site === 'palate') {
    S = makeSurface(palateGeo(!healthy && o.cleft), palateColor);
  } else if (o.site === 'lip') {
    S = makeSurface(lipGeo(), lipColor);
    const up = makeSurface(lipGeo(), lipColor);
    const ug = new THREE.Group();
    if (!healthy && o.upper) paintAll(up, o.upper, ug);
    ug.add(finishSurface(up, M.mucosa)); ug.scale.set(1, -0.85, 1); ug.position.y = 12;
    g.add(ug);
  } else if (o.site === 'floor') {
    S = makeSurface(floorGeo(), floorColor);
    // اللسان مرفوع لعرض قاع الفم
    const T = makeSurface(tongueGeo(), tongueColor);
    const tg = finishSurface(T, M.mucosa, 'tongue');
    tg.scale.setScalar(0.62); tg.rotation.x = -1.35; tg.position.set(0, 13, -10);
    if (!healthy && o.tie) { tg.position.z = -9; tg.rotation.x = -0.75; }
    g.add(tg);
    // اللجام اللساني
    const fr = meshOf(new THREE.BoxGeometry(0.7, 1, 1), M.mucosa.clone(), 'frenum');
    fr.material.vertexColors = false; fr.material.color.set('#e48d96');
    const tie = !healthy && o.tie;
    fr.scale.set(tie ? 1.5 : 0.6, tie ? 9 : 12, tie ? 10 : 7); fr.position.set(0, tie ? 3 : 5, tie ? 11 : 6); fr.rotation.x = tie ? -0.25 : -0.55;
    g.add(fr);
    lowerIncisorsArc(g, { y: -9, z: 10 });
    if (tie) anims.push((t) => { const k = Math.sin(t * 1.6) * 0.5 + 0.5; tg.position.z = -9 + k * 1.6; tg.rotation.x = -0.75 - k * 0.08; });
  }
  if (!healthy) paintAll(S, o.les, g);
  main = finishSurface(S, M.mucosa, o.site === 'tongue' ? 'tongue' : 'mucosa');
  g.add(main);
  if (!healthy) for (const L of o.pulse || []) surfacePulse(S, L, anims);
  if (o.site === 'palate') palateTeeth(g, healthy ? {} : o.teeth || {});
  if (!healthy && o.extras) extras(g, o.extras, M, anims);
  if (o.site === 'palate') g.rotation.x = 0.95;          // نميل القالب لنرى قبة الحنك
  if (o.site === 'tongue') g.rotation.x = 0.35;
  if (o.site === 'floor') g.rotation.x = 0.75;
  return g;
}

function palateTeeth(g, mods) {
  const order = ['U1', 'U2', 'U3', 'U4', 'U5', 'U6', 'U7'];
  for (const side of [-1, 1]) {
    order.forEach((k, i) => {
      const id = (side < 0 ? 'R' : 'L') + (i + 1);
      const m = mods[id] || {};
      if (m.none) return;
      const key = m.key || k;
      const a = (i + 0.5) / 7;
      const ang = a * 1.45;
      const x = side * (Math.sin(ang) * 25 + (m.dx || 0)), z = 26 - (1 - Math.cos(ang)) * 30 + a * -12 + (m.dz || 0);
      const t = buildTooth(key, m.viz || {}, { seg: 16 });
      t.position.set(x, 1.5 + (m.dy || 0), z); t.rotation.y = side * ang * 0.9 + (m.ry || 0); t.rotation.x = m.rx || 0;
      t.scale.setScalar((m.s || 1) * 0.92);
      g.add(t);
    });
  }
  // حافة اللثة حول الأسنان
  const ring = [];
  for (let i = 0; i <= 40; i++) { const a = (i / 40) * 2 - 1, ang = Math.abs(a) * 1.45 * 1.04; ring.push(V(Math.sign(a) * Math.sin(ang) * 25, 0.4, 26 - (1 - Math.cos(ang)) * 30 - Math.abs(a) * 12)); }
  const gm = new THREE.MeshPhysicalMaterial({ color: 0xe7a1a0, roughness: 0.45, sheen: 0.5, side: DS });
  const gt = tube(ring, 4.2, gm, 'gingiva', 120, 16); gt.scale.y = 0.55; g.add(gt);
}

// ---------------------------------------------------------------------
//  مقطع فك بعدة أسنان (عظم شفاف + لثة + آفات داخل العظم)
// ---------------------------------------------------------------------
function boneBlock(x0, x1, yTop, yBot, D, M, mods = []) {
  const W = x1 - x0, H = yTop - yBot;
  const g = new THREE.BoxGeometry(W, H, D, Math.max(8, Math.round(W * 1.2)), Math.max(8, Math.round(H)), 14);
  const p = g.attributes.position, v = V(), col = new Float32Array(p.count * 3), c = C('#fff');
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    v.x += x0 + W / 2; v.y += yBot + H / 2;
    const ty = (v.y - yBot) / H;
    // مقطع عرضي: أضيق عند القمة السنخية، مستدير في القاعدة
    const zs = lerp(1, 0.72, smooth(0.65, 1, ty)) * (ty < 0.12 ? lerp(0.75, 1, ty / 0.12) : 1);
    v.z *= zs;
    for (const f of mods) f(v);
    p.setXYZ(i, v.x, v.y, v.z);
    c.set('#efe3c6').offsetHSL(0, 0, (noise3(v.x * 0.6, v.y * 0.6, v.z * 0.6) - 0.5) * 0.12);
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return meshOf(g, M.bone, 'bone');
}
function gumBlock(x0, x1, D, toothXs, M, o = {}) {
  const W = x1 - x0;
  const g = new THREE.BoxGeometry(W, 4.6, D + 1.4, Math.round(W * 2.4), 6, 22);
  g.translate(x0 + W / 2, -1.6, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (y > 0) {
      // حليمات بين الأسنان + حافة منحنية
      let pap = 0;
      for (const [a, b] of toothXs) { const mid = (a + b) / 2, hw = (b - a) / 2; const u = Math.abs(x - mid) / hw; pap = Math.max(pap, u < 1 ? 0 : 1); }
      let best = 1e9; for (const [a, b] of toothXs) { const mid = (a + b) / 2, hw = (b - a) / 2; best = Math.min(best, Math.abs(x - mid) / hw); }
      const scallop = clamp(best, 0, 1) ** 2;
      y = 0.7 + scallop * 1.4 + (o.swell || 0) * 0.8;
      y -= (Math.abs(z) / ((D + 1.4) / 2)) ** 4 * 0.55;   // حافة مستديرة بلا انطواء
    }
    z *= 1 + (o.swell || 0) * 0.12 * smooth(-3, 1, y);
    p.setXYZ(i, x, y, z);
  }
  return g;
}

function lesionMesh(L, M, anims) {
  const g = new THREE.Group();
  const r = L.r || 5;
  const mk = (rr, mat) => blob(rr, mat, 'lesion', L.rough ?? 0.12, L.freq ?? 1.4);
  const kind = L.type;
  if (kind === 'lucent' || kind === 'mixed' || kind === 'giant' || kind === 'scallop' || kind === 'groundglass') {
    const m = M.lucent.clone();
    if (kind === 'giant') m.color.set('#7a2d26');
    if (kind === 'groundglass') { m.color.set('#bdb39b'); m.opacity = 0.55; }
    const core = mk(r, m); g.add(core);
    if (kind === 'scallop') for (let i = -1; i <= 1; i++) { const lobe = mk(r * 0.5, m); lobe.position.set(i * r * 0.65, r * 0.75, 0); g.add(lobe); }
    if (kind !== 'groundglass' && L.rim !== false) { const rim = meshOf(new THREE.SphereGeometry(r * 1.06, 32, 22), M.rim, 'lesion'); g.add(rim); }
    if (kind === 'mixed' || L.flecks) {
      const fm = M.opaque;
      for (let i = 0; i < (L.flecks || 16); i++) { const f = meshOf(new THREE.SphereGeometry(0.25 + rnd() * 0.35, 8, 6), fm, 'lesion'); const d = V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize().multiplyScalar(rnd() * r * 0.8); f.position.copy(d); g.add(f); }
    }
    if (kind === 'groundglass') { core.material.roughness = 1; }
  } else if (kind === 'multi' || kind === 'myxoma') {
    const m = M.lucent.clone(); if (L.color) m.color.set(L.color);
    const n = L.n || 6;
    for (let i = 0; i < n; i++) {
      const rr = r * (0.42 + rnd() * 0.3);
      const b = mk(rr, m); b.position.set((i / (n - 1) - 0.5) * r * 2.2, (rnd() - 0.5) * r * 0.7, (rnd() - 0.5) * r * 0.5); g.add(b);
      const rim = meshOf(new THREE.SphereGeometry(rr * 1.04, 20, 14), M.rim, 'lesion'); rim.position.copy(b.position); g.add(rim);
    }
    if (kind === 'myxoma') for (let i = 0; i < 6; i++) { const s = meshOf(new THREE.BoxGeometry(r * 1.5, 0.12, r * 0.7), M.opaque, 'lesion'); s.rotation.z = (i - 2.5) * 0.35; s.position.set((i - 2.5) * r * 0.22, (rnd() - 0.5) * r * 0.4, 0); g.add(s); }
  } else if (kind === 'opaque' || kind === 'complex') {
    const halo = mk(r * 1.12, M.lucent); g.add(halo);
    const core = mk(r, M.opaque); core.material = M.opaque; g.add(core);
  } else if (kind === 'compound') {
    const halo = mk(r * 1.15, M.lucent); g.add(halo);
    for (let i = 0; i < (L.n || 9); i++) {
      const t = buildTooth(['L1', 'L3', 'L4'][i % 3], {}, { seg: 14 });
      t.scale.setScalar(0.17 + rnd() * 0.08);
      t.position.set((rnd() - 0.5) * r * 1.3, (rnd() - 0.5) * r * 1.1, (rnd() - 0.5) * r * 0.8);
      t.rotation.set(rnd() * 6, rnd() * 6, rnd() * 6);
      tag(t, 'lesion'); g.add(t);
    }
  } else if (kind === 'sunburst') {
    const m = M.lucent.clone(); m.color.set('#6d2b2b'); m.opacity = 0.5;
    g.add(mk(r, m));
    for (let i = 0; i < 40; i++) {
      const dir = V(rnd() - 0.5, rnd() * 0.9 - 0.2, rnd() > 0.5 ? 1 : -1).normalize();
      const len = r * (0.6 + rnd() * 0.8);
      const s = meshOf(new THREE.ConeGeometry(0.18, len, 5), M.opaque, 'lesion');
      s.quaternion.setFromUnitVectors(V(0, 1, 0), dir); s.position.copy(dir.clone().multiplyScalar(r * 0.8 + len / 2)); g.add(s);
    }
  } else if (kind === 'motheaten') {
    const m = M.lucent.clone(); m.opacity = 0.5;
    for (let i = 0; i < (L.n || 12); i++) { const b = mk(r * (0.18 + rnd() * 0.25), m); b.position.set((rnd() - 0.5) * r * 2.4, (rnd() - 0.5) * r, (rnd() - 0.5) * r * 0.8); g.add(b); }
    if (L.sequestrum !== false) {
      const seq = mk(r * 0.32, M.opaque); seq.scale.set(1.6, 0.7, 0.9); g.add(seq);
      const hal = mk(r * 0.55, m); hal.scale.set(1.5, 0.8, 1); g.add(hal);
    }
  } else if (kind === 'cotton') {
    for (let i = 0; i < (L.n || 14); i++) { const b = blob(r * (0.22 + rnd() * 0.2), M.opaque, 'lesion', 0.4, 2.5, 3); b.position.set((rnd() - 0.5) * r * 3, (rnd() - 0.5) * r * 1.2, (rnd() - 0.5) * r * 0.8); g.add(b); }
  } else if (kind === 'ghost') {
    // تكلّس غير منتظم + شفافية (ورم بندبورغ/الأكياس المتكلسة)
    g.add(mk(r, M.lucent));
    for (let i = 0; i < 26; i++) { const f = blob(0.25 + rnd() * 0.5, M.opaque, 'lesion', 0.3, 3, 2); f.position.copy(V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize().multiplyScalar(rnd() * r * 0.8)); g.add(f); }
  }
  if (L.pulse) pulse(anims, g, 2.2, 0.03);
  return g;
}

function segmentScene(o, healthy, anims) {
  const g = new THREE.Group(); const M = mats();
  const teeth = o.teeth;
  const per = healthy ? {} : (o.per || {});
  const gap = 0.6;
  const widths = teeth.map((k) => (k ? TEETH[k].md : 9));
  const total = widths.reduce((a, b) => a + b, 0) + gap * (teeth.length - 1);
  let x = -total / 2;
  const xs = widths.map((w) => { const c = x + w / 2; x += w + gap; return c; });
  const maxRoot = Math.max(...teeth.filter(Boolean).map((k) => TEETH[k].rootH));
  const x0 = -total / 2 - 4, x1 = total / 2 + 4;
  const loss = healthy ? 0 : (o.boneLoss || 0);
  const crest = -1.8 - loss;
  const yBot = -(maxRoot + (o.deep || 8));
  const D = 15;
  const toothSpans = [];
  const toothObjs = [];
  const lesion = healthy ? null : o.lesion;
  const les = lesion ? [].concat(lesion) : [];
  const resolve = (L) => {
    if (L.pos) return V(...L.pos);
    const i = L.i ?? Math.floor(teeth.length / 2);
    const k = teeth[i] || teeth[i - 1] || teeth[i + 1];
    if (L.at === 'apex') return V(xs[i], -TEETH[k].rootH - (L.r || 4) * 0.55, 0);
    if (L.at === 'between') return V((xs[i] + xs[i + 1]) / 2, -TEETH[k].rootH * 0.45, 0);
    if (L.at === 'crown') return V(xs[i], -TEETH[k].rootH * 0.2 - 8 + (L.dy || 0), 0);
    if (L.at === 'body') return V(L.x ?? 0, yBot * 0.62, 0);
    return V(xs[i], -6, 0);
  };
  // تمدد القشرة العظمية فوق الآفة
  const boneMods = [];
  les.forEach((L) => {
    if (!L.expand) return;
    const c = resolve(L), r = (L.r || 5) * 1.4;
    boneMods.push((v) => { const d2 = (v.x - c.x) ** 2 + (v.y - c.y) ** 2; v.z += Math.sign(v.z) * L.expand * gauss(d2, r); });
  });
  if (!healthy && o.boneMod === 'stafne') boneMods.push((v) => { if (v.z < 0) v.z += 4 * gauss((v.x - 2) ** 2 / 2 + (v.y - yBot * 0.8) ** 2, 3); });
  if (!healthy && o.boneMod === 'torus') boneMods.push((v) => { if (v.z < 0) v.z -= 4.5 * Math.max(gauss((v.x + 4) ** 2 + (v.y + 9) ** 2, 3), gauss((v.x - 4) ** 2 + (v.y + 10) ** 2, 2.6)); });
  if (!healthy && o.boneMod === 'thick') boneMods.push((v) => { v.z *= 1.25; v.y -= (v.y < yBot + 3 ? 3 : 0); });

  // العظم (قطعة واحدة أو قطعتان عند الكسر)
  const fx = !healthy && o.fracture;
  if (fx) {
    const cut = (xs[fx.after] + xs[fx.after + 1]) / 2;
    const a = boneBlock(x0, cut - 0.3, crest, yBot, D, M, boneMods), b = boneBlock(cut + 0.3, x1, crest, yBot, D, M, boneMods);
    g.add(a);
    const moved = new THREE.Group(); moved.add(b); g.add(moved);
    o._moved = moved; o._cut = cut;
    const line = []; for (let k = 0; k <= 12; k++) line.push(V(cut + (rnd() - 0.5) * 1.2, crest - (k / 12) * (crest - yBot * (fx.partial ? 0.55 : 1)), D / 2 + 0.3));
    g.add(tube(line, 0.25, new THREE.MeshBasicMaterial({ color: 0xff3b3b }), 'fracture', 60, 6));
  } else g.add(boneBlock(x0, x1, crest, yBot, D, M, boneMods));

  teeth.forEach((k, i) => {
    const P = per[i] || {};
    const w = widths[i];
    if (!k || P.none) { toothObjs.push(null); return; }
    const holder = new THREE.Group();
    const build = () => buildTooth(P.key || k, P.viz || {}, { seg: 40 });
    if (P.split) {
      // كسر الجذر/التاج-الجذر: جزآن مقطوعان بمستوى
      const n = V(...(P.split.n || [0, 1, 0])).normalize();
      const y = P.split.y;
      const top = build(), bot = build();
      // يُحذف ما يقع على الجهة السالبة من المستوى
      top.userData.clip = [new THREE.Plane(n.clone(), -y)];
      bot.userData.clip = [new THREE.Plane(n.clone().negate(), y - 0.3)];
      const mv = P.split.move || [0, 0.8, 0.6];
      top.position.set(...mv); top.rotation.x = P.split.rx ?? -0.12;
      holder.add(bot, top);
    } else holder.add(build());
    holder.position.set(xs[i] + (P.dx || 0), P.dy || 0, P.dz || 0);
    if (P.rot) holder.rotation.set(...P.rot);
    if (P.s) holder.scale.setScalar(P.s);
    if (P.mobile) anims.push((t) => { holder.rotation.z = (P.rot?.[2] || 0) + Math.sin(t * 7) * 0.025 * P.mobile; });
    if (P.float) { const y0 = holder.position.y; anims.push((t) => { holder.position.y = y0 + Math.sin(t * 1.4) * 0.8; holder.rotation.y = t * 0.4; }); }
    if (fx && xs[i] > o._cut) o._moved.add(holder); else g.add(holder);
    toothObjs.push(holder);
    if (P.gum !== false && !P.float) toothSpans.push([xs[i] - w / 2, xs[i] + w / 2]);
  });
  if (fx && o._moved) { o._moved.position.set(0, fx.dy ?? -1.5, fx.dz ?? -2); o._moved.rotation.x = fx.rx ?? 0.12; }

  // اللثة (مع الرسام لآفات اللثة)
  if (!o.noGum) {
    const gg = gumBlock(x0 - 0.2, x1 + 0.2, D, toothSpans, M, { swell: healthy ? 0 : (o.gum?.swell || 0) });
    if (loss) gg.translate(0, -loss * 0.85, 0);
    const gcol = C(healthy ? '#e7a1a0' : (o.gum?.color || '#e7a1a0'));
    const S = makeSurface(gg, (v, c) => { c.copy(gcol).offsetHSL(0, 0, (noise3(v.x * 1.4, v.y * 1.4, v.z * 1.4) - 0.5) * 0.07); if (v.y > 0.6 && !healthy && o.gum?.margin) c.lerp(C(o.gum.margin), smooth(0.6, 2.0, v.y) * 0.9); });
    const xAt = (ti) => { const a = Math.floor(ti), f = ti - a; return f ? lerp(xs[a], xs[Math.min(a + 1, xs.length - 1)], f) : xs[a]; };
    if (!healthy) paintAll(S, (o.gum?.les || []).map((L) => (L.ti == null ? L : { ...L, at: [xAt(L.ti) + (L.dx || 0), L.y ?? 1.2, L.z ?? 0] })), g);
    const gm = finishSurface(S, M.gum, 'gingiva');
    if (fx) {
      // نقسم اللثة مع العظم بواسطة مستويات القطع
      const right = gm.clone(); right.material = M.gum.clone();
      gm.material = M.gum.clone();
      gm.userData.clip = [new THREE.Plane(V(-1, 0, 0), o._cut - 0.3)];
      right.userData.clip = [new THREE.Plane(V(1, 0, 0), -(o._cut + 0.3))];
      g.add(gm); o._moved.add(right);
    } else g.add(gm);
  }

  // الآفات داخل العظم
  les.forEach((L) => {
    const lm = lesionMesh(L, M, anims);
    lm.position.copy(resolve(L));
    if (L.scale) lm.scale.set(...L.scale);
    g.add(lm);
  });
  // سن مطمورة داخل الكيس السني
  if (!healthy && o.buried) {
    const b = o.buried;
    const t = buildTooth(b.key, {}, { seg: 36 });
    t.position.set(b.i != null ? xs[b.i] : (b.x ?? 0), b.y ?? -14, 0); t.rotation.z = b.rz ?? 0; t.scale.setScalar(b.s || 1);
    g.add(t);
    if (b.cyst) { const cm = lesionMesh(b.cyst, M, anims); cm.position.set(0, TEETH[b.key].crownH * 0.55, 0); cm.scale.set(1, 1.05, 0.85); t.add(cm); }
  }
  if (!healthy && o.extras) extras(g, o.extras, M, anims, { xs, teeth, toothObjs, yBot, D, maxRoot });
  if (o.upper) g.rotation.set(-0.55, 0, Math.PI);
  return g;
}

// إضافات مشتركة بين المشاهد
function extras(g, list, M, anims, ctx = {}) {
  for (const E of list) {
    const pAt = () => {
      if (E.pos) return V(...E.pos);
      const i = E.i ?? 0, k = ctx.teeth?.[i] || 'L6', x = ctx.xs?.[i] ?? 0;
      if (E.at === 'apex') return V(x, -TEETH[k].rootH, 0);
      if (E.at === 'buccal') return V(x, E.y ?? -2.5, (ctx.D || 15) / 2 + 0.9);
      if (E.at === 'crown') return V(x, TEETH[k].crownH + 0.4, 0);
      if (E.at === 'pulp') return V(x, TEETH[k].crownH * 0.35, 0);
      if (E.at === 'furcation') return V(x + (E.dx || 0), -2.4, (TEETH[k].bl / 2) * 0.75);
      if (E.at === 'socket') return V(x, 0, 0);
      return V(x, 0, 0);
    };
    if (E.k === 'swell') {
      const m = M.inflamed.clone(); if (E.color) m.color.set(E.color); if (E.opacity) m.opacity = E.opacity;
      const s = blob(1, m, E.part || 'swelling', 0.18, 1.2); s.scale.set(...E.r); s.position.copy(pAt()); g.add(s);
      if (E.pulse !== false) pulse(anims, s, 2, 0.03);
    } else if (E.k === 'tract') {
      const a = pAt(), b = V(a.x, E.toY ?? -4, (ctx.D || 15) / 2 + 1.2);
      g.add(tube([a, V(a.x + 0.8, (a.y + b.y) / 2, 4), b], 0.35, M.pus, 'lesion', 40, 8));
      const par = blob(1.1, new THREE.MeshPhysicalMaterial({ color: 0xe5675c, roughness: 0.3 }), 'lesion', 0.15); par.position.copy(b); par.scale.set(1, 1, 0.7); g.add(par);
      const head = blob(0.5, M.pus, 'lesion', 0.2); head.position.copy(b).add(V(0, 0, 0.75)); g.add(head);
    } else if (E.k === 'mass') {
      const m = new THREE.MeshPhysicalMaterial({ color: E.color || 0xe68a8f, roughness: E.rough ?? 0.4, clearcoat: 0.5, sheen: 0.3 });
      const b = blob(E.r || 3, m, 'lesion', E.lobes ? 0.35 : 0.12, E.lobes ? 2.4 : 1.2);
      b.position.copy(pAt()); if (E.scale) b.scale.set(...E.scale); g.add(b);
      if (E.ulcer) { const u = blob((E.r || 3) * 0.4, new THREE.MeshStandardMaterial({ color: 0xe9d9a6, roughness: 0.9 }), 'lesion', 0.2); u.position.copy(b.position).add(V(0, (E.r || 3) * 0.55, (E.r || 3) * 0.6)); u.scale.set(1, 0.4, 0.6); g.add(u); }
      if (E.calc) for (let i = 0; i < 8; i++) { const f = meshOf(new THREE.SphereGeometry(0.25, 6, 5), M.opaque, 'lesion'); f.position.copy(b.position).add(V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar((E.r || 3) * 1.2)); g.add(f); }
      if (E.pulse) pulse(anims, b, 2.5, 0.04);
    } else if (E.k === 'exposed') {
      const p = pAt();
      const bone = blob(E.r || 3, new THREE.MeshStandardMaterial({ color: 0xd9cfa0, roughness: 1 }), 'lesion', 0.35, 2);
      bone.position.copy(p).add(V(0, 1.5, 0)); bone.scale.set(1.4, 0.6, 1); g.add(bone);
      const ring = meshOf(new THREE.TorusGeometry((E.r || 3) * 1.2, 0.5, 10, 40), new THREE.MeshPhysicalMaterial({ color: 0xc8404a, roughness: 0.4 }), 'lesion');
      ring.rotation.x = Math.PI / 2; ring.position.copy(p).add(V(0, 1.6, 0)); ring.scale.set(1.3, 1, 1); g.add(ring);
    } else if (E.k === 'socket') {
      const p = pAt();
      const hole = meshOf(new THREE.CylinderGeometry(E.r || 3, (E.r || 3) * 0.6, E.depth || 12, 24, 1, true), new THREE.MeshStandardMaterial({ color: E.dry ? 0xcfc2a0 : 0x5a1a1a, roughness: 1, side: DS }), 'lesion');
      hole.position.copy(p).add(V(0, -(E.depth || 12) / 2 + 1, 0)); g.add(hole);
      if (E.clot) { const c = blob((E.r || 3) * 0.95, M.blood, 'lesion', 0.2); c.position.copy(p).add(V(0, -1, 0)); c.scale.set(1, 1.4, 1); g.add(c); }
      if (E.debris) for (let i = 0; i < 6; i++) { const d = blob(0.4, new THREE.MeshStandardMaterial({ color: 0x8c7a52 }), 'lesion', 0.3); d.position.copy(p).add(V((rnd() - 0.5) * 3, -rnd() * 4, (rnd() - 0.5) * 3)); g.add(d); }
    } else if (E.k === 'sinus') {
      const p = V(E.x || 0, -(ctx.maxRoot || 13) - (E.r?.[1] || 9) * 0.75, 0);
      const air = blob(1, M.air, 'sinus', 0.08, 1); air.scale.set(...(E.r || [18, 9, 8])); air.position.copy(p); g.add(air);
      if (E.thick) { const muc = blob(1, M.inflamed.clone(), 'sinusMucosa', 0.15, 1.4); muc.scale.set((E.r || [18])[0] * 0.85, 2.2, (E.r || [0, 0, 8])[2] * 0.85); muc.position.copy(p).add(V(0, (E.r?.[1] || 9) * 0.8, 0)); g.add(muc); pulse(anims, muc, 1.6, 0.03); }
      if (E.fluid) { const f = meshOf(new THREE.CylinderGeometry((E.r || [18])[0] * 0.75, (E.r || [18])[0] * 0.75, 2, 32), new THREE.MeshPhysicalMaterial({ color: 0xd8c27a, transparent: true, opacity: 0.6, roughness: 0.1 }), 'sinusMucosa'); f.scale.z = 0.4; f.position.copy(p).add(V(0, (E.r?.[1] || 9) * 0.45, 0)); g.add(f); }
      if (E.hole != null) {
        const x = ctx.xs[E.hole];
        const ch = tube([V(x, 0, 0), V(x, -8, 0), V(x, p.y + (E.r?.[1] || 9) * 0.7, 0)], 1.3, new THREE.MeshStandardMaterial({ color: 0x3b1820, transparent: true, opacity: 0.7 }), 'lesion', 30, 12); g.add(ch);
        const bm = new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, roughness: 0 });
        for (let i = 0; i < 4; i++) { const b = meshOf(new THREE.SphereGeometry(0.5, 10, 8), bm, 'sinus'); g.add(b); anims.push((t) => { const u = (t * 0.5 + i / 4) % 1; b.position.set(x + Math.sin(u * 9) * 0.3, lerp(p.y + 6, 1.5, u), 0); }); }
      }
    } else if (E.k === 'canal') {
      const y = (ctx.yBot || -24) * 0.78;
      const xa = (ctx.xs?.[0] ?? -15) - 6, xb = (ctx.xs?.[ctx.xs.length - 1] ?? 15) + 6;
      g.add(tube([V(xa, y - 1, -1), V(0, y, -0.5), V(xb, y + 1, 0)], 1.1, M.nerve, 'nerve', 40, 10));
    } else if (E.k === 'pearl') {
      const p = pAt(); const s = meshOf(new THREE.SphereGeometry(E.r || 1.3, 24, 18), new THREE.MeshPhysicalMaterial({ color: 0xfaf7ee, roughness: 0.2, clearcoat: 1 }), 'lesion'); s.position.copy(p); g.add(s);
    } else if (E.k === 'stones') {
      const p = pAt(); for (let i = 0; i < (E.n || 4); i++) { const s = blob(0.45 + rnd() * 0.4, M.opaque, 'lesion', 0.3, 2, 2); s.position.copy(p).add(V((rnd() - 0.5) * 2, (rnd() - 0.5) * 2.5 - (i > 2 ? 6 : 0), (rnd() - 0.5) * 1.2)); g.add(s); }
    } else if (E.k === 'polyp') {
      const p = pAt(); const b = blob(E.r || 3.2, new THREE.MeshPhysicalMaterial({ color: 0xd2404e, roughness: 0.35, clearcoat: 0.4 }), 'lesion', 0.22, 2); b.position.copy(p).add(V(0, (E.r || 3.2) * 0.55, 0)); b.scale.set(1, 0.75, 1); g.add(b); pulse(anims, b, 2.5, 0.02);
    } else if (E.k === 'drops') {
      const p = pAt(), k = ctx.teeth?.[E.i ?? 0] || 'U1';
      for (let j = 0; j < 6; j++) { const a = (j / 6) * Math.PI * 2; const d = meshOf(new THREE.SphereGeometry(0.32, 12, 10), M.blood, 'lesion'); d.position.copy(p).add(V(Math.sin(a) * TEETH[k].md / 2, 1.5, Math.cos(a) * TEETH[k].bl / 2)); d.scale.y = 1.5; g.add(d); }
    } else if (E.k === 'glow') {
      const p = pAt(), k = ctx.teeth?.[E.i ?? 0] || 'U1';
      const m = M.glow.clone(); if (E.color) m.color.set(E.color);
      const gl = meshOf(new THREE.CylinderGeometry(TEETH[k].md / 2 * 0.9, TEETH[k].md / 2 * 0.35, TEETH[k].rootH, 24, 1, true), m, 'pdl');
      gl.position.copy(p).add(V(0, -TEETH[k].rootH / 2, 0)); g.add(gl); glowPulse(anims, m, 4, 0.1, 0.5);
    } else if (E.k === 'denture') {
      const W = (E.w || 16) * 2;
      const fl = meshOf(new THREE.BoxGeometry(W, 7, 1.6), M.acrylic, 'denture'); fl.position.set(0, -1.5, (ctx.D || 15) / 2 + 2.2); fl.rotation.x = 0.12; g.add(fl);
      const fm = new THREE.MeshPhysicalMaterial({ color: 0xe88b93, roughness: 0.4, sheen: 0.4 });
      if (E.folds) for (let i = 0; i < 3; i++) { const f = meshOf(new THREE.CapsuleGeometry(1.1 - i * 0.15, W * 0.8, 8, 16), fm, 'lesion'); f.rotation.z = Math.PI / 2; f.position.set((i - 1) * 1.5, -6 - i * 2.3, (ctx.D || 15) / 2 + 1.2 + i * 0.2); g.add(f); }
    } else if (E.k === 'vapor') {
      const vm = new THREE.MeshBasicMaterial({ color: E.color || 0x9ccf6a, transparent: true, opacity: 0.3, depthWrite: false });
      for (let i = 0; i < 14; i++) {
        const s = meshOf(new THREE.SphereGeometry(1.2 + rnd() * 1.5, 12, 10), vm.clone(), 'vapor'); g.add(s);
        const ox = (rnd() - 0.5) * 20, oz = (rnd() - 0.5) * 30 + (E.z || 0), ph = rnd();
        anims.push((t) => { const u = (t * 0.18 + ph) % 1; s.position.set(ox + Math.sin(u * 6 + ph * 9) * 2, (E.y || 10) + u * 22, oz); s.material.opacity = 0.35 * Math.sin(u * Math.PI); s.scale.setScalar(0.6 + u); });
      }
    } else if (E.k === 'ghostTooth') {
      const t = buildTooth(E.key, {}, { seg: 24 }); t.traverse((o) => { if (o.isMesh) { o.material = new THREE.MeshBasicMaterial({ color: 0x3ee0c9, wireframe: true, transparent: true, opacity: 0.14 }); o.userData.part = 'ghost'; } });
      t.position.copy(pAt()); g.add(t);
    }
  }
}

// ---------------------------------------------------------------------
//  الفك السفلي (نصف جانبي أو كامل)
// ---------------------------------------------------------------------
const MAND = [[0, 2], [-8, 2.2], [-20, 2.4], [-34, 2.6], [-48, 3], [-60, 4], [-64, 14], [-63, 32], [-58, 50], [-55, 56], [-52, 52], [-57, 40], [-64, 38], [-70, 44], [-74, 52], [-79, 57], [-84, 55], [-82, 48], [-80, 38], [-80, 14], [-79, -4], [-74, -18], [-62, -24], [-40, -25], [-20, -27], [-6, -29], [2, -26], [3, -12]];
function mandibleHalf(M, o = {}) {
  const pts = MAND.map(([x, y]) => new THREE.Vector2(x, y));
  const shape = new THREE.Shape(new THREE.SplineCurve([...pts, pts[0]]).getPoints(220));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 9, bevelEnabled: true, bevelThickness: 2.2, bevelSize: 2.2, bevelSegments: 4, curveSegments: 12 });
  geo.translate(0, 0, -4.5);
  geo.computeVertexNormals();
  const half = new THREE.Group();
  half.add(meshOf(geo, o.opaque ? M.boneOpaque : M.boneSolid, 'bone'));
  // الأسنان على القمة السنخية
  if (o.teeth !== false) {
    let x = -1;
    for (const k of ['L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7']) {
      const s = TEETH[k]; const mod = (o.toothMods || {})[k] || {};
      if (!mod.none) {
        const t = buildTooth(k, mod.viz || {}, { seg: 16 });
        t.rotation.y = Math.PI / 2; t.position.set(x - s.md / 2, 4.2 + (mod.dy || 0), 0); t.scale.setScalar(0.95);
        half.add(t);
      }
      x -= s.md * 0.95 + 0.3;
    }
    if (o.wisdom) { const t = buildTooth('L8', {}, { seg: 16 }); t.rotation.set(0, Math.PI / 2, -0.9); t.position.set(-63, -4, 0); half.add(t); }
    // اللثة
    const gm = new THREE.MeshPhysicalMaterial({ color: 0xe7a1a0, roughness: 0.45, sheen: 0.5, side: DS });
    const gt = tube([[1.5, 3, 0], [-20, 3.2, 0], [-40, 3.5, 0], [-60, 4.8, 0]], 1, gm, 'gingiva', 60, 14); gt.scale.set(1, 2.2, 6.3); gt.position.y = -3.6; half.add(gt);
  }
  if (o.canal !== false) {
    const nerve = tube([[-70, 30, -2], [-66, 16, -1.5], [-58, -6, -1], [-40, -14, -0.6], [-22, -13, 0], [-18, -12, 4]], 0.9, M.nerve, 'nerve', 60, 10);
    half.add(nerve); half.userData.ian = nerve.userData.curve;
  }
  return half;
}
// مواضع مرجعية على نصف الفك
const MP = { condyle: [-79, 54, 0], coronoid: [-55, 54, 0], angle: [-74, -16, 0], ramus: [-72, 22, 0], molar: [-48, -12, 0], premolar: [-28, -12, 0], symph: [0, -14, 0], body: [-38, -14, 0], mental: [-20, -13, 4] };

function fullMandible(M, o = {}, healthy) {
  const g = new THREE.Group();
  const L = mandibleHalf(M, o), R = mandibleHalf(M, o);
  R.scale.x = -1;
  const ang = o.spread ?? 0.62;
  L.rotation.y = -ang; R.rotation.y = ang;
  g.add(L, R);
  g.userData.halves = [L, R];
  return g;
}

function jawScene(o, healthy, anims) {
  const g = new THREE.Group(); const M = mats();
  const full = o.full;
  const opts = { teeth: o.teeth, wisdom: o.wisdom, toothMods: healthy ? {} : o.toothMods };
  const J = full ? fullMandible(M, opts, healthy) : mandibleHalf(M, opts);
  g.add(J);
  const sides = full ? J.userData.halves : [J];
  if (!healthy) {
    for (const side of (o.bilateral ? sides : sides.slice(0, 1))) {
      for (const L of o.lesions || []) {
        const lm = lesionMesh(L, M, anims);
        lm.position.set(...(MP[L.at] || L.pos || [0, 0, 0])); if (L.off) lm.position.add(V(...L.off));
        if (L.scale) lm.scale.set(...L.scale);
        side.add(lm);
        if (L.expand) { const sh = blob(1, M.boneSolid.clone(), 'bone', 0.1, 1); sh.material.opacity = 0.35; const r = (L.r || 6) * 1.25; sh.scale.set(r * (L.scale?.[0] || 1), r * (L.scale?.[1] || 1), 4.5 + L.expand); sh.position.copy(lm.position); side.add(sh); }
      }
      if (o.sideExtras) extras(side, o.sideExtras, M, anims);
      if (o.lingualNodules) for (const [x, y] of o.lingualNodules) { const n = blob(2.6, M.boneOpaque, 'lesion', 0.15); n.position.set(x, y, -6.5); n.scale.set(1.3, 1, 0.8); side.add(n); }
    }
    if (o.extras) extras(g, o.extras, M, anims);
    if (o.fracture) {
      const f = o.fracture; const line = []; for (let k = 0; k <= 14; k++) line.push(V(f.x + (rnd() - 0.5) * 1.6 + k * (f.slope || 0), lerp(f.y0 ?? 4, f.y1 ?? -27, k / 14), 7));
      J.add(tube(line, 0.35, new THREE.MeshBasicMaterial({ color: 0xff3b3b }), 'fracture', 60, 6));
    }
  }
  if (o.tongue) {
    const T = makeSurface(tongueGeo(), tongueColor);
    if (!healthy && o.tongueLes) paintAll(T, o.tongueLes, g);
    const tm = finishSurface(T, M.mucosa, 'tongue');
    tm.scale.setScalar(0.85); tm.position.set(0, healthy ? 0 : (o.tongueUp || 0), -26); tm.rotation.x = healthy ? 0 : -(o.tongueTilt || 0);
    g.add(tm);
  }
  if (o.airway) {
    const narrow = !healthy && o.airway === 'narrow';
    const air = meshOf(new THREE.CylinderGeometry(narrow ? 2.4 : 6, 6, 40, 32, 1, true), M.air.clone(), 'airway');
    air.material.opacity = 0.35; air.position.set(0, 4, -62); g.add(air);
    if (narrow) glowPulse(anims, air.material, 2, 0.2, 0.5);
  }
  if (o.muscles) muscles(g, M, healthy ? [] : (o.triggers || []), anims, o.muscleBig && !healthy);
  return g;
}

function muscles(g, M, triggers, anims, big) {
  const mk = (color, stripe) => { const m = M.muscle.clone(); m.transparent = true; m.opacity = 0.75; return { m, color, stripe }; };
  const masseter = new THREE.CylinderGeometry(1, 1, 1, 40, 30);
  const p = masseter.attributes.position, col = new Float32Array(p.count * 3), c = C('#fff');
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); c.set('#b8403e').offsetHSL(0, 0, Math.sin(Math.atan2(p.getZ(i), x) * 30) * 0.05); col.set([c.r, c.g, c.b], i * 3); }
  masseter.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mm = mk(); const ms = meshOf(masseter, mm.m, 'masseter');
  ms.scale.set(big ? 13 : 10, 52, big ? 6 : 4); ms.rotation.z = -0.2; ms.position.set(-66, 14, 8); g.add(ms);
  const temporal = meshOf(new THREE.SphereGeometry(1, 40, 30, 0, Math.PI * 2, 0, Math.PI / 2), mm.m, 'temporalis');
  temporal.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(temporal.geometry.attributes.position.count * 3).fill(0.7), 3));
  temporal.scale.set(30, 34, 6); temporal.position.set(-62, 58, 3); g.add(temporal);
  for (const T of triggers) {
    const s = meshOf(new THREE.SphereGeometry(T.r || 2, 20, 14), M.glow.clone(), 'trigger');
    s.position.set(...T.pos); g.add(s); glowPulse(anims, s.material, 3.2, 0.25, 0.9); pulse(anims, s, 3.2, 0.25);
    if (T.refer) { const z = meshOf(new THREE.SphereGeometry(T.refer.r || 8, 24, 16), M.glow.clone(), 'referred'); z.position.set(...T.refer.pos); z.material.opacity = 0.2; g.add(z); glowPulse(anims, z.material, 3.2, 0.05, 0.3); }
  }
}

// ---------------------------------------------------------------------
//  الغدد اللعابية
// ---------------------------------------------------------------------
function lobulated(r, M, part, color, n = 22, spread = 1) {
  const g = new THREE.Group();
  const m = M.gland.clone(); if (color) m.color.set(color);
  for (let i = 0; i < n; i++) { const b = blob(r * (0.32 + rnd() * 0.22), m, part, 0.15, 1.8, 3); b.position.set((rnd() - 0.5) * r * 1.6 * spread, (rnd() - 0.5) * r * 1.9, (rnd() - 0.5) * r * 0.8); g.add(b); }
  g.userData.mat = m;
  return g;
}
function glandScene(o, healthy, anims) {
  const g = new THREE.Group(); const M = mats();
  M.boneSolid.opacity = 0.38;
  g.add(mandibleHalf(M, {}));
  const S = healthy ? {} : (o.state || {});
  const par = lobulated(12 * (S.parotid?.size || 1), M, 'parotid', S.parotid?.color, 26); par.position.set(-82, 26, 10); par.scale.z = 1.4; g.add(par);
  const sub = lobulated(8 * (S.sub?.size || 1), M, 'submandibular', S.sub?.color, 16); sub.position.set(-52, -30, -6); g.add(sub);
  const sl = lobulated(5, M, 'sublingual', S.sl?.color, 10, 2.2); sl.position.set(-22, -6, -9); sl.scale.set(1.4, 0.5, 0.6); g.add(sl);
  const ductR = S.duct?.dilated ? 1.1 : 0.55;
  const sten = tube([[-72, 28, 14], [-60, 26, 13], [-48, 24, 11], [-40, 23, 5], [-40, 22, -2]], ductR, M.gland.clone(), 'stensen', 40, 8);
  const whar = tube([[-50, -26, -6], [-46, -14, -9], [-32, -6, -11], [-14, -2, -10], [-3, 2, -6]], S.whar?.dilated ? 1.3 : 0.6, M.gland.clone(), 'wharton', 50, 8);
  g.add(sten, whar);
  if (!healthy) {
    for (const [obj, st] of [[par, S.parotid], [sub, S.sub]]) {
      if (!st) continue;
      if (st.pulse) pulse(anims, obj, 1.8, 0.05);
      if (st.foci) for (let i = 0; i < 18; i++) { const f = meshOf(new THREE.SphereGeometry(0.9, 10, 8), new THREE.MeshStandardMaterial({ color: 0x5b3a8c }), 'lesion'); f.position.copy(obj.position).add(V((rnd() - 0.5) * 16, (rnd() - 0.5) * 20, (rnd() - 0.5) * 8 + 6)); g.add(f); }
      if (st.inflamed) { const sw = blob(1, M.inflamed.clone(), 'swelling', 0.12, 1.2); sw.scale.set(16, 20, 12); sw.position.copy(obj.position).add(V(0, 0, 3)); g.add(sw); pulse(anims, sw, 2, 0.03); }
    }
    if (S.stone) {
      const curve = (S.stone.duct === 'stensen' ? sten : whar).userData.curve;
      const st = blob(1.6, new THREE.MeshStandardMaterial({ color: 0xf1e6c2, roughness: 0.9 }), 'lesion', 0.25, 2);
      st.position.copy(curve.getPointAt(S.stone.at ?? 0.6)); st.scale.set(1.6, 1, 1); g.add(st);
      // انتفاخ الغدة عند الأكل (مغص لعابي)
      anims.push((t) => { const k = 1 + Math.max(0, Math.sin(t * 0.9)) * 0.12; sub.scale.setScalar(k); });
    }
    if (S.mass) {
      const m = new THREE.MeshPhysicalMaterial({ color: S.mass.color || 0xf1ead8, roughness: 0.5, clearcoat: 0.3 });
      const b = blob(S.mass.r || 5, m, 'lesion', S.mass.irregular ? 0.35 : 0.1, S.mass.irregular ? 2.5 : 1.2);
      b.position.copy((S.mass.in === 'sub' ? sub : par).position).add(V(...(S.mass.off || [2, -2, 7]))); g.add(b);
      if (S.mass.cysts) for (let i = 0; i < 5; i++) { const c = meshOf(new THREE.SphereGeometry(0.9 + rnd(), 12, 10), new THREE.MeshPhysicalMaterial({ color: 0x5c79b8, transparent: true, opacity: 0.8 }), 'lesion'); c.position.copy(b.position).add(V((rnd() - 0.5) * 6, (rnd() - 0.5) * 6, 2.5)); g.add(c); }
    }
    if (S.pus) {
      const drop = blob(0.8, M.pus, 'lesion', 0.1); g.add(drop);
      anims.push((t) => { const u = (t * 0.35) % 1; drop.position.set(-40 + u * 1.5, 22 - u * 4, -2 + u * 0.5); drop.scale.setScalar(0.4 + u); });
    }
  }
  return g;
}

// ---------------------------------------------------------------------
//  المفصل الفكي الصدغي (منظر جانبي متحرك)
// ---------------------------------------------------------------------
const FOSSA = (x) => {
  // سطح الحفرة المفصلية والحدبة: أعلى نقطة 6 عند x=0، قمة الحدبة -4 عند x=11
  if (x < -9) return -2 + (x + 9) * 0.6;
  if (x < 0) return 6 - 8 * (x / -9) ** 2;
  if (x < 11) return 6 - 10 * smooth(0, 11, x);
  return -4 + (x - 11) * 0.45;
};
function tmjScene(o, healthy, anims) {
  const g = new THREE.Group(); const M = mats();
  const st = healthy ? 'normal' : (o.state || 'normal');
  // العظم الصدغي
  const prof = []; for (let x = -16; x <= 24; x += 0.5) prof.push(new THREE.Vector2(x, FOSSA(x)));
  const shape = new THREE.Shape([...prof, new THREE.Vector2(24, 13), new THREE.Vector2(-16, 13)]);
  const tg = new THREE.ExtrudeGeometry(shape, { depth: 20, bevelEnabled: true, bevelThickness: 1, bevelSize: 1, bevelSegments: 2 }); tg.translate(0, 0, -10);
  const temporal = meshOf(tg, M.boneSolid.clone(), 'temporal'); temporal.material.opacity = 0.42; g.add(temporal);
  // اللقمة + عنق + الرأد
  const cond = new THREE.Group();
  const headGeo = new THREE.SphereGeometry(1, 48, 32); const hp = headGeo.attributes.position;
  for (let i = 0; i < hp.count; i++) {
    let x = hp.getX(i) * 5, y = hp.getY(i) * 4.2, z = hp.getZ(i) * 10;
    if (st === 'oa' && y > 1.5) { y = 1.5 + (y - 1.5) * 0.35 + (noise3(x, z, 1) - 0.5) * 0.7; }
    hp.setXYZ(i, x, y, z);
  }
  headGeo.computeVertexNormals();
  cond.add(meshOf(headGeo, M.boneOpaque, 'condyle'));
  const neck = meshOf(new THREE.CylinderGeometry(3, 4.4, 14, 32), M.boneOpaque, 'condyle'); neck.position.y = -9; cond.add(neck);
  const ram = meshOf(new THREE.BoxGeometry(15, 14, 7, 4, 4, 2), M.boneOpaque, 'ramus'); ram.position.set(3, -21, 0); ram.rotation.z = -0.12; cond.add(ram);
  if (st === 'oa') { const ost = blob(1.6, M.boneOpaque, 'lesion', 0.3, 2); ost.position.set(5.2, 0.8, 0); ost.scale.set(1.5, 0.6, 4); cond.add(ost); }
  g.add(cond);
  // القرص المفصلي (مقعر الوجهين: شريط خلفي سميك، منطقة متوسطة رقيقة، شريط أمامي)
  const dp = [[-5, 0], [-3.6, 1.8], [-1.6, 1.0], [0.6, 0.55], [2.2, 0.9], [3.8, 0.9], [4.6, 0.3], [3.8, -0.3], [2.2, -0.35], [0.6, -0.3], [-1.6, -0.5], [-3.6, -0.9]];
  const dshape = new THREE.Shape(new THREE.SplineCurve([...dp.map(([x, y]) => new THREE.Vector2(x, y)), new THREE.Vector2(-5, 0)]).getPoints(80));
  const dg = new THREE.ExtrudeGeometry(dshape, { depth: 17, bevelEnabled: true, bevelThickness: 0.6, bevelSize: 0.4, bevelSegments: 3 }); dg.translate(0, 0, -8.5);
  const disc = meshOf(dg, M.disc, 'disc');
  if (st === 'oa') { disc.scale.y = 0.55; disc.material = M.disc.clone(); disc.material.color.set('#7c8aa0'); }
  g.add(disc);
  const retro = blob(1, M.soft, 'retrodiscal', 0.1, 1); retro.scale.set(3.5, 2.4, 8); g.add(retro);
  const lp = tube([[4, -2, 0], [14, -4, 0], [26, -6, 0]], 2.4, new THREE.MeshStandardMaterial({ color: 0xa8403c, roughness: 0.6 }), 'pterygoid', 20, 12); g.add(lp);
  if (st === 'ankylosis') {
    const mass = blob(7, M.boneOpaque, 'lesion', 0.35, 1.6); mass.position.set(0, 2.5, 0); mass.scale.set(1.3, 0.9, 1.4); g.add(mass);
    disc.visible = false; retro.visible = false;
  }
  // الحركة
  const top = 4.2, gap = 0.9;
  const place = (p, discMode) => {
    const x = st === 'dislocation' ? 19 : st === 'ankylosis' ? 0 : p * 12;
    const y = FOSSA(x) - top - gap - (st === 'dislocation' ? -1.5 : 0);
    cond.position.set(x, y, 0); cond.rotation.z = st === 'dislocation' ? -0.45 : -p * 0.42;
    let dx = x, dy = FOSSA(x) - 1.1, rot = -p * 0.2;
    if (discMode === 'anterior') { dx = x + 6.5 + (st === 'ddwor' ? -p * 2 : 0); dy = FOSSA(dx) - 1.4; rot = 0.25; if (st === 'ddwor') disc.scale.set(0.85, 1.25, 1); }
    disc.position.set(dx, dy, 0); disc.rotation.z = rot;
    retro.position.set(x - 7.5 + (discMode === 'anterior' ? 2.5 : 0), FOSSA(x - 7) - 2.6, 0); retro.scale.x = 3.5 + p * 4;
    lp.position.set(x - 4, y + 4, 0);
  };
  const click = meshOf(new THREE.RingGeometry(3, 3.6, 40), new THREE.MeshBasicMaterial({ color: 0xfff27a, transparent: true, opacity: 0, side: DS }), 'click');
  click.position.z = 10.5; g.add(click);
  let wasNormal = false;
  anims.push((t) => {
    if (st === 'ankylosis' || st === 'dislocation') { place(0, 'normal'); return; }
    const raw = Math.sin(t * 1.1) * 0.5 + 0.5;
    const p = st === 'ddwor' ? raw * 0.45 : raw;
    let mode = 'normal';
    if (st === 'ddwr') { const opening = Math.cos(t * 1.1) > 0; mode = (opening ? p > 0.35 : p > 0.18) ? 'normal' : 'anterior'; }
    if (st === 'ddwor') mode = 'anterior';
    place(p, mode);
    if (st === 'ddwr') { if (mode === 'normal' !== wasNormal) { click.material.opacity = 1; click.position.x = cond.position.x; click.position.y = cond.position.y + 5; } wasNormal = mode === 'normal'; }
    click.material.opacity *= 0.92; click.scale.setScalar(1 + (1 - click.material.opacity) * 1.5);
  });
  place(0, st === 'ddwr' || st === 'ddwor' ? 'anterior' : 'normal');
  return g;
}

// ---------------------------------------------------------------------
//  العصب ثلاثي التوائم
// ---------------------------------------------------------------------
function nerveScene(o, healthy, anims) {
  const g = new THREE.Group(); const M = mats();
  g.add(mandibleHalf(M, { canal: true }));
  const gang = blob(4, M.nerve, 'ganglion', 0.15); gang.position.set(-74, 86, -6); gang.scale.set(1.6, 1, 1); g.add(gang);
  const v1 = tube([[-74, 86, -6], [-55, 100, 0], [-25, 112, 6], [-5, 118, 10]], 1.1, M.nerve, 'V1', 40, 8);
  const v2 = tube([[-72, 84, -6], [-58, 74, 0], [-35, 64, 6], [-8, 58, 12], [4, 54, 14]], 1.2, M.nerve, 'V2', 40, 8);
  const v3 = tube([[-74, 84, -6], [-76, 62, -4], [-72, 40, -3], [-70, 30, -2]], 1.3, M.nerve, 'V3', 40, 8);
  const ling = tube([[-72, 40, -3], [-60, 14, -8], [-40, 0, -10], [-18, -2, -10]], 0.8, M.nerve, 'lingualN', 40, 8);
  g.add(v1, v2, v3, ling);
  if (!healthy) {
    sparks(anims, g, v2.userData.curve, 0xfff27a, 2, 0.55);
    sparks(anims, g, v3.userData.curve, 0xfff27a, 2, 0.7);
    const tz = meshOf(new THREE.SphereGeometry(5, 20, 14), M.glow.clone(), 'trigger'); tz.position.set(2, 44, 10); g.add(tz); glowPulse(anims, tz.material, 5, 0.1, 0.6);
    const vessel = tube([[-80, 96, -14], [-74, 88, -8], [-68, 92, -2]], 1.4, M.artery, 'vessel', 20, 10); g.add(vessel);
  }
  return g;
}

// ---------------------------------------------------------------------
//  الصرير: أسنان متقابلة تحتك جانبياً مع سحل
// ---------------------------------------------------------------------
function bruxScene(o, healthy, anims) {
  const g = new THREE.Group();
  const lower = new THREE.Group(), upper = new THREE.Group();
  const wear = healthy ? {} : { wear: { type: 'attrition', amount: 0.35 } };
  let x = -14;
  for (const k of ['L5', 'L6', 'L7']) { const t = buildTooth(k, wear, { seg: 40 }); t.position.x = x + TEETH[k].md / 2; x += TEETH[k].md + 0.4; lower.add(t); }
  x = -15;
  for (const k of ['U5', 'U6', 'U7']) { const t = buildTooth(k, wear, { seg: 40 }); t.position.x = x + TEETH[k].md / 2; x += TEETH[k].md + 0.4; t.rotation.z = Math.PI; upper.add(t); }
  upper.position.y = 7.5 * (healthy ? 2 : 1.3) + 0.6;
  g.add(lower, upper);
  if (!healthy) {
    anims.push((t) => { lower.position.x = Math.sin(t * 5) * 1.2; lower.position.z = Math.sin(t * 2.5) * 0.6; });
    const M = mats();
    const ms = meshOf(new THREE.SphereGeometry(1, 30, 20), M.glow.clone(), 'masseter'); ms.scale.set(14, 8, 3); ms.position.set(0, 4, 10); ms.material.color.set('#ff7040'); g.add(ms); glowPulse(anims, ms.material, 5, 0.05, 0.25);
  } else anims.push((t) => { lower.position.y = -Math.max(0, Math.sin(t * 1.2)) * 3; });
  return g;
}

// ---------------------------------------------------------------------
//  الواجهة العامة
// ---------------------------------------------------------------------
const BUILDERS = { segment: segmentScene, mucosa: mucosaScene, jaw: jawScene, gland: glandScene, tmj: tmjScene, nerve: nerveScene, brux: bruxScene };

export function buildScene(desc, { healthy = false } = {}) {
  SEED = 12345;
  const anims = [];
  const f = BUILDERS[desc.t];
  if (!f) throw new Error('unknown scene ' + desc.t);
  const root = f(desc, healthy, anims);
  const wrap = new THREE.Group(); wrap.add(root);
  wrap.userData.anims = anims;
  return wrap;
}

// يطبّق مستويات القطع (كسور الجذور/اللثة) في إحداثيات العالم بعد وضع المجسم في مكانه
export function applyClips(obj) {
  obj.updateMatrixWorld(true);
  obj.traverse((o) => {
    if (!o.userData.clip) return;
    const planes = o.userData.clip.map((p) => p.clone().applyMatrix4(o.matrixWorld));
    o.traverse((m) => {
      if (!m.isMesh) return;
      m.material = m.material.clone();
      m.material.clippingPlanes = planes; m.material.clipShadows = true;
    });
  });
}

// أسماء الأجزاء عند النقر عليها
export const REG_PARTS = {
  bone: { ar: 'العظم السنخي/الفكي', en: 'Alveolar / jaw bone', d: 'يظهر شفافاً لترى الجذور والآفات داخله، كأنها صورة شعاعية ثلاثية الأبعاد.' },
  gingiva: { ar: 'اللثة', en: 'Gingiva', d: 'النسيج الرخو المحيط بأعناق الأسنان ويغطي العظم السنخي.' },
  mucosa: { ar: 'الغشاء المخاطي الفموي', en: 'Oral mucosa', d: 'ظهارة حرشفية مطبقة تغطي باطن الفم؛ تختلف بين المتقرنة (لثة، حنك صلب) وغير المتقرنة (شدق، قاع الفم).' },
  tongue: { ar: 'اللسان', en: 'Tongue', d: 'عضلة مغطاة بمخاطية متخصصة: حليمات خيطية وفطرية وكأسية وورقية.' },
  frenum: { ar: 'اللجام اللساني', en: 'Lingual frenum', d: 'طية مخاطية تربط السطح البطني للسان بقاع الفم.' },
  lesion: { ar: 'الآفة', en: 'Lesion', d: '' },
  swelling: { ar: 'تورم/وذمة التهابية', en: 'Inflammatory swelling', d: 'انتشار الالتهاب في النسج الرخوة والمسافات اللفافية.' },
  sinus: { ar: 'الجيب الفكي', en: 'Maxillary sinus', d: 'تجويف هوائي فوق ذرى الأرحاء والضواحك العلوية.' },
  sinusMucosa: { ar: 'مخاطية الجيب (متسمكة)', en: 'Thickened sinus mucosa', d: 'غشاء شنايدر الملتهب مع سوائل.' },
  nerve: { ar: 'العصب السنخي السفلي', en: 'Inferior alveolar nerve', d: 'يجري في القناة الفكية السفلية ويخرج من الثقبة الذقنية.' },
  fracture: { ar: 'خط الكسر', en: 'Fracture line', d: '' },
  pdl: { ar: 'الرباط حول السني (ملتهب)', en: 'Periodontal ligament', d: 'ألياف تربط الجذر بالعظم وتمتص الصدمات.' },
  ghost: { ar: 'موضع السن الغائبة', en: 'Missing tooth position', d: '' },
  denture: { ar: 'جهاز تعويضي متحرك', en: 'Removable denture', d: 'حافة الجهاز غير المتوافقة تسبب تهيجاً مزمناً.' },
  parotid: { ar: 'الغدة النكفية', en: 'Parotid gland', d: 'أكبر الغدد اللعابية، مصلية، يخترقها العصب الوجهي، وتفرز عبر قناة ستنسن مقابل الرحى الثانية العلوية.' },
  submandibular: { ar: 'الغدة تحت الفك', en: 'Submandibular gland', d: 'مختلطة (غالبها مصلية)، تفرز 70% من اللعاب غير المحرّض؛ أكثر الغدد إصابة بالحصيات.' },
  sublingual: { ar: 'الغدة تحت اللسان', en: 'Sublingual gland', d: 'مخاطية غالباً، تقع في قاع الفم؛ منشأ الضفدعة (Ranula).' },
  stensen: { ar: 'قناة ستنسن', en: 'Stensen (parotid) duct', d: 'تمر فوق الماضغة وتخترق المبوقة لتفتح مقابل الرحى الثانية العلوية.' },
  wharton: { ar: 'قناة وارتون', en: 'Wharton (submandibular) duct', d: 'طويلة وصاعدة ولعابها لزج — لذلك تتشكل فيها الحصيات.' },
  temporal: { ar: 'العظم الصدغي (الحفرة المفصلية والحدبة)', en: 'Glenoid fossa & articular eminence', d: 'تنزلق اللقمة على منحدر الحدبة عند فتح الفم.' },
  condyle: { ar: 'لقمة الفك السفلي', en: 'Mandibular condyle', d: 'رأس المفصل؛ تدور ثم تنزلق للأمام عند الفتح الواسع.' },
  ramus: { ar: 'رأد الفك السفلي', en: 'Ramus', d: '' },
  disc: { ar: 'القرص المفصلي', en: 'Articular disc', d: 'ليفي غضروفي مقعر الوجهين؛ يفصل المفصل إلى حجرتين ويتحرك مع اللقمة.' },
  retrodiscal: { ar: 'النسيج خلف القرص (المنطقة ثنائية الصفائح)', en: 'Retrodiscal tissue', d: 'غني بالأوعية والأعصاب؛ مصدر الألم عند انزياح القرص للأمام.' },
  pterygoid: { ar: 'العضلة الجناحية الوحشية', en: 'Lateral pterygoid', d: 'تسحب اللقمة والقرص للأمام عند الفتح.' },
  click: { ar: 'طقة', en: 'Click', d: 'صوت عودة القرص فوق اللقمة.' },
  masseter: { ar: 'العضلة الماضغة', en: 'Masseter', d: 'أقوى عضلات المضغ؛ تضخمها شائع مع الصرير.' },
  temporalis: { ar: 'العضلة الصدغية', en: 'Temporalis', d: '' },
  trigger: { ar: 'نقطة/منطقة قادحة', en: 'Trigger point / zone', d: 'الضغط أو اللمس عليها يثير الألم.' },
  referred: { ar: 'منطقة الألم المرجَّع', en: 'Referred pain area', d: '' },
  ganglion: { ar: 'العقدة مثلثية التوائم (غاسر)', en: 'Trigeminal (Gasserian) ganglion', d: '' },
  V1: { ar: 'الفرع العيني V1', en: 'Ophthalmic division (V1)', d: '' },
  V2: { ar: 'الفرع الفكي العلوي V2', en: 'Maxillary division (V2)', d: '' },
  V3: { ar: 'الفرع الفكي السفلي V3', en: 'Mandibular division (V3)', d: '' },
  lingualN: { ar: 'العصب اللساني', en: 'Lingual nerve', d: '' },
  vessel: { ar: 'وعاء دموي ضاغط على جذر العصب', en: 'Compressing vascular loop', d: 'السبب الأشيع (الشريان المخيخي العلوي).' },
  airway: { ar: 'المجرى الهوائي', en: 'Airway', d: '' },
  vapor: { ar: 'مركبات الكبريت الطيارة', en: 'Volatile sulphur compounds', d: 'تنتجها البكتيريا اللاهوائية على ظهر اللسان.' },
};
// الوصف بالإنكليزية
const DE = {
  bone: 'Shown translucent so roots and lesions are visible, like a 3D radiograph.',
  gingiva: 'Soft tissue around the tooth necks covering the alveolar bone.',
  mucosa: 'Stratified squamous epithelium lining the mouth; keratinised (gingiva, hard palate) or non-keratinised (cheek, floor of mouth).',
  tongue: 'Muscular organ covered by specialised mucosa: filiform, fungiform, circumvallate and foliate papillae.',
  frenum: 'Mucosal fold joining the ventral tongue to the floor of the mouth.',
  swelling: 'Spread of inflammation through soft tissues and fascial spaces.',
  sinus: 'Air cavity above the apices of the upper molars and premolars.',
  sinusMucosa: 'Inflamed Schneiderian membrane with fluid.',
  nerve: 'Runs in the mandibular canal and exits at the mental foramen.',
  pdl: 'Fibres joining root to bone and absorbing occlusal load.',
  denture: 'An ill-fitting denture flange causes chronic irritation.',
  parotid: 'Largest salivary gland, serous, traversed by the facial nerve; drains via Stensen duct opposite the upper second molar.',
  submandibular: 'Mixed (mostly serous) gland producing ~70% of unstimulated saliva; the commonest site of stones.',
  sublingual: 'Mainly mucous gland in the floor of the mouth; origin of the ranula.',
  stensen: 'Crosses the masseter and pierces buccinator to open opposite the upper second molar.',
  wharton: 'Long, upward-running duct with viscous saliva — hence stone formation.',
  temporal: 'The condyle slides down the slope of the eminence on wide opening.',
  condyle: 'Head of the joint; rotates, then translates forward on wide opening.',
  disc: 'Biconcave fibrocartilage dividing the joint into two compartments and moving with the condyle.',
  retrodiscal: 'Highly vascular and innervated — the pain source in anterior disc displacement.',
  pterygoid: 'Pulls the condyle and disc forward during opening.',
  click: 'Sound of the disc reducing back onto the condyle.',
  masseter: 'Strongest masticatory muscle; often hypertrophied in bruxism.',
  trigger: 'Pressing or touching it provokes the pain.',
  vessel: 'Most often the superior cerebellar artery.',
  vapor: 'Produced by anaerobic bacteria on the tongue dorsum.',
};
for (const [k, v] of Object.entries(DE)) if (REG_PARTS[k]) REG_PARTS[k].de = v;
