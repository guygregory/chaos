// Chaos 2026 - procedural structures & spreading hazards (ids 34-40).
import * as THREE from "three";
import { mat, mesh, box, cone, cyl, ball } from "./common.js";

// 34 GOOEY BLOB - quivering mound of purple goo
function blob() {
  const g = new THREE.Group();
  const gooM = mat(0x8a3ab8, {
    roughness: 0.35, transparent: true, opacity: 0.92,
    emissive: 0x44105a, emissiveIntensity: 0.4,
  });
  const core = ball(0.26, gooM, 0, 0.2, 0, 1);
  core.scale.set(1.15, 0.75, 1.15);
  core.name = "gooCore";
  g.add(core);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const blister = ball(0.07 + (i % 3) * 0.03, gooM.clone(),
      Math.cos(a) * 0.2, 0.10 + (i % 2) * 0.10, Math.sin(a) * 0.2, 1);
    g.add(blister);
  }
  g.userData.anim = { pulse: 1.0 };
  return g;
}

// 35 MAGIC FIRE - emissive flame cluster (particles added by presenter)
function fire() {
  const g = new THREE.Group();
  const emberM = mat(0x3a1408, { emissive: 0xff4400, emissiveIntensity: 0.7 });
  g.add(mesh(new THREE.IcosahedronGeometry(0.16, 0), emberM, 0, 0.06, 0));
  const flameSpecs = [
    [0, 0.34, 0, 0.14, 0.5, 0xff6a00],
    [0.1, 0.24, 0.06, 0.09, 0.34, 0xffaa00],
    [-0.1, 0.26, -0.04, 0.10, 0.38, 0xff8800],
    [0.02, 0.2, -0.11, 0.08, 0.3, 0xffcc22],
  ];
  flameSpecs.forEach(([x, y, z, r, h, c], i) => {
    const flame = cone(r, h, 5, mat(c, {
      emissive: c, emissiveIntensity: 1.4, transparent: true, opacity: 0.9,
    }), x, y, z);
    flame.name = "flame" + i;
    g.add(flame);
  });
  const light = new THREE.PointLight(0xff7722, 1.6, 3.2);
  light.position.set(0, 0.4, 0);
  g.add(light);
  g.userData.anim = { flicker: 1.0 };
  return g;
}

// tree helper
function tree(trunkColor, leafColor, { glow = 0, dark = false } = {}) {
  const g = new THREE.Group();
  const trunk = cyl(0.05, 0.08, 0.3, 6, mat(trunkColor), 0, 0.15, 0);
  const leafM = mat(leafColor, glow ? {
    emissive: leafColor, emissiveIntensity: glow,
  } : {});
  g.add(trunk,
    cone(0.24, 0.34, 6, leafM, 0, 0.44, 0),
    cone(0.19, 0.28, 6, leafM, 0, 0.62, 0),
    cone(0.13, 0.22, 6, leafM, 0, 0.78, 0));
  if (dark) {
    // gnarled branches for the sinister look
    for (const s of [1, -1]) {
      const branch = cyl(0.015, 0.025, 0.2, 4, mat(trunkColor), s * 0.12, 0.34, s * 0.04);
      branch.rotation.z = s * 1.1;
      g.add(branch);
    }
  }
  g.userData.anim = { sway: 0.3 };
  return g;
}

// 36 MAGIC WOOD - friendly glowing tree
const magicWood = () => tree(0x6b4a2f, 0x3fa04a, { glow: 0.25 });

// 37 SHADOW WOOD - hostile dark tree
const shadowWood = () => {
  const g = tree(0x2c2438, 0x3a3048, { glow: 0.12, dark: true });
  const eyeM = mat(0xff4422, { emissive: 0xcc2200, emissiveIntensity: 1.2 });
  g.add(ball(0.02, eyeM, 0.14, 0.42, 0.08), ball(0.02, eyeM, 0.14, 0.40, -0.06));
  return g;
};

// castle helper
function keep({ stoneColor, roofColor, banner }) {
  const g = new THREE.Group();
  const stone = mat(stoneColor, { roughness: 0.9 });
  const body = box(0.44, 0.4, 0.44, stone, 0, 0.2, 0);
  g.add(body);
  // corner towers
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    g.add(cyl(0.08, 0.09, 0.54, 6, stone, sx * 0.20, 0.27, sz * 0.20));
    g.add(cone(0.10, 0.14, 6, mat(roofColor), sx * 0.20, 0.60, sz * 0.20));
  }
  // gate
  const gate = box(0.02, 0.16, 0.14, mat(0x1a1420), 0.225, 0.10, 0);
  g.add(gate);
  // banner pole
  const pole = cyl(0.008, 0.008, 0.3, 4, mat(0x4a4038), 0, 0.55, 0);
  const flag = box(0.001, 0.06, 0.10, mat(banner, { side: THREE.DoubleSide }), 0, 0.66, 0.05);
  flag.name = "flag";
  g.add(pole, flag);
  return g;
}

// 38 MAGIC CASTLE - bright silver keep
const magicCastle = () => keep({
  stoneColor: 0xb8bcc8, roofColor: 0x4d8aff, banner: 0x7ec8ff,
});

// 39 DARK CITADEL - jagged black fortress
function darkCitadel() {
  const g = keep({ stoneColor: 0x2c2431, roofColor: 0x1a1420, banner: 0xc060ff });
  // jagged spikes on the walls
  for (let i = 0; i < 4; i++) {
    const spike = cone(0.03, 0.16, 4, mat(0x1a1420),
      -0.15 + i * 0.1, 0.48, (i % 2 ? 1 : -1) * 0.1);
    g.add(spike);
  }
  const glowM = mat(0xc060ff, { emissive: 0x8020cc, emissiveIntensity: 1.0 });
  g.add(ball(0.03, glowM, 0.226, 0.22, 0)); // gate glow
  return g;
}

// 40 WALL - stone block wall
function wall() {
  const g = new THREE.Group();
  const stone = mat(0x8a8578, { roughness: 0.95 });
  const stoneDark = mat(0x6a6558, { roughness: 0.95 });
  // two rows of offset blocks
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const off = (r % 2) * 0.13;
      g.add(box(0.26, 0.15, 0.24, (r + c) % 2 ? stone : stoneDark,
        -0.26 + c * 0.26 + off - 0.06, 0.08 + r * 0.16, 0));
    }
  }
  // crenellations
  for (let c = 0; c < 3; c++)
    g.add(box(0.12, 0.10, 0.24, stone, -0.26 + c * 0.26, 0.53, 0));
  return g;
}

export const STRUCTURE_BUILDERS = {
  34: blob,
  35: fire,
  36: magicWood,
  37: shadowWood,
  38: magicCastle,
  39: darkCitadel,
  40: wall,
};
