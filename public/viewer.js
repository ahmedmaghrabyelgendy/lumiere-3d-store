// Interactive 3D viewer: Three.js scene with orbit controls, studio
// lighting presets, pedestal + soft shadow, auto-rotate, live recolor.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { BUILDERS } from './models.js';

const PRESETS = {
  studio: { key: 0xffffff, keyI: 2.6, rim: 0xc9a227, rimI: 1.6, amb: 0.55, cls: '' },
  sunset: { key: 0xffb27a, keyI: 2.2, rim: 0xff7a45, rimI: 2.2, amb: 0.35, cls: 'sunset' },
  noir:   { key: 0xdfe8ff, keyI: 1.5, rim: 0x8fb0ff, rimI: 2.4, amb: 0.16, cls: 'noir' },
};

export class Viewer {
  constructor(container, modelKey, { color = null, autoRotate = true, pedestal = true } = {}) {
    this.container = container;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.domElement.className = 'viewer-canvas';
    container.prepend(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.55;

    this.camera = new THREE.PerspectiveCamera(38, 1, 0.1, 60);
    this.camera.position.set(3.4, 2.1, 5.2);

    this.key = new THREE.DirectionalLight(0xffffff, 2.6);
    this.key.position.set(4, 7, 5);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(1024, 1024);
    this.key.shadow.radius = 6;
    this.key.shadow.bias = -0.0004;
    this.scene.add(this.key);
    this.rim = new THREE.DirectionalLight(0xc9a227, 1.6);
    this.rim.position.set(-5, 3.5, -4);
    this.scene.add(this.rim);
    this.amb = new THREE.AmbientLight(0xfff4e0, 0.55);
    this.scene.add(this.amb);

    if (pedestal) {
      const disc = new THREE.Mesh(
        new THREE.CylinderGeometry(1.85, 2.0, 0.14, 64),
        new THREE.MeshStandardMaterial({ color: 0x1a1a21, metalness: 0.65, roughness: 0.35 })
      );
      disc.position.y = -0.07;
      disc.receiveShadow = true;
      this.scene.add(disc);
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.86, 0.022, 12, 96),
        new THREE.MeshStandardMaterial({ color: 0xc9a227, metalness: 1, roughness: 0.25, emissive: 0x6b520d, emissiveIntensity: 0.6 })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.005;
      this.scene.add(ring);
      this.ring = ring;
      const shadowCatcher = new THREE.Mesh(
        new THREE.CircleGeometry(3.4, 48),
        new THREE.ShadowMaterial({ opacity: 0.34 })
      );
      shadowCatcher.rotation.x = -Math.PI / 2;
      shadowCatcher.position.y = 0.002;
      shadowCatcher.receiveShadow = true;
      this.scene.add(shadowCatcher);
    }

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(0, 1.05, 0);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.enablePan = false;
    this.controls.minDistance = 3;
    this.controls.maxDistance = 10;
    this.controls.maxPolarAngle = Math.PI * 0.55;
    this.controls.autoRotate = autoRotate;
    this.controls.autoRotateSpeed = 1.6;

    this.setModel(modelKey, color);

    this.resizeObs = new ResizeObserver(() => this.resize());
    this.resizeObs.observe(container);
    this.resize();

    this.visible = true;
    this.io = new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; }, { threshold: 0.02 });
    this.io.observe(container);

    this.clock = new THREE.Clock();
    this.disposed = false;
    this.loop = () => {
      if (this.disposed) return;
      requestAnimationFrame(this.loop);
      if (!this.visible) return;
      const t = this.clock.getElapsedTime();
      if (this.model?.tick) this.model.tick(t);
      if (this.ring) this.ring.material.emissiveIntensity = 0.5 + Math.sin(t * 2) * 0.22;
      // color-change pulse
      if (this.pulse > 0) {
        this.pulse = Math.max(0, this.pulse - 0.045);
        const s = this.holderScale * (1 + Math.sin(this.pulse * Math.PI) * 0.035);
        this.holder.scale.setScalar(s);
      }
      this.controls.update();
      this.renderer.render(this.scene, this.camera);
    };
    this.loop();
  }

  setModel(modelKey, color = null) {
    if (this.holder) {
      this.scene.remove(this.holder);
      this.holder.traverse(o => { o.geometry?.dispose?.(); });
    }
    const builder = BUILDERS[modelKey] || BUILDERS.watch;
    this.model = builder();
    if (color) this.model.setColor(color);
    // holder carries stage framing; model.group stays free for tick() bobbing
    this.holder = new THREE.Group();
    this.holder.add(this.model.group);
    const box = new THREE.Box3().setFromObject(this.holder);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z);
    this.holderScale = 2.55 / maxDim;
    this.holder.scale.setScalar(this.holderScale);
    this.holder.position.set(-center.x * this.holderScale, -box.min.y * this.holderScale + 0.02, -center.z * this.holderScale);
    this.scene.add(this.holder);
  }

  setColor(hex) {
    this.model?.setColor(hex);
    this.pulse = 1;
  }

  setPreset(name) {
    const p = PRESETS[name] || PRESETS.studio;
    this.key.color.set(p.key); this.key.intensity = p.keyI;
    this.rim.color.set(p.rim); this.rim.intensity = p.rimI;
    this.amb.intensity = p.amb;
    this.container.classList.remove('sunset', 'noir');
    if (p.cls) this.container.classList.add(p.cls);
  }

  toggleRotate() {
    this.controls.autoRotate = !this.controls.autoRotate;
    return this.controls.autoRotate;
  }

  resize() {
    const w = this.container.clientWidth || 600;
    const h = this.container.clientHeight || 420;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  dispose() {
    this.disposed = true;
    this.resizeObs.disconnect();
    this.io.disconnect();
    this.controls.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}

// Small helper: build the floating tool buttons (rotate / lighting) for a viewer.
export function attachViewerTools(container, viewer) {
  const tools = document.createElement('div');
  tools.className = 'viewer-tools';
  const presets = ['studio', 'sunset', 'noir'];
  let pi = 0;
  tools.innerHTML = `
    <button class="tool-btn ${viewer.controls.autoRotate ? 'on' : ''}" data-tool="rotate" title="تدوير تلقائي">⟳</button>
    <button class="tool-btn" data-tool="light" title="إضاءة الاستوديو">☀</button>`;
  tools.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-tool]');
    if (!btn) return;
    if (btn.dataset.tool === 'rotate') btn.classList.toggle('on', viewer.toggleRotate());
    if (btn.dataset.tool === 'light') { pi = (pi + 1) % presets.length; viewer.setPreset(presets[pi]); }
  });
  container.appendChild(tools);
  const hint = document.createElement('div');
  hint.className = 'viewer-hint';
  hint.textContent = 'اسحب للتدوير · عجلة الفأرة للتقريب';
  container.appendChild(hint);
  return tools;
}
