// =====================================================================
//  السن الحقيقية (CBCT) مهيّأة لعرض الأمراض عليها في الأطلس
//  المصدر: Dental Scope / ToothFairy3 — CC BY-NC-SA 4.0
// =====================================================================
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { TEETH } from '../data/teeth.js';
import { noise3 } from './tooth.js';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const cache = new Map();
const DS = THREE.DoubleSide;

// الحالات التي تغيّر شكل السن نفسه لا يمكن تطبيقها على مسح حقيقي ثابت
export function supportsReal(viz = {}) {
  return !(viz.fracture || viz.wear || viz.enamel || viz.root || viz.dev || viz.implant);
}

const layerOf = (n) => n.startsWith('enamel') ? 'enamel' : n.startsWith('dentin') ? 'dentin' : n.startsWith('cementum') ? 'cementum'
  : n.startsWith('pdl') ? 'pdl' : (n.startsWith('pulp') || n.startsWith('canal')) ? 'pulp' : null;

function load(fdi) {
  const url = `/models/teeth/tooth-${fdi}.glb`;
  if (!cache.has(url)) cache.set(url, new Promise((res, rej) => loader.load(url, (g) => res(g.scene), undefined, (e) => { cache.delete(url); rej(e); })));
  return cache.get(url);
}

/**
 * يحمّل السن الحقيقية ويحوّلها إلى نفس نظام إحداثيات النموذج المبسّط:
 * مليمترات، التاج للأعلى، الملتقى المينائي الملاطي (CEJ) عند y = 0.
 */
export async function loadRealTooth(key, viz = {}) {
  const fdi = (key[0] === 'U' ? 10 : 40) + +key[1];
  const src = await load(fdi);
  const scene = src.clone(true);
  const spec = { ...TEETH[key], key, real: true };
  const mats = {
    enamel: new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.22, clearcoat: 0.9, clearcoatRoughness: 0.15, side: DS }),
    dentin: new THREE.MeshStandardMaterial({ color: 0xe8cf9c, roughness: 0.6, side: DS }),
    cementum: new THREE.MeshStandardMaterial({ color: viz.recession ? 0xf0dfae : 0xe0c891, roughness: 0.8, side: DS }),
    pdl: new THREE.MeshStandardMaterial({ color: 0x7fe3c4, transparent: true, opacity: 0.16, depthWrite: false, side: DS }),
    pulp: new THREE.MeshStandardMaterial({ color: 0xe0525a, roughness: 0.45, emissive: 0x3a0000, side: DS }),
  };
  const parts = {};
  let enamel = null, canal = null;
  scene.traverse((o) => {
    if (!o.isMesh) return;
    const part = layerOf(o.name || '');
    if (!part) return;
    if (part === 'enamel') { o.geometry = o.geometry.clone(); enamel = o; }   // نسخة خاصة لأننا سنلوّنها
    if (!o.geometry.attributes.normal) o.geometry.computeVertexNormals();
    if (o.name.startsWith('canal')) canal = o;
    o.material = mats[part];
    o.userData.part = part;
    o.castShadow = true;
    (parts[part] ||= []).push(o);
  });

  // التوجيه والقياس: التاج للأعلى، ثم تحويل الطول إلى الطول الكتابي بالمليمتر
  const holder = new THREE.Group();
  holder.add(scene);
  if (key[0] === 'U') scene.rotation.z = Math.PI;
  holder.updateMatrixWorld(true);
  let box = new THREE.Box3().setFromObject(scene);
  const H = box.max.y - box.min.y;
  const s = (spec.crownH + spec.rootH) / H;
  scene.scale.multiplyScalar(s);
  holder.updateMatrixWorld(true);
  const eBox = new THREE.Box3().setFromObject(enamel);
  scene.position.set(-(eBox.min.x + eBox.max.x) / 2, -eBox.min.y, -(eBox.min.z + eBox.max.z) / 2);
  holder.updateMatrixWorld(true);
  box = new THREE.Box3().setFromObject(scene);
  const crownTop = new THREE.Box3().setFromObject(enamel).max.y;
  const halfW = (box.max.x - box.min.x) / 2;

  // ألوان المينا + التسوس
  const g = enamel.geometry, pos = g.attributes.position, n = pos.count;
  const col = new Float32Array(n * 3), v = new THREE.Vector3(), c = new THREE.Color();
  const base = new THREE.Color('#eadcb8'), top = new THREE.Color('#f5f1e6');
  const stage = viz.caries || 0;
  const posterior = ['premolar', 'molar'].includes(spec.kind);
  const site = viz.cariesSite || (posterior ? 'occlusal' : 'proximal');
  const P = site === 'occlusal' ? new THREE.Vector3(0, crownTop - 0.4, 0)
    : site === 'cervical' ? new THREE.Vector3(0, 0.9, box.max.z * 0.92)
    : new THREE.Vector3(halfW * 0.9, crownTop * 0.45, 0);
  const R = [0, 1.6, 2.0, 2.5, 2.9, 3.2][stage];
  const DARK = new THREE.Color('#3b2414'), BROWN = new THREE.Color('#7a4a22'), CHALK = new THREE.Color('#fdfcf8');
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(pos, i); enamel.localToWorld(v); holder.worldToLocal(v);
    const t = THREE.MathUtils.clamp(v.y / crownTop, 0, 1);
    c.copy(base).lerp(top, THREE.MathUtils.smoothstep(t, 0, 0.55));
    if (viz.pulp === 'necrotic') c.lerp(new THREE.Color('#9b9488'), 0.35);
    if (stage) {
      const d = v.distanceTo(P) + (noise3(v.x * 2, v.y * 2, v.z * 2) - 0.5) * 0.6;
      if (d < R * 1.25) {
        const k = 1 - d / (R * 1.25);
        if (stage === 1) c.lerp(CHALK, 0.95 * k + 0.05);
        else { c.lerp(stage >= 3 ? DARK : BROWN, THREE.MathUtils.clamp(k * 1.6, 0, 1)); if (k < 0.3) c.lerp(CHALK, 0.4); }
      }
    }
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (stage) { spec._cariesP = P; spec._cariesR = R; }

  // ذرى الجذور: أدنى نقاط نظام القنوات، مجمّعة حسب الجذر
  const apices = [];
  if (canal) {
    const cp = canal.geometry.attributes.position, pts = [];
    let minY = Infinity;
    for (let i = 0; i < cp.count; i++) { v.fromBufferAttribute(cp, i); canal.localToWorld(v); holder.worldToLocal(v); pts.push(v.clone()); minY = Math.min(minY, v.y); }
    const low = pts.filter((p) => p.y < minY + spec.rootH * 0.18).sort((a, b) => a.y - b.y);
    for (const p of low) {
      if (!apices.some((a) => Math.hypot(a.x - p.x, a.z - p.z) < 2.6)) apices.push(p.clone());
      if (apices.length >= spec.roots) break;
    }
  }
  if (!apices.length) apices.push(new THREE.Vector3(0, box.min.y, 0));

  holder.userData = { parts, spec, mats, apices, cervicalR: 0.78, real: true };
  return holder;
}
