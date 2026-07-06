// Chaos 2026 - procedural undead creatures (ids 28-33).
import * as THREE from "three";
import { mat, mesh, box, cone, cyl, ball, wings } from "./common.js";

const BONE = 0xd8d4c8;
const SHROUD = 0x8a92a8;

// 28 VAMPIRE - caped count with bat wings
function vampire() {
  const g = new THREE.Group();
  const cape = cone(0.19, 0.5, 7, mat(0x2a1a2e), 0, 0.27, 0);
  const torso = cyl(0.08, 0.12, 0.3, 6, mat(0x1a1420), 0, 0.32, 0);
  torso.name = "torso";
  const head = ball(0.085, mat(0xd8d0e0), 0, 0.60, 0);
  head.name = "head";
  const collar = cyl(0.11, 0.08, 0.08, 6, mat(0x6a1a2e), 0, 0.51, 0);
  const eyeM = mat(0xff2222, { emissive: 0xcc0000, emissiveIntensity: 1.2 });
  head.add(ball(0.016, eyeM, 0.06, 0.02, 0.032), ball(0.016, eyeM, 0.06, 0.02, -0.032));
  const hair = mesh(new THREE.ConeGeometry(0.09, 0.07, 6), mat(0x0c0a12), 0, 0.075, 0);
  head.add(hair);
  const [wl, wr] = wings(0x3a2438, { span: 0.45, chord: 0.26, y: 0.46, membrane: true });
  g.add(cape, torso, collar, head, wl, wr);
  g.userData.anim = { flap: 1.4, hover: 0.24 };
  return g;
}

// 29 GHOST - translucent floating sheet (transparent to LoS in the rules)
function ghost() {
  const g = new THREE.Group();
  const sheetM = mat(0xc8d8e8, { transparent: true, opacity: 0.45, emissive: 0x4a6a8a, emissiveIntensity: 0.4 });
  const body = mesh(new THREE.ConeGeometry(0.18, 0.5, 7), sheetM, 0, 0.35, 0);
  body.name = "torso";
  const head = ball(0.11, sheetM.clone(), 0, 0.60, 0);
  const eyeM = mat(0x0c0a12);
  g.add(body, head,
    ball(0.02, eyeM, 0.07, 0.62, 0.04), ball(0.02, eyeM, 0.07, 0.62, -0.04));
  g.userData.anim = { hover: 0.26, sway: 0.8 };
  return g;
}

// 30 SPECTRE - hooded shade with reaching arms
function spectre() {
  const g = new THREE.Group();
  const robeM = mat(0x3a4252, { transparent: true, opacity: 0.8 });
  const robe = cone(0.17, 0.55, 7, robeM, 0, 0.30, 0);
  const hood = ball(0.09, mat(0x2a3242, { transparent: true, opacity: 0.9 }), 0, 0.58, 0);
  hood.name = "head";
  const eyeM = mat(0x88ffcc, { emissive: 0x44cc88, emissiveIntensity: 1.4 });
  hood.add(ball(0.015, eyeM, 0.06, 0, 0.03), ball(0.015, eyeM, 0.06, 0, -0.03));
  const armGeo = new THREE.CylinderGeometry(0.02, 0.03, 0.22, 5);
  const armL = mesh(armGeo, robeM, 0.12, 0.42, 0.08);
  const armR = mesh(armGeo, robeM, 0.12, 0.42, -0.08);
  armL.rotation.z = 1.2;
  armR.rotation.z = 1.2;
  armL.name = "armL";
  armR.name = "armR";
  g.add(robe, hood, armL, armR);
  g.userData.anim = { hover: 0.18, sway: 0.7 };
  return g;
}

// 31 WRAITH - crowned shadow with a scythe
function wraith() {
  const g = new THREE.Group();
  const robeM = mat(0x2c2438, { transparent: true, opacity: 0.85 });
  const robe = cone(0.18, 0.6, 7, robeM, 0, 0.32, 0);
  const head = ball(0.08, mat(0x1a1420), 0, 0.62, 0);
  head.name = "head";
  const crown = cyl(0.07, 0.07, 0.04, 6, mat(0x8a7a3a, { metalness: 0.6, roughness: 0.4 }), 0, 0.07, 0);
  head.add(crown);
  const eyeM = mat(0xff8822, { emissive: 0xcc5500, emissiveIntensity: 1.4 });
  head.add(ball(0.015, eyeM, 0.055, 0.01, 0.03), ball(0.015, eyeM, 0.055, 0.01, -0.03));
  // scythe
  const pole = cyl(0.014, 0.014, 0.6, 4, mat(0x4a4038), 0.16, 0.35, 0);
  pole.rotation.z = 0.15;
  const blade = mesh(new THREE.TorusGeometry(0.09, 0.014, 4, 8, Math.PI * 0.8),
    mat(0xb8bcc8, { metalness: 0.7, roughness: 0.3 }), 0.20, 0.66, 0);
  blade.rotation.z = -0.6;
  g.add(robe, head, pole, blade);
  g.userData.anim = { hover: 0.16, sway: 0.5 };
  return g;
}

// 32 SKELETON - bone warrior
function skeleton() {
  const g = new THREE.Group();
  const boneM = mat(BONE);
  // legs
  const legGeo = new THREE.CylinderGeometry(0.018, 0.015, 0.2, 4);
  g.add(mesh(legGeo, boneM, 0.045, 0.10, 0), mesh(legGeo, boneM, -0.045, 0.10, 0));
  // ribcage
  const spine = cyl(0.015, 0.015, 0.24, 4, boneM, 0, 0.32, 0);
  for (let i = 0; i < 3; i++) {
    const rib = mesh(new THREE.TorusGeometry(0.07 - i * 0.012, 0.011, 4, 8),
      boneM, 0, 0.28 + i * 0.06, 0);
    rib.rotation.x = Math.PI / 2;
    g.add(rib);
  }
  // skull
  const skull = ball(0.075, boneM, 0, 0.52, 0);
  skull.name = "head";
  const eyeM = mat(0x0c0a12);
  skull.add(ball(0.018, eyeM, 0.055, 0.01, 0.03), ball(0.018, eyeM, 0.055, 0.01, -0.03));
  // arms + rusty sword
  const armGeo = new THREE.CylinderGeometry(0.013, 0.011, 0.2, 4);
  const armL = mesh(armGeo, boneM, 0.08, 0.36, 0.02);
  armL.rotation.z = -0.5;
  armL.name = "armL";
  const armR = mesh(armGeo, boneM, -0.08, 0.36, 0);
  armR.rotation.z = 0.5;
  armR.name = "armR";
  const sword = box(0.02, 0.22, 0.008, mat(0x8a8578, { metalness: 0.5, roughness: 0.6 }), 0.13, 0.30, 0.04);
  sword.rotation.z = 0.3;
  g.add(spine, skull, armL, armR, sword);
  g.userData.anim = { bob: 0.9 };
  return g;
}

// 33 ZOMBIE - shambling corpse
function zombie() {
  const g = new THREE.Group();
  const fleshM = mat(0x7a9a6a);
  const ragsM = mat(0x4a4a3a);
  const legGeo = new THREE.CylinderGeometry(0.035, 0.03, 0.18, 5);
  g.add(mesh(legGeo, ragsM, 0.05, 0.09, 0), mesh(legGeo, ragsM, -0.05, 0.09, 0));
  const torso = cyl(0.09, 0.11, 0.26, 6, ragsM, 0, 0.31, 0);
  torso.rotation.x = 0.15;
  torso.name = "torso";
  const head = ball(0.08, fleshM, 0.05, 0.51, 0.02);
  head.rotation.z = -0.3;
  head.name = "head";
  const eyeM = mat(0xffffcc, { emissive: 0x888844, emissiveIntensity: 0.5 });
  head.add(ball(0.016, eyeM, 0.06, 0.01, 0.03));
  // both arms reaching forward
  const armGeo = new THREE.CylinderGeometry(0.025, 0.02, 0.22, 5);
  const armL = mesh(armGeo, fleshM, 0.14, 0.40, 0.06);
  const armR = mesh(armGeo, fleshM, 0.14, 0.38, -0.06);
  armL.rotation.z = Math.PI / 2 - 0.2;
  armR.rotation.z = Math.PI / 2 - 0.35;
  armL.name = "armL";
  armR.name = "armR";
  g.add(torso, head, armL, armR);
  g.userData.anim = { bob: 0.5, sway: 0.4 };
  return g;
}

export const UNDEAD_BUILDERS = {
  28: vampire,
  29: ghost,
  30: spectre,
  31: wraith,
  32: skeleton,
  33: zombie,
};
