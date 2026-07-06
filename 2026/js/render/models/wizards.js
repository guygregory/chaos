// Chaos 2026 - procedural wizard models: a shared robed rig with 8 variant
// silhouettes (hat/beard/staff), tinted per player colour, plus visible
// buff equipment driven by player flags (sword/knife/shield/armour/bow/
// wings/shadow form).
import * as THREE from "three";
import { PLAYER_COLORS, mat, mesh, box, cone, cyl, ball, wings } from "./common.js";

const SKIN = 0xd9b48f;
const SKIN_ALT = 0xc79b6e;

// Per-character flavour: hat style, beard, staff topper.
const VARIANTS = [
  { hat: "point",  beard: true,  topper: "orb" },    // JULIANLL
  { hat: "wide",   beard: true,  topper: "crescent" },// GANDALFRT
  { hat: "point",  beard: true,  topper: "none" },   // GREATFOGEY
  { hat: "hood",   beard: false, topper: "orb" },    // DYERARTI
  { hat: "wide",   beard: false, topper: "fork" },   // GOWIN
  { hat: "point",  beard: true,  topper: "crescent" },// MERLIN
  { hat: "hood",   beard: false, topper: "fork" },   // ILIAN RANE
  { hat: "crown",  beard: false, topper: "orb" },    // SIMONO ZARK
];

export function buildWizard(player) {
  const g = new THREE.Group();
  const colour = PLAYER_COLORS[player.color ?? player.index ?? 7];
  const v = VARIANTS[player.charIndex % 8];
  const robeM = mat(colour, { roughness: 0.75 });
  const robeDark = mat(new THREE.Color(colour).multiplyScalar(0.55).getHex());
  const skinM = mat(player.charIndex % 2 ? SKIN_ALT : SKIN);

  // robe (lathe-ish stacked cones)
  const robe = mesh(new THREE.CylinderGeometry(0.10, 0.24, 0.5, 7), robeM, 0, 0.25, 0);
  robe.name = "torso";
  const skirt = mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.1, 7), robeDark, 0, 0.05, 0);
  g.add(robe, skirt);

  // shoulders + head
  const shoulders = ball(0.115, robeM, 0, 0.52, 0);
  const head = ball(0.095, skinM, 0, 0.63, 0);
  head.name = "head";
  g.add(shoulders, head);

  // beard
  if (v.beard) {
    const beard = cone(0.07, 0.16, 6, mat(0xe8e4da), 0.055, 0.565, 0);
    beard.rotation.z = -0.5;
    g.add(beard);
  }

  // hat
  const hatM = mat(new THREE.Color(colour).multiplyScalar(0.7).getHex());
  if (v.hat === "point") {
    const brim = cyl(0.13, 0.15, 0.02, 8, hatM, 0, 0.695, 0);
    const capH = cone(0.09, 0.24, 7, hatM, 0.01, 0.82, 0);
    capH.rotation.z = -0.12;
    g.add(brim, capH);
  } else if (v.hat === "wide") {
    const brim = cyl(0.19, 0.21, 0.02, 8, hatM, 0, 0.695, 0);
    const capH = cone(0.08, 0.17, 7, hatM, 0, 0.79, 0);
    g.add(brim, capH);
  } else if (v.hat === "hood") {
    const hood = ball(0.115, hatM, 0, 0.66, 0);
    hood.scale.set(1, 1.15, 1);
    g.add(hood);
  } else { // crown
    const band = cyl(0.10, 0.10, 0.05, 6, mat(0xd8b45a, { metalness: 0.7, roughness: 0.35 }), 0, 0.71, 0);
    for (let i = 0; i < 4; i++) {
      const spike = cone(0.018, 0.06, 4,
        mat(0xd8b45a, { metalness: 0.7, roughness: 0.35 }),
        Math.cos(i * Math.PI / 2) * 0.09, 0.765, Math.sin(i * Math.PI / 2) * 0.09);
      g.add(spike);
    }
    g.add(band);
  }

  // staff arm (right side) + staff
  const staff = new THREE.Group();
  staff.name = "staff";
  const shaft = cyl(0.016, 0.02, 0.62, 5, mat(0x6b4a2f), 0, 0.31, 0);
  staff.add(shaft);
  if (v.topper === "orb") {
    staff.add(ball(0.045, mat(0x9fd8ff, {
      emissive: 0x66aaff, emissiveIntensity: 0.9, roughness: 0.3,
    }), 0, 0.66, 0));
  } else if (v.topper === "crescent") {
    const c = mesh(new THREE.TorusGeometry(0.05, 0.014, 5, 10, Math.PI * 1.3),
      mat(0xd8b45a, { metalness: 0.6, roughness: 0.4 }), 0, 0.66, 0);
    c.rotation.z = Math.PI * 0.85;
    staff.add(c);
  } else if (v.topper === "fork") {
    for (const a of [-0.35, 0, 0.35]) {
      const prong = cone(0.012, 0.09, 4, mat(0xb8b4c8, { metalness: 0.5 }),
        Math.sin(a) * 0.045, 0.68, 0);
      prong.rotation.z = -a;
      staff.add(prong);
    }
  }
  staff.position.set(0.16, 0, 0.10);
  staff.rotation.x = 0.08;
  g.add(staff);

  // ----------------------------------------------------- buff equipment
  const metal = mat(0xc8ccd8, { metalness: 0.75, roughness: 0.3 });
  const gold = mat(0xd8b45a, { metalness: 0.7, roughness: 0.35 });

  if (player.sword) {
    const swd = new THREE.Group();
    swd.add(box(0.03, 0.34, 0.012, metal, 0, 0.20, 0));
    swd.add(box(0.09, 0.02, 0.02, gold, 0, 0.02, 0));
    swd.position.set(-0.18, 0.34, 0.10);
    swd.rotation.z = 0.5;
    swd.name = "sword";
    g.add(swd);
  } else if (player.knife) {
    const kn = new THREE.Group();
    kn.add(box(0.024, 0.16, 0.01, metal, 0, 0.09, 0));
    kn.add(box(0.06, 0.016, 0.016, gold, 0, 0, 0));
    kn.position.set(-0.17, 0.36, 0.08);
    kn.rotation.z = 0.4;
    kn.name = "knife";
    g.add(kn);
  }

  if (player.armour) {
    const plate = mesh(new THREE.CylinderGeometry(0.115, 0.20, 0.30, 7), metal, 0, 0.38, 0);
    plate.name = "armour";
    g.add(plate);
  } else if (player.shield) {
    const sh = mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.02, 8), metal, -0.18, 0.36, -0.06);
    sh.rotation.z = Math.PI / 2;
    sh.name = "shield";
    g.add(sh);
  }

  if (player.bow) {
    const bw = new THREE.Group();
    const arc = mesh(new THREE.TorusGeometry(0.14, 0.012, 5, 10, Math.PI),
      mat(0x8a6a3f), 0, 0, 0);
    arc.rotation.z = Math.PI / 2;
    bw.add(arc);
    bw.position.set(0, 0.40, -0.14);
    bw.rotation.y = Math.PI / 2;
    bw.name = "bow";
    g.add(bw);
  }

  if (player.wings) {
    const [wl, wr] = wings(0xf0ead8, { span: 0.4, chord: 0.22, y: 0.48 });
    g.add(wl, wr);
    g.userData.anim = { ...g.userData.anim, flap: 1.6 };
  }

  if (player.shadow) {
    g.traverse((o) => {
      if (o.isMesh) {
        o.material = o.material.clone();
        o.material.transparent = true;
        o.material.opacity = 0.42;
      }
    });
  }

  return g;
}
