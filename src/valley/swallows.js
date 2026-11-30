import * as THREE from 'three';
import { fromValley } from './world.js';

// Forked tails and swept wings read at a distance. One vertex buffer carries the flock.
export function createSwallows(heightAt) {
  const count = 7;
  const geometry = new THREE.BufferGeometry();
  const positions = new THREE.Float32BufferAttribute(new Float32Array(count * 9 * 3), 3);
  geometry.setAttribute('position', positions);
  const indices = [];
  for (let i = 0; i < count; i++) {
    for (const k of [0, 1, 2, 0, 2, 3, 0, 4, 5, 0, 5, 3, 0, 3, 6, 0, 7, 3, 0, 8, 3]) indices.push(i * 9 + k);
  }
  geometry.setIndex(indices);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({color: 0x354256, side: THREE.DoubleSide}));
  mesh.frustumCulled = false;
  function update(t) {
    for (let i = 0; i < count; i++) {
      const phase = t * 0.125 + i * 0.115;
      const u = 87 + 33 * Math.sin(phase) + i % 3 * 2.3;
      const v = 19 + 56 * Math.cos(phase) + Math.sin(i * 4) * 3;
      const [x, z] = fromValley(u, v);
      const [dx, dz] = fromValley(33 * Math.cos(phase), -56 * Math.sin(phase));
      const yaw = Math.atan2(dx, dz), co = Math.cos(yaw), si = Math.sin(yaw);
      const y = heightAt(x, z) + 7 + 1.4 * Math.cos(phase * 2.1 + i * 0.82);
      const flap = 0.40 * Math.sin(t * 18 + i * 3) * Math.max(0, Math.sin(t * 1.7 + i)) + 0.13;
      const points = [[0,0,0.33],[-0.48,flap,0.06],[-0.83,flap*1.5,-0.24],[0,-0.06,-0.16],
        [0.48,flap,0.06],[0.83,flap*1.5,-0.24],[-0.16,0.03,-0.48],[0.16,0.03,-0.48],[0.09,0.04,0.04]];
      for (let k = 0; k < points.length; k++) {
        const [a,b,c] = points[k];
        positions.setXYZ(i * 9 + k, x + co*a + si*c, y+b, z - si*a + co*c);
      }
    }
    positions.needsUpdate = true;
  }
  update(0);
  return {mesh, update};
}
