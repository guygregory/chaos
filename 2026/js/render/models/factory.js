// Chaos 2026 - model factory: piece-type -> model builder registry.
import * as THREE from "three";
import { PLAYER_COLORS, mat, mesh, ball } from "./common.js";
import { buildWizard } from "./wizards.js";
import { BEAST_BUILDERS } from "./beasts.js";
import { FLYER_BUILDERS } from "./flyers.js";
import { UNDEAD_BUILDERS } from "./undead.js";
import { STRUCTURE_BUILDERS } from "./structures.js";

export { PLAYER_COLORS } from "./common.js";

// Owner ring: glowing disc under a piece showing which wizard owns it.
export function ownerRing(colorIndex) {
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.30, 0.40, 24),
    new THREE.MeshBasicMaterial({
      color: PLAYER_COLORS[colorIndex ?? 7],
      transparent: true, opacity: 0.75, side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.015;
  ring.name = "ownerRing";
  return ring;
}

const BUILDERS = {
  ...BEAST_BUILDERS,
  ...FLYER_BUILDERS,
  ...UNDEAD_BUILDERS,
  ...STRUCTURE_BUILDERS,
};

// Build a THREE.Group for a piece. Wizards use the Player (model variant,
// colour, buff flags); creatures use the type id. The owning player's
// colour index tints the owner ring.
export function buildPiece(piece, playerColorIndex) {
  let group;
  if (piece.isWizard) {
    group = buildWizard(piece.player);
    group.userData.anim = { ...group.userData.anim, bob: 0.35 };
  } else {
    const builder = BUILDERS[piece.type];
    group = builder ? builder() : fallbackModel();
    if (!group.userData.anim) group.userData.anim = {};
  }

  // ownership indicator (not on walls/fire/blob which are terrain-like)
  const noRing = !piece.isWizard && [34, 35, 40].includes(piece.type);
  if (!noRing) group.add(ownerRing(playerColorIndex));

  // NOTE: illusion pieces get NO special look (they must stay secret).
  if (piece.undead) applyUndeadLook(group);

  group.userData.pieceType = piece.isWizard ? 0 : piece.type;
  return group;
}

// Ghostly translucency for raised-dead pieces.
export function applyUndeadLook(group) {
  group.traverse((o) => {
    if (o.isMesh && o.name !== "ownerRing") {
      o.material = o.material.clone();
      o.material.transparent = true;
      o.material.opacity = Math.min(o.material.opacity ?? 1, 0.72);
      if (o.material.color) o.material.color.lerp(new THREE.Color(0x88ffcc), 0.28);
    }
  });
}

// Corpse marker: a small grave slab with a skull.
export function buildCorpse() {
  const g = new THREE.Group();
  const slab = mesh(
    new THREE.CylinderGeometry(0.26, 0.32, 0.07, 7),
    mat(0x4a4454, { roughness: 1 })
  );
  slab.position.y = 0.035;
  const skull = ball(0.09, mat(0x9a94a4, { roughness: 0.9 }), 0.08, 0.12, 0.02);
  g.add(slab, skull);
  return g;
}

function fallbackModel() {
  const g = new THREE.Group();
  g.add(ball(0.3, mat(0xff00ff), 0, 0.3, 0));
  return g;
}
