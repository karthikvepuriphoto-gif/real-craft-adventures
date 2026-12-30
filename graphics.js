// Real Craft Adventures — Layered Three.js Graphics Upgrade (graphics-pass)
// Self-contained procedural PBR textures, sculpted aircraft, InstancedMesh scenery,
// gradient sky + fly-through clouds, player-following shadows + blob shadows,
// PMREM outdoor environment lighting, reflective water, optional bloom & weather,
// and Low / Medium / High quality settings with auto-detection + FPS probe.

const STORE_KEY = "realcraft_graphics_v1";

export function loadGraphicsPrefs() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) || "null");
    if (raw && typeof raw === "object") {
      return {
        mode: ["auto", "low", "medium", "high"].includes(raw.mode) ? raw.mode : "auto",
        weather: ["sunny", "sunset", "rain"].includes(raw.weather) ? raw.weather : "sunny",
      };
    }
  } catch (e) {}
  return { mode: "auto", weather: "sunny" };
}

export function saveGraphicsPrefs(prefs) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({ mode: prefs.mode, weather: prefs.weather }));
  } catch (e) {}
}

export function detectHardwareTier(ren) {
  const ua = navigator.userAgent || "";
  const isMobile = /iPhone|iPod|Android.*Mobile/i.test(ua);
  const isTablet = /iPad|Macintosh.*Mobile/i.test(ua) || (navigator.maxTouchPoints > 1 && /Mac/i.test(ua));
  const cores = navigator.hardwareConcurrency || 4;
  const mem = navigator.deviceMemory || 4;
  let glRenderer = "";
  try {
    const gl = ren && ren.getContext ? ren.getContext() : null;
    if (gl) {
      const ext = gl.getExtension("WEBGL_debug_renderer_info");
      if (ext) glRenderer = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || "");
    }
  } catch (e) {}
  const isSoftware = /SwiftShader|llvmpipe|Software/i.test(glRenderer);
  if (isSoftware) return "medium";
  if (cores <= 2 || mem <= 2) return "low";
  if (isMobile) return "medium";
  if (isTablet) return cores >= 6 ? "high" : "medium";
  return cores >= 4 && mem >= 4 ? "high" : "medium";
}

// ---- Procedural PBR Texture Generator (albedo + height -> normal map) ----
function seededRng(seed) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function heightToNormal(THREE, heightData, size, strength) {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const g = c.getContext("2d");
  const img = g.createImageData(size, size);
  const d = img.data;
  const at = (x, y) => heightData[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      let nx = -dx, ny = -dy, nz = 1.0;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len; ny /= len; nz /= len;
      const i = (y * size + x) * 4;
      d[i] = Math.round((nx * 0.5 + 0.5) * 255);
      d[i + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      d[i + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      d[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  return tex;
}

function makeDetailMap(THREE, size, painter) {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const g = c.getContext("2d");
  painter(g, size);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createProceduralTextures(THREE) {
  const S = 64;
  const out = {};

  // 1. Grass (soft organic blades)
  {
    const R = seededRng(101);
    const h = new Float32Array(S * S);
    for (let i = 0; i < S * S; i++) h[i] = 0.5 + (R() - 0.5) * 0.45;
    out.grassNorm = heightToNormal(THREE, h, S, 2.2);
    out.grassMap = makeDetailMap(THREE, S, (g) => {
      g.fillStyle = "#e8f2e4";
      g.fillRect(0, 0, S, S);
      for (let i = 0; i < 220; i++) {
        const v = 218 + Math.floor(R() * 34);
        g.fillStyle = `rgb(${v - 14},${v},${v - 18})`;
        g.fillRect(Math.floor(R() * S), Math.floor(R() * S), 1 + (R() > 0.7 ? 1 : 0), 2 + Math.floor(R() * 3));
      }
    });
  }

  // 2. Asphalt (speckled rough tarmac)
  {
    const R = seededRng(202);
    const h = new Float32Array(S * S);
    for (let i = 0; i < S * S; i++) h[i] = R();
    out.asphaltNorm = heightToNormal(THREE, h, S, 2.6);
    out.asphaltMap = makeDetailMap(THREE, S, (g) => {
      g.fillStyle = "#dcdcdc";
      g.fillRect(0, 0, S, S);
      for (let i = 0; i < 500; i++) {
        const v = 185 + Math.floor(R() * 65);
        g.fillStyle = `rgb(${v},${v},${v})`;
        g.fillRect(Math.floor(R() * S), Math.floor(R() * S), 1, 1);
      }
    });
  }

  // 3. Brick (running bond mortar)
  {
    const R = seededRng(303);
    const h = new Float32Array(S * S);
    const bh = 16, bw = 32;
    for (let y = 0; y < S; y++) {
      const row = Math.floor(y / bh);
      const oy = y % bh;
      const shift = (row % 2) * (bw / 2);
      for (let x = 0; x < S; x++) {
        const ox = (x + shift) % bw;
        const mortar = oy < 2 || ox < 2;
        h[y * S + x] = mortar ? 0.15 : 0.78 + (R() - 0.5) * 0.16;
      }
    }
    out.brickNorm = heightToNormal(THREE, h, S, 4.2);
    out.brickMap = makeDetailMap(THREE, S, (g) => {
      g.fillStyle = "#ececec";
      g.fillRect(0, 0, S, S);
      for (let y = 0; y < S; y += bh) {
        const row = y / bh;
        const shift = (row % 2) * (bw / 2);
        for (let x = -bw; x < S + bw; x += bw) {
          const shade = 222 + Math.floor(R() * 30);
          g.fillStyle = `rgb(${shade},${shade - 4},${shade - 6})`;
          g.fillRect(x + shift + 2, y + 2, bw - 2, bh - 2);
        }
      }
    });
  }

  // 4. Wood / Planks (grain + horizontal plank seams)
  {
    const R = seededRng(404);
    const h = new Float32Array(S * S);
    for (let y = 0; y < S; y++) {
      const seam = y % 16 === 0;
      const rowWave = Math.sin(y * 0.55) * 0.08;
      for (let x = 0; x < S; x++) {
        const grain = Math.sin((x * 0.12 + y * 0.45) + rowWave * 4) * 0.12;
        h[y * S + x] = seam ? 0.15 : 0.65 + grain + (R() - 0.5) * 0.08;
      }
    }
    out.woodNorm = heightToNormal(THREE, h, S, 3.0);
    out.woodMap = makeDetailMap(THREE, S, (g) => {
      g.fillStyle = "#f0eae2";
      g.fillRect(0, 0, S, S);
      for (let y = 0; y < S; y += 16) {
        const v = 228 + Math.floor(R() * 24);
        g.fillStyle = `rgb(${v},${v - 3},${v - 6})`;
        g.fillRect(0, y + 1, S, 15);
        g.fillStyle = "#bdb2a6";
        g.fillRect(0, y, S, 1);
      }
    });
  }

  // 5. Stone / Concrete (blocky noise)
  {
    const R = seededRng(505);
    const h = new Float32Array(S * S);
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const edge = (x % 32 === 0 || y % 32 === 0) ? -0.25 : 0;
        h[y * S + x] = 0.65 + edge + (R() - 0.5) * 0.28;
      }
    }
    out.stoneNorm = heightToNormal(THREE, h, S, 2.8);
    out.stoneMap = makeDetailMap(THREE, S, (g) => {
      g.fillStyle = "#e6e6e6";
      g.fillRect(0, 0, S, S);
      for (let i = 0; i < 240; i++) {
        const v = 205 + Math.floor(R() * 44);
        g.fillStyle = `rgb(${v},${v},${v})`;
        g.fillRect(Math.floor(R() * S), Math.floor(R() * S), 2, 2);
      }
    });
  }

  // 6. Sand / Dirt (soft ripples)
  {
    const R = seededRng(606);
    const h = new Float32Array(S * S);
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        h[y * S + x] = 0.5 + Math.sin(x * 0.2 + Math.sin(y * 0.2) * 1.5) * 0.22 + (R() - 0.5) * 0.22;
      }
    }
    out.sandNorm = heightToNormal(THREE, h, S, 2.0);
  }

  // 7. Water (seamless animated ripples)
  {
    const h = new Float32Array(S * S);
    const tau = Math.PI * 2;
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const u = (x / S) * tau;
        const v = (y / S) * tau;
        h[y * S + x] =
          0.5 +
          Math.sin(u * 2 + v) * 0.2 +
          Math.cos(u - v * 3) * 0.16 +
          Math.sin(u * 4 + v * 2) * 0.1;
      }
    }
    out.waterNorm = heightToNormal(THREE, h, S, 2.8);
    out.waterNorm.repeat.set(1.5, 1.5);
  }

  return out;
}

// ---- PBR Material Spec per Block ID ----
function pbrProfile(id, B) {
  if (B.glow) return { roughness: 0.25, metalness: 0.1, emissive: B.c || "#fff", emissiveIntensity: 1.35, kind: "glow" };
  if (id === 18 || id === 37) return { roughness: 0.06, metalness: 0.24, envMapIntensity: 1.85, tex: "water", kind: "water" };
  if (id === 6) return { roughness: 0.08, metalness: 0.15, envMapIntensity: 1.65, kind: "glass" };
  if (id === 25 || id === 24) return { roughness: 0.22, metalness: 0.88, envMapIntensity: 1.5, kind: "metal" };
  if (id === 30 || id === 32 || id === 54 || id === 66) return { roughness: 0.30, metalness: 0.78, envMapIntensity: 1.35, kind: "metal" };
  if (id === 1 || id === 16 || id === 19 || id === 20 || id === 67) return { roughness: 0.88, metalness: 0.0, tex: "grass", kind: "foliage" };
  if (id === 28) return { roughness: 0.86, metalness: 0.03, tex: "asphalt", kind: "asphalt" };
  if (id === 7) return { roughness: 0.78, metalness: 0.0, tex: "brick", kind: "brick" };
  if (id === 4 || id === 5 || id === 48 || id === 50) return { roughness: 0.74, metalness: 0.0, tex: "wood", kind: "wood" };
  if (id === 3 || id === 36 || id === 45 || id === 46) return { roughness: 0.82, metalness: 0.04, tex: "stone", kind: "stone" };
  if (id === 2 || id === 17 || id === 33 || id === 47) return { roughness: 0.90, metalness: 0.0, tex: "sand", kind: "ground" };
  if (id === 31 || id === 35 || id === 57) return { roughness: 0.36, metalness: 0.06, envMapIntensity: 1.15, kind: "smooth" };
  if (id === 29) return { roughness: 0.42, metalness: 0.45, kind: "metal" };
  return { roughness: 0.48, metalness: 0.08, kind: "paint" };
}

// ---- Outdoor PMREM Environment Map ----
function buildOutdoorEnvMap(THREE, ren) {
  const pmrem = new THREE.PMREMGenerator(ren);
  pmrem.compileEquirectangularShader();
  const envScene = new THREE.Scene();

  // Gradient sky sphere inside mini env scene
  const skyGeo = new THREE.SphereGeometry(20, 20, 14);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      topCol: { value: new THREE.Color("#2b7de9") },
      midCol: { value: new THREE.Color("#87ceeb") },
      botCol: { value: new THREE.Color("#5a8f49") },
    },
    vertexShader: "varying vec3 vP; void main(){ vP=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
    fragmentShader: `
      varying vec3 vP;
      uniform vec3 topCol, midCol, botCol;
      void main(){
        float y = vP.y;
        vec3 col = y > 0.0 ? mix(midCol, topCol, pow(y, 0.65)) : mix(midCol, botCol, pow(-y, 0.55));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  envScene.add(new THREE.Mesh(skyGeo, skyMat));

  // Warm sun highlight
  const sunBall = new THREE.Mesh(
    new THREE.SphereGeometry(2.6, 12, 10),
    new THREE.MeshBasicMaterial({ color: new THREE.Color("#fff5d6").multiplyScalar(3.2) })
  );
  sunBall.position.set(9, 13, 6);
  envScene.add(sunBall);

  // Soft opposite sky fill
  const fillBall = new THREE.Mesh(
    new THREE.SphereGeometry(4, 10, 8),
    new THREE.MeshBasicMaterial({ color: new THREE.Color("#b3e5fc").multiplyScalar(1.3) })
  );
  fillBall.position.set(-10, 8, -9);
  envScene.add(fillBall);

  const rt = pmrem.fromScene(envScene, 0.04);
  skyGeo.dispose();
  skyMat.dispose();
  pmrem.dispose();
  return rt;
}

// ---- Sculpted Low-Poly Aircraft (Layer 1) ----
export function buildPlaneModel(THREE, scene) {
  const g = new THREE.Group();
  const std = (c, r = 0.35, m = 0.12, extra = {}) =>
    new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: r, metalness: m }, extra));

  const mWhite = std("#f8fafc", 0.28, 0.12);
  const mBlue = std("#1565c0", 0.26, 0.2);
  const mYellow = std("#fdd835", 0.3, 0.12);
  const mRed = std("#e53935", 0.28, 0.14);
  const mMetal = std("#cfd8dc", 0.22, 0.85);
  const mTire = std("#212121", 0.9, 0.05);
  const mGlass = std("#81d4fa", 0.06, 0.2, { transparent: true, opacity: 0.62, envMapIntensity: 1.8 });

  const add = (mesh, x, y, z, rx = 0, ry = 0, rz = 0, parent = g) => {
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  // Sculpted fuselage (cylindrical cabin + tapered rear tailcone + rounded nose cowl)
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.60, 2.5, 14), mWhite), 0, 1.12, 0.65, Math.PI / 2);
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.56, 2.1, 14), mWhite), 0, 1.18, -1.62, Math.PI / 2);
  // Blue nose cowl & metallic spinner
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.56, 0.72, 14), mBlue), 0, 1.12, 2.24, Math.PI / 2);
  add(new THREE.Mesh(new THREE.ConeGeometry(0.30, 0.55, 14), mMetal), 0, 1.12, 2.86, Math.PI / 2);
  // Side racing stripe
  add(new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.16, 2.6), mRed), 0, 1.12, 0.35);

  // Curved glass cockpit canopy
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.50, 14, 10), mGlass);
  canopy.scale.set(0.95, 0.72, 1.75);
  add(canopy, 0, 1.62, 0.68);
  // Cockpit frame band
  add(new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.08, 0.1), mBlue), 0, 1.85, 0.72);

  // Swept airfoil main wings + wingtip rounded caps + wing struts
  const wing = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.16, 1.25), mYellow);
  add(wing, 0, 1.24, 0.55);
  // Leading edge rounding
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 7.2, 10), mYellow), 0, 1.24, 1.16, 0, 0, Math.PI / 2);
  // Wingtip navigation lights (port red, starboard green)
  const navRed = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), std("#ff1744", 0.2, 0.1, { emissive: "#ff1744", emissiveIntensity: 1.8 }));
  const navGrn = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), std("#00e676", 0.2, 0.1, { emissive: "#00e676", emissiveIntensity: 1.8 }));
  add(navRed, -3.65, 1.26, 0.72);
  add(navGrn, 3.65, 1.26, 0.72);
  // Wing struts
  for (const s of [-1, 1]) {
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.3, 6), mMetal), s * 1.1, 0.85, 0.6, 0, 0, s * 0.62);
  }

  // Horizontal stabilizer & vertical tail fin
  add(new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.11, 0.78), mYellow), 0, 1.32, -2.25);
  add(new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.18, 0.88), mRed), 0, 1.92, -2.22);
  add(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.24, 0.72), mWhite), 0, 2.28, -2.22);

  // Landing gear struts + rubber tires + metal hubs
  for (const s of [-1, 1]) {
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.78, 6), mMetal), s * 0.78, 0.58, 0.88, 0, 0, -s * 0.22);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.18, 12), mTire);
    add(wheel, s * 0.92, 0.28, 0.88, 0, 0, Math.PI / 2);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.20, 10), mMetal);
    add(hub, s * 0.92, 0.28, 0.88, 0, 0, Math.PI / 2);
  }
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.12, 10), mTire), 0, 0.42, -2.15, 0, 0, Math.PI / 2);

  // Sculpted 2-blade propeller
  const rotor = new THREE.Group();
  rotor.position.set(0, 1.12, 2.94);
  g.add(rotor);
  const blade1 = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.25, 0.06), std("#263238", 0.35, 0.4));
  blade1.castShadow = true;
  rotor.add(blade1);
  // Yellow prop tips
  for (const s of [-1, 1]) {
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.22, 0.07), mYellow);
    tip.position.y = s * 1.02;
    rotor.add(tip);
  }

  scene.add(g);
  return { g, rotor, tail: null };
}

export function buildHeliModel(THREE, scene, col) {
  const g = new THREE.Group();
  const std = (c, r = 0.32, m = 0.14, extra = {}) =>
    new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: r, metalness: m }, extra));

  const mBody = std(col || "#e53935", 0.28, 0.16);
  const mStripe = std("#fafafa", 0.3, 0.1);
  const mMetal = std("#90a4ae", 0.24, 0.82);
  const mDark = std("#263238", 0.65, 0.25);
  const mGlass = std("#80d8ff", 0.06, 0.2, { transparent: true, opacity: 0.62, envMapIntensity: 1.8 });

  const add = (mesh, x, y, z, rx = 0, ry = 0, rz = 0, parent = g) => {
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  // Rounded cabin pod
  const pod = new THREE.Mesh(new THREE.SphereGeometry(1.05, 16, 12), mBody);
  pod.scale.set(1.02, 0.82, 1.62);
  add(pod, 0, 1.32, 0.15);

  // Side accent stripe
  add(new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.18, 2.0), mStripe), 0, 1.18, 0.05);

  // Panoramic bubble windshield canopy
  const win = new THREE.Mesh(new THREE.SphereGeometry(0.92, 14, 10), mGlass);
  win.scale.set(0.98, 0.72, 1.05);
  add(win, 0, 1.48, 0.95);

  // Engine cowling on roof
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.58, 0.42, 12), mBody), 0, 2.1, -0.15);
  // Anti-collision beacon
  add(new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), std("#ff5252", 0.2, 0.1, { emissive: "#ff1744", emissiveIntensity: 1.7 })), 0, 2.38, -0.7);

  // Tapered tail boom + horizontal fin + vertical tail fin
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.36, 3.6, 10), mBody), 0, 1.56, -2.95, Math.PI / 2);
  add(new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 0.42), mStripe), 0, 1.56, -3.55);
  add(new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.25, 0.72), mBody), 0, 2.05, -4.65, -0.18, 0, 0);

  // Curved tubular landing skids
  for (const s of [-1, 1]) {
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.5, 8), mDark), s * 0.96, 0.14, 0.05, Math.PI / 2);
    // Upturned front tips
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.45, 8), mDark), s * 0.96, 0.26, 1.92, Math.PI / 3);
    // Angled struts
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.78, 8), mMetal), s * 0.84, 0.52, 0.85, 0, 0, -s * 0.28);
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.78, 8), mMetal), s * 0.84, 0.52, -0.85, 0, 0, -s * 0.28);
  }

  // Main rotor mast + hub + 4 sculpted blades
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.48, 10), mMetal), 0, 2.34, 0);
  const rotor = new THREE.Group();
  rotor.position.set(0, 2.55, 0);
  g.add(rotor);
  rotor.add(new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.14, 12), mMetal));
  for (let i = 0; i < 4; i++) {
    const piv = new THREE.Group();
    piv.rotation.y = (i * Math.PI) / 2;
    const bl = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.05, 0.26), mDark);
    bl.position.x = 1.75;
    bl.castShadow = true;
    piv.add(bl);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.055, 0.27), std("#fdd835", 0.3, 0.1));
    tip.position.x = 3.35;
    piv.add(tip);
    rotor.add(piv);
  }

  // Tail rotor
  const tail = new THREE.Group();
  tail.position.set(0.18, 2.08, -4.68);
  g.add(tail);
  tail.add(new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.35, 0.16), mDark));
  tail.add(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 1.35), mDark));

  scene.add(g);
  return { g, rotor, tail };
}

// ---- Main Graphics Manager ----
export function initGraphics(opts) {
  const { THREE, ren, scene, cam, sun, hemi, amb, BLOCKS, TEXF, pxTex, VEH, groundTop, get, OX, OZ, av, P } = opts;

  const prefs = loadGraphicsPrefs();
  let resolved = prefs.mode === "auto" ? detectHardwareTier(ren) : prefs.mode;
  let weather = prefs.weather;

  // Color management & filmic tone mapping
  ren.outputColorSpace = THREE.SRGBColorSpace;
  ren.toneMapping = THREE.ACESFilmicToneMapping;
  ren.toneMappingExposure = 1.06;

  // Procedural textures & PMREM outdoor environment
  const tex = createProceduralTextures(THREE);
  const envRT = buildOutdoorEnvMap(THREE, ren);

  // Track created PBR materials so quality & weather updates apply live
  const trackedMats = [];

  function createBlockMaterial(id, texfOverride, pxTexOverride) {
    const _TEXF = texfOverride || TEXF;
    const _pxTex = pxTexOverride || pxTex;
    const B = BLOCKS[id];
    const prof = pbrProfile(id, B);
    const params = {
      color: B.c || "#ffffff",
      roughness: prof.roughness,
      metalness: prof.metalness,
      transparent: !!(B.a || B.cut),
      opacity: B.a || 1,
      depthWrite: !B.a,
      alphaTest: B.cut ? 0.5 : 0,
      side: B.cut ? THREE.DoubleSide : THREE.FrontSide,
    };
    if (prof.envMapIntensity) params.envMapIntensity = prof.envMapIntensity;
    if (prof.emissive) {
      params.emissive = new THREE.Color(prof.emissive);
      params.emissiveIntensity = prof.emissiveIntensity;
    }

    if (B.tex && _TEXF && _TEXF[id] && _pxTex) {
      params.map = _pxTex(_TEXF[id]);
    } else if (prof.tex === "grass") {
      params.map = tex.grassMap;
      params.normalMap = tex.grassNorm;
      params.normalScale = new THREE.Vector2(0.45, 0.45);
    } else if (prof.tex === "asphalt") {
      params.map = tex.asphaltMap;
      params.normalMap = tex.asphaltNorm;
      params.normalScale = new THREE.Vector2(0.55, 0.55);
    } else if (prof.tex === "brick") {
      params.map = tex.brickMap;
      params.normalMap = tex.brickNorm;
      params.normalScale = new THREE.Vector2(0.85, 0.85);
    } else if (prof.tex === "wood") {
      params.map = tex.woodMap;
      params.normalMap = tex.woodNorm;
      params.normalScale = new THREE.Vector2(0.6, 0.6);
    } else if (prof.tex === "stone") {
      params.map = tex.stoneMap;
      params.normalMap = tex.stoneNorm;
      params.normalScale = new THREE.Vector2(0.55, 0.55);
    } else if (prof.tex === "sand") {
      params.normalMap = tex.sandNorm;
      params.normalScale = new THREE.Vector2(0.4, 0.4);
    } else if (prof.tex === "water") {
      params.normalMap = tex.waterNorm;
      params.normalScale = new THREE.Vector2(0.65, 0.65);
    }

    const m = new THREE.MeshStandardMaterial(params);
    m.userData._pbr = {
      kind: prof.kind,
      baseRoughness: prof.roughness,
      norm: params.normalMap || null,
      detailMap: (!B.tex && params.map) ? params.map : null,
    };
    trackedMats.push(m);
    applyMatQuality(m);
    return m;
  }

  function applyMatQuality(m) {
    const u = m.userData._pbr;
    if (!u) return;
    const useNormals = resolved !== "low";
    const wantNorm = useNormals ? u.norm : null;
    if (m.normalMap !== wantNorm) {
      m.normalMap = wantNorm;
      m.needsUpdate = true;
    }
    if (u.kind === "asphalt") {
      m.roughness = weather === "rain" ? 0.30 : u.baseRoughness;
      m.envMapIntensity = weather === "rain" ? 1.35 : 0.85;
    }
  }

  // ---- Layer 5: Gradient Sky Dome + Fly-Through Clouds ----
  const skyUniforms = {
    uZenith: { value: new THREE.Color("#2979d8") },
    uHorizon: { value: new THREE.Color("#bfe6ff") },
    uSunCol: { value: new THREE.Color("#fff5d0") },
    uSunDir: { value: new THREE.Vector3(0.48, 0.78, 0.32).normalize() },
    uNight: { value: 0.0 },
  };
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(150, 20, 14),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: skyUniforms,
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec3 vDir;
        uniform vec3 uZenith, uHorizon, uSunCol, uSunDir;
        uniform float uNight;
        void main() {
          float h = clamp(vDir.y, 0.0, 1.0);
          vec3 col = mix(uHorizon, uZenith, pow(h, 0.58));
          // Subtle below-horizon ground haze
          if (vDir.y < 0.0) {
            col = mix(uHorizon, uHorizon * 0.78, clamp(-vDir.y * 3.0, 0.0, 1.0));
          }
          // Sun disc + soft Mie halo
          float sd = max(dot(normalize(vDir), normalize(uSunDir)), 0.0);
          float halo = pow(sd, 10.0) * 0.36 * (1.0 - uNight * 0.85);
          float disc = smoothstep(0.9965, 0.9992, sd) * (1.0 - uNight);
          col += uSunCol * (halo + disc * 1.4);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
  );
  skyDome.renderOrder = -10;
  skyDome.frustumCulled = false;
  scene.add(skyDome);

  // Fluffy fly-through clouds (InstancedMesh of soft multi-puff clusters)
  const MAX_CLOUDS = 28;
  const PUFFS_PER_CLOUD = 5;
  const TOTAL_PUFFS = MAX_CLOUDS * PUFFS_PER_CLOUD;
  const cloudGeo = new THREE.IcosahedronGeometry(1, 1);
  const cloudMat = new THREE.MeshStandardMaterial({
    color: "#ffffff",
    roughness: 0.95,
    metalness: 0.0,
    transparent: true,
    opacity: 0.84,
    depthWrite: false,
  });
  const cloudInst = new THREE.InstancedMesh(cloudGeo, cloudMat, TOTAL_PUFFS);
  cloudInst.frustumCulled = false;
  scene.add(cloudInst);

  const cloudData = [];
  {
    const R = seededRng(777);
    for (let i = 0; i < MAX_CLOUDS; i++) {
      const cx = (R() - 0.5) * 240;
      const cy = 28 + R() * 16;
      const cz = (R() - 0.5) * 240;
      const sp = 0.45 + R() * 0.55;
      const puffs = [];
      for (let p = 0; p < PUFFS_PER_CLOUD; p++) {
        puffs.push({
          ox: (p === 0 ? 0 : (R() - 0.5) * 7.5),
          oy: (p === 0 ? 0.5 : (R() - 0.5) * 1.8),
          oz: (p === 0 ? 0 : (R() - 0.5) * 5.0),
          sx: 2.8 + R() * 2.6,
          sy: 1.4 + R() * 1.1,
          sz: 2.4 + R() * 2.2,
        });
      }
      cloudData.push({ x: cx, y: cy, z: cz, sp, puffs });
    }
  }
  const _dummy = new THREE.Object3D();
  let _cloudFrame = 0;
  function updateClouds(dt) {
    if (dt > 0 && (++_cloudFrame & 1)) return;
    const activeClouds = resolved === "low" ? 12 : resolved === "medium" ? 20 : MAX_CLOUDS;
    cloudInst.count = activeClouds * PUFFS_PER_CLOUD;
    let idx = 0;
    for (let i = 0; i < activeClouds; i++) {
      const c = cloudData[i];
      c.x += c.sp * dt;
      if (c.x > 130) c.x = -130;
      for (let p = 0; p < PUFFS_PER_CLOUD; p++) {
        const pf = c.puffs[p];
        _dummy.position.set(c.x + pf.ox, c.y + pf.oy, c.z + pf.oz);
        _dummy.scale.set(pf.sx, pf.sy, pf.sz);
        _dummy.rotation.set(0, 0, 0);
        _dummy.updateMatrix();
        cloudInst.setMatrixAt(idx++, _dummy.matrix);
      }
    }
    cloudInst.instanceMatrix.needsUpdate = true;
  }
  updateClouds(0);

  // ---- Layer 6: Soft Player-Following Shadows + Blob Shadows ----
  scene.add(sun.target);
  sun.shadow.bias = -0.0007;
  sun.shadow.normalBias = 0.045;
  sun.shadow.camera.near = 5;
  sun.shadow.camera.far = 160;

  // Radial-gradient soft blob shadow texture
  const blobTex = (() => {
    const c = document.createElement("canvas");
    c.width = 64; c.height = 64;
    const g = c.getContext("2d");
    const gr = g.createRadialGradient(32, 32, 4, 32, 32, 30);
    gr.addColorStop(0, "rgba(0,0,0,0.46)");
    gr.addColorStop(0.6, "rgba(0,0,0,0.18)");
    gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();
  const blobGeo = new THREE.PlaneGeometry(1, 1);
  blobGeo.rotateX(-Math.PI / 2);

  function mkBlob(baseSize) {
    const m = new THREE.Mesh(
      blobGeo,
      new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, opacity: 0.7 })
    );
    m.userData.baseSize = baseSize;
    m.renderOrder = 2;
    scene.add(m);
    return m;
  }

  const vehBlobs = VEH.map((v) => mkBlob(v.t === "plane" ? 6.2 : 4.2));
  const avBlob = mkBlob(1.65);

  function updateBlobs(ride) {
    for (let i = 0; i < VEH.length; i++) {
      const v = VEH[i];
      const b = vehBlobs[i];
      if (!v || !v.g.visible) { b.visible = false; continue; }
      const gy = groundTop(v.x, v.z);
      const alt = Math.max(0, v.y - gy);
      if (alt > 42) { b.visible = false; continue; }
      b.visible = true;
      const sc = b.userData.baseSize * (1 + alt * 0.045);
      b.scale.set(sc, 1, sc);
      b.position.set(v.x, gy + 0.06, v.z);
      b.material.opacity = Math.max(0.08, 0.78 * (1 - alt / 42));
    }
    if (av && av.g && av.g.visible && !ride) {
      const gy = groundTop(P.x, P.z);
      const alt = Math.max(0, P.y - gy);
      avBlob.visible = alt < 20;
      const sc = avBlob.userData.baseSize * (1 + alt * 0.06);
      avBlob.scale.set(sc, 1, sc);
      avBlob.position.set(P.x, gy + 0.06, P.z);
      avBlob.material.opacity = Math.max(0.1, 0.72 * (1 - alt / 20));
    } else {
      avBlob.visible = false;
    }
  }

  // ---- Layer 4: InstancedMesh Scenery (Horizon + In-World Props) ----
  const sceneryGroup = new THREE.Group();
  scene.add(sceneryGroup);
  const homeOnlyGroup = new THREE.Group();
  sceneryGroup.add(homeOnlyGroup);

  // Extended grassy ground skirt around the 128x128 voxel playfield so the world feels vast
  const skirtMat = new THREE.MeshStandardMaterial({
    color: "#5aa038",
    map: tex.grassMap,
    normalMap: tex.grassNorm,
    normalScale: new THREE.Vector2(0.4, 0.4),
    roughness: 0.9,
    metalness: 0.0,
  });
  skirtMat.userData._pbr = { kind: "foliage", baseRoughness: 0.9, norm: tex.grassNorm, detailMap: tex.grassMap };
  trackedMats.push(skirtMat);
  tex.grassMap.repeat.set(1, 1);

  const skirtGroup = new THREE.Group();
  const skirtStrips = [
    [320, 96, 0, -112],
    [320, 96, 0, 112],
    [96, 128, -112, 0],
    [96, 128, 112, 0],
  ];
  for (const [w, d, x, z] of skirtStrips) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), skirtMat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.98, z);
    m.receiveShadow = true;
    skirtGroup.add(m);
  }
  sceneryGroup.add(skirtGroup);

  // Outer-rim Instanced Trees (trunks + layered crowns, up to 480 trees!)
  const MAX_TREES = 480;
  const trunkGeo = new THREE.CylinderGeometry(0.24, 0.36, 2.6, 7);
  trunkGeo.translate(0, 1.3, 0);
  const crownGeo = new THREE.ConeGeometry(1.75, 4.4, 7);
  crownGeo.translate(0, 4.1, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ color: "#6d4c41", roughness: 0.88, metalness: 0.0 });
  const crownMat = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.84, metalness: 0.0 });
  const instTrunks = new THREE.InstancedMesh(trunkGeo, trunkMat, MAX_TREES);
  const instCrowns = new THREE.InstancedMesh(crownGeo, crownMat, MAX_TREES);
  instTrunks.castShadow = true;
  instCrowns.castShadow = true;
  instCrowns.receiveShadow = true;
  sceneryGroup.add(instTrunks, instCrowns);

  {
    const R = seededRng(909);
    const greens = ["#2e7d32", "#388e3c", "#43a047", "#33691e", "#4caf50"].map((c) => new THREE.Color(c));
    let n = 0;
    let tries = 0;
    while (n < MAX_TREES && tries < 3000) {
      tries++;
      const ang = R() * Math.PI * 2;
      const rad = 68 + R() * 58;
      const x = Math.cos(ang) * rad;
      const z = Math.sin(ang) * rad;
      if (Math.abs(x) < OX + 3 && Math.abs(z) < OZ + 3) continue;
      const sc = 0.78 + R() * 0.72;
      _dummy.position.set(x, 0.96, z);
      _dummy.rotation.set(0, R() * Math.PI * 2, 0);
      _dummy.scale.set(sc, sc * (0.88 + R() * 0.35), sc);
      _dummy.updateMatrix();
      instTrunks.setMatrixAt(n, _dummy.matrix);
      instCrowns.setMatrixAt(n, _dummy.matrix);
      instCrowns.setColorAt(n, greens[Math.floor(R() * greens.length)]);
      n++;
    }
    instTrunks.instanceMatrix.needsUpdate = true;
    instCrowns.instanceMatrix.needsUpdate = true;
    if (instCrowns.instanceColor) instCrowns.instanceColor.needsUpdate = true;
  }

  // Outer-rim Instanced Suburban Houses (walls + pitched roofs, up to 56 houses!)
  const MAX_HOUSES = 56;
  const hWallGeo = new THREE.BoxGeometry(5.2, 3.4, 4.4);
  hWallGeo.translate(0, 1.7, 0);
  const hRoofGeo = new THREE.ConeGeometry(4.0, 2.2, 4);
  hRoofGeo.rotateY(Math.PI / 4);
  hRoofGeo.translate(0, 4.5, 0);
  const hWallMat = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.72, metalness: 0.04 });
  const hRoofMat = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.78, metalness: 0.04 });
  const instHWalls = new THREE.InstancedMesh(hWallGeo, hWallMat, MAX_HOUSES);
  const instHRoofs = new THREE.InstancedMesh(hRoofGeo, hRoofMat, MAX_HOUSES);
  instHWalls.castShadow = true;
  instHWalls.receiveShadow = true;
  instHRoofs.castShadow = true;
  homeOnlyGroup.add(instHWalls, instHRoofs);

  {
    const R = seededRng(1111);
    const wallCols = ["#f5e6d3", "#e8d5b7", "#d7ccc8", "#fff3e0", "#cfd8dc", "#f8bbd0", "#c8e6c9"].map((c) => new THREE.Color(c));
    const roofCols = ["#b71c1c", "#4e342e", "#37474f", "#1565c0", "#6d4c41", "#bf360c"].map((c) => new THREE.Color(c));
    let n = 0;
    let tries = 0;
    while (n < MAX_HOUSES && tries < 1000) {
      tries++;
      const ang = R() * Math.PI * 2;
      const rad = 74 + R() * 34;
      const x = Math.cos(ang) * rad;
      const z = Math.sin(ang) * rad;
      if (Math.abs(x) < OX + 8 && Math.abs(z) < OZ + 8) continue;
      const sc = 0.85 + R() * 0.4;
      _dummy.position.set(x, 0.98, z);
      _dummy.rotation.set(0, Math.floor(R() * 4) * (Math.PI / 2), 0);
      _dummy.scale.set(sc, sc, sc);
      _dummy.updateMatrix();
      instHWalls.setMatrixAt(n, _dummy.matrix);
      instHRoofs.setMatrixAt(n, _dummy.matrix);
      instHWalls.setColorAt(n, wallCols[Math.floor(R() * wallCols.length)]);
      instHRoofs.setColorAt(n, roofCols[Math.floor(R() * roofCols.length)]);
      n++;
    }
    instHWalls.instanceMatrix.needsUpdate = true;
    instHRoofs.instanceMatrix.needsUpdate = true;
    if (instHWalls.instanceColor) instHWalls.instanceColor.needsUpdate = true;
    if (instHRoofs.instanceColor) instHRoofs.instanceColor.needsUpdate = true;
  }

  // In-world Instanced Wildflowers / Grass Tufts, Streetlamps, and Parked Cars
  let instFlowers = null;
  let instLampPoles = null;
  let instLampGlobes = null;
  let lampGlobeMat = null;
  let instCarBodies = null;
  let instCarCabins = null;
  let instCarWheels = null;

  function buildInWorldProps() {
    // Clear previous if rebuilt
    for (const old of [instFlowers, instLampPoles, instLampGlobes, instCarBodies, instCarCabins, instCarWheels]) {
      if (old) { homeOnlyGroup.remove(old); old.geometry.dispose(); }
    }
    const R = seededRng(2026);

    // 1. Wildflowers & grass tufts on open grass blocks
    const flowerPts = [];
    for (let t = 0; t < 1600 && flowerPts.length < 220; t++) {
      const x = Math.floor((R() - 0.5) * (OX * 2 - 8));
      const z = Math.floor((R() - 0.5) * (OZ * 2 - 8));
      if (get(x, 0, z) === 1 && get(x, 1, z) === 0 && get(x, 2, z) === 0) {
        flowerPts.push([x + 0.2 + R() * 0.6, 1.0, z + 0.2 + R() * 0.6, 0.75 + R() * 0.6]);
      }
    }
    if (flowerPts.length) {
      const fGeo = new THREE.DodecahedronGeometry(0.18, 0);
      fGeo.translate(0, 0.16, 0);
      const fMat = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.75 });
      instFlowers = new THREE.InstancedMesh(fGeo, fMat, flowerPts.length);
      const fCols = ["#ffeb3b", "#ff7043", "#f06292", "#ffffff", "#81c784", "#ba68c8"].map((c) => new THREE.Color(c));
      flowerPts.forEach(([x, y, z, sc], i) => {
        _dummy.position.set(x, y, z);
        _dummy.scale.set(sc, sc * 1.15, sc);
        _dummy.rotation.set(0, R() * Math.PI, 0);
        _dummy.updateMatrix();
        instFlowers.setMatrixAt(i, _dummy.matrix);
        instFlowers.setColorAt(i, fCols[Math.floor(R() * fCols.length)]);
      });
      instFlowers.instanceMatrix.needsUpdate = true;
      if (instFlowers.instanceColor) instFlowers.instanceColor.needsUpdate = true;
      homeOnlyGroup.add(instFlowers);
    }

    // 2. Streetlamps along grass shoulders next to asphalt roads
    const lampPts = [];
    for (let x = -54; x <= 54; x += 12) {
      for (let z = -54; z <= 54; z += 12) {
        if (lampPts.length >= 24) break;
        // Avoid airport runway & workshop area
        if (x < -34 && z < -28) continue;
        if (get(x, 0, z) === 1 && get(x, 1, z) === 0 && get(x, 2, z) === 0) {
          const nearRoad = get(x + 1, 0, z) === 28 || get(x - 1, 0, z) === 28 || get(x, 0, z + 1) === 28 || get(x, 0, z - 1) === 28;
          if (nearRoad) lampPts.push([x + 0.5, 1.0, z + 0.5]);
        }
      }
    }
    if (lampPts.length) {
      const pGeo = new THREE.CylinderGeometry(0.08, 0.12, 3.6, 7);
      pGeo.translate(0, 1.8, 0);
      const gGeo = new THREE.SphereGeometry(0.24, 10, 8);
      gGeo.translate(0, 3.7, 0);
      const pMat = new THREE.MeshStandardMaterial({ color: "#37474f", roughness: 0.4, metalness: 0.75 });
      lampGlobeMat = new THREE.MeshStandardMaterial({
        color: "#fff8e1",
        emissive: "#ffd54f",
        emissiveIntensity: 0.45,
        roughness: 0.2,
      });
      instLampPoles = new THREE.InstancedMesh(pGeo, pMat, lampPts.length);
      instLampGlobes = new THREE.InstancedMesh(gGeo, lampGlobeMat, lampPts.length);
      instLampPoles.castShadow = true;
      lampPts.forEach(([x, y, z], i) => {
        _dummy.position.set(x, y, z);
        _dummy.scale.set(1, 1, 1);
        _dummy.rotation.set(0, 0, 0);
        _dummy.updateMatrix();
        instLampPoles.setMatrixAt(i, _dummy.matrix);
        instLampGlobes.setMatrixAt(i, _dummy.matrix);
      });
      instLampPoles.instanceMatrix.needsUpdate = true;
      instLampGlobes.instanceMatrix.needsUpdate = true;
      homeOnlyGroup.add(instLampPoles, instLampGlobes);
    }

    // 3. Cute low-poly parked cars on safe open asphalt spots (away from spawn, airport, workshop)
    const carPts = [];
    for (let x = -30; x <= 50; x += 14) {
      for (let z = -30; z <= 50; z += 16) {
        if (carPts.length >= 8) break;
        if (Math.hypot(x, z) < 12) continue;
        if (x < -28 && z < -24) continue;
        if (get(x, 0, z) === 28 && get(x, 1, z) === 0 && get(x + 1, 0, z) === 28 && get(x + 1, 1, z) === 0) {
          const alongX = get(x + 2, 0, z) === 28;
          carPts.push([x + 0.5, 1.0, z + 0.5, alongX ? Math.PI / 2 : 0]);
        }
      }
    }
    if (carPts.length) {
      const bGeo = new THREE.BoxGeometry(1.45, 0.55, 2.7);
      bGeo.translate(0, 0.52, 0);
      const cGeo = new THREE.BoxGeometry(1.22, 0.48, 1.35);
      cGeo.translate(0, 1.0, -0.1);
      const wGeo = new THREE.CylinderGeometry(0.26, 0.26, 1.56, 10);
      wGeo.rotateZ(Math.PI / 2);

      const bMat = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.26, metalness: 0.22 });
      const cMat = new THREE.MeshStandardMaterial({ color: "#90caf9", roughness: 0.08, metalness: 0.2, envMapIntensity: 1.6 });
      const wMat = new THREE.MeshStandardMaterial({ color: "#212121", roughness: 0.9, metalness: 0.05 });

      instCarBodies = new THREE.InstancedMesh(bGeo, bMat, carPts.length);
      instCarCabins = new THREE.InstancedMesh(cGeo, cMat, carPts.length);
      instCarWheels = new THREE.InstancedMesh(wGeo, wMat, carPts.length * 2);
      instCarBodies.castShadow = true;
      instCarBodies.receiveShadow = true;
      instCarCabins.castShadow = true;

      const carCols = ["#e53935", "#1e88e5", "#fdd835", "#43a047", "#fb8c00", "#8e24aa", "#00acc1", "#ec407a"].map((c) => new THREE.Color(c));
      carPts.forEach(([x, y, z, rot], i) => {
        _dummy.position.set(x, y, z);
        _dummy.rotation.set(0, rot, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        instCarBodies.setMatrixAt(i, _dummy.matrix);
        instCarCabins.setMatrixAt(i, _dummy.matrix);
        instCarBodies.setColorAt(i, carCols[i % carCols.length]);
        for (let w = 0; w < 2; w++) {
          const dz = w === 0 ? 0.82 : -0.82;
          _dummy.position.set(x + Math.sin(rot) * dz, y + 0.26, z + Math.cos(rot) * dz);
          _dummy.rotation.set(0, rot, 0);
          _dummy.updateMatrix();
          instCarWheels.setMatrixAt(i * 2 + w, _dummy.matrix);
        }
      });
      instCarBodies.instanceMatrix.needsUpdate = true;
      instCarCabins.instanceMatrix.needsUpdate = true;
      instCarWheels.instanceMatrix.needsUpdate = true;
      if (instCarBodies.instanceColor) instCarBodies.instanceColor.needsUpdate = true;
      homeOnlyGroup.add(instCarBodies, instCarCabins, instCarWheels);
    }
    applySceneryCounts();
  }

  function applySceneryCounts() {
    const f = resolved === "low" ? 0.35 : resolved === "medium" ? 0.72 : 1.0;
    instTrunks.count = Math.round(MAX_TREES * f);
    instCrowns.count = Math.round(MAX_TREES * f);
    instHWalls.count = Math.round(MAX_HOUSES * f);
    instHRoofs.count = Math.round(MAX_HOUSES * f);
    if (instFlowers) instFlowers.count = Math.round(instFlowers.geometry ? 220 * f : 0);
  }

  // ---- Layer 9: Gentle Rain Particles ----
  const MAX_RAIN = 700;
  const rainPos = new Float32Array(MAX_RAIN * 6);
  const rainGeo = new THREE.BufferGeometry();
  {
    const R = seededRng(555);
    for (let i = 0; i < MAX_RAIN; i++) {
      const rx = (R() - 0.5) * 70;
      const ry = R() * 34;
      const rz = (R() - 0.5) * 70;
      const b = i * 6;
      rainPos[b] = rx; rainPos[b + 1] = ry; rainPos[b + 2] = rz;
      rainPos[b + 3] = rx - 0.12; rainPos[b + 4] = ry - 1.1; rainPos[b + 5] = rz;
    }
  }
  rainGeo.setAttribute("position", new THREE.BufferAttribute(rainPos, 3));
  const rainMat = new THREE.LineBasicMaterial({ color: "#cfe9ff", transparent: true, opacity: 0.42 });
  const rainLines = new THREE.LineSegments(rainGeo, rainMat);
  rainLines.visible = false;
  rainLines.frustumCulled = false;
  scene.add(rainLines);

  function updateRain(dt) {
    const showRain = weather === "rain" && resolved !== "low";
    rainLines.visible = showRain;
    if (!showRain) return;
    const count = resolved === "high" ? MAX_RAIN : Math.floor(MAX_RAIN * 0.55);
    rainGeo.setDrawRange(0, count * 2);
    rainLines.position.set(cam.position.x, 0, cam.position.z);
    const arr = rainGeo.attributes.position.array;
    const fall = dt * 28;
    for (let i = 0; i < count; i++) {
      const b = i * 6;
      arr[b + 1] -= fall;
      arr[b + 4] -= fall;
      if (arr[b + 1] < 0) {
        const top = 28 + (i % 9);
        arr[b + 1] = top;
        arr[b + 4] = top - 1.1;
      }
    }
    rainGeo.attributes.position.needsUpdate = true;
  }

  // ---- Layer 9: Optional Selective Bloom (High Quality only) ----
  let composer = null;
  let bloomPass = null;
  let bloomLoading = false;

  async function ensureBloom() {
    if (composer || bloomLoading) return;
    bloomLoading = true;
    try {
      const [ecMod, rpMod, bpMod, opMod] = await Promise.all([
        import("three/addons/postprocessing/EffectComposer.js"),
        import("three/addons/postprocessing/RenderPass.js"),
        import("three/addons/postprocessing/UnrealBloomPass.js"),
        import("three/addons/postprocessing/OutputPass.js"),
      ]);
      const c = new ecMod.EffectComposer(ren);
      c.addPass(new rpMod.RenderPass(scene, cam));
      const bp = new bpMod.UnrealBloomPass(
        new THREE.Vector2(Math.max(1, innerWidth), Math.max(1, innerHeight)),
        0.28, // gentle kid-friendly bloom strength
        0.42, // radius
        0.86  // high threshold so daylight sky/blocks stay crisp
      );
      c.addPass(bp);
      c.addPass(new opMod.OutputPass());
      composer = c;
      bloomPass = bp;
      onResize(innerWidth, innerHeight);
    } catch (e) {
      // Graceful fallback if postprocessing addons fail to load
      composer = null;
    } finally {
      bloomLoading = false;
    }
  }

  // ---- Apply Quality Tier ----
  function applyQuality() {
    const rawDpr = window.devicePixelRatio || 1;
    const cap = resolved === "low" ? 1.0 : resolved === "medium" ? 1.5 : 2.0;
    const dpr = window.RCA_DPR ? Math.min(cap, window.RCA_DPR(cap)) : Math.min(cap, rawDpr);
    ren.setPixelRatio(dpr);

    // PMREM environment
    scene.environment = resolved === "low" ? null : envRT.texture;

    // Shadows
    const shOn = resolved !== "low";
    ren.shadowMap.enabled = shOn;
    ren.shadowMap.type = THREE.PCFSoftShadowMap;
    sun.castShadow = shOn;
    if (shOn) {
      const sz = resolved === "high" ? 2048 : 1024;
      const fr = resolved === "high" ? 48 : 36;
      if (sun.shadow.mapSize.width !== sz) {
        sun.shadow.mapSize.set(sz, sz);
        if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
      }
      sun.shadow.camera.left = -fr;
      sun.shadow.camera.right = fr;
      sun.shadow.camera.top = fr;
      sun.shadow.camera.bottom = -fr;
      sun.shadow.camera.updateProjectionMatrix();
    }

    // Materials & Scenery
    for (const m of trackedMats) applyMatQuality(m);
    applySceneryCounts();
    updateClouds(0);

    // Texture anisotropy
    const aniso = resolved === "high" ? Math.min(8, ren.capabilities.getMaxAnisotropy()) : resolved === "medium" ? 2 : 1;
    for (const k in tex) if (tex[k]) tex[k].anisotropy = aniso;

    // Bloom on High
    if (resolved === "high") ensureBloom();

    // Update UI badges if present
    syncSettingsUI();
  }

  const _whiteCol = new THREE.Color("#ffffff");
  const _fallbackBg = new THREE.Color("#87ceeb");
  const _hsl = { h: 0, s: 0, l: 0 };
  function applyWeatherLighting(away, realm) {
    // Respect survival night/dusk or special realms by reading scene.background luminance
    const bg = scene.background instanceof THREE.Color ? scene.background : _fallbackBg;
    bg.getHSL(_hsl);
    const hsl = _hsl;
    const isCustomSky = !!realm || hsl.l < 0.48;

    if (isCustomSky) {
      skyUniforms.uZenith.value.copy(bg).multiplyScalar(0.68);
      skyUniforms.uHorizon.value.copy(bg).lerp(_whiteCol, 0.25);
      skyUniforms.uNight.value = hsl.l < 0.36 ? 0.85 : 0.2;
      cloudMat.color.copy(bg).lerp(_whiteCol, 0.55);
      if (lampGlobeMat) lampGlobeMat.emissiveIntensity = hsl.l < 0.42 ? 1.8 : 0.45;
      return;
    }

    if (weather === "sunset") {
      skyUniforms.uZenith.value.set("#3a4b8c");
      skyUniforms.uHorizon.value.set("#ffb074");
      skyUniforms.uSunCol.value.set("#ffcf70");
      skyUniforms.uSunDir.value.set(0.75, 0.22, 0.42).normalize();
      skyUniforms.uNight.value = 0.08;
      sun.color.set("#ffbe76");
      sun.intensity = 1.25;
      hemi.color.set("#ffd8b0");
      hemi.groundColor.set("#5d6b43");
      hemi.intensity = 0.72;
      scene.fog.color.set("#f6b588");
      cloudMat.color.set("#ffd8be");
      if (lampGlobeMat) lampGlobeMat.emissiveIntensity = 1.75;
      if (bloomPass) bloomPass.strength = 0.36;
    } else if (weather === "rain") {
      skyUniforms.uZenith.value.set("#5c768d");
      skyUniforms.uHorizon.value.set("#b0c4d4");
      skyUniforms.uSunCol.value.set("#dce7f0");
      skyUniforms.uSunDir.value.set(0.42, 0.76, 0.32).normalize();
      skyUniforms.uNight.value = 0.45;
      sun.color.set("#d8e6f2");
      sun.intensity = 0.68;
      hemi.color.set("#cfdce6");
      hemi.groundColor.set("#4f6b47");
      hemi.intensity = 0.85;
      scene.fog.color.set("#a8bccb");
      cloudMat.color.set("#cfd8dc");
      if (lampGlobeMat) lampGlobeMat.emissiveIntensity = 1.2;
      if (bloomPass) bloomPass.strength = 0.26;
    } else {
      // Sunny (default crisp vibrant day)
      skyUniforms.uZenith.value.set("#2878d8");
      skyUniforms.uHorizon.value.set("#c2e7ff");
      skyUniforms.uSunCol.value.set("#fff7d6");
      skyUniforms.uSunDir.value.set(0.46, 0.78, 0.34).normalize();
      skyUniforms.uNight.value = 0.0;
      sun.color.set("#fff7e2");
      sun.intensity = 1.22;
      hemi.color.set("#e3f2fd");
      hemi.groundColor.set("#6da34d");
      hemi.intensity = 0.82;
      scene.fog.color.set("#b7e1fb");
      cloudMat.color.set("#ffffff");
      if (lampGlobeMat) lampGlobeMat.emissiveIntensity = 0.4;
      if (bloomPass) bloomPass.strength = 0.28;
    }
  }

  // ---- FPS Meter & Auto-Quality Probe ----
  let fpsFrames = 0;
  let fpsAccum = 0;
  let currentFps = 60;
  let probeFrames = 0;
  let probeStart = 0;
  let probeDone = prefs.mode !== "auto";

  function tickFps(nowMs) {
    fpsFrames++;
    if (fpsAccum === 0) fpsAccum = nowMs;
    const elapsed = nowMs - fpsAccum;
    if (elapsed >= 1000) {
      currentFps = Math.round((fpsFrames * 1000) / elapsed);
      fpsFrames = 0;
      fpsAccum = nowMs;
      const el = document.getElementById("gfxFpsVal");
      if (el) el.textContent = currentFps + " FPS";
    }

    // Auto-quality probe over frames 30..150 (~2-4 seconds after start)
    if (!probeDone && prefs.mode === "auto") {
      probeFrames++;
      if (probeFrames === 30) probeStart = nowMs;
      else if (probeFrames >= 150) {
        probeDone = true;
        const avg = (120 * 1000) / Math.max(1, nowMs - probeStart);
        if (resolved === "high" && avg < 24) {
          resolved = "medium";
          applyQuality();
        } else if (resolved === "medium" && avg < 16) {
          resolved = "low";
          applyQuality();
        }
      }
    }
  }

  // ---- Per-Frame Tick & Render ----
  function tick(dt, tSec, state) {
    const { ride, away, realm } = state;
    tickFps(performance.now());

    // Keep sky dome centered on camera
    skyDome.position.copy(cam.position);

    // Animate glossy water ripples
    if (resolved !== "low" && tex.waterNorm) {
      tex.waterNorm.offset.x = (tSec * 0.038) % 1;
      tex.waterNorm.offset.y = (tSec * 0.024) % 1;
    }

    // Update clouds, weather lighting, rain, and blobs
    updateClouds(dt);
    applyWeatherLighting(away, realm);
    updateRain(dt);
    updateBlobs(ride);

    // Toggle home-only scenery when visiting World Trip destinations or Realms
    homeOnlyGroup.visible = !away && !realm;
    skirtGroup.visible = !realm;
    instTrunks.visible = !realm;
    instCrowns.visible = !realm;

    // Player-following shadow camera (snapped to 1-unit grid to avoid shadow swimming)
    const fx = Math.round((ride ? ride.x : P.x));
    const fz = Math.round((ride ? ride.z : P.z));
    sun.target.position.set(fx, 1, fz);
    const sd = skyUniforms.uSunDir.value;
    sun.position.set(fx + sd.x * 68, 1 + sd.y * 68, fz + sd.z * 68);
  }

  function render() {
    if (resolved === "high" && composer) {
      composer.render();
    } else {
      ren.render(scene, cam);
    }
  }

  function onResize(w, h) {
    if (composer) {
      composer.setSize(w, h);
      if (bloomPass) bloomPass.resolution.set(w, h);
    }
  }

  function onChunkMesh(mesh, blockId) {
    const isTrans = blockId === 6 || blockId === 18 || blockId === 37 || blockId === 56;
    mesh.castShadow = !isTrans;
    mesh.receiveShadow = true;
  }

  // ---- Graphics Settings UI + Preview Badge ----
  function syncSettingsUI() {
    const ov = document.getElementById("gfxOv");
    if (!ov) return;
    ov.querySelectorAll("[data-gq]").forEach((b) => {
      b.classList.toggle("on", b.dataset.gq === prefs.mode);
    });
    ov.querySelectorAll("[data-gw]").forEach((b) => {
      b.classList.toggle("on", b.dataset.gw === weather);
    });
    const note = document.getElementById("gfxActiveNote");
    if (note) {
      const desc = {
        low: "Low — fast flat lighting, blob shadows, 1x sharpness (best for older phones)",
        medium: "Medium — PBR materials, normal maps, soft shadows, sky reflections, clouds",
        high: "High — full PBR, 2048px soft shadows, lush scenery, subtle glow bloom & rain",
      };
      note.textContent = (prefs.mode === "auto" ? "Auto picked: " : "Active: ") + desc[resolved];
    }
  }

  function mountUI() {
    const st = document.createElement("style");
    st.textContent = `
      #previewBadge{display:inline-flex;align-items:center;background:#111827;color:#ffe082;border:2px solid #ffca28;border-radius:999px;padding:3px 9px;font:bold 10px system-ui,sans-serif;letter-spacing:.3px;white-space:nowrap;align-self:center}
      #gfxOv .gRow{display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin:10px 0}
      #gfxOv .gBtn{padding:10px 14px;border:3px solid #000;border-radius:10px;background:#fff;color:#000;font:bold 13px system-ui,sans-serif;cursor:pointer;min-height:42px;box-shadow:0 2px 0 #000}
      #gfxOv .gBtn.on{background:#ffca28}
      #gfxActiveNote{font:12px/1.45 system-ui,sans-serif;color:#333;background:#f5f5f5;border-radius:8px;padding:8px 10px;margin:8px 0}
      #gfxFpsBadge{display:inline-block;background:#263238;color:#80cbc4;border-radius:8px;padding:3px 8px;font:bold 12px monospace;margin-left:6px}
    `;
    document.head.appendChild(st);

    // Small discreet Preview pill + Graphics button inside #top bar (never overlaps controls)
    const badge = document.createElement("span");
    badge.id = "previewBadge";
    badge.textContent = "✨ Preview";

    const topBar = document.getElementById("top");
    if (topBar) {
      topBar.appendChild(badge);
      const btn = document.createElement("button");
      btn.id = "btnGfx";
      btn.textContent = "⚙️ Graphics";
      btn.onclick = () => { syncSettingsUI(); ov.classList.remove("hidden"); };
      const helpBtn = document.getElementById("btnHelp");
      if (helpBtn) topBar.insertBefore(btn, helpBtn);
      else topBar.appendChild(btn);
    }

    // Settings overlay
    const ov = document.createElement("div");
    ov.id = "gfxOv";
    ov.className = "ov hidden";
    ov.innerHTML = `
      <div class="card2">
        <button class="ovClose" id="gfxClose">✖</button>
        <h3>⚙️ Graphics & Sky <span id="gfxFpsBadge"><span id="gfxFpsVal">-- FPS</span></span></h3>
        <div style="font:bold 12px system-ui;margin-top:6px">Quality Level</div>
        <div class="gRow">
          <button class="gBtn" data-gq="auto">✨ Auto</button>
          <button class="gBtn" data-gq="low">🟢 Low</button>
          <button class="gBtn" data-gq="medium">🟡 Medium</button>
          <button class="gBtn" data-gq="high">🔥 High</button>
        </div>
        <div id="gfxActiveNote"></div>
        <div style="font:bold 12px system-ui;margin-top:10px">Sky & Weather</div>
        <div class="gRow">
          <button class="gBtn" data-gw="sunny">☀️ Sunny</button>
          <button class="gBtn" data-gw="sunset">🌇 Sunset Glow</button>
          <button class="gBtn" data-gw="rain">🌧️ Gentle Rain</button>
        </div>
        <button class="go" id="gfxDone" style="margin-top:8px">👍 Done</button>
      </div>
    `;
    document.body.appendChild(ov);

    ov.querySelector("#gfxClose").onclick = () => ov.classList.add("hidden");
    ov.querySelector("#gfxDone").onclick = () => ov.classList.add("hidden");
    ov.querySelectorAll("[data-gq]").forEach((b) => {
      b.onclick = () => setQuality(b.dataset.gq);
    });
    ov.querySelectorAll("[data-gw]").forEach((b) => {
      b.onclick = () => setWeather(b.dataset.gw);
    });
    syncSettingsUI();
  }

  function setQuality(q) {
    if (!["auto", "low", "medium", "high"].includes(q)) return;
    prefs.mode = q;
    probeDone = q !== "auto";
    probeFrames = 0;
    resolved = q === "auto" ? detectHardwareTier(ren) : q;
    saveGraphicsPrefs(prefs);
    applyQuality();
  }

  function setWeather(w) {
    if (!["sunny", "sunset", "rain"].includes(w)) return;
    weather = w;
    prefs.weather = w;
    saveGraphicsPrefs(prefs);
    for (const m of trackedMats) applyMatQuality(m);
    syncSettingsUI();
  }

  mountUI();
  applyQuality();

  return {
    createBlockMaterial,
    onChunkMesh,
    buildInWorldProps,
    tick,
    render,
    onResize,
    setQuality,
    setWeather,
    getQuality: () => ({ mode: prefs.mode, resolved }),
    getWeather: () => weather,
    getStats: () => ({
      mode: prefs.mode,
      resolved,
      weather,
      fps: currentFps,
      dpr: ren.getPixelRatio(),
      shadows: ren.shadowMap.enabled,
      bloom: !!(resolved === "high" && composer),
      drawCalls: ren.info.render.calls,
      triangles: ren.info.render.triangles,
    }),
  };
}
