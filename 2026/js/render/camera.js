// Chaos 2026 - orbit camera rig: drag-rotate, wheel-zoom, smooth follow,
// with a focus API used to frame the action during casts and combat.
import * as THREE from "three";
import { tileToWorld } from "./scene.js";

export function createCameraRig(canvas) {
  const camera = new THREE.PerspectiveCamera(
    46, window.innerWidth / window.innerHeight, 0.1, 200
  );

  // spherical state (targets are lerped each frame for smoothness)
  const state = {
    azimuth: Math.PI * 1.5,       // around Y
    polar: Math.PI * 0.32,        // from vertical (0 = top-down)
    dist: 14,
    target: new THREE.Vector3(0, 0, 0),
  };
  const goal = {
    azimuth: state.azimuth,
    polar: state.polar,
    dist: state.dist,
    target: state.target.clone(),
  };

  const LIMITS = {
    polarMin: Math.PI * 0.08,
    polarMax: Math.PI * 0.44,
    distMin: 4,
    distMax: 26,
    panRadius: 10,
  };

  let dragging = false;
  let panning = false;
  let lastX = 0, lastY = 0;

  canvas.addEventListener("pointerdown", (e) => {
    if (e.button === 2 || e.button === 1) {
      dragging = e.button === 2;
      panning = e.button === 1;
      lastX = e.clientX;
      lastY = e.clientY;
      canvas.setPointerCapture(e.pointerId);
    }
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!dragging && !panning) return;
    const dx = e.clientX - lastX, dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    if (dragging) {
      goal.azimuth -= dx * 0.006;
      goal.polar = THREE.MathUtils.clamp(
        goal.polar - dy * 0.004, LIMITS.polarMin, LIMITS.polarMax);
    } else {
      // pan across the ground plane
      const right = new THREE.Vector3().setFromSphericalCoords(1, Math.PI / 2, state.azimuth + Math.PI / 2);
      const fwd = new THREE.Vector3().setFromSphericalCoords(1, Math.PI / 2, state.azimuth);
      goal.target.addScaledVector(right, -dx * 0.012 * (state.dist / 14));
      goal.target.addScaledVector(fwd, -dy * 0.012 * (state.dist / 14));
      goal.target.x = THREE.MathUtils.clamp(goal.target.x, -LIMITS.panRadius, LIMITS.panRadius);
      goal.target.z = THREE.MathUtils.clamp(goal.target.z, -LIMITS.panRadius, LIMITS.panRadius);
    }
  });
  const endDrag = () => { dragging = panning = false; };
  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    goal.dist = THREE.MathUtils.clamp(
      goal.dist * (e.deltaY > 0 ? 1.1 : 0.9), LIMITS.distMin, LIMITS.distMax);
  }, { passive: false });

  window.addEventListener("resize", () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  });

  function apply() {
    const s = 1 - Math.pow(0.0015, 1 / 60); // smooth exponential lerp factor
    state.azimuth += (goal.azimuth - state.azimuth) * s;
    state.polar += (goal.polar - state.polar) * s;
    state.dist += (goal.dist - state.dist) * s;
    state.target.lerp(goal.target, s);

    const sinP = Math.sin(state.polar);
    camera.position.set(
      state.target.x + state.dist * sinP * Math.cos(state.azimuth),
      state.target.y + state.dist * Math.cos(state.polar),
      state.target.z + state.dist * sinP * Math.sin(state.azimuth)
    );
    camera.lookAt(state.target);
  }
  apply();

  return {
    camera,

    update() {
      apply();
    },

    // Smoothly frame a board tile (used during AI action and spell effects).
    focusTile(x, y, { dist } = {}) {
      goal.target.copy(tileToWorld(x, y, 0));
      if (dist) goal.dist = THREE.MathUtils.clamp(dist, LIMITS.distMin, LIMITS.distMax);
    },

    // Frame the whole board.
    focusBoard() {
      goal.target.set(0, 0, 0);
      goal.dist = 14;
    },

    // Slow idle spin for the title screen backdrop.
    orbitIdle(dt) {
      goal.azimuth += dt * 0.06;
    },
  };
}
