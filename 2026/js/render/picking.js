// Chaos 2026 - pointer raycasting: pointer position -> board tile.
import * as THREE from "three";

export function createPicker(canvas, camera, tiles) {
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const flat = tiles.flat();

  function tileAt(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(flat, false);
    return hits.length ? hits[0].object.userData.tile : null;
  }

  return { tileAt };
}
