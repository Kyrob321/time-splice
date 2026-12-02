// Over-the-shoulder follow camera: auto-recenters behind movement, mouse/stick/drag can orbit any time.
import * as THREE from 'three';

export class FollowCam {
  constructor(cam) {
    this.cam = cam;
    this.yaw = 0; this.pitch = 0.22; this.dist = 4.2; this.distT = 4.2;
    this.idle = 99; // seconds since manual input
    this.pos = new THREE.Vector3(0, 3, -5); this.look = new THREE.Vector3();
    this.shake = 0; this.walls = [];
  }
  // hero: interpolated {x,y,z}, move: world move vector, crowd: enemies count behind
  update(dt, hero, input, move, crowdBehind) {
    if (input.dx || input.dy) {
      this.yaw -= input.dx; this.pitch = Math.max(-0.17, Math.min(0.62, this.pitch + input.dy)); this.idle = 0;
    } else this.idle += dt;
    const ml = Math.hypot(move.x, move.z);
    if (this.idle > 1.2 && ml > 0.2) {
      const heading = Math.atan2(move.x, move.z);
      let d = heading - this.yaw; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
      if (Math.abs(d) < 2.4) this.yaw += Math.sign(d) * Math.min(Math.abs(d), (Math.PI / 2) * dt * ml);
    }
    this.distT = crowdBehind > 2 ? 5.6 : 4.2;
    this.dist += (this.distT - this.dist) * Math.min(1, dt * 3);
    const pitch = this.pitch + (crowdBehind > 2 ? 0.14 : 0);
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), rx = -fz, rz = fx;
    const target = new THREE.Vector3(hero.x + rx * 0.55, hero.y + 1.55, hero.z + rz * 0.55);
    let dist = this.dist;
    const want = new THREE.Vector3(target.x - fx * Math.cos(pitch) * dist, target.y + Math.sin(pitch) * dist, target.z - fz * Math.cos(pitch) * dist);
    // keep camera inside arena bounds
    if (this.half) { want.x = Math.max(-this.half + 0.4, Math.min(this.half - 0.4, want.x)); want.z = Math.max(-this.half + 0.4, Math.min(this.half - 0.4, want.z)); }
    want.y = Math.max(0.5, want.y);
    const k = 1 - Math.exp(-dt / 0.08);
    this.pos.lerp(want, k);
    this.look.lerp(new THREE.Vector3(target.x + fx * 2, target.y - 0.25, target.z + fz * 2), Math.min(1, k * 1.4));
    this.cam.position.copy(this.pos);
    if (this.shake > 0) { const s = this.shake * 0.12; this.cam.position.x += (Math.random() - 0.5) * s; this.cam.position.y += (Math.random() - 0.5) * s; this.shake = Math.max(0, this.shake - dt * 5); }
    this.cam.lookAt(this.look);
  }
  snapBehind(hero, facing) { this.yaw = facing; this.pos.set(hero.x - Math.sin(facing) * 4.2, hero.y + 2.6, hero.z - Math.cos(facing) * 4.2); this.look.set(hero.x, hero.y + 1.3, hero.z); }
}
