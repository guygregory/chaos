// Chaos 2026 - Three.js scene: renderer, lights, fog, arena board.
import * as THREE from "three";
import { COLS, ROWS } from "../core/state.js";

export const TILE = 1; // world units per board tile

// Board tile (x,y) -> world position (tile centre).
export function tileToWorld(x, y, height = 0) {
  return new THREE.Vector3(x - (COLS - 1) / 2, height, y - (ROWS - 1) / 2);
}

export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.35;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0a0612);
  scene.fog = new THREE.FogExp2(0x0a0612, 0.018);

  // ------------------------------------------------------------- lights
  const hemi = new THREE.HemisphereLight(0xa89ecf, 0x453358, 1.6);
  scene.add(hemi);

  const key = new THREE.DirectionalLight(0xffeedd, 2.6);
  key.position.set(6, 12, 4);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -11;
  key.shadow.camera.right = 11;
  key.shadow.camera.top = 8;
  key.shadow.camera.bottom = -8;
  key.shadow.camera.far = 40;
  key.shadow.bias = -0.0005;
  scene.add(key);

  const rim = new THREE.DirectionalLight(0x8a6ac4, 1.0);
  rim.position.set(-8, 6, -6);
  scene.add(rim);

  // --------------------------------------------------------------- board
  const board = new THREE.Group();
  board.name = "board";

  const tileGeo = new THREE.BoxGeometry(TILE * 0.96, 0.12, TILE * 0.96);
  const matA = new THREE.MeshStandardMaterial({ color: 0x4d4266, roughness: 0.85 });
  const matB = new THREE.MeshStandardMaterial({ color: 0x3b3252, roughness: 0.85 });
  const tiles = []; // tiles[y][x] mesh, for picking
  for (let y = 0; y < ROWS; y++) {
    const row = [];
    for (let x = 0; x < COLS; x++) {
      const mesh = new THREE.Mesh(tileGeo, (x + y) % 2 ? matA : matB);
      mesh.position.copy(tileToWorld(x, y, -0.06));
      mesh.receiveShadow = true;
      mesh.userData.tile = { x, y };
      board.add(mesh);
      row.push(mesh);
    }
    tiles.push(row);
  }

  // raised rim around the arena
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0x2b2138, roughness: 0.7, metalness: 0.25,
  });
  const rimH = 0.35, rimW = 0.5;
  const mkRim = (w, d, px, pz) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, rimH, d), rimMat);
    m.position.set(px, rimH / 2 - 0.12, pz);
    m.castShadow = m.receiveShadow = true;
    board.add(m);
  };
  const bw = COLS * TILE, bh = ROWS * TILE;
  mkRim(bw + rimW * 2, rimW, 0, -(bh / 2 + rimW / 2));
  mkRim(bw + rimW * 2, rimW, 0, bh / 2 + rimW / 2);
  mkRim(rimW, bh, -(bw / 2 + rimW / 2), 0);
  mkRim(rimW, bh, bw / 2 + rimW / 2, 0);

  // dark ground plane fading into fog
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(60, 48),
    new THREE.MeshStandardMaterial({ color: 0x181226, roughness: 1 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.14;
  ground.receiveShadow = true;
  board.add(ground);

  scene.add(board);

  // faint starfield dome for atmosphere
  const starGeo = new THREE.BufferGeometry();
  const starCount = 700;
  const positions = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const r = 45 + Math.random() * 25;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.random() * Math.PI * 0.48;
    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.cos(phi) + 2;
    positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
  }
  starGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({
    color: 0x9988cc, size: 0.12, sizeAttenuation: true,
    transparent: true, opacity: 0.8, fog: false,
  }));
  scene.add(stars);

  window.addEventListener("resize", () => {
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  return { renderer, scene, board, tiles };
}
