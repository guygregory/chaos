// Chaos 2026 - shared low-poly modelling helpers and the player palette.
import * as THREE from "three";

// 8 player colours (index = Player.color 0-7).
export const PLAYER_COLORS = [
  0xff4d4d, // red
  0x4d8aff, // blue
  0x53d769, // green
  0xffd24a, // yellow
  0xd96bff, // magenta
  0x4adcd2, // cyan
  0xff9040, // orange
  0xf0ead8, // white
];

export function mat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color, roughness: 0.8, flatShading: true, ...opts,
  });
}

export function mesh(geo, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export const box = (w, h, d, material, x, y, z) =>
  mesh(new THREE.BoxGeometry(w, h, d), material, x, y, z);
export const cone = (r, h, seg, material, x, y, z) =>
  mesh(new THREE.ConeGeometry(r, h, seg), material, x, y, z);
export const cyl = (rt, rb, h, seg, material, x, y, z) =>
  mesh(new THREE.CylinderGeometry(rt, rb, h, seg), material, x, y, z);
export const ball = (r, material, x, y, z, detail = 0) =>
  mesh(new THREE.IcosahedronGeometry(r, detail), material, x, y, z);

// Simple quadruped body used by several beasts; returns {group, parts}.
export function quadruped({
  bodyColor, bellyColor, headColor,
  bodyLen = 0.55, bodyR = 0.17, legH = 0.22, legR = 0.045,
  headR = 0.13, neckLen = 0.12, tailLen = 0.3, scale = 1,
}) {
  const g = new THREE.Group();
  const bMat = mat(bodyColor);
  const hMat = mat(headColor ?? bodyColor);

  const body = mesh(new THREE.CapsuleGeometry(bodyR, bodyLen - bodyR * 2, 3, 7), bMat);
  body.rotation.z = Math.PI / 2;
  body.position.y = legH + bodyR;
  body.name = "body";
  g.add(body);

  if (bellyColor) {
    const belly = ball(bodyR * 0.82, mat(bellyColor), 0, legH + bodyR * 0.7, 0);
    belly.scale.set(bodyLen / (bodyR * 1.6), 0.8, 1);
    g.add(belly);
  }

  const legGeo = new THREE.CylinderGeometry(legR, legR * 0.8, legH, 5);
  const lx = bodyLen / 2 - legR * 2, lz = bodyR * 0.6;
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    g.add(mesh(legGeo, bMat, sx * lx, legH / 2, sz * lz));
  }

  const head = ball(headR, hMat, bodyLen / 2 + neckLen, legH + bodyR + headR * 0.7, 0);
  head.name = "head";
  g.add(head);

  if (tailLen > 0) {
    const tail = cone(0.04, tailLen, 5, bMat, -(bodyLen / 2 + tailLen / 3), legH + bodyR + 0.03, 0);
    tail.rotation.z = Math.PI / 2 - 0.5;
    tail.name = "tail";
    g.add(tail);
  }

  g.scale.setScalar(scale);
  return { group: g, head, body };
}

// Simple biped (humanoid) body; returns {group, parts}.
export function biped({
  skinColor, torsoColor, legColor,
  height = 0.5, bulk = 0.14, headR = 0.10, armDrop = 0.02, scale = 1,
}) {
  const g = new THREE.Group();
  const skin = mat(skinColor);
  const torsoM = mat(torsoColor ?? skinColor);
  const legM = mat(legColor ?? torsoColor ?? skinColor);

  const legH = height * 0.42;
  const torsoH = height * 0.44;

  const legGeo = new THREE.CylinderGeometry(bulk * 0.3, bulk * 0.24, legH, 5);
  g.add(mesh(legGeo, legM, bulk * 0.45, legH / 2, 0));
  g.add(mesh(legGeo, legM, -bulk * 0.45, legH / 2, 0));

  const torso = mesh(
    new THREE.CylinderGeometry(bulk * 0.72, bulk, torsoH, 6), torsoM,
    0, legH + torsoH / 2, 0
  );
  torso.name = "torso";
  g.add(torso);

  const armGeo = new THREE.CylinderGeometry(bulk * 0.22, bulk * 0.18, torsoH * 0.9, 5);
  const armL = mesh(armGeo, skin, bulk * 1.05, legH + torsoH * 0.5 - armDrop, 0);
  const armR = mesh(armGeo, skin, -bulk * 1.05, legH + torsoH * 0.5 - armDrop, 0);
  armL.name = "armL";
  armR.name = "armR";
  g.add(armL, armR);

  const head = ball(headR, skin, 0, legH + torsoH + headR * 0.85, 0);
  head.name = "head";
  g.add(head);

  g.scale.setScalar(scale);
  return { group: g, head, torso, armL, armR };
}

// A pair of horizontal low-poly wings on shoulder pivots. The pivots are
// named wingL/wingR and carry userData.flapSign so the animator can flap
// them symmetrically via pivot.rotation.x = angle * flapSign.
export function wings(color, {
  span = 0.5, chord = 0.3, y = 0.42, x = 0, membrane = false,
} = {}) {
  const shape = new THREE.Shape();
  shape.moveTo(0, chord * 0.1);
  shape.lineTo(span * 0.45, chord * 0.5);
  shape.lineTo(span, chord * 0.15);
  shape.lineTo(span * 0.8, -chord * 0.35);
  shape.lineTo(span * 0.3, -chord * 0.25);
  shape.closePath();
  const geo = new THREE.ShapeGeometry(shape);
  geo.rotateX(-Math.PI / 2); // lie flat, extending +X

  const material = mat(color, {
    side: THREE.DoubleSide,
    transparent: membrane, opacity: membrane ? 0.85 : 1,
  });

  const mk = (side) => {
    const wing = new THREE.Mesh(geo, material.clone());
    wing.castShadow = true;
    const pivot = new THREE.Group();
    pivot.add(wing);
    pivot.position.set(x, y, 0);
    pivot.rotation.y = side * -Math.PI / 2; // extend sideways (+Z / -Z)
    pivot.name = side > 0 ? "wingL" : "wingR";
    pivot.userData.flapSign = side;
    return pivot;
  };
  return [mk(1), mk(-1)];
}
