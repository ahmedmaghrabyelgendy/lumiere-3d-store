// Interactive 3D viewer: Three.js scene with orbit controls, studio
// lighting presets, pedestal + soft shadow, auto-rotate, live recolor.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { BUILDERS, GLB_MODELS } from './models.js';

const gltfLoader = new GLTFLoader();
gltfLoader.setMeshoptDecoder(MeshoptDecoder);
const glbCache = new Map(); // url -> Promise<gltf> (parsed once, cloned per viewer)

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

    this.modelToken = 0;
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
      if (!this.visible || this.paused) return;
      const t = this.clock.getElapsedTime();
      if (this.model?.tick) this.model.tick(t);
      // Float bobbing moves the HOLDER in world units, upward only from its
      // framed base — moving the model group instead would be multiplied by
      // holderScale and tiny models (sunglasses) would sink into the pedestal.
      if (this.model?.float && !this.freezeFloat) {
        this.holder.position.y = this.holderBaseY + (Math.sin(t * 1.2) + 1) * 0.035;
      }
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

  frameHolder() {
    const box = new THREE.Box3().setFromObject(this.holder);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z) || 1;
    this.holderScale = 2.55 / maxDim;
    this.holder.scale.setScalar(this.holderScale);
    this.holder.position.set(-center.x * this.holderScale, -box.min.y * this.holderScale + 0.02 + (this.yOffset || 0), -center.z * this.holderScale);
    this.holderBaseY = this.holder.position.y;
  }

  setModel(modelKey, color = null) {
    const token = ++this.modelToken;
    this.currentKey = modelKey;
    this.currentColor = color;
    if (this.holder) {
      this.scene.remove(this.holder);
      this.holder.traverse(o => { o.geometry?.dispose?.(); });
    }
    // Procedural model shows instantly; a real GLB swaps in when loaded.
    const builder = BUILDERS[modelKey] || BUILDERS.watch;
    this.yOffset = 0;
    this.model = builder();
    if (color) this.model.setColor(color);
    this.holder = new THREE.Group();
    this.holder.add(this.model.group);
    this.frameHolder();
    this.scene.add(this.holder);

    const cfg = GLB_MODELS[modelKey];
    if (!cfg) return;
    if (!glbCache.has(cfg.url)) {
      glbCache.set(cfg.url, gltfLoader.loadAsync(cfg.url).catch(err => {
        glbCache.delete(cfg.url);
        throw err;
      }));
    }
    glbCache.get(cfg.url).then(async gltf => {
      if (this.disposed || token !== this.modelToken) return;
      const group = gltf.scene.clone(true);
      // Clone materials so tinting one viewer never recolors another.
      const mats = [];
      group.traverse(o => {
        if (o.isMesh) {
          o.castShadow = true; o.receiveShadow = true;
          o.material = Array.isArray(o.material) ? o.material.map(m => m.clone()) : o.material.clone();
          (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => mats.push(m));
        }
      });
      const glbModel = {
        group, mats, cfg, gltf,
        variantMats: null,
        setColor: hex => this.applyGlbColor(glbModel, hex),
        float: !!cfg.float,
        tick: null,
      };
      if (cfg.animate && gltf.animations?.length) {
        // e.g. AirPods case lid opens and buds rise (Sketchfab animation).
        const mixer = new THREE.AnimationMixer(group);
        const clip = gltf.animations[0];
        mixer.clipAction(clip).play();
        mixer.setTime(clip.duration * 0.55); // pose open for framing/renders
        let last = null;
        glbModel.tick = t => {
          if (last !== null) mixer.update(Math.min(t - last, 0.05));
          last = t;
        };
      }
      if (cfg.glow) {
        const glow = new THREE.PointLight(0xffc46b, 10, 7, 1.8);
        glow.position.set(0, 0.6, 0.4);
        group.add(glow);
        glbModel.tick = t => { glow.intensity = 9 + Math.sin(t * 2.2) * 1.4; };
      }
      await this.applyVariant(glbModel, cfg.variant);
      if (this.disposed || token !== this.modelToken) return;
      if (this.currentColor) glbModel.setColor(this.currentColor);
      this.scene.remove(this.holder);
      this.model = glbModel;
      this.yOffset = cfg.yOffset || 0;
      this.holder = new THREE.Group();
      this.holder.add(group);
      this.frameHolder();
      this.scene.add(this.holder);
    }).catch(() => { /* GLB failed: procedural model stays */ });
  }

  // KHR_materials_variants: swap primitive materials per named variant.
  async applyVariant(glbModel, variantName) {
    const json = glbModel.gltf.parser.json;
    const variants = json.extensions?.KHR_materials_variants?.variants || [];
    const vi = variants.findIndex(v => v.name === variantName);
    if (vi < 0) return;
    if (!glbModel.variantMats) {
      glbModel.variantMats = [];
      const meshes = [];
      glbModel.group.traverse(o => { if (o.isMesh) meshes.push(o); });
      // Map scene meshes back to glTF mesh primitives by order of traversal
      // of the original scene (clone preserves structure).
      const origMeshes = [];
      glbModel.gltf.scene.traverse(o => { if (o.isMesh) origMeshes.push(o); });
      const primDefs = [];
      (json.meshes || []).forEach(m => (m.primitives || []).forEach(p => primDefs.push(p)));
      // Build name->primitive defs from node mesh indices in scene order.
      const ordered = [];
      const walk = nodeIdx => {
        const node = json.nodes[nodeIdx];
        if (node.mesh !== undefined) (json.meshes[node.mesh].primitives || []).forEach(p => ordered.push(p));
        (node.children || []).forEach(walk);
      };
      (json.scenes[json.scene || 0].nodes || []).forEach(walk);
      for (let i = 0; i < Math.min(meshes.length, ordered.length); i++) {
        const mappings = ordered[i].extensions?.KHR_materials_variants?.mappings || [];
        glbModel.variantMats.push({ mesh: meshes[i], mappings, orig: meshes[i].material });
      }
    }
    for (const entry of glbModel.variantMats) {
      const mapping = entry.mappings.find(m => m.variants.includes(vi));
      if (mapping) {
        const mat = await glbModel.gltf.parser.getDependency('material', mapping.material);
        entry.mesh.material = mat.clone();
      } else {
        entry.mesh.material = entry.orig;
      }
    }
    // Refresh tintable material list after variant swap.
    glbModel.mats = [];
    glbModel.group.traverse(o => {
      if (o.isMesh) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => glbModel.mats.push(m));
    });
  }

  applyGlbColor(glbModel, hex) {
    const cfg = glbModel.cfg;
    const variantName = cfg.variantByHex?.[hex.toLowerCase()];
    const doTint = () => {
      const target = new THREE.Color(hex);
      for (const mat of glbModel.mats) {
        if (!cfg.tint?.some(rx => rx.test(mat.name || ''))) continue;
        if (cfg.tintMode === 'blend') {
          mat.color.copy(new THREE.Color(0xffffff).lerp(target, cfg.tintStrength ?? 0.8));
        } else {
          mat.color.copy(target);
        }
      }
    };
    if (variantName) {
      this.applyVariant(glbModel, variantName);
    } else if (cfg.variantByHex && cfg.variant) {
      this.applyVariant(glbModel, cfg.variant).then(doTint);
    } else {
      doTint();
    }
  }

  setColor(hex) {
    this.currentColor = hex;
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
