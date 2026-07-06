// Chaos 2026 - procedural flying creatures (ids 19-27). All hover above the
// tile (anim.hover) and flap named wing pivots.
import * as THREE from "three";
import { mat, mesh, box, cone, cyl, ball, wings } from "./common.js";
import { horseBody } from "./beasts.js";

// 19 PEGASUS - winged white horse
function pegasus() {
  const { group } = horseBody(0xf0ede4, 0xc8d8f0);
  const [wl, wr] = wings(0xf0ede4, { span: 0.55, chord: 0.3, y: 0.48 });
  group.add(wl, wr);
  group.userData.anim = { flap: 1.4, hover: 0.28 };
  return group;
}

// 20 GRYPHON - eagle head + lion body
function gryphon() {
  const g = new THREE.Group();
  const bodyM = mat(0xb8863a);
  const body = mesh(new THREE.CapsuleGeometry(0.15, 0.3, 3, 7), bodyM, 0, 0.34, 0);
  body.rotation.z = Math.PI / 2;
  const legGeo = new THREE.CylinderGeometry(0.04, 0.035, 0.2, 5);
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]])
    g.add(mesh(legGeo, bodyM, sx * 0.16, 0.14, sz * 0.09));
  const head = ball(0.10, mat(0xf0ede4), 0.30, 0.50, 0);
  head.name = "head";
  const beak = cone(0.035, 0.10, 4, mat(0xe8a825), 0.11, -0.01, 0);
  beak.rotation.z = -Math.PI / 2;
  head.add(beak);
  const tail = cone(0.035, 0.26, 5, bodyM, -0.30, 0.36, 0);
  tail.rotation.z = Math.PI / 2 - 0.4;
  const [wl, wr] = wings(0xd9c8a0, { span: 0.55, chord: 0.3, y: 0.46 });
  g.add(body, head, tail, wl, wr);
  g.userData.anim = { flap: 1.5, hover: 0.3 };
  return g;
}

// 21 MANTICORE - lion body, spiked tail, bat wings
function manticore() {
  const g = new THREE.Group();
  const bodyM = mat(0x9a4a3a);
  const body = mesh(new THREE.CapsuleGeometry(0.16, 0.3, 3, 7), bodyM, 0, 0.34, 0);
  body.rotation.z = Math.PI / 2;
  const legGeo = new THREE.CylinderGeometry(0.04, 0.035, 0.2, 5);
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]])
    g.add(mesh(legGeo, bodyM, sx * 0.16, 0.14, sz * 0.09));
  const head = ball(0.11, mat(0xb85a3a), 0.30, 0.50, 0);
  head.name = "head";
  const mane = mesh(new THREE.IcosahedronGeometry(0.14, 0), mat(0x6a2a1f), -0.02, 0, 0);
  mane.scale.set(0.6, 1, 1);
  head.add(mane);
  // scorpion tail
  const tail = cyl(0.03, 0.045, 0.34, 5, bodyM, -0.30, 0.52, 0);
  tail.rotation.z = -0.7;
  tail.name = "tail";
  const sting = cone(0.04, 0.1, 5, mat(0x3c3040), -0.42, 0.70, 0);
  const [wl, wr] = wings(0x5a3a4a, { span: 0.5, chord: 0.28, y: 0.46, membrane: true });
  g.add(body, head, tail, sting, wl, wr);
  g.userData.anim = { flap: 1.6, hover: 0.28 };
  return g;
}

// 22 BAT
function bat() {
  const g = new THREE.Group();
  const body = ball(0.10, mat(0x3c3346), 0, 0.42, 0);
  body.scale.set(1.1, 1.3, 0.9);
  const earM = mat(0x2c2436);
  for (const s of [1, -1]) {
    const ear = cone(0.03, 0.08, 4, earM, 0.02, 0.55, s * 0.05);
    g.add(ear);
  }
  const eyeM = mat(0xffcc33, { emissive: 0xcc8800, emissiveIntensity: 0.9 });
  g.add(body,
    ball(0.018, eyeM, 0.08, 0.44, 0.035), ball(0.018, eyeM, 0.08, 0.44, -0.035));
  const [wl, wr] = wings(0x4a3a56, { span: 0.44, chord: 0.26, y: 0.44, membrane: true });
  g.add(wl, wr);
  g.userData.anim = { flap: 3.0, hover: 0.34, scale: 0.85 };
  g.scale.setScalar(0.85);
  return g;
}

// dragons share a body; colour + size vary
function dragon(scaleColor, bellyColor, size) {
  const g = new THREE.Group();
  const bodyM = mat(scaleColor);
  const body = mesh(new THREE.CapsuleGeometry(0.17, 0.34, 3, 7), bodyM, 0, 0.36, 0);
  body.rotation.z = Math.PI / 2;
  const belly = mesh(new THREE.CapsuleGeometry(0.13, 0.3, 3, 7), mat(bellyColor), 0, 0.30, 0);
  belly.rotation.z = Math.PI / 2;
  // neck + head
  const neck = cyl(0.06, 0.09, 0.3, 6, bodyM, 0.30, 0.55, 0);
  neck.rotation.z = -0.6;
  const head = box(0.22, 0.10, 0.11, bodyM, 0.46, 0.70, 0);
  head.name = "head";
  const eyeM = mat(0xffaa22, { emissive: 0xcc6600, emissiveIntensity: 1.0 });
  head.add(ball(0.02, eyeM, 0.04, 0.06, 0.05), ball(0.02, eyeM, 0.04, 0.06, -0.05));
  // horns
  for (const s of [1, -1]) {
    const horn = cone(0.02, 0.09, 4, mat(0xe8e0d0), -0.06, 0.08, s * 0.04);
    horn.rotation.x = s * -0.4;
    head.add(horn);
  }
  // tail
  const tail = cone(0.06, 0.44, 5, bodyM, -0.40, 0.34, 0);
  tail.rotation.z = Math.PI / 2 + 0.25;
  tail.name = "tail";
  // legs
  const legGeo = new THREE.CylinderGeometry(0.045, 0.04, 0.22, 5);
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]])
    g.add(mesh(legGeo, bodyM, sx * 0.15, 0.14, sz * 0.10));
  // dorsal spikes
  for (let i = 0; i < 4; i++) {
    const spike = cone(0.025, 0.07, 4, mat(bellyColor), -0.15 + i * 0.11, 0.52, 0);
    g.add(spike);
  }
  const [wl, wr] = wings(scaleColor, { span: 0.62, chord: 0.36, y: 0.5, membrane: true });
  g.add(body, belly, neck, head, tail, wl, wr);
  g.scale.setScalar(size);
  g.userData.anim = { flap: 1.2, hover: 0.3 };
  return g;
}

const greenDragon = () => dragon(0x3f8a3a, 0xa8d88a, 0.95);
const redDragon = () => dragon(0xb83a2a, 0xf0b060, 1.02);
const goldenDragon = () => {
  const g = dragon(0xd8a82a, 0xf8e0a0, 1.1);
  g.traverse((o) => {
    if (o.isMesh && o.material.color) {
      o.material.metalness = 0.55;
      o.material.roughness = 0.35;
    }
  });
  return g;
};

// 26 HARPY - winged hag
function harpy() {
  const g = new THREE.Group();
  const body = cyl(0.08, 0.13, 0.3, 6, mat(0x6a4a5a), 0, 0.42, 0);
  const head = ball(0.085, mat(0xc0a080), 0, 0.63, 0);
  head.name = "head";
  const hair = mesh(new THREE.IcosahedronGeometry(0.09, 0), mat(0x2c2436), -0.03, 0.03, 0);
  head.add(hair);
  // talon legs
  const legGeo = new THREE.CylinderGeometry(0.02, 0.015, 0.24, 4);
  g.add(mesh(legGeo, mat(0xe8a825), 0.04, 0.16, 0.05),
        mesh(legGeo, mat(0xe8a825), 0.04, 0.16, -0.05));
  const [wl, wr] = wings(0x4a3a56, { span: 0.5, chord: 0.3, y: 0.52, membrane: true });
  g.add(body, head, wl, wr);
  g.userData.anim = { flap: 2.0, hover: 0.32 };
  return g;
}

// 27 EAGLE
function eagle() {
  const g = new THREE.Group();
  const body = mesh(new THREE.CapsuleGeometry(0.10, 0.2, 3, 6), mat(0x6a4a2f), 0, 0.42, 0);
  body.rotation.z = Math.PI / 2 - 0.3;
  const head = ball(0.07, mat(0xf0ede4), 0.16, 0.55, 0);
  head.name = "head";
  const beak = cone(0.025, 0.07, 4, mat(0xe8a825), 0.08, 0, 0);
  beak.rotation.z = -Math.PI / 2;
  head.add(beak);
  const tail = box(0.16, 0.02, 0.1, mat(0xf0ede4), -0.18, 0.36, 0);
  const [wl, wr] = wings(0x8a6a3f, { span: 0.55, chord: 0.28, y: 0.46 });
  g.add(body, head, tail, wl, wr);
  g.userData.anim = { flap: 1.8, hover: 0.36 };
  return g;
}

export const FLYER_BUILDERS = {
  19: pegasus,
  20: gryphon,
  21: manticore,
  22: bat,
  23: greenDragon,
  24: redDragon,
  25: goldenDragon,
  26: harpy,
  27: eagle,
};
