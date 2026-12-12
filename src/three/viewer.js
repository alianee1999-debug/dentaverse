// عارض Three.js قابل لإعادة الاستخدام: إضاءة PBR، تحكم مداري، مقطع عرضي، اختيار بالنقر
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export class Viewer {
  constructor(container, { autoRotate = false, distance = 45, target = [0, 0, 0], onPick, background = null } = {}) {
    this.container = container;
    this.onPick = onPick;
    this.anims = [];
    const mobile = window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 900;
    this.mobile = mobile;
    this.renderer = new THREE.WebGLRenderer({ antialias: !mobile, alpha: true, preserveDrawingBuffer: !mobile, powerPreference: mobile ? 'low-power' : 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, mobile ? 1.25 : 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.localClippingEnabled = true;
    // مهم: نثبت حجم اللوحة بحجم الإطار، وإلا تكبر بلا توقف على شاشات الهواتف عالية الدقة
    this.renderer.domElement.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;outline:none';
    container.style.overflow = 'hidden';
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      cancelAnimationFrame(this.raf);
      const n = document.createElement('div');
      n.style.cssText = 'position:absolute;inset:0;display:grid;place-items:center;text-align:center;padding:20px;color:#8c9ab5;font-size:.9rem';
      n.innerHTML = '⚠️ ذاكرة الرسوميات في هذا الجهاز لم تكفِ لعرض المجسّم.<br>أغلق التبويبات الأخرى ثم أعد تحميل الصفحة.';
      container.appendChild(n);
    });

    this.scene = new THREE.Scene();
    if (background) this.scene.background = new THREE.Color(background);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(35, 1, 0.1, 2000);
    this.camera.position.set(distance * 0.55, distance * 0.25, distance);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.autoRotate = autoRotate;
    this.controls.autoRotateSpeed = 1.2;
    this.controls.target.set(...target);

    const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(20, 40, 30); this.scene.add(key);
    const rim = new THREE.DirectionalLight(0x7fe3ff, 0.9); rim.position.set(-30, 10, -30); this.scene.add(rim);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x223355, 0.5));

    this.clipPlane = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 1000);
    this.renderer.clippingPlanes = [];

    this.root = new THREE.Group();
    this.scene.add(this.root);

    this.ray = new THREE.Raycaster();
    this.mouse = new THREE.Vector2();
    this._down = null;
    this._onDown = (e) => { this._down = [e.clientX, e.clientY]; };
    this._onUp = (e) => {
      if (!this._down || Math.hypot(e.clientX - this._down[0], e.clientY - this._down[1]) > 5) return;
      this.pick(e);
    };
    this.renderer.domElement.addEventListener('pointerdown', this._onDown);
    this.renderer.domElement.addEventListener('pointerup', this._onUp);

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(container);
    this.resize();
    this.clock = new THREE.Clock();
    this._loop = () => {
      this.raf = requestAnimationFrame(this._loop);
      if (this.paused) return;   // لا نرسم عندما يكون المجسّم خارج الشاشة (يوفر البطارية)
      const t = this.clock.getElapsedTime();
      this.anims.forEach((f) => f(t));
      this.controls.update();
      this.renderer.render(this.scene, this.camera);
    };
    this._loop();
  }

  resize() {
    const w = this.container.clientWidth || 300, h = this.container.clientHeight || 300;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  set(obj) {
    this.clear();
    this.root.add(obj);
    this.anims = [...(obj.userData?.anims || [])];
    return obj;
  }

  clear() {
    this.root.children.slice().forEach((c) => {
      this.root.remove(c);
      c.traverse((o) => { if (o.isMesh) { o.geometry?.dispose(); } });
    });
  }

  frame(obj, mul = 1.6) {
    const box = new THREE.Box3().setFromObject(obj);
    const size = box.getSize(new THREE.Vector3()).length();
    const center = box.getCenter(new THREE.Vector3());
    this.controls.target.copy(center);
    const dir = this.camera.position.clone().sub(center).normalize();
    this.camera.position.copy(center).addScaledVector(dir, size * mul);
  }

  // مقطع عرضي: axis = 'x' | 'z' | 'y'، value بين -1 و 1 (نسبة من حجم الجسم)
  setClip(axis, value) {
    if (axis == null) { this.renderer.clippingPlanes = []; return; }
    const box = new THREE.Box3().setFromObject(this.root);
    const c = box.getCenter(new THREE.Vector3()), half = box.getSize(new THREE.Vector3()).multiplyScalar(0.5);
    const n = { x: new THREE.Vector3(-1, 0, 0), y: new THREE.Vector3(0, -1, 0), z: new THREE.Vector3(0, 0, -1) }[axis];
    const pos = c[axis] + value * half[axis];
    this.clipPlane.normal.copy(n);
    this.clipPlane.constant = pos;
    this.renderer.clippingPlanes = [this.clipPlane];
  }

  pick(e) {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(this.mouse, this.camera);
    const hits = this.ray.intersectObjects(this.root.children, true).filter((h) => {
      if (!h.object.visible || !h.object.userData.part) return false;
      let o = h.object; while (o) { if (!o.visible) return false; o = o.parent; }
      if (this.renderer.clippingPlanes.length && this.clipPlane.distanceToPoint(h.point) < 0) return false;
      return true;
    });
    const solid = hits.find((h) => !['bone', 'pdl', 'ghost'].includes(h.object.userData.part) && (h.object.material.opacity ?? 1) > 0.25);
    const hit = solid || hits[0];
    this.onPick?.(hit ? hit.object : null, hit, e);
  }

  // نقطة ثلاثية الأبعاد ← إحداثيات الشاشة
  toScreen(v3) {
    const v = v3.clone().project(this.camera);
    return { x: (v.x * 0.5 + 0.5) * this.container.clientWidth, y: (-v.y * 0.5 + 0.5) * this.container.clientHeight, behind: v.z > 1 };
  }

  snapshot() { this.renderer.render(this.scene, this.camera); return this.renderer.domElement.toDataURL('image/png'); }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.clear();
    this.controls.dispose();
    this.renderer.domElement.removeEventListener('pointerdown', this._onDown);
    this.renderer.domElement.removeEventListener('pointerup', this._onUp);
    this.renderer.dispose();
    this.renderer.forceContextLoss?.();   // نحرر سياق WebGL فوراً (المتصفح يسمح بعدد محدود)
    this.renderer.domElement.remove();
  }
}
