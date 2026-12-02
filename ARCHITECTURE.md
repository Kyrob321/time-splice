# TIME SPLICE — Engine Architecture

Static ES modules, no build, no node. three.js 0.170 via import map from jsDelivr (`three` and `three/addons/`). PeerJS via jsDelivr ESM. Dev: `python3 -m http.server` in `game/`. Ship: GitHub Pages from `game/`.

## 1. Layout

```
game/
  index.html          import map, canvas, UI root, touch overlay root
  pad.html            phone controller (PeerJS client), own small script
  css/game.css
  js/
    main.js           boot, screen manager (title, hub, level, pause, help), main loop
    config.js         tunables (tick rate, combat frames, caps, colors per level)
    rng.js            mulberry32 seeded RNG; the only randomness the sim may use
    save.js           localStorage save (versioned JSON), settings incl. calm mode
    sim/
      world.js        World class: entities, tick(), snapshot()/restore(), events queue
      fighter.js      fighter state machine (hero + enemies share it)
      ai.js           crowd AI, attack-token manager, mob archetypes
      combat.js       hitbox resolution, damage, hitstop, knockback, auto-aim
      shapes.js       sphere/capsule tests, arena bounds, simple wall segments
    time/
      timeline.js     Clock (per-world tick, timeScale, direction), TimeAPI facade
      recorder.js     snapshot ring buffer + input track recording
      ghost.js        actor-track playback (forward/reverse) as a non-simulated entity
    render/
      scene.js        renderer, scene, lights, fog, view sync from sim (interpolated)
      puppet.js       paper-puppet rig builder + pose library + pose blending
      camera.js       over-shoulder follow camera
      fx.js           hit sparks, paper scraps, warning arrows, screen shake
      post.js         single full-screen noir pass (grain, vignette, accent isolate)
      pip.js          picture-in-picture viewports for extra worlds
    input/
      input.js        action map, command builder, source arbitration
      keyboard.js     keys + mouse w/ pointer lock
      gamepad.js      Gamepad API poll
      touch.js        stick, camera drag zone, 4-button fan + TIME
      remote.js       commands arriving from net/peerpad.js
    levels/
      level.js        base Level class (plugin interface, defaults)
      testroom.js     Phase 0 noir yard
      tenent.js  insception.js  momento.js  interstellah.js  (later phases)
    ui/
      hud.js          HP, TIME meter, checkpoint toasts, off-screen arrows
      guide.js        tutorial step runner
      help.js         Help page registry + renderer
    net/
      peerpad.js      host side: room code, QR, PeerJS connections → remote.js
    debug.js          window.__ts test API (always loaded; inert unless used)
```

~30 files. A new file needs a reason; prefer growing an existing one.

## 2. Simulation model

- Fixed 60 Hz tick (`DT = 1/60`). Main loop: accumulate real time (clamped to 250 ms), run whole ticks, then render with `alpha = acc/DT` interpolating each entity between `prev` and `cur` transforms. Max 5 ticks per frame; drop the rest.
- Sim state is plain JSON-safe objects, never three.js types. Vectors are `{x,y,z}` or flat numbers. Render owns a `Map<entityId, View>` and reads sim state each frame; sim never touches render.
- Entity: `{id, kind, team, x,y,z, vx,vy,vz, facing, hp, maxHp, state, stateT, combo, flags, timeScale, aiRef, archetype}`. Level-specific data goes in `ent.ext` (also plain).
- World also holds `tick`, `rng` state (one uint32), `tokens`, `events` (per-tick array: `hit`, `ko`, `checkpoint`, `enemyNear`, ...) consumed by UI/FX/guide after the tick.
- Determinism scope: same build + same seed + same input track ⇒ same result on the same machine. That is enough for replays, ghosts and the Phase 0 fingerprint test. We do NOT pursue cross-machine bit-exact determinism or rollback: there is no online versus, and co-op phones are just input devices for one authoritative laptop sim. Rules that buy us same-machine determinism cheaply: sim uses only `rng.js`, iterates entities in id order, never reads wall clock, never reads render state.
- What we do need: snapshot/restore (Tenent tap rewind, checkpoint retry, Momento resets) and input recording (Tenent ghost, replays).
- Snapshots: `recorder.js` keeps a ring buffer of per-tick snapshots. Each snapshot is a `Float32Array` with a fixed 16-float stride per entity (pos3, vel3, facing, hp, stateId, stateT, combo, flags, timeScale, ext0-2) plus a small header (tick, rng, token state). Entity spawn/despawn is recorded as an event list keyed by tick. Budget: 40 entities × 16 floats × 4 B = 2.5 KB/tick; 60 s × 60 = 3600 ticks ≈ 9.2 MB. Instead we keep the last 10 s at full rate (600 ticks ≈ 1.5 MB) and the last 60 s at every 4th tick (~2.3 MB), preallocated, lerping between coarse samples on reverse playback. Full `world.snapshot()` (deep JSON) is taken only at checkpoints.
- Input track: one 8-byte record per tick per player (packed command, §5). A full Tenent level (~10 min) is ~290 KB. Ghost playback re-sims from inputs when its world is deterministic; otherwise plays the snapshot track of that actor.

## 3. Time API (`time/timeline.js`)

Every level talks to time through `world.time`:

- `time.scale` global, `ent.timeScale` per entity. Effective dt for entity = `DT × time.scale × ent.timeScale`. Sim code always uses `ent.dt`, never `DT`. Interstellah zones set `ent.timeScale` each tick from a level-provided `fieldAt(x,z)`; hit damage multiplies by `1/timeScale` clamped to 2.
- `time.direction` (+1/-1). In -1 the world does not simulate; the recorder plays the buffer backwards and render reads restored state. Used for cinematic rewinds and Tenent's world un-breaking.
- `time.rewind(seconds, {who})` restores from the ring buffer. `who: 'self'` restores only that entity's slots (Tenent tap); default restores everything.
- `time.track(entityId)` returns a recorded actor track. `time.spawnGhost(track, {dir: 1|-1, team, touchDamage})` creates a ghost entity that is positioned from the track each tick (not simulated), has hitboxes, and emits its recorded attacks as real hits. Tenent's inverted pass plays the forward hero track with `dir:-1`.
- Multiple sims: a `World` is self-contained. Insception creates four Worlds; the level's `tick()` advances layer k by `4^k` sim ticks per outer tick (capped: layer 3 steps 64 ticks only for cheap non-visible bookkeeping, using simplified "offscreen" AI). Only the active layer is fully rendered; upper layers render into `pip.js` viewports at quarter resolution, 15 fps, with their own small scenes and puppet pools.

## 4. Combat (`sim/fighter.js`, `combat.js`, `ai.js`)

- States: `idle, move, jump, light1, light2, light3, heavy, dodge, block, parry, hitstun, knockdown, getup, special, dead`. Each attack state has data in `config.js`: `startup, active, recovery, cancelWindow, hitbox {offset, radius, len}, damage, knockback, hitstop, guardBreak`.
- Light: press during `cancelWindow` of light1/2 chains to the next. Heavy from any light's cancel window = launcher finisher. Dodge cancels recovery; invulnerable frames 3–12. Block held = guard; block pressed within 6 ticks of an incoming hit = parry (attacker staggers).
- Hurtboxes: one capsule per fighter (feet to head). Hitboxes: spheres or capsules active only in `active` frames, each attack instance hits a target once. Resolved after movement, in id order.
- Hitstop: on hit, attacker and victim freeze for `hitstop` ticks (light 4, heavy 8, finisher 12); camera shake and spark spawned from the `hit` event.
- Auto-aim: on entering any attack state, pick the nearest living enemy within 4.5 m and a 120° cone around the stick direction (or facing if stick idle); snap facing to it and add a small lunge (up to 1.2 m) during startup. No target ⇒ attack along stick/facing. No lock-on, no persistent target.
- Crowd AI: enemies circle at 3–5 m around the hero on spread angles. An attack-token pool (`tokens = 2`, level-tunable, +1 per extra player) gates attacks: an enemy must hold a token to start an attack, returns it after recovery plus a 0.6 s cooldown. Off-screen enemies with tokens trigger HUD edge arrows 0.5 s before swinging. Two Phase 0 archetypes: `brute` (slow, heavy, guard-breaks) and `runner` (fast lights, low hp).

## 5. Input (`input/`)

- Each source writes raw state; `input.js` builds one command per player per tick:
  `{mx, my, cx, cy, btn, pressed, released, timeTap, timeHold}`. `mx,my` in [-1,1] already rotated into world space using camera yaw. `cx,cy` camera deltas in radians. `btn` bitmask: `JUMP 1, LIGHT 2, HEAVY 4, DODGE 8, BLOCK 16, TIME 32`. `pressed/released` are edge masks derived in `input.js` against last tick, never by sources.
- TIME: released before 15 ticks (0.25 s) ⇒ `timeTap` true that tick; held to 15 ticks ⇒ `timeHold` true every tick while held (level reads hold duration from `holdT`).
- Dodge/block share one button: tap = dodge (in stick direction), hold > 8 ticks = block.
- Packed for recording: mx,my,cx,cy as int8, btn uint8, flags uint8 (8 bytes).
- Keyboard+mouse: WASD, Space jump, LMB/J light, RMB/K heavy, Shift/L dodge-block, E/Q TIME; pointer lock on canvas click; Esc pause.
- Gamepad: standard mapping, deadzone 0.18, A jump, X light, Y heavy, B/RB dodge-block, LB/RT TIME.
- Touch: left half dynamic stick, right half drag = camera, fan of 4 buttons + big TIME above. Overlay shown only on `pointer: coarse` or first touch.
- Remote: phone sends the same raw shape at 30 Hz over PeerJS; host holds last value. Player 1 = local sources (last-used wins); players 2+ = remote pads. The sim sees only commands, so replays and ghosts are source-agnostic.

## 6. Camera (`render/camera.js`)

- Orbit rig around hero: yaw, pitch (-10° to 35°), distance 4.2 m, shoulder offset 0.6 m right, look target at chest height. Smooth-damped position (critically damped, 0.12 s).
- Auto-recenter: when the player moves and there has been no manual camera input for 1.2 s, yaw eases toward movement heading at 90°/s (never while backpedaling toward camera).
- Manual: `cx,cy` apply immediately and reset the 1.2 s timer.
- Crowd framing: if the hero is occluded by enemies or > 3 enemies are behind the camera, pull distance to 5.5 m and raise pitch 8°.
- Arenas are convex-ish with low walls; collision is a single raycast from target to camera against wall segments in `shapes.js`, pulling the camera in. No mesh raycasting.
- Tenent inverted pass: camera yaw follows `travelDir` (the reversed path direction), and `input.js` negates the stick before world rotation, so pushing forward walks the hero backward away from the view. A level flag `camera.invertControls` drives this; nothing else changes.

## 7. Paper-puppet render (`render/puppet.js`, `post.js`)

- Rig: `Group` hierarchy pelvis → torso → head/cap, upper/lower arms, upper/lower legs, hands, feet. Each part is a 2D `Shape` extruded 0.04 m (`ExtrudeGeometry`, no bevel), pivot at its joint. Parts share one black `MeshStandardMaterial`; a second slightly larger back-face mesh in the accent color gives the rim (inverted-hull, cheap). Hero cap and rolled sleeves are separate shapes; outfits swap shapes, not rigs.
- Geometry built once per part type and shared across all puppets. Enemies reuse the same rig with different shape sets.
- Poses: per-state keyframes of joint angles (z-rotation mostly, small y twist) in `puppet.js` data. Pose = sample(state, stateT) blended 80 ms from previous state. Reverse playback just samples with reversed `stateT`, so Tenent reversed animation is free.
- Noir: one directional key light (hard), dim hemisphere fill, exponential fog in level color, ground in near-black. Accent color per level from `config.js` (Phase 0: red).
- `post.js`: render to target, one ShaderMaterial pass: film grain, vignette, slight contrast curve. No EffectComposer, no bloom. Calm mode: disables grain, shake, flashes and hitstop flash, halves fog density and caps FX particles at 50%.

## 8. Level plugin (`levels/level.js`)

```js
class Level {
  id; accent; tokens = 2;
  async init(ctx)            // build arena, spawn, register guide steps + help pages
  tick(world, cmds)          // before world.tick: level rules, zones, spawning
  afterTick(world, events)   // win/lose checks, checkpoint triggers
  onTimeTap(world, player)   // level meaning of TIME tap
  onTimeHold(world, player, holdT, released)
  checkpoints = []           // {id, pos, onReach}
  onCheckpoint(id)           // main.js stores world.snapshot()
  onDeath(world)             // default: restore last checkpoint snapshot, unlimited
  guideSteps = []; helpPages = [];
  dispose()
}
```

`ctx` gives `{scene, camera, time, hud, guide, help, save, rng}`. main.js owns the loop and calls hooks; levels never run their own loop. The test room: flat noir yard 30×30 m with 4 low walls, crates, 2 checkpoints, wave spawner of 3 then 6 mixed mobs. TIME tap = `time.rewind(1, {who:'self'})`; TIME hold = global `time.scale = 0.4` while meter drains.

## 9. Tutorial guide + Help

- `guide.js` runs an ordered list of steps per level: `{id, when: eventName|predicate, prompt, highlight: 'LIGHT', done: eventName|predicate, timeout}`. Prompts show device-specific glyphs (keyboard/pad/touch, from last-used source). A step waits for `when`, shows the prompt and highlights the touch button, completes on `done`. Completion stored in save so it never nags twice; replay from Help.
- Example: `{when:'enemyNear', prompt:'Press LIGHT to jab', done:'hitLanded'}`.
- `help.js` registry: `help.register({id, title, section, body, controls})`. Every feature registers a page in its module's init. Rule: no feature merges without its guide step and Help page.
- Phase 0 guide: move, camera, light chain, heavy, dodge/block/parry, TIME tap/hold (6 steps).

## 10. Phone performance budget

- 60 fps target on mid phone. `setPixelRatio(min(devicePixelRatio, 1.5))` on mobile, 2 on desktop; auto-drop to 1.0 if average frame > 18 ms for 2 s.
- Draw calls < 150. Puppets: ~16 meshes each; use `InstancedMesh` per part type for enemies once > 8 on screen.
- Entity caps: 12 active fighters on phone, 24 laptop (sim supports 40 incl. ghosts/props). Extra spawns queue.
- Shadows: none from lights. Each fighter gets a blob shadow (one shared transparent circle quad, instanced).
- Particles: one pooled `Points` buffer, 256 max (128 phone).
- PiP: max 3 viewports, 15 fps, quarter res. No post pass on PiP.
- No per-frame allocation in sim or render hot paths; reuse vectors.

## 11. Phase 0 done + test hooks

`window.__ts` (debug.js):
- `pause()`, `resume()`, `step(n)` run n ticks synchronously (no render needed).
- `state()` returns `{tick, hero, enemies, level, time}`; `entity(id)`.
- `input(player, cmd, ticks)` injects a command for n ticks (overrides sources).
- `loadLevel(id, seed)`, `recordStart()`, `recordStop()` → input track, `replay(track, seed)`.
- `fingerprint()` FNV-1a hash over the current snapshot Float32Array + tick + rng.
- `setCalm(bool)`, `fps()`, `drawCalls()`.

Determinism test (`game/test/determinism.html`, opened in browser): load testroom seed 42, play a scripted 1800-tick input track, record fingerprint; reload, replay, compare. Also: rewind test (step 300, snapshot fingerprint at 240, `rewind(1)`, compare).

Phase 0 is done when: hero puppet moves in the noir yard on keyboard+mouse, gamepad and touch; camera never loses the hero against 6 enemies; light chain, heavy, dodge, block, parry, hitstop, knockdown and auto-aim feel good; token AI with edge arrows works; checkpoints and unlimited retries work; TIME tap rewinds 1 s and hold slows time; calm mode works; 6-step guide and Help pages exist; determinism and rewind tests pass twice in a row; 60 fps on Kyle's phone; deployed to a GitHub Pages test link.
