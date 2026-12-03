// Renderer, noir lighting, the post pass (grain + vignette + contrast), and view sync from the sim.
import * as THREE from 'three';
import { Puppet } from './puppet.js';
import { Mannequin } from './mannequin.js';
import { ARCH } from '../config.js';
import { settings } from '../save.js';

const isPhone = matchMedia('(pointer: coarse)').matches;

export class View {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !isPhone, powerPreference: 'high-performance' });
    this.pr = Math.min(devicePixelRatio, isPhone ? 1.5 : 2);
    this.renderer.setPixelRatio(this.pr);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    const q = settings().quality || 'auto';
    this.high = q === 'high' || (q === 'auto' && !isPhone);
    if (this.high) { this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap; }
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.1, 200);
    this.puppets = new Map();
    this.accent = 0xe23b2e;
    // post
    this.rt = new THREE.WebGLRenderTarget(4, 4, { samples: isPhone ? 0 : 4 });
    this.post = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: this.rt.texture }, time: { value: 0 }, grain: { value: 1 }, vig: { value: 1 }, flash: { value: 0 }, desat: { value: 0 }, scratch: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `uniform sampler2D tDiffuse; uniform float time, grain, vig, flash, desat, scratch; varying vec2 vUv;
        float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)) + time) * 43758.5453); }
        void main(){
          vec2 uv = vUv;
          uv.y += scratch * (h(vec2(floor(time * 3.), 1.)) - .5) * .02;          // gate weave on rewinds
          vec4 c = texture2D(tDiffuse, uv);
          float l = dot(c.rgb, vec3(.299,.587,.114));
          c.rgb = mix(c.rgb, vec3(l), desat);
          c.rgb = (c.rgb - .5) * 1.12 + .5;                 // contrast
          vec2 d = vUv - .5; c.rgb *= 1. - vig * dot(d, d) * 1.25; // vignette
          c.rgb += (h(vUv * 913.) - .5) * .09 * grain;       // film grain
          float sx = fract(vUv.x * 7. + floor(time * 9.) * .37);
          c.rgb += scratch * step(.996, h(vec2(floor(vUv.x * 260.), floor(time * 12.)))) * .55;   // vertical film scratches
          c.rgb -= scratch * .08 * step(.5, fract(vUv.y * 120. + time * 40.));
          c.rgb = mix(c.rgb, vec3(1.), flash);
          gl_FragColor = vec4(clamp(c.rgb, 0., 1.), 1.);
        }`,
      depthTest: false, depthWrite: false,
    }));
    this.postScene = new THREE.Scene(); this.postScene.add(this.post);
    this.postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.flash = 0;
    addEventListener('resize', () => this.resize()); this.resize();
    this.frameTimes = []; this.lowered = false;
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.fov = w < h ? 75 : 62; this.camera.updateProjectionMatrix();
    this.rt.setSize(Math.floor(w * this.pr), Math.floor(h * this.pr));
  }

  setLevelLook({ fog = 0x6d7078, fogDensity = 0.045, accent = 0xe23b2e, bg = 0x50535a, enemyRim = 0xcfcac0, ghostRim = accent } = {}) {
    this.accent = accent; this.enemyRim = enemyRim; this.ghostRim = ghostRim;
    this.scene.background = new THREE.Color(bg);
    this.scene.fog = new THREE.FogExp2(fog, fogDensity * (settings().calm ? 0.6 : 1));
    this.scene.add(new THREE.HemisphereLight(0xb8bcc8, 0x15151a, 0.9));
    const key = new THREE.DirectionalLight(0xfff4e0, 2.2); key.position.set(6, 12, -4); this.scene.add(key); this.scene.add(key.target);
    this.key = key;
    if (this.high) { key.castShadow = true; key.shadow.mapSize.set(1024, 1024); const c = key.shadow.camera; c.left = c.bottom = -14; c.right = c.top = 14; c.near = 1; c.far = 40; key.shadow.bias = -0.0008; key.shadow.normalBias = 0.02; }
  }

  // sync puppets with sim entities; alpha interpolates prev->cur
  sync(world, prev, alpha, dtReal) {
    const seen = new Set();
    for (const e of world.ents) {
      if (!e.alive || e.kind === 'prop') continue;
      seen.add(e.id);
      let p = this.puppets.get(e.id);
      if (!p) {
        const look = e.ext.look || {};
        if (this.mannequins) p = new Mannequin(e.kind === 'hero' ? 'hero' : e.kind === 'ghost' ? 'ghost' : e.arch, { scale: e.kind === 'hero' ? 1 : (ARCH[e.arch]?.scale || 1), ghost: e.kind === 'ghost' });
        else if (e.kind === 'hero') p = new Puppet({ kind: 'hero', rim: look.rim ?? (e.player ? 0x4ea8ff : this.accent), accent: look.rim ?? (e.player ? 0x4ea8ff : this.accent), outfit: look.outfit ?? this.heroOutfit, scale: look.scale || this.heroScale || 1 });
        else if (e.kind === 'ghost') p = new Puppet({ kind: 'hero', rim: look.rim ?? this.ghostRim ?? 0xe23b2e, accent: look.rim ?? this.ghostRim ?? 0xe23b2e, ghost: true, outfit: look.outfit });
        else p = new Puppet({ kind: look.kind || e.arch, rim: look.rim ?? this.enemyRim ?? 0xcfcac0, scale: look.scale || ARCH[e.arch]?.scale || 1, outfit: look.outfit });
        this.scene.add(p.root); if (!this.high || e.kind === 'ghost') this.scene.add(p.shadow); else p.root.traverse(o => { if (o.isMesh && o.material.side !== THREE.BackSide) o.castShadow = true; o.userData.puppet = true; }); this.puppets.set(e.id, p);
      }
      const o = prev.get(e.id) || e;
      const x = o.x + (e.x - o.x) * alpha, y = o.y + (e.y - o.y) * alpha, z = o.z + (e.z - o.z) * alpha;
      p.root.position.set(x, y, z);
      let df = e.facing - (o.facing ?? e.facing); while (df > Math.PI) df -= 2 * Math.PI; while (df < -Math.PI) df += 2 * Math.PI;
      p.root.rotation.y = (o.facing ?? e.facing) + df * alpha;
      p.shadow.position.set(x, 0.01, z); p.shadow.scale.setScalar(Math.max(0.4, 1 - y * 0.25) * (ARCH[e.arch]?.scale || 1));
      const fade = e.state === 'dead' ? Math.max(0, 1 - Math.max(0, e.stateT - 40) / 50) : 1;
      const sc = e.ext.look?.scale || (e.kind === 'hero' ? this.heroScale || 1 : ARCH[e.arch]?.scale || 1);
      p.root.visible = fade > 0.02 && !e.ext.hidden; p.root.scale.set(sc, sc * (0.2 + 0.8 * fade), sc);
      p.update(e, dtReal, Math.hypot(e.vx, e.vz));
    }
    for (const [id, p] of this.puppets) if (!seen.has(id)) { this.scene.remove(p.root); this.scene.remove(p.shadow); this.puppets.delete(id); }
  }

  // follow the hero with the shadow camera; make static scenery receive shadows once
  followShadow(x, z) {
    if (!this.high || !this.key) return;
    if (!this.keyOff) this.keyOff = this.key.position.clone();
    this.key.position.set(x + this.keyOff.x, this.keyOff.y, z + this.keyOff.z); this.key.target.position.set(x, 0, z);
    if (!this.scene.userData.recv) { this.scene.userData.recv = true; this.scene.traverse(o => { if (o.isMesh && !o.userData.puppet) o.receiveShadow = true; }); }
  }

  render(dtReal) {
    const s = settings();
    this.scratch = Math.max(0, (this.scratch || 0) - dtReal * 2.2); this.post.material.uniforms.scratch.value = s.calm ? 0 : this.scratch;
    const u = this.post.material.uniforms;
    u.time.value = (u.time.value + 0.37) % 100; u.grain.value = s.calm || this.noGrain ? 0 : 1; u.vig.value = this.noGrain ? 0.35 : 1;
    this.flash = Math.max(0, this.flash - dtReal * 6); u.flash.value = s.calm ? 0 : this.flash * 0.35;
    this.renderer.setRenderTarget(this.rt); this.renderer.render(this.scene, this.camera);
    this.renderer.setRenderTarget(null); this.renderer.render(this.postScene, this.postCam);
    // auto-lower resolution on slow devices
    this.frameTimes.push(dtReal); if (this.frameTimes.length > 120) this.frameTimes.shift();
    if (!this.lowered && this.frameTimes.length === 120 && this.frameTimes.reduce((a, b) => a + b) / 120 > 0.019) { this.lowered = true; this.pr = 1; this.renderer.setPixelRatio(1); this.resize(); }
  }
  drawCalls() { return this.renderer.info.render.calls; }
}
