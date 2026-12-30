// Model loading + offline-quality rendering helpers shared by the viewer and the poster.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export { THREE };

// URDF frame: x forward, y left, z up.
THREE.Object3D.DEFAULT_UP.set(0, 0, 1);

const M = (color, metalness, roughness, extra = {}) =>
  new THREE.MeshStandardMaterial({ color, metalness, roughness, envMapIntensity: 1.0, ...extra });

export const MATERIALS = {
  alu: M(0xc2c7ce, 0.62, 0.36),
  alu7075: M(0xaab0ba, 0.68, 0.32),
  steel: M(0x2447d8, 0.35, 0.38),
  motor_l: M(0x2b2d33, 0.55, 0.42),
  motor_s: M(0x34373e, 0.55, 0.42),
  bearing: M(0xb7bdc6, 0.92, 0.2),
  rubber: M(0x1d1e21, 0.0, 0.92),
  battery: M(0x4a5160, 0.15, 0.62),
  pcb: M(0x2346c8, 0.2, 0.5),
  print: M(0x8d94a1, 0.0, 0.68),
  elec: M(0x51555e, 0.4, 0.5),
  handle: M(0x8d939c, 0.85, 0.3),
};

export function materialFor(p) {
  if (p.name === '把手') return MATERIALS.handle;
  if (p.mat && p.mat.startsWith('7075')) return MATERIALS.alu7075;
  return MATERIALS[p.cat] || MATERIALS.alu;
}

// The published site ships the geometry in chunks (manifest.bin_parts) so every file stays
// under the per-file limits of static hosts; the local build uses a single model.bin.
export async function loadModel(base = 'data/', onProgress = () => {}) {
  const man = await fetch(base + 'manifest.json').then((r) => r.json());
  const names = man.bin_parts ? Array.from({ length: man.bin_parts }, (_, i) => `model.${i}.bin`) : ['model.bin'];
  let done = 0;
  const chunks = await Promise.all(names.map(async (n) => {
    const r = await fetch(base + n);
    if (!r.ok) throw new Error(`${n}: HTTP ${r.status}`);
    const b = await r.arrayBuffer();
    onProgress(++done / names.length);
    return b;
  }));
  let buf = chunks[0];
  if (chunks.length > 1) {
    const all = new Uint8Array(chunks.reduce((s, c) => s + c.byteLength, 0));
    let off = 0;
    for (const c of chunks) { all.set(new Uint8Array(c), off); off += c.byteLength; }
    buf = all.buffer;
  }
  for (const p of man.parts) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(buf, p.pos[0], p.pos[1]), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(buf, p.nrm[0], p.nrm[1]), 3, true));
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(buf, p.idx[0], p.idx[1]), 1));
    g.boundingBox = new THREE.Box3(new THREE.Vector3(...p.lo), new THREE.Vector3(...p.hi));
    g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
    p.geometry = g;
    p.center = g.boundingBox.getCenter(new THREE.Vector3());
  }
  man.byKey = Object.fromEntries(man.parts.map((p) => [p.key, p]));
  return man;
}

// Direction the camera looks FROM, given azimuth (deg, 0 = from the front +x, 90 = from the left +y) and elevation.
export function viewDir(az, el) {
  const a = THREE.MathUtils.degToRad(az), e = THREE.MathUtils.degToRad(el);
  return new THREE.Vector3(Math.cos(e) * Math.cos(a), Math.cos(e) * Math.sin(a), Math.sin(e));
}

export class Stage {
  constructor({ shadows = true } = {}) {
    const r = (this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }));
    r.setClearColor(0xffffff, 1);
    r.toneMapping = THREE.NoToneMapping;
    r.shadowMap.enabled = shadows;
    r.shadowMap.type = THREE.PCFShadowMap;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xffffff);
    const pm = new THREE.PMREMGenerator(r);
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.03).texture;
    this.scene.environmentIntensity = 0.55;
    this.key = new THREE.DirectionalLight(0xffffff, 2.15);
    this.key.castShadow = shadows;
    this.key.shadow.mapSize.set(4096, 4096);
    this.key.shadow.bias = -0.0004;
    this.key.shadow.normalBias = 0.002;
    this.key.shadow.radius = 5;
    this.key.shadow.intensity = 0.55;
    this.fill = new THREE.DirectionalLight(0xdfe8ff, 0.7);
    this.scene.add(this.key, this.key.target, this.fill, this.fill.target, new THREE.HemisphereLight(0xffffff, 0xc8ccd4, 0.34));
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 50);
    this.root = new THREE.Group();
    this.scene.add(this.root);
    this.composer = new EffectComposer(r);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.gtao = new GTAOPass(this.scene, this.camera, 4, 4);
    this.composer.addPass(this.gtao);
    this.composer.addPass(new OutputPass());
  }

  // Fit an orthographic camera around `box` seen from `dir`; returns the world size of one pixel.
  frame(box, dir, width, height, { margin = 0.06, zoom = 1, shift = [0, 0] } = {}) {
    const cam = this.camera;
    const c = box.getCenter(new THREE.Vector3());
    const rad = box.getSize(new THREE.Vector3()).length() / 2 + 0.05;
    cam.position.copy(c).addScaledVector(dir, rad * 3);
    cam.up.set(0, 0, 1);
    cam.lookAt(c);
    cam.updateMatrixWorld(true);
    const inv = cam.matrixWorldInverse;
    const lo = new THREE.Vector3(Infinity, Infinity, Infinity), hi = lo.clone().negate();
    for (let i = 0; i < 8; i++) {
      const v = new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).applyMatrix4(inv);
      lo.min(v); hi.max(v);
    }
    const w = (hi.x - lo.x) * (1 + margin * 2), h = (hi.y - lo.y) * (1 + margin * 2);
    const aspect = width / height;
    let hh = Math.max(h, w / aspect) / 2 / zoom, hw = hh * aspect;
    const cx = (lo.x + hi.x) / 2 - shift[0] * hw * 2, cy = (lo.y + hi.y) / 2 - shift[1] * hh * 2;
    cam.left = cx - hw; cam.right = cx + hw; cam.top = cy + hh; cam.bottom = cy - hh;
    cam.near = 0.01; cam.far = rad * 6;
    cam.updateProjectionMatrix();
    // lights follow the camera so every thumbnail is lit the same way
    const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
    const kd = dir.clone().multiplyScalar(0.75).addScaledVector(right, -0.55).addScaledVector(up, 0.85).normalize();
    this.key.position.copy(c).addScaledVector(kd, rad * 3);
    this.key.target.position.copy(c);
    const sc = this.key.shadow.camera;
    sc.left = sc.bottom = -rad; sc.right = sc.top = rad; sc.near = 0.01; sc.far = rad * 6;
    sc.updateProjectionMatrix();
    this.fill.position.copy(c).addScaledVector(dir, 2).addScaledVector(right, 2.2).addScaledVector(up, -0.4);
    this.fill.target.position.copy(c);
    return (hh * 2) / height;
  }

  render(width, height, pixelRatio = 2, { ao = true, aoRadius = 0.03 } = {}) {
    const r = this.renderer;
    r.setPixelRatio(pixelRatio);
    r.setSize(width, height, false);
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(width, height);
    this.gtao.enabled = ao;
    this.gtao.updateGtaoMaterial({ radius: aoRadius, distanceExponent: 1.2, thickness: 1.2, scale: 1.25, samples: 16, distanceFallOff: 1, screenSpaceRadius: false });
    this.gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16 });
    this.gtao.blendIntensity = 1.0;
    this.composer.render();
    return r.domElement;
  }

  // Screen position (CSS px, origin top-left) of a world point for the current camera.
  project(v, width, height) {
    const p = v.clone().project(this.camera);
    return [(p.x * 0.5 + 0.5) * width, (-p.y * 0.5 + 0.5) * height];
  }
}

export function makeMesh(p) {
  const m = new THREE.Mesh(p.geometry, materialFor(p));
  m.castShadow = m.receiveShadow = true;
  m.userData.part = p;
  return m;
}

export function boxOf(meshes) {
  const b = new THREE.Box3();
  for (const m of meshes) {
    const g = m.geometry.boundingBox;
    b.union(new THREE.Box3(g.min.clone().add(m.position), g.max.clone().add(m.position)));
  }
  return b;
}

