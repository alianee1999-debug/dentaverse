// =====================================================================
//  أوصاف المشاهد ثلاثية الأبعاد للأمراض التي تتجاوز السن الواحدة
//  تُبنى إجرائياً في src/three/regional.js
//  t: segment (مقطع فك) | mucosa | jaw (الفك السفلي) | gland | tmj | nerve | brux
// =====================================================================
const UA = ['U2', 'U1', 'U1', 'U2'];               // الأسنان الأمامية العلوية
const LP = ['L5', 'L6', 'L7'];                      // الأرحاء السفلية
const seg = (teeth, o = {}) => ({ t: 'segment', teeth, ...o });
const muc = (site, les, o = {}) => ({ t: 'mucosa', site, les, ...o });
const tongue = (les, o) => muc('tongue', les, o);
const buccal = (les, o) => muc('buccal', les, o);
const palate = (les, o) => muc('palate', les, o);
const lip = (les, o) => muc('lip', les, o);
const gland = (state) => ({ t: 'gland', state });
const tmj = (state) => ({ t: 'tmj', state });
const BUC = (x, y) => [x, y, (x * x) / 160 + (y * y) / 110];  // نقطة على سطح الشدق

export const SCENES = {
  // ======================= رضوض الأسنان =======================
  concussion: seg(UA, { upper: true, extras: [{ k: 'glow', i: 1, at: 'socket' }] }),
  subluxation: seg(UA, { upper: true, per: { 1: { mobile: 1.6 } }, extras: [{ k: 'glow', i: 1, at: 'socket' }, { k: 'drops', i: 1, at: 'socket' }] }),
  extrusion: seg(UA, { upper: true, per: { 1: { dy: 3.6, mobile: 0.6 } }, extras: [{ k: 'swell', i: 1, at: 'apex', r: [2.6, 2.2, 2.6], color: '#7a0f1a', opacity: 0.75, pulse: false }, { k: 'drops', i: 1, at: 'socket' }] }),
  'lateral-lux': seg(UA, { upper: true, per: { 1: { rot: [-0.32, 0, 0], dz: -0.6 } }, extras: [{ k: 'drops', i: 1, at: 'socket' }] }),
  intrusion: seg(UA, { upper: true, per: { 1: { dy: -4.8 } }, extras: [{ k: 'drops', i: 1, at: 'socket' }] }),
  avulsion: seg(UA, { upper: true, per: { 1: { dy: 17, float: true } }, extras: [{ k: 'socket', i: 1, at: 'socket', r: 3.2, depth: 13, clot: true }] }),
  'root-fracture': seg(UA, { upper: true, per: { 1: { split: { n: [0, 1, 0.15], y: -6.5, move: [0, 0.9, 0.7], rx: -0.1 } } } }),
  'crown-root': seg(UA, { upper: true, per: { 1: { split: { n: [0, 1, -1], y: 1.1, move: [0, 0.8, 1.6], rx: -0.22 } } }, extras: [{ k: 'drops', i: 1, at: 'socket' }] }),
  'alveolar-fx': seg(['U3', 'U2', 'U1', 'U1', 'U2'], { upper: true, fracture: { after: 1, dy: -2.2, dz: -2.6, rx: 0.12 } }),

  // ======================= العدوى =======================
  cellulitis: seg(LP, { per: { 1: { viz: { caries: 5, pulp: 'necrotic' } } }, lesion: { type: 'lucent', at: 'apex', i: 1, r: 3 }, extras: [{ k: 'swell', i: 1, at: 'buccal', y: -9, r: [17, 13, 8] }] }),
  ludwig: { t: 'jaw', full: true, toothMods: { L7: { viz: { caries: 5 } } }, tongue: true, tongueUp: 11, tongueTilt: 0.35, airway: 'narrow',
    extras: [{ k: 'swell', pos: [0, -30, -8], r: [15, 9, 11] }, { k: 'swell', pos: [-32, -28, -30], r: [13, 10, 13] }, { k: 'swell', pos: [32, -28, -30], r: [13, 10, 13] }, { k: 'swell', pos: [0, -4, -24], r: [17, 5, 15] }] },
  osteomyelitis: { t: 'jaw', toothMods: { L6: { viz: { caries: 5 } } }, lesions: [{ type: 'motheaten', at: 'body', r: 9, off: [-8, 0, 0] }], sideExtras: [{ k: 'swell', pos: [-44, -16, 9], r: [16, 9, 4], opacity: 0.25 }] },
  'dry-socket': seg(LP, { per: { 1: { none: true } }, extras: [{ k: 'socket', i: 1, at: 'socket', r: 3.6, depth: 11, dry: true, debris: true }], gum: { les: [{ k: 'ulcer', ti: 1, r: 4, depth: 2.6, base: '#cbbd98', halo: 1.4 }] } }),
  mronj: seg(LP, { per: { 1: { none: true } }, lesion: { type: 'motheaten', at: 'body', r: 6, sequestrum: true }, extras: [{ k: 'exposed', i: 1, at: 'socket', r: 3.4 }] }),
  orn: seg(['L5', 'L6', 'L7', 'L8'], { per: { 1: { none: true }, 2: { none: true } }, lesion: { type: 'motheaten', at: 'body', r: 9, n: 18 }, gum: { color: '#e9c4c2' }, extras: [{ k: 'exposed', i: 1, at: 'socket', r: 4.2 }, { k: 'exposed', i: 2, at: 'socket', r: 3 }] }),
  actinomycosis: { t: 'jaw', lesions: [{ type: 'motheaten', at: 'angle', r: 6, sequestrum: false }], sideExtras: [{ k: 'swell', pos: [-68, -22, 9], r: [14, 11, 6], color: '#8a3c5c' }, { k: 'mass', pos: [-62, -26, 14], r: 1.1, color: 0xf2d04a }, { k: 'mass', pos: [-72, -14, 14], r: 0.9, color: 0xf2d04a }, { k: 'mass', pos: [-56, -18, 14], r: 0.8, color: 0xf2d04a }] },
  sinusitis: seg(['U5', 'U6', 'U7'], { upper: true, deep: 22, per: { 1: { viz: { caries: 5, pulp: 'necrotic' } } }, lesion: { type: 'lucent', at: 'apex', i: 1, r: 2.6 }, extras: [{ k: 'sinus', r: [20, 9, 9], thick: true, fluid: true }] }),
  oac: seg(['U5', 'U6', 'U7'], { upper: true, deep: 22, per: { 1: { none: true } }, extras: [{ k: 'sinus', r: [20, 9, 9], hole: 1, thick: true }], gum: { les: [{ k: 'ulcer', ti: 1, r: 3, depth: 2.5, base: '#5a1f26', halo: 1 }] } }),

  // ======================= الأكياس =======================
  'residual-cyst': seg(['L4', 'L5', 'L6', 'L7'], { per: { 2: { none: true } }, lesion: { type: 'lucent', at: 'apex', i: 2, r: 5, expand: 1.4 } }),
  dentigerous: seg(['L6', 'L7', 'L8'], { deep: 12, per: { 2: { none: true } }, buried: { i: 2, key: 'L8', y: -15, rz: 0.55, cyst: { type: 'lucent', r: 6 } } }),
  'eruption-cyst': seg(['L4', 'L5', 'L6'], { per: { 1: { dy: -3.6, gum: false } }, gum: { les: [{ k: 'nodule', ti: 1, r: 3.6, h: 2.6, color: '#5c6fa8', amt: 0.75 }] } }),
  okc: seg(['L6', 'L7', 'L8'], { deep: 12, lesion: { type: 'multi', n: 4, at: 'body', r: 8, scale: [2.1, 0.85, 0.7], expand: 0.5 } }),
  lpc: seg(['L3', 'L4', 'L5'], { lesion: { type: 'lucent', at: 'between', i: 0, r: 3.2, pos: null } }),
  'gingival-cyst': seg(['L3', 'L4', 'L5'], { gum: { les: [{ k: 'nodule', ti: 0.5, y: -0.5, z: 8.4, r: 2, h: 1.4, color: '#9fb0d9', amt: 0.6 }] } }),
  cot: seg(['L3', 'L4', 'L5'], { lesion: { type: 'mixed', at: 'between', i: 0, r: 5, flecks: 24, expand: 1.2 } }),
  nasopalatine: seg(UA, { upper: true, lesion: { type: 'lucent', at: 'between', i: 1, r: 4.6, scale: [1.25, 1, 1] } }),
  sbc: seg(LP, { lesion: { type: 'scallop', at: 'apex', i: 1, r: 5.5, rim: false } }),
  stafne: seg(['L6', 'L7', 'L8'], { boneMod: 'stafne', lesion: { type: 'lucent', pos: [2, -18, -4.5], r: 3.6, scale: [1.5, 0.95, 0.5] }, extras: [{ k: 'canal' }] }),

  // ======================= الأورام =======================
  ameloblastoma: seg(['L6', 'L7', 'L8'], { deep: 14, per: { 1: { viz: { root: { apical: true } } } }, lesion: { type: 'multi', n: 7, at: 'body', r: 8, expand: 3 } }),
  aot: seg(['U2', 'U3', 'U4'], { upper: true, deep: 14, per: { 1: { none: true } }, buried: { i: 1, key: 'U3', y: -13, cyst: { type: 'mixed', r: 5, flecks: 22 } } }),
  ceot: seg(['L6', 'L7', 'L8'], { deep: 12, per: { 2: { none: true } }, buried: { i: 2, key: 'L8', y: -15, rz: 0.3, cyst: { type: 'ghost', r: 6 } } }),
  odontoma: seg(['U2', 'U1', 'U1'], { upper: true, deep: 21, per: { 1: { none: true } }, buried: { i: 1, key: 'U1', y: -19 }, lesion: { type: 'compound', i: 1, at: 'crown', dy: 6.4, r: 3.6 } }),
  myxoma: seg(LP, { lesion: { type: 'myxoma', at: 'body', r: 7.5, expand: 1.6 } }),
  cementoblastoma: seg(LP, { per: { 1: { viz: { root: { apical: true } } } }, lesion: { type: 'opaque', at: 'apex', i: 1, r: 4 } }),
  cgcg: seg(['L3', 'L2', 'L1', 'L1', 'L2', 'L3'], { lesion: { type: 'multi', color: '#6e2b22', n: 5, at: 'body', r: 7, expand: 2 } }),
  pgcg: seg(['L3', 'L4', 'L5', 'L6'], { gum: { les: [{ k: 'nodule', ti: 1.5, r: 4.2, h: 4, color: '#8e2a44', lobes: true, vessels: true }] } }),
  pof: seg(['L3', 'L4', 'L5', 'L6'], { extras: [{ k: 'mass', i: 1, at: 'buccal', y: 0.4, r: 3.2, color: 0xd86a73, ulcer: true, calc: true }] }),
  fibroma: buccal([{ k: 'nodule', at: BUC(4, 0), r: 4, h: 3.2, color: '#efc0bd' }]),
  'epulis-fiss': seg(['L4', 'L5', 'L6'], { per: { 0: { none: true }, 1: { none: true }, 2: { none: true } }, extras: [{ k: 'denture', w: 16, y: -3, folds: true }] }),
  papilloma: tongue([{ k: 'papillary', at: [15, 5, 8], r: 3.4, n: 60, h: 2.8, color: '#f5efe6' }]),
  hemangioma: tongue([{ k: 'nodule', at: [10, 8, 6], r: 6, h: 3.4, color: '#5a2c6e', lobes: true, amt: 0.9 }], { pulse: [{ at: [10, 8, 6], r: 6, color: '#efc7cf', speed: 1.2, amt: 0.65 }] }),
  mec: gland({ parotid: {}, mass: { in: 'par', r: 6, irregular: true, cysts: true, color: 0xe9d7c6 } }),
  pleomorphic: gland({ mass: { in: 'par', r: 6.5, color: 0xf3eddc } }),
  verrucous: buccal([{ k: 'white', at: BUC(0, -2), r: 9, tex: 'verrucous', raise: 0.9, irr: 0.25 }]),
  osteosarcoma: seg(['L4', 'L5', 'L6'], { lesion: { type: 'sunburst', at: 'body', r: 6, expand: 3 } }),
  kaposi: palate([{ k: 'pigment', at: [6, -12, -6], r: 5, color: '#5b2a6e', raise: 1.4, irr: 0.5, amt: 0.9 }, { k: 'pigment', at: [-4, -13, -1], r: 3, color: '#6b2f72', raise: 0.9 }]),

  // ======================= الآفات الليفية العظمية =======================
  'fibrous-dysplasia': seg(['U4', 'U5', 'U6', 'U7'], { upper: true, deep: 12, lesion: { type: 'groundglass', at: 'body', r: 7, scale: [1.7, 1, 0.8], expand: 3, rim: false } }),
  cod: seg(['L2', 'L1', 'L1', 'L2'], { lesion: [0, 1, 2, 3].map((i) => ({ type: 'opaque', at: 'apex', i, r: 2.1 })) }),
  'ossifying-fibroma': seg(LP, { lesion: { type: 'mixed', at: 'apex', i: 1, r: 6, flecks: 30, expand: 2.5 } }),
  paget: { t: 'jaw', toothMods: { L4: { viz: { root: { hypercementosis: true } } }, L5: { viz: { root: { hypercementosis: true } } }, L6: { viz: { root: { hypercementosis: true } } } }, lesions: [{ type: 'cotton', at: 'body', r: 10, expand: 3, n: 18 }, { type: 'cotton', at: 'ramus', r: 8, n: 10 }] },
  cherubism: { t: 'jaw', full: true, bilateral: true, lesions: [{ type: 'multi', at: 'angle', r: 9, off: [0, 6, 0], expand: 5, n: 6, color: '#6b2b26' }, { type: 'multi', at: 'ramus', r: 7, off: [0, 4, 0], n: 4, color: '#6b2b26' }] },
  torus: palate([{ k: 'nodule', at: [0, -14, 0], r: 6, h: 7.5, color: '#f7e2dc', lobes: true, sx: 0.6, sy: 1.7, amt: 0.95 }]),

  // ======================= الغدد اللعابية =======================
  sialolith: gland({ stone: { duct: 'whar', at: 0.55 }, whar: { dilated: true } }),
  mumps: gland({ parotid: { size: 1.35, color: '#e7a090', inflamed: true, pulse: true } }),
  'bact-parotitis': gland({ parotid: { size: 1.3, color: '#d98070', inflamed: true }, pus: true, duct: { dilated: true } }),
  sjogren: gland({ parotid: { size: 1.15, foci: true }, sub: { foci: true } }),
  xerostomia: tongue([{ k: 'tint', at: [0, 9, 0], r: 32, color: '#c94a55', amt: 0.55, fissures: true, glossy: true }]),
  mucocele: lip([{ k: 'nodule', at: [-7, 5.5, 2], r: 3.8, h: 3.4, color: '#95a4d8', amt: 0.8 }]),
  ranula: muc('floor', [{ k: 'nodule', at: [-7, -4, 4], r: 7, h: 5, color: '#8fa3d9', amt: 0.8 }]),
  nsm: palate([{ k: 'ulcer', at: [9, -11, -10], r: 5, depth: 2.6, rolled: 0.6, base: '#e3cf98', necrotic: true }]),

  // ======================= المفصل والألم الوجهي =======================
  myofascial: { t: 'jaw', muscles: true, triggers: [{ pos: [-66, 10, 14], r: 2.6, refer: { pos: [-80, 50, 8], r: 10 } }, { pos: [-60, 62, 8], r: 2.2 }] },
  ddwr: tmj('ddwr'),
  ddwor: tmj('ddwor'),
  'tmj-oa': tmj('oa'),
  'tmj-dislocation': tmj('dislocation'),
  ankylosis: tmj('ankylosis'),
  bruxism: { t: 'brux' },
  'trigeminal-neuralgia': { t: 'nerve' },

  // ======================= أمراض المخاطية =======================
  erythroplakia: muc('floor', [{ k: 'red', at: [-6, -5, 6], r: 5, color: '#b3122d', raise: -0.05 }]),
  osmf: buccal([{ k: 'tint', at: BUC(0, 0), r: 30, color: '#f2dcd6', amt: 0.75, bands: true }]),
  pemphigus: buccal([{ k: 'erosion', at: BUC(-2, 0), r: 13 }, { k: 'erosion', at: BUC(12, 6), r: 6, seed: 3 }]),
  mmp: seg(['L3', 'L4', 'L5', 'L6'], { gum: { margin: '#d42a3a', les: [{ k: 'erosion', ti: 1.5, y: -1, z: 8.3, r: 7 }] } }),
  em: lip([{ k: 'crust', at: [-7, 5, 5], r: 5 }, { k: 'crust', at: [9, 4, 5], r: 4, seed: 4 }, { k: 'ulcer', at: [0, 5, -2], r: 4, base: '#e2d2a2' }], { upper: [{ k: 'crust', at: [2, 5, 5], r: 5, seed: 7 }] }),
  'geographic-tongue': tongue([{ k: 'map', at: [0, 9, 4], r: 18 }]),
  'hairy-tongue': tongue([{ k: 'hairs', at: [0, 8, -8], r: 9, sy: 1.4, n: 700 }]),
  ohl: tongue([{ k: 'white', at: [20, 1, 0], r: 6, sy: 1.2, tex: 'corrugated', ax: 'a', irr: 0.2 }]),
  zoster: palate([{ k: 'red', at: [8, -12, 4], r: 8, amt: 0.5, irr: 0.15 }, { k: 'vesicles', at: [8, -12, 4], r: 7, n: 22, size: 0.9, broken: true }]),
  hfmd: palate([{ k: 'vesicles', at: [0, -14, -16], r: 10, n: 16, size: 0.85, broken: true }]),
  syphilis: lip([{ k: 'ulcer', at: [0, 5, 3], r: 3.4, rolled: 0.9, base: '#c9767a', halo: 0.6, depth: 0.5 }]),
  'angular-cheilitis': lip([{ k: 'fissure', at: [19.5, 1.5, -0.5], r: 4.5, crust: true }, { k: 'fissure', at: [-19.5, 1.5, -0.5], r: 4.5, crust: true, seed: 5 }], { upper: [{ k: 'fissure', at: [19.5, 1.5, -0.5], r: 4 }, { k: 'fissure', at: [-19.5, 1.5, -0.5], r: 4 }] }),
  'actinic-cheilitis': lip([{ k: 'white', at: [0, 4, 5], r: 12, sx: 1.9, tex: 'filmy', amt: 0.7 }, { k: 'red', at: [7, 4, 6], r: 3, amt: 0.55 }, { k: 'ulcer', at: [-9, 4, 5], r: 1.4, depth: 0.3, halo: 0.8 }]),
  'traumatic-ulcer': tongue([{ k: 'ulcer', at: [20, 1, 4], r: 3.5, halo: 1.6, depth: 0.9 }]),
  frictional: buccal([{ k: 'white', at: BUC(0, 0), r: 3, sx: 8, sy: 0.4, tex: 'fissured', irr: 0.15 }, { k: 'white', at: BUC(-9, -4), r: 5, tex: 'fissured', amt: 0.8, seed: 2 }]),
  'amalgam-tattoo': seg(['L4', 'L5', 'L6'], { gum: { les: [{ k: 'pigment', ti: 1, y: -1.6, z: 8.4, r: 2.4, color: '#4b5466' }] } }),
  melanoma: palate([{ k: 'pigment', at: [4, -13, -2], r: 9, vari: true, raise: 0.7, irr: 0.55, color: '#2a1714' }]),
  fordyce: buccal([{ k: 'dots', at: BUC(-6, 4), r: 7, n: 45, color: '#f3d77a', size: 0.45 }]),
  leukoedema: buccal([{ k: 'white', at: BUC(0, 0), r: 22, tex: 'filmy', amt: 0.85, irr: 0.15, raise: 0.05, color: '#ece9ec' }]),
  mrg: tongue([{ k: 'red', at: [0, 8, -9], r: 5, sx: 0.8, sy: 1.35, irr: 0.12, raise: -0.25, color: '#c2283c' }]),
  bms: tongue([], { pulse: [{ at: [0, 3, 25], r: 9, color: '#ff2a2a', amt: 0.45, speed: 4 }, { at: [19, 2, 10], r: 7, color: '#ff2a2a', amt: 0.35, speed: 4 }, { at: [-19, 2, 10], r: 7, color: '#ff2a2a', amt: 0.35, speed: 4 }] }),
  'nicotine-stomatitis': palate([{ k: 'white', at: [0, -13, 0], r: 16, tex: 'fissured', amt: 0.75 }, { k: 'dots', at: [0, -13, -4], r: 10, n: 40, color: '#c2303c', size: 0.5, ring: '#ffffff' }]),
  lupus: buccal([{ k: 'striae', at: BUC(0, 0), r: 7, center: '#c83040', radial: true }]),

  // ======================= الشذوذات التطورية =======================
  hyperdontia: seg(UA, { upper: true, deep: 10, buried: { x: 0, key: 'U2', y: -10, rz: 2.7, s: 0.7 } }),
  'dentin-dysplasia': seg(['L4', 'L5', 'L6'], { per: { 0: { viz: { root: { apical: true }, pulp: 'obliterated' } }, 1: { viz: { root: { apical: true }, pulp: 'obliterated' } }, 2: { viz: { root: { apical: true }, pulp: 'obliterated' } } }, lesion: [{ type: 'lucent', at: 'apex', i: 1, r: 2 }, { type: 'lucent', at: 'apex', i: 2, r: 1.8 }] }),
  rod: seg(['U1', 'U2', 'U3'], { upper: true, per: { 0: { viz: { pulp: 'enlarged', enamel: { ai: true }, root: { apical: true } } }, 1: { viz: { pulp: 'enlarged', enamel: { ai: true }, root: { apical: true } } }, 2: { viz: { pulp: 'enlarged', enamel: { ai: true }, root: { apical: true } } } } }),
  ectodermal: palate([], { teeth: { R1: { viz: { dev: 'micro' } }, R2: { none: true }, R4: { none: true }, R5: { none: true }, R7: { none: true }, L1: { viz: { dev: 'micro' } }, L2: { none: true }, L3: { viz: { dev: 'micro' } }, L4: { none: true }, L5: { none: true }, L7: { none: true } } }),
  cleft: palate([], { cleft: true, teeth: { R2: { none: true }, R3: { ry: 0.5 } } }),
  ankyloglossia: muc('floor', [], { tie: true }),
  'natal-teeth': seg(['L2', 'L1', 'L1', 'L2'], { per: { 1: { mobile: 2, viz: { enamel: { hypoplasia: true, tint: '#eadfb8' } } }, 2: { mobile: 2.4, viz: { enamel: { hypoplasia: true, tint: '#eadfb8' } } }, 0: { dy: -9, gum: false }, 3: { dy: -9, gum: false } } }),
  infraocclusion: seg(['L4', 'L5', 'L6'], { per: { 0: { rot: [0, 0, -0.12] }, 1: { dy: -3.2 }, 2: { rot: [0, 0, 0.14] } } }),
  'enamel-pearl': seg(['U6', 'U7'], { upper: true, extras: [{ k: 'pearl', i: 1, at: 'furcation' }] }),
  transposition: palate([], { teeth: { R3: { key: 'U4' }, R4: { key: 'U3' } } }),
  turner: seg(['L4', 'L5', 'L6'], { per: { 0: { viz: { enamel: { hypoplasia: true, tint: '#c9a26a', tintAmt: 0.5 } } } } }),
  'ectopic-eruption': seg(['U4', 'U5', 'U6'], { upper: true, per: { 1: { viz: { root: { external: true } } }, 2: { rot: [0, 0, 0.38], dy: -5, dx: -1.5, gum: false } } }),

  // ======================= اللب =======================
  'pulp-polyp': seg(LP, { per: { 1: { viz: { caries: 5 } } }, extras: [{ k: 'polyp', i: 1, at: 'crown', r: 3.2 }] }),
  'pulp-stones': seg(LP, { per: { 2: { viz: { pulp: 'obliterated' } } }, extras: [{ k: 'stones', i: 1, at: 'pulp', n: 5 }] }),
  'internal-bleaching-need': seg(UA, { upper: true, per: { 1: { viz: { pulp: 'necrotic', enamel: { tint: '#8d8578', tintAmt: 0.55 } } } }, lesion: { type: 'lucent', at: 'apex', i: 1, r: 2.4 } }),

  // ======================= اللثة وما حول السن =======================
  'leukemic-gingiva': seg(['L3', 'L4', 'L5', 'L6'], { gum: { swell: 2.2, color: '#b9506a' }, extras: [{ k: 'drops', i: 1, at: 'socket' }, { k: 'drops', i: 2, at: 'socket' }] }),
  papillon: seg(LP, { boneLoss: 7, per: { 0: { mobile: 1.4 }, 1: { mobile: 2 }, 2: { mobile: 1.2 } }, gum: { color: '#d97c84' } }),
  'diabetes-perio': seg(LP, { boneLoss: 4, gum: { color: '#d9727c', swell: 0.8 }, extras: [{ k: 'mass', i: 1, at: 'buccal', y: -5, r: 2.4, color: 0xd2453f }] }),
  halitosis: tongue([{ k: 'coat', at: [0, 8, -8], r: 14, color: '#efe3c0' }], { extras: [{ k: 'vapor', y: 8, z: -6 }] }),
  lge: seg(['L3', 'L4', 'L5', 'L6'], { gum: { margin: '#d4202f' } }),
  'plasma-cell': seg(['L3', 'L4', 'L5', 'L6'], { gum: { color: '#d9283c', swell: 0.6, margin: '#c41630' } }),
};
