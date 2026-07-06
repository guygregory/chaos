// Chaos 2026 - procedural ground creatures (ids 2-18).
import * as THREE from "three";
import { mat, mesh, box, cone, cyl, ball, quadruped, biped } from "./common.js";

// 2 KING COBRA - coiled serpent with flared hood
function cobra() {
  const g = new THREE.Group();
  const bodyM = mat(0x4f9b3a);
  const coil1 = mesh(new THREE.TorusGeometry(0.20, 0.06, 6, 12), bodyM, 0, 0.06, 0);
  coil1.rotation.x = Math.PI / 2;
  const coil2 = mesh(new THREE.TorusGeometry(0.13, 0.055, 6, 12), bodyM, 0, 0.16, 0);
  coil2.rotation.x = Math.PI / 2;
  g.add(coil1, coil2);
  const neck = cyl(0.045, 0.055, 0.34, 6, bodyM, 0.10, 0.38, 0);
  neck.rotation.z = -0.25;
  const hood = mesh(new THREE.SphereGeometry(0.10, 6, 5), mat(0x67b44a), 0.15, 0.56, 0);
  hood.scale.set(0.5, 1.2, 1.5);
  const head = ball(0.06, mat(0x3d7a2d), 0.19, 0.62, 0);
  const eyeM = mat(0xffdd44, { emissive: 0xaa8800, emissiveIntensity: 0.6 });
  g.add(neck, hood, head,
    ball(0.015, eyeM, 0.235, 0.64, 0.035),
    ball(0.015, eyeM, 0.235, 0.64, -0.035));
  g.userData.anim = { sway: 1.2 };
  return g;
}

// 3 DIRE WOLF
function direWolf() {
  const { group, head } = quadruped({
    bodyColor: 0x5a5a66, headColor: 0x4a4a55,
    bodyLen: 0.52, bodyR: 0.14, legH: 0.24, headR: 0.11, tailLen: 0.3,
  });
  const earM = mat(0x3c3c46);
  for (const s of [1, -1]) {
    const ear = cone(0.03, 0.09, 4, earM, 0, 0.10, s * 0.055);
    head.add(ear);
  }
  const snout = box(0.12, 0.06, 0.07, mat(0x4a4a55), 0.11, -0.02, 0);
  head.add(snout);
  const eyeM = mat(0xff3333, { emissive: 0xaa0000, emissiveIntensity: 0.8 });
  head.add(ball(0.017, eyeM, 0.07, 0.04, 0.05), ball(0.017, eyeM, 0.07, 0.04, -0.05));
  group.userData.anim = { bob: 0.6 };
  return group;
}

// 4 GOBLIN - small green thug with a club
function goblin() {
  const { group, head, armR } = biped({
    skinColor: 0x74a838, torsoColor: 0x5c4a33, height: 0.38, bulk: 0.12, headR: 0.095,
  });
  for (const s of [1, -1]) {
    const ear = cone(0.028, 0.10, 4, mat(0x74a838), 0, 0.02, s * 0.10);
    ear.rotation.x = s * Math.PI / 2.4;
    head.add(ear);
  }
  const club = cyl(0.035, 0.018, 0.22, 5, mat(0x6b4a2f), 0, -0.16, 0);
  armR.add(club);
  group.userData.anim = { bob: 0.9 };
  return group;
}

// 5 CROCODILE - long, low, toothy
function crocodile() {
  const g = new THREE.Group();
  const bodyM = mat(0x3f7a35);
  const body = mesh(new THREE.CapsuleGeometry(0.12, 0.42, 3, 7), bodyM, 0, 0.12, 0);
  body.rotation.z = Math.PI / 2;
  const snout = box(0.28, 0.08, 0.13, mat(0x4f8a40), 0.36, 0.11, 0);
  const tail = cone(0.07, 0.4, 5, bodyM, -0.40, 0.12, 0);
  tail.rotation.z = Math.PI / 2 + 0.15;
  tail.name = "tail";
  const legGeo = new THREE.CylinderGeometry(0.035, 0.03, 0.10, 5);
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]])
    g.add(mesh(legGeo, bodyM, sx * 0.16, 0.05, sz * 0.13));
  const eyeM = mat(0xffcc33, { emissive: 0x886600, emissiveIntensity: 0.5 });
  g.add(body, snout, tail,
    ball(0.02, eyeM, 0.25, 0.17, 0.05), ball(0.02, eyeM, 0.25, 0.17, -0.05));
  g.userData.anim = { sway: 0.4 };
  return g;
}

// 6 FAUN - goat-legged piper
function faun() {
  const { group, head } = biped({
    skinColor: 0xd9b48f, torsoColor: 0xd9b48f, legColor: 0x7a5a3a,
    height: 0.44, bulk: 0.115, headR: 0.09,
  });
  const hornM = mat(0xe8e0d0);
  for (const s of [1, -1]) {
    const horn = cone(0.02, 0.09, 4, hornM, 0.01, 0.075, s * 0.05);
    horn.rotation.x = s * -0.5;
    head.add(horn);
  }
  group.userData.anim = { bob: 1.1 };
  return group;
}

// 7 LION - golden with a mane
function lion() {
  const { group, head } = quadruped({
    bodyColor: 0xc89b4a, headColor: 0xb8863a,
    bodyLen: 0.55, bodyR: 0.16, legH: 0.26, headR: 0.12, tailLen: 0.32,
  });
  const mane = mesh(new THREE.IcosahedronGeometry(0.17, 0), mat(0x8a5a24), -0.03, 0, 0);
  mane.scale.set(0.7, 1, 1);
  head.add(mane);
  group.userData.anim = { bob: 0.5 };
  return group;
}

// 8 ELF - slender archer in green
function elf() {
  const { group, head, torso } = biped({
    skinColor: 0xe8c8a0, torsoColor: 0x3f7a4a, legColor: 0x2d5a38,
    height: 0.5, bulk: 0.10, headR: 0.085,
  });
  const hood = cone(0.075, 0.12, 6, mat(0x2d5a38), 0, 0.09, 0);
  head.add(hood);
  const bow = mesh(new THREE.TorusGeometry(0.11, 0.01, 4, 10, Math.PI), mat(0x8a6a3f), 0, 0.05, -0.12);
  bow.rotation.y = Math.PI / 2;
  torso.add(bow);
  group.userData.anim = { bob: 0.7 };
  return group;
}

// 9 ORC - hunched brute
function orc() {
  const { group, head, armR } = biped({
    skinColor: 0x5f7a35, torsoColor: 0x4a4038, height: 0.44, bulk: 0.16, headR: 0.10,
  });
  head.position.x += 0.03; // hunched forward
  const tuskM = mat(0xe8e0d0);
  for (const s of [1, -1]) head.add(cone(0.014, 0.05, 4, tuskM, 0.07, -0.03, s * 0.035));
  const axe = box(0.10, 0.07, 0.015, mat(0x9a95a5, { metalness: 0.6, roughness: 0.4 }), 0, -0.16, 0);
  armR.add(axe);
  group.userData.anim = { bob: 0.8 };
  return group;
}

// 10 BEAR
function bear() {
  const { group, head } = quadruped({
    bodyColor: 0x6b4a2f, headColor: 0x5c3f28,
    bodyLen: 0.5, bodyR: 0.20, legH: 0.22, headR: 0.13, tailLen: 0,
  });
  for (const s of [1, -1]) head.add(ball(0.032, mat(0x5c3f28), 0, 0.11, s * 0.07));
  group.userData.anim = { bob: 0.4 };
  return group;
}

// 11 GORILLA - long arms, knuckle stance
function gorilla() {
  const g = new THREE.Group();
  const bodyM = mat(0x38323e);
  const torso = mesh(new THREE.CylinderGeometry(0.14, 0.19, 0.3, 6), bodyM, 0, 0.32, 0);
  torso.rotation.x = 0.25;
  torso.name = "torso";
  const head = ball(0.11, mat(0x2c2733), 0.06, 0.53, 0);
  head.name = "head";
  const armGeo = new THREE.CylinderGeometry(0.045, 0.055, 0.36, 5);
  const armL = mesh(armGeo, bodyM, 0.14, 0.24, 0.14);
  const armR = mesh(armGeo, bodyM, 0.14, 0.24, -0.14);
  armL.rotation.z = -0.35;
  armR.rotation.z = -0.35;
  armL.name = "armL";
  armR.name = "armR";
  const legGeo = new THREE.CylinderGeometry(0.05, 0.045, 0.16, 5);
  g.add(torso, head, armL, armR,
    mesh(legGeo, bodyM, -0.08, 0.08, 0.09), mesh(legGeo, bodyM, -0.08, 0.08, -0.09));
  g.userData.anim = { bob: 0.5 };
  return g;
}

// 12 OGRE - lumpy giant with a club
function ogre() {
  const { group, armR } = biped({
    skinColor: 0xb08a5a, torsoColor: 0x7a6248, height: 0.6, bulk: 0.19, headR: 0.115,
  });
  const club = cyl(0.05, 0.025, 0.3, 5, mat(0x6b4a2f), 0, -0.22, 0);
  armR.add(club);
  group.userData.anim = { bob: 0.45 };
  return group;
}

// 13 HYDRA - three-headed serpent mass
function hydra() {
  const g = new THREE.Group();
  const bodyM = mat(0x6a8a2a);
  const body = ball(0.20, bodyM, 0, 0.20, 0, 0);
  body.scale.set(1.2, 0.9, 1);
  g.add(body);
  const headM = mat(0x7a9a35);
  const eyeM = mat(0xff5533, { emissive: 0xaa2200, emissiveIntensity: 0.7 });
  [[0.3, 0.62, 0, -0.2], [0.18, 0.52, 0.20, 0.4], [0.18, 0.55, -0.22, -0.5]].forEach(
    ([hx, hy, hz, bend], i) => {
      const neck = cyl(0.035, 0.05, 0.36, 5, bodyM, hx * 0.6, 0.38, hz * 0.7);
      neck.rotation.z = -0.5 - bend * 0.3;
      neck.rotation.x = hz * 1.2;
      neck.name = "neck" + i;
      const head = ball(0.065, headM, hx, hy, hz);
      head.name = "head" + i;
      head.add(ball(0.015, eyeM, 0.05, 0.02, 0.03), ball(0.015, eyeM, 0.05, 0.02, -0.03));
      g.add(neck, head);
    });
  g.userData.anim = { sway: 1.0 };
  return g;
}

// 14 GIANT RAT
function giantRat() {
  const { group, head } = quadruped({
    bodyColor: 0x8a8292, headColor: 0x7a7282,
    bodyLen: 0.36, bodyR: 0.11, legH: 0.12, headR: 0.085, tailLen: 0.36, scale: 0.9,
  });
  const snout = cone(0.04, 0.09, 5, mat(0x7a7282), 0.09, -0.01, 0);
  snout.rotation.z = -Math.PI / 2;
  head.add(snout);
  for (const s of [1, -1]) head.add(ball(0.03, mat(0x9a92a2), 0, 0.07, s * 0.05));
  group.userData.anim = { bob: 1.3 };
  return group;
}

// 15 GIANT - towering club-wielding human
function giant() {
  const { group, armR, head } = biped({
    skinColor: 0xd9a878, torsoColor: 0x8a4a3a, legColor: 0x5a4a6a,
    height: 0.85, bulk: 0.22, headR: 0.13,
  });
  const club = cyl(0.06, 0.03, 0.42, 5, mat(0x6b4a2f), 0, -0.3, 0);
  armR.add(club);
  const beard = cone(0.08, 0.14, 6, mat(0xb8742a), 0.06, -0.09, 0);
  beard.rotation.z = -0.4;
  head.add(beard);
  group.userData.anim = { bob: 0.3 };
  return group;
}

// horse body shared by horse/unicorn/centaur/pegasus
export function horseBody(color, maneColor = 0x3c3040) {
  const { group, head } = quadruped({
    bodyColor: color,
    bodyLen: 0.55, bodyR: 0.14, legH: 0.30, headR: 0.09, neckLen: 0.10, tailLen: 0.26,
  });
  // upright neck
  const neck = cyl(0.05, 0.07, 0.24, 6, mat(color), 0.26, 0.52, 0);
  neck.rotation.z = -0.5;
  group.add(neck);
  head.position.set(0.36, 0.68, 0);
  head.scale.set(1.4, 0.9, 0.8);
  const mane = box(0.06, 0.2, 0.03, mat(maneColor), 0.22, 0.58, 0);
  mane.rotation.z = -0.5;
  group.add(mane);
  return { group, head };
}

// 16 HORSE
function horse() {
  const { group } = horseBody(0x8a5a34);
  group.userData.anim = { bob: 0.6 };
  return group;
}

// 17 UNICORN
function unicorn() {
  const { group, head } = horseBody(0xf0eae0, 0xd8cce8);
  const horn = cone(0.02, 0.16, 5, mat(0xffe9a8, {
    emissive: 0xaa8833, emissiveIntensity: 0.5, metalness: 0.4,
  }), 0.07, 0.10, 0);
  horn.rotation.z = -0.5;
  head.add(horn);
  group.userData.anim = { bob: 0.6 };
  return group;
}

// 18 CENTAUR - horse body, humanoid torso
function centaur() {
  const { group } = quadruped({
    bodyColor: 0x9a6a3a,
    bodyLen: 0.5, bodyR: 0.13, legH: 0.28, headR: 0.001, neckLen: 0, tailLen: 0.24,
  });
  // remove the quadruped head (headR tiny), add humanoid upper body
  const skinM = mat(0xd9b48f);
  const torso = cyl(0.08, 0.11, 0.26, 6, skinM, 0.22, 0.55, 0);
  torso.name = "torso";
  const head = ball(0.075, skinM, 0.22, 0.76, 0);
  head.name = "head";
  const armGeo = new THREE.CylinderGeometry(0.025, 0.02, 0.2, 5);
  const armL = mesh(armGeo, skinM, 0.22, 0.55, 0.12);
  const armR = mesh(armGeo, skinM, 0.22, 0.55, -0.12);
  armL.rotation.x = 0.4;
  armR.rotation.x = -0.4;
  const spear = cyl(0.012, 0.012, 0.5, 4, mat(0x8a6a3f), 0.28, 0.62, -0.16);
  spear.rotation.x = 0.3;
  group.add(torso, head, armL, armR, spear);
  group.userData.anim = { bob: 0.6 };
  return group;
}

export const BEAST_BUILDERS = {
  2: cobra,
  3: direWolf,
  4: goblin,
  5: crocodile,
  6: faun,
  7: lion,
  8: elf,
  9: orc,
  10: bear,
  11: gorilla,
  12: ogre,
  13: hydra,
  14: giantRat,
  15: giant,
  16: horse,
  17: unicorn,
  18: centaur,
};
