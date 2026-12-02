// Hit sparks and paper scraps from one pooled Points buffer.
import * as THREE from 'three';
import { settings } from '../save.js';

export class FX {
  constructor(scene, max = 256) {
    this.max = max;
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3); this.life = new Float32Array(max);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    this.points = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.13, vertexColors: true, transparent: true, depthWrite: false }));
    this.points.frustumCulled = false;
    scene.add(this.points); this.i = 0;
    for (let i = 0; i < max; i++) this.pos[i * 3 + 1] = -99;
  }
  burst(x, y, z, n, color, speed = 5) {
    if (settings().calm) n = Math.ceil(n / 2);
    const c = new THREE.Color(color);
    for (let k = 0; k < n; k++) {
      const i = this.i = (this.i + 1) % this.max;
      this.pos.set([x, y, z], i * 3);
      const a = Math.random() * Math.PI * 2, u = Math.random() * 2 - 1, s = speed * (0.4 + Math.random() * 0.8), r = Math.sqrt(1 - u * u);
      this.vel.set([Math.cos(a) * r * s, Math.abs(u) * s + 1.5, Math.sin(a) * r * s], i * 3);
      this.col.set([c.r, c.g, c.b], i * 3);
      this.life[i] = 0.35 + Math.random() * 0.35;
    }
  }
  update(dt) {
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      const j = i * 3;
      this.vel[j + 1] -= 14 * dt;
      this.pos[j] += this.vel[j] * dt; this.pos[j + 1] += this.vel[j + 1] * dt; this.pos[j + 2] += this.vel[j + 2] * dt;
      if (this.life[i] <= 0) this.pos[j + 1] = -99;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.color.needsUpdate = true;
  }
}
