// Chaos 2026 - tile highlighting: valid targets, hover cursor, selections.
import * as THREE from "three";
import { COLS, ROWS } from "../core/state.js";
import { tileToWorld } from "./scene.js";

const COLORS = {
  valid: 0x46d67a,     // selectable target tiles
  hover: 0xffffff,     // tile under the pointer
  select: 0xd8b45a,    // currently selected piece
  danger: 0xff5a5a,    // attack targets
};

export function createHighlights(scene) {
  const group = new THREE.Group();
  group.name = "highlights";
  scene.add(group);

  const geo = new THREE.PlaneGeometry(0.92, 0.92);
  const pool = new Map(); // "x,y,kind" -> mesh

  function makeMesh(kind) {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
      color: COLORS[kind] ?? COLORS.valid,
      transparent: true,
      opacity: kind === "hover" ? 0.35 : 0.28,
      side: THREE.DoubleSide,
      depthWrite: false,
    }));
    m.rotation.x = -Math.PI / 2;
    return m;
  }

  let hoverMesh = null;
  let selectMesh = null;

  return {
    // Show highlight overlays for every tile where valid(x,y) is true.
    showValid(valid, kind = "valid") {
      this.clearValid();
      for (let y = 0; y < ROWS; y++)
        for (let x = 0; x < COLS; x++) {
          if (!valid(x, y)) continue;
          const mesh = makeMesh(kind);
          mesh.position.copy(tileToWorld(x, y, 0.02));
          group.add(mesh);
          pool.set(`${x},${y}`, mesh);
        }
    },

    clearValid() {
      for (const mesh of pool.values()) {
        group.remove(mesh);
        mesh.material.dispose();
      }
      pool.clear();
    },

    hover(tile) {
      if (!hoverMesh) {
        hoverMesh = makeMesh("hover");
        group.add(hoverMesh);
      }
      if (tile) {
        hoverMesh.visible = true;
        hoverMesh.position.copy(tileToWorld(tile.x, tile.y, 0.03));
      } else {
        hoverMesh.visible = false;
      }
    },

    select(tile) {
      if (!selectMesh) {
        selectMesh = makeMesh("select");
        selectMesh.material.opacity = 0.45;
        group.add(selectMesh);
      }
      if (tile) {
        selectMesh.visible = true;
        selectMesh.position.copy(tileToWorld(tile.x, tile.y, 0.025));
      } else {
        selectMesh.visible = false;
      }
    },

    pulse(t) {
      // gentle opacity pulse for valid-target overlays
      const o = 0.22 + 0.10 * Math.sin(t * 4);
      for (const mesh of pool.values()) mesh.material.opacity = o;
    },

    clearAll() {
      this.clearValid();
      this.hover(null);
      this.select(null);
    },
  };
}
