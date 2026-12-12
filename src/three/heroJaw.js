// =====================================================================
//  الفك البشري في واجهة التطبيق: الفكّان الواقعيان مع حركة فتح وإغلاق طبيعية
//  الفك السفلي يدور حول محور خلفي (كالمفصل الفكي الصدغي الحقيقي)
// =====================================================================
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Viewer } from './viewer.js';

const HINGE = new THREE.Vector3(0, 21.2, 4.0);   // محور الفتح (خلف الأرحاء، أعلى الفك)
const OPEN = THREE.MathUtils.degToRad(13);      // أقصى زاوية فتح

export function mountHeroJaw(box, { onProgress, still = false } = {}) {
  return new Promise((resolve, reject) => {
    const viewer = new Viewer(box, { autoRotate: !still, distance: 15 });
    const c = viewer.controls;
    c.enableZoom = false; c.enablePan = false; c.autoRotateSpeed = 0.7;
    c.minPolarAngle = Math.PI * 0.28; c.maxPolarAngle = Math.PI * 0.6;
    if (viewer.mobile) { viewer.renderer.domElement.style.touchAction = 'pan-y'; c.enabled = false; }

    // إضاءة استوديو ناعمة إضافية تبرز لمعان المينا ورطوبة اللثة
    const fill = new THREE.DirectionalLight(0xfff1e6, 0.9); fill.position.set(-12, 6, 18); viewer.scene.add(fill);
    const under = new THREE.PointLight(0x9fe8ff, 0.6, 60); under.position.set(0, 8, 10); viewer.scene.add(under);

    new GLTFLoader().load('/models/human_teeth.glb', (gltf) => {
      const root = gltf.scene;
      const upperTeeth = [], lowerTeeth = []; let gums = null;
      root.traverse((o) => {
        if (!o.isMesh) return;
        const m = /^T(\d)(\d)/.exec(o.name);
        if (m) {
          const old = o.material;
          o.material = new THREE.MeshPhysicalMaterial({ map: old.map, normalMap: old.normalMap, roughness: 0.32, clearcoat: 0.55, clearcoatRoughness: 0.25, sheen: 0.2, sheenColor: new THREE.Color(0xfff4e0) });
          (+m[1] <= 2 ? upperTeeth : lowerTeeth).push(o);
        } else gums = o;
      });
      if (!gums) { reject(new Error('gums')); return; }

      // تقسيم اللثة إلى علوية وسفلية: كل مثلث يتبع أقرب سن إليه
      const sample = (arr) => {
        const pts = [];
        for (const t of arr) { const p = t.geometry.attributes.position; for (let i = 0; i < p.count; i += 8) pts.push(p.getX(i), p.getY(i), p.getZ(i)); }
        return pts;
      };
      const U = sample(upperTeeth), L = sample(lowerTeeth);
      const nearest = (pts, x, y, z) => { let best = Infinity; for (let i = 0; i < pts.length; i += 3) { const dx = pts[i] - x, dy = pts[i + 1] - y, dz = pts[i + 2] - z, d = dx * dx + dy * dy + dz * dz; if (d < best) best = d; } return best; };
      const g = gums.geometry, pos = g.attributes.position, idx = g.index.array;
      const up = [], lo = [];
      for (let i = 0; i < idx.length; i += 3) {
        const a = idx[i], b = idx[i + 1], cc = idx[i + 2];
        const x = (pos.getX(a) + pos.getX(b) + pos.getX(cc)) / 3, y = (pos.getY(a) + pos.getY(b) + pos.getY(cc)) / 3, z = (pos.getZ(a) + pos.getZ(b) + pos.getZ(cc)) / 3;
        (nearest(U, x, y, z) < nearest(L, x, y, z) ? up : lo).push(a, b, cc);
      }
      const gm = gums.material;
      const gumMat = new THREE.MeshPhysicalMaterial({ map: gm.map, normalMap: gm.normalMap, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.3, side: THREE.DoubleSide });
      const part = (ids) => { const geo = g.clone(); geo.setIndex(ids); return new THREE.Mesh(geo, gumMat); };
      const gumUp = part(up), gumLo = part(lo);

      // الفك السفلي على محور الفتح
      const jaw = new THREE.Group(); jaw.position.copy(HINGE);
      const inner = new THREE.Group(); inner.position.copy(HINGE).multiplyScalar(-1); jaw.add(inner);
      lowerTeeth.forEach((t) => inner.add(t)); inner.add(gumLo);

      // تجويف الفم واللسان: المجسّم قوسان فقط، فنضيف عمقاً داكناً ولساناً يظهران عند فتح الفم
      const cavity = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), new THREE.MeshStandardMaterial({ color: 0x2a0b12, roughness: 1, side: THREE.DoubleSide }));
      cavity.scale.set(3.3, 1.35, 3.6); cavity.position.set(0, 19.4, 8.6);
      const tongue = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), new THREE.MeshPhysicalMaterial({ color: 0xc8727b, roughness: 0.55, clearcoat: 0.45, clearcoatRoughness: 0.35 }));
      tongue.scale.set(2.7, 0.55, 3.4); tongue.position.set(0, 17.72, 10); tongue.rotation.x = -0.1;
      inner.add(tongue);

      const model = new THREE.Group(); model.add(cavity);
      upperTeeth.forEach((t) => model.add(t)); model.add(gumUp, jaw);
      gums.parent?.remove(gums); gums.geometry.dispose();

      const center = new THREE.Box3().setFromObject(model).getCenter(new THREE.Vector3());
      model.position.sub(center);
      const stage = new THREE.Group(); stage.add(model);
      viewer.set(stage);
      viewer.camera.position.set(9, 3.2, 11);
      viewer.frame(stage, viewer.mobile ? 1.42 : 1.25);

      // الحركة: فتح وإغلاق ناعم كل ~7 ثوانٍ + طفو خفيف
      const ease = (x) => x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
      if (!still) viewer.anims.push((t) => {
        const cyc = t % 7;                       // 0–2.5 فتح ← توقف ← إغلاق
        let k = 0;
        if (cyc < 1.6) k = ease(cyc / 1.6); else if (cyc < 3) k = 1; else if (cyc < 4.4) k = 1 - ease((cyc - 3) / 1.4);
        jaw.rotation.x = OPEN * k;
        stage.position.y = Math.sin(t * 1.1) * 0.18;
      });
      else jaw.rotation.x = OPEN * 0.55;
      resolve(viewer);
    }, (e) => { if (e.total && onProgress) onProgress(e.loaded / e.total); }, (err) => { viewer.dispose(); reject(err); });
  });
}
