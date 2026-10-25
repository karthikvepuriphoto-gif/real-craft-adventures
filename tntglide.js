/* Real Craft Adventures: kid-safe TNT + paragliding (no gore, soft blocks only). */
(function () {
  const SOFT = new Set([1, 2, 4, 5, 6, 16, 17, 18, 19, 20, 21, 22, 35, 59, 61, 62, 63, 64, 65, 67, 68, 69]);
  const R = 3; // blast radius (blocks)
  let B, fuse = [], parts = [], wing = null, glideT = 0, highTip = 0, boomSfx = 0;

  function wait() {
    if (window.BW && window.BW.scene && window.BW.ADV && window.BW.THREE) init();
    else setTimeout(wait, 200);
  }

  function init() {
    B = window.BW;
    ensureDefs();
    buildWing();
    window.TNTG = { light, tick, onGlide, explode };
    lastRealm = B.realm && B.realm();
    lastGlider = B.ADV.inv.glider || 0;
    lastTnt = B.ADV.inv.tnt || 0;
  }
  let lastRealm = null, lastGlider = 0, lastTnt = 0;

  function ensureDefs() {
    // Defensive: in case an older cache missed HTML patches
    if (!B.BLOCKS[69]) B.BLOCKS[69] = { id: 69, n: "TNT", c: "#c62828", tex: 1 };
    if (!B.ITM.tnt) B.ITM.tnt = { n: "TNT", e: "💥", b: 69 };
    if (!B.ITM.glider) B.ITM.glider = { n: "Paraglider", e: "🪂" };
    const hasT = B.RC.some((r) => r.k === "tnt");
    if (!hasT) {
      B.RC.push({
        k: "tnt",
        n: 2,
        need: { sand: 4, coal: 1, stick: 1 },
        t: "Place it, then tap it to light the fuse. Soft blocks boom — stone buildings stay safe!",
      });
      B.RC.push({
        k: "glider",
        need: { planks: 6, stick: 2, leaves: 4 },
        t: "Hold 🪂 while falling to glide. Great from the Capitol roof or Sky Islands!",
      });
    }
  }

  function buildWing() {
    const T = B.THREE;
    wing = new T.Group();
    wing.visible = false;
    const cloth = new T.Mesh(
      new T.PlaneGeometry(2.4, 1.1, 1, 1),
      new T.MeshLambertMaterial({ color: "#42a5f5", side: T.DoubleSide, transparent: true, opacity: 0.92 })
    );
    cloth.rotation.x = -Math.PI / 2.4;
    cloth.position.set(0, 2.05, -0.1);
    wing.add(cloth);
    const stripe = new T.Mesh(
      new T.PlaneGeometry(2.4, 0.18),
      new T.MeshLambertMaterial({ color: "#ffeb3b", side: T.DoubleSide })
    );
    stripe.rotation.x = -Math.PI / 2.4;
    stripe.position.set(0, 2.08, -0.1);
    wing.add(stripe);
    // lines to hands
    for (const sx of [-0.7, 0.7]) {
      const cord = new T.Mesh(
        new T.CylinderGeometry(0.015, 0.015, 1.1, 4),
        new T.MeshLambertMaterial({ color: "#efebe9" })
      );
      cord.position.set(sx * 0.5, 1.55, 0.05);
      cord.rotation.z = sx > 0 ? 0.35 : -0.35;
      wing.add(cord);
    }
    B.av.g.add(wing);
  }

  function light(x, y, z) {
    if (B.get(x, y, z) !== 69) return;
    if (fuse.some((f) => f.x === x && f.y === y && f.z === z)) {
      B.toast("💥 Fuse is already lit — stand back!");
      return;
    }
    fuse.push({ x, y, z, t: 2.4, flash: 0 });
    B.beep(220, 0.08);
    setTimeout(() => B.beep(180, 0.08), 120);
    B.toast("💥 Fuse lit! 3… 2… 1…");
  }

  function boomSound() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      const ctx = AC && (boomSfx || (boomSfx = new AC()));
      if (!ctx) return B.beep(80, 0.3);
      const t0 = ctx.currentTime;
      const o = ctx.createOscillator(),
        g = ctx.createGain(),
        f = ctx.createBiquadFilter();
      o.type = "sawtooth";
      o.frequency.setValueAtTime(90, t0);
      o.frequency.exponentialRampToValueAtTime(30, t0 + 0.45);
      f.type = "lowpass";
      f.frequency.value = 400;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.22, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.5);
      o.connect(f);
      f.connect(g);
      g.connect(ctx.destination);
      o.start(t0);
      o.stop(t0 + 0.55);
    } catch (e) {
      B.beep(80, 0.25);
    }
  }

  function spawnParts(cx, cy, cz) {
    const T = B.THREE;
    for (let i = 0; i < 28; i++) {
      const m = new T.Mesh(
        new T.BoxGeometry(0.18 + Math.random() * 0.2, 0.18, 0.18),
        new T.MeshBasicMaterial({
          color: ["#ffeb3b", "#ff7043", "#fff176", "#ffcc80", "#c62828"][i % 5],
        })
      );
      m.position.set(cx + 0.5, cy + 0.5, cz + 0.5);
      const a = Math.random() * Math.PI * 2,
        sp = 3 + Math.random() * 7;
      m.userData.v = {
        x: Math.cos(a) * sp,
        y: 4 + Math.random() * 6,
        z: Math.sin(a) * sp,
      };
      m.userData.life = 0.7 + Math.random() * 0.5;
      B.scene.add(m);
      parts.push(m);
    }
    // flash sphere
    const flash = new T.Mesh(
      new T.SphereGeometry(1.2, 10, 8),
      new T.MeshBasicMaterial({ color: "#fff59d", transparent: true, opacity: 0.85 })
    );
    flash.position.set(cx + 0.5, cy + 0.5, cz + 0.5);
    flash.userData.v = { x: 0, y: 0, z: 0 };
    flash.userData.life = 0.25;
    flash.userData.flash = 1;
    B.scene.add(flash);
    parts.push(flash);
  }

  function explode(x, y, z, chain) {
    if (B.get(x, y, z) === 69) B.set(x, y, z, 0);
    boomSound();
    spawnParts(x, y, z);
    let broke = 0;
    const chainList = [];
    for (let dx = -R; dx <= R; dx++)
      for (let dy = -R; dy <= R; dy++)
        for (let dz = -R; dz <= R; dz++) {
          const d = Math.hypot(dx, dy, dz);
          if (d > R + 0.01) continue;
          const bx = x + dx,
            by = y + dy,
            bz = z + dz;
          const id = B.get(bx, by, bz);
          if (!id) continue;
          if (id === 69 && !(dx === 0 && dy === 0 && dz === 0)) {
            chainList.push([bx, by, bz]);
            continue;
          }
          if (!SOFT.has(id)) continue;
          // Never wipe the player's bed/door/table even if somehow soft (they're not)
          B.set(bx, by, bz, 0);
          broke++;
        }
    // Knockback — mild, never soft-locks
    const P = B.P;
    const dist = Math.hypot(P.x - (x + 0.5), P.y - y, P.z - (z + 0.5));
    if (dist < R + 2.5) {
      const ang = Math.atan2(P.x - (x + 0.5), P.z - (z + 0.5));
      const force = (1 - dist / (R + 2.5)) * 4.5;
      const nx = P.x + Math.sin(ang) * force;
      const nz = P.z + Math.cos(ang) * force;
      if (!B.collide(nx, P.y, P.z)) P.x = nx;
      if (!B.collide(P.x, P.y, nz)) P.z = nz;
      P.vy = Math.max(P.vy, 5 + force * 0.4);
      P.ground = false;
      P.fly = false;
      P.glide = false;
      if (window.SURV && SURV.S && SURV.S.on) {
        SURV.S.energy = Math.max(15, SURV.S.energy - 8);
      }
      B.toast(dist < 1.5 ? "💨 Whoa! That was close — you're OK!" : "💨 Blast wave!");
    }
    if (broke) B.saveSoon && B.saveSoon();
    else B.saveSoon && B.saveSoon();
    B.ADV.made.boom = 1;
    B.saveADV();
    B.checkQ && B.checkQ();
    if (!chain) B.toast("💥 Boom! " + (broke ? broke + " soft blocks cleared." : "Only soft blocks break — buildings stay safe."));
    // Chain nearby TNT with staggered fuses
    chainList.forEach(([bx, by, bz], i) => {
      setTimeout(() => {
        if (B.get(bx, by, bz) === 69) {
          if (!fuse.some((f) => f.x === bx && f.y === by && f.z === bz)) fuse.push({ x: bx, y: by, z: bz, t: 0.35 + i * 0.15, flash: 0 });
        }
      }, 80 + i * 60);
    });
  }

  function tick(dt) {
    // Fuse countdown + blink
    for (let i = fuse.length - 1; i >= 0; i--) {
      const f = fuse[i];
      f.t -= dt;
      f.flash += dt;
      if (B.get(f.x, f.y, f.z) !== 69) {
        fuse.splice(i, 1);
        continue;
      }
      // blink beep
      if (f.flash > 0.35) {
        f.flash = 0;
        B.beep(160 + (f.t < 1 ? 80 : 0), 0.04);
      }
      if (f.t <= 0) {
        fuse.splice(i, 1);
        explode(f.x, f.y, f.z);
      }
    }
    // Particles
    for (let i = parts.length - 1; i >= 0; i--) {
      const m = parts[i],
        u = m.userData;
      u.life -= dt;
      if (u.flash) {
        m.scale.multiplyScalar(1 + dt * 8);
        m.material.opacity = Math.max(0, u.life * 3);
      } else {
        u.v.y -= 18 * dt;
        m.position.x += u.v.x * dt;
        m.position.y += u.v.y * dt;
        m.position.z += u.v.z * dt;
        m.rotation.x += dt * 4;
        m.rotation.z += dt * 3;
      }
      if (u.life <= 0) {
        B.scene.remove(m);
        m.geometry && m.geometry.dispose();
        m.material && m.material.dispose();
        parts.splice(i, 1);
      }
    }
    // Detect Sky Islands visit + new crafts (local craft() isn't on BW wrap)
    const curRealm = B.realm && B.realm();
    if (curRealm === "sky" && lastRealm !== "sky") maybeGiftGlider(true);
    lastRealm = curRealm;
    const gN = B.ADV.inv.glider || 0, tN = B.ADV.inv.tnt || 0;
    if (gN > lastGlider) setTimeout(() => B.toast("🪂 Hold the 🪂 button (or C key) while falling to glide!"), 400);
    if (tN > lastTnt) setTimeout(() => B.toast("💥 Place TNT, then tap it in 🧱 Place mode to light the fuse."), 400);
    lastGlider = gN; lastTnt = tN;

    // Wing visibility
    if (wing) wing.visible = !!B.P.glide && !B.ride();
    if (B.P.glide) {
      glideT += dt;
      if (glideT > 2.5 && !B.ADV.made.glide) {
        B.ADV.made.glide = 1;
        B.saveADV();
        B.checkQ && B.checkQ();
        B.toast("🪂 Nice glide! Quest done.");
      }
      if (wing) wing.rotation.z = Math.sin(performance.now() / 280) * 0.08;
    } else glideT = Math.max(0, glideT - dt * 2);

    // High-place tip + free glider near Capitol / cliffs
    const P = B.P;
    if (!B.ride() && !B.away() && !B.realm()) {
      const h = P.y - B.groundTop(P.x, P.z);
      if (h > 10 && performance.now() - highTip > 20000) {
        highTip = performance.now();
        if (!(B.ADV.inv.glider > 0)) maybeGiftGlider(false);
        else B.toast("🪂 Jump off and hold 🪂 to paraglide down!");
      }
    }
  }

  function onGlide(dt) {
    // reserved for extra per-frame glide FX; wing handled in tick
  }

  function maybeGiftGlider(fromSky) {
    if (B.ADV.inv.glider > 0 || B.ADV.giftGlider) {
      if (fromSky && B.ADV.inv.glider > 0) B.toast("🪂 Jump off an island and hold 🪂 to glide!");
      return;
    }
    B.ADV.giftGlider = 1;
    B.ADV.inv.glider = (B.ADV.inv.glider || 0) + 1;
    B.saveADV();
    B.renderHotbar && B.renderHotbar();
    B.toast(fromSky ? "🎁 Free 🪂 Paraglider! Jump and hold 🪂 to glide between islands." : "🎁 You found a 🪂 Paraglider up high! Hold 🪂 while falling to glide.");
  }

  wait();
})();
