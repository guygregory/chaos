// Chaos 2026 - spell & combat VFX: particle bursts, beams, casting spirals.
// Every effect returns a promise that resolves when it finishes, so the
// game core (which awaits event handlers) is paced by the visuals.
import * as THREE from "three";
import { tileToWorld } from "./scene.js";

const BEAM_STYLE = {
  bolt:       { color: 0x66aaff, width: 0.06 },
  lightning:  { color: 0xffffff, width: 0.05, jagged: true },
  dragon:     { color: 0xff7722, width: 0.10 },
  arrow:      { color: 0xd8b45a, width: 0.03, projectile: true },
  disbelieve: { color: 0x88ffee, width: 0.05 },
  subversion: { color: 0xc060ff, width: 0.05 },
};

export function createVfx(scene, animator) {
  const root = new THREE.Group();
  root.name = "vfx";
  scene.add(root);

  function particleBurst({
    origin, count = 60, color = 0xffcc66, size = 0.06,
    speed = 2.2, up = 1.6, gravity = 3.4, duration = 0.7, spread = 1,
  }) {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    const vel = [];
    for (let i = 0; i < count; i++) {
      pos[i * 3] = origin.x;
      pos[i * 3 + 1] = origin.y;
      pos[i * 3 + 2] = origin.z;
      const a = Math.random() * Math.PI * 2;
      const r = (0.3 + Math.random() * 0.7) * speed * spread;
      vel.push(new THREE.Vector3(
        Math.cos(a) * r, Math.random() * up + 0.4, Math.sin(a) * r));
    }
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color, size, transparent: true, opacity: 1,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const points = new THREE.Points(geo, mat);
    root.add(points);

    return animator.tween({
      duration,
      update: (t) => {
        const dt = 1 / 60;
        const attr = geo.attributes.position;
        for (let i = 0; i < count; i++) {
          vel[i].y -= gravity * dt;
          attr.array[i * 3] += vel[i].x * dt;
          attr.array[i * 3 + 1] += vel[i].y * dt;
          attr.array[i * 3 + 2] += vel[i].z * dt;
        }
        attr.needsUpdate = true;
        mat.opacity = 1 - t * t;
      },
      complete: () => {
        root.remove(points);
        geo.dispose();
        mat.dispose();
      },
    });
  }

  return {
    // rising spiral of sparkles - summoning / placement
    async twirl(x, y, kind = "summon") {
      const origin = tileToWorld(x, y, 0);
      const color = kind === "raise-dead" ? 0x66ff99 : 0xd8b45a;
      const count = 80;
      const geo = new THREE.BufferGeometry();
      const pos = new Float32Array(count * 3);
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      const mat = new THREE.PointsMaterial({
        color, size: 0.055, transparent: true,
        blending: THREE.AdditiveBlending, depthWrite: false,
      });
      const points = new THREE.Points(geo, mat);
      root.add(points);
      await animator.tween({
        duration: 0.75,
        update: (t) => {
          for (let i = 0; i < count; i++) {
            const k = i / count;
            const a = k * Math.PI * 6 + t * 9;
            const r = 0.42 * (1 - k) * (1 - t * 0.4);
            pos[i * 3] = origin.x + Math.cos(a) * r;
            pos[i * 3 + 1] = origin.y + k * 1.1 * t + 0.05;
            pos[i * 3 + 2] = origin.z + Math.sin(a) * r;
          }
          geo.attributes.position.needsUpdate = true;
          mat.opacity = t < 0.75 ? 1 : (1 - t) * 4;
        },
        complete: () => {
          root.remove(points);
          geo.dispose();
          mat.dispose();
        },
      });
    },

    // beam between two tiles, styled per kind
    async beam(x0, y0, x1, y1, kind = "bolt") {
      const style = BEAM_STYLE[kind] ?? BEAM_STYLE.bolt;
      const from = tileToWorld(x0, y0, 0.55);
      const to = tileToWorld(x1, y1, 0.45);

      if (style.projectile) {
        // flying arrow: a small glowing dart
        const dart = new THREE.Mesh(
          new THREE.ConeGeometry(0.035, 0.22, 5),
          new THREE.MeshBasicMaterial({ color: style.color })
        );
        dart.quaternion.setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          to.clone().sub(from).normalize());
        root.add(dart);
        await animator.tween({
          duration: Math.min(0.5, from.distanceTo(to) * 0.05 + 0.15),
          update: (t) => {
            dart.position.lerpVectors(from, to, t);
            dart.position.y += Math.sin(t * Math.PI) * 0.4;
          },
          complete: () => root.remove(dart),
        });
        return;
      }

      // segmented energy beam
      const segs = style.jagged ? 9 : 2;
      const pts = [];
      for (let i = 0; i <= segs; i++) {
        const p = from.clone().lerp(to, i / segs);
        if (style.jagged && i > 0 && i < segs) {
          p.x += (Math.random() - 0.5) * 0.3;
          p.y += (Math.random() - 0.5) * 0.3;
          p.z += (Math.random() - 0.5) * 0.3;
        }
        pts.push(p);
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const geo = new THREE.TubeGeometry(curve, segs * 3, style.width, 5, false);
      const mat = new THREE.MeshBasicMaterial({
        color: style.color, transparent: true,
        blending: THREE.AdditiveBlending, depthWrite: false,
      });
      const tube = new THREE.Mesh(geo, mat);
      root.add(tube);
      const light = new THREE.PointLight(style.color, 2.2, 5);
      light.position.copy(to);
      root.add(light);
      await animator.tween({
        duration: 0.4,
        update: (t) => {
          mat.opacity = t < 0.3 ? t / 0.3 : 1 - (t - 0.3) / 0.7;
          light.intensity = 2.2 * (1 - t);
        },
        complete: () => {
          root.remove(tube, light);
          geo.dispose();
          mat.dispose();
        },
      });
    },

    async explosion(x, y, { color = 0xffaa44 } = {}) {
      const origin = tileToWorld(x, y, 0.3);
      const flash = new THREE.PointLight(color, 3, 5);
      flash.position.copy(origin).y += 0.4;
      root.add(flash);
      const p = particleBurst({ origin, color, count: 90, speed: 2.6, up: 2.2 });
      animator.tween({
        duration: 0.5,
        update: (t) => { flash.intensity = 3 * (1 - t); },
        complete: () => root.remove(flash),
      });
      await p;
    },

    // vertical column of light from the sky (justice / vengeance)
    async justiceStrike(x, y) {
      const base = tileToWorld(x, y, 0);
      const geo = new THREE.CylinderGeometry(0.3, 0.4, 9, 12, 1, true);
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffffff, transparent: true, opacity: 0,
        blending: THREE.AdditiveBlending, depthWrite: false,
        side: THREE.DoubleSide,
      });
      const column = new THREE.Mesh(geo, mat);
      column.position.set(base.x, 4.5, base.z);
      root.add(column);
      const light = new THREE.PointLight(0xaaccff, 0, 6);
      light.position.set(base.x, 1.5, base.z);
      root.add(light);
      await animator.tween({
        duration: 0.8,
        update: (t) => {
          mat.opacity = t < 0.25 ? t / 0.25 : 1 - (t - 0.25) / 0.75;
          light.intensity = 4 * (t < 0.25 ? t / 0.25 : 1 - (t - 0.25) / 0.75);
          column.scale.x = column.scale.z = 1 - t * 0.5;
        },
        complete: () => {
          root.remove(column, light);
          geo.dispose();
          mat.dispose();
        },
      });
      await particleBurst({
        origin: tileToWorld(x, y, 0.2), color: 0xaaccff,
        count: 70, speed: 2.0, up: 2.6,
      });
    },

    async dragonBreath(x, y) {
      await particleBurst({
        origin: tileToWorld(x, y, 0.3), color: 0xff6a22,
        count: 110, speed: 1.8, up: 1.8, duration: 0.8,
      });
    },

    async spreadPop(x, y, isFire) {
      await particleBurst({
        origin: tileToWorld(x, y, 0.15),
        color: isFire ? 0xff7722 : 0xa040d8,
        count: 40, speed: 1.4, up: 1.0, duration: 0.45,
      });
    },

    async expirePuff(x, y) {
      await particleBurst({
        origin: tileToWorld(x, y, 0.3), color: 0x9988cc,
        count: 55, speed: 1.2, up: 1.4, duration: 0.6,
      });
    },

    // ambient ring burst under a wizard when they die
    async wizardDeathBurst(x, y, colorHex) {
      const origin = tileToWorld(x, y, 0.1);
      await Promise.all([
        particleBurst({
          origin, color: colorHex, count: 140,
          speed: 3.0, up: 3.2, gravity: 2.4, duration: 1.2,
        }),
        particleBurst({
          origin, color: 0xffffff, count: 50,
          speed: 1.2, up: 2.0, duration: 0.9,
        }),
      ]);
    },
  };
}
