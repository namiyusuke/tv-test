import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const canvas = document.getElementById("app");

// ---- レンダラー ----
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
// renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.4; // 1.2〜1.6あたりで調整

// ---- シーン / カメラ ----
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x111318);

const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 100);
camera.position.set(0, 0.5, 6);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.target.set(0, -0.2, 0);

// ---- ライト ----
scene.add(new THREE.HemisphereLight(0xffffff, 0x222233, 1.0));
const key = new THREE.DirectionalLight(0xffffff, 2.0);
key.position.set(3, 4, 5);
scene.add(key);
const fill = new THREE.DirectionalLight(0x88aaff, 0.6);
fill.position.set(-4, 1, -2);
scene.add(fill);

// ---- 床 ----
const floor = new THREE.Mesh(
  new THREE.CircleGeometry(6, 64),
  new THREE.MeshStandardMaterial({ color: 0x1b1d22, roughness: 0.9 }),
);
floor.rotation.x = -Math.PI / 2;
floor.position.y = -1.6;
scene.add(floor);

// ── ラベルテクスチャ(CH 1 の放送内容) ─────────────────────────────
function makeLabelTexture() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 384;
  const x = c.getContext("2d");
  const g = x.createLinearGradient(0, 0, 0, 384);
  g.addColorStop(0, "#0b2733");
  g.addColorStop(1, "#071219");
  x.fillStyle = g;
  x.fillRect(0, 0, 512, 384);
  x.fillStyle = "#f2f7f8";
  x.textAlign = "center";
  x.textBaseline = "middle";
  x.font = '800 64px "Hiragino Kaku Gothic ProN", "Noto Sans JP", sans-serif';
  x.fillText("詳しくはこちら", 256, 178);
  x.fillStyle = "rgba(242,247,248,0.85)";
  x.fillRect(96, 226, 320, 5);
  x.font = '600 22px "Hiragino Kaku Gothic ProN", "Noto Sans JP", sans-serif';
  x.fillStyle = "rgba(242,247,248,0.6)";
  x.fillText("V I E W   M O R E", 256, 266);
  x.textAlign = "left";
  x.font = "700 26px ui-monospace, Consolas, monospace";
  x.fillStyle = "#7fe08f";
  x.fillText("CH 1", 30, 42);
  x.textAlign = "right";
  x.font = "700 20px ui-monospace, Consolas, monospace";
  x.fillStyle = "rgba(127,224,143,0.7)";
  x.fillText("AV", 482, 352);
  return new THREE.CanvasTexture(c);
}

// ── CRT シェーダーマテリアル ─────────────────────────────────────────
// tv.glb の display メッシュは Blender のボックス展開のため UV が 0..1 では
// ないので、頂点シェーダーでローカル座標から画面 UV(0..1)を作り直す。
const uniforms = {
  uTime: { value: 0 },
  uMin: { value: new THREE.Vector2() }, // display ローカル境界(左下)
  uSize: { value: new THREE.Vector2(1, 1) }, // display ローカル境界の大きさ
  uRes: { value: new THREE.Vector2(620, 465) }, // 蛍光体グリルの目の細かさ
  uOpenX: { value: 0 },
  uOpenY: { value: 0 },
  uGlow: { value: 0 },
  uSnow: { value: 0 },
  uBars: { value: 0 },
  uLabel: { value: 0 },
  uRoll: { value: 0 },
  uJit: { value: 0 },
  uDot: { value: 0 },
  uDotShape: { value: 1 },
  uDegauss: { value: 0 },
  uMouse: { value: new THREE.Vector2(0.5, 0.5) },
  uMouseOn: { value: 0 },
  uLabelTex: { value: makeLabelTexture() },
};

const screenMaterial = new THREE.ShaderMaterial({
  uniforms,
  vertexShader: /* glsl */ `
    uniform vec2 uMin;
    uniform vec2 uSize;
    varying vec2 vScreenUv;  // ローカル座標から作った 0..1 の画面 UV
    varying float vFace;     // 前面(法線 +Z)なら 1
    void main() {
      vScreenUv = (position.xy - uMin) / uSize;
      vFace = smoothstep(0.55, 0.85, normal.z);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    precision highp float;
    varying vec2 vScreenUv;
    varying float vFace;

    uniform vec2  uRes;
    uniform float uTime;
    uniform float uOpenX;
    uniform float uOpenY;
    uniform float uGlow;
    uniform float uSnow;
    uniform float uBars;
    uniform float uLabel;
    uniform float uRoll;
    uniform float uJit;
    uniform float uDot;
    uniform float uDotShape;
    uniform float uDegauss;
    uniform vec2  uMouse;
    uniform float uMouseOn;
    uniform sampler2D uLabelTex;

    float hash(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    vec3 barsPattern(vec2 uv) {
      float i = floor(clamp(uv.x, 0.0, 0.999) * 7.0);
      vec3 c =
        (i < 0.5) ? vec3(0.75) :
        (i < 1.5) ? vec3(0.75, 0.75, 0.0) :
        (i < 2.5) ? vec3(0.0, 0.75, 0.75) :
        (i < 3.5) ? vec3(0.0, 0.75, 0.0) :
        (i < 4.5) ? vec3(0.75, 0.0, 0.75) :
        (i < 5.5) ? vec3(0.75, 0.0, 0.0) : vec3(0.0, 0.0, 0.75);
      if (uv.y < 0.25) {
        float g = floor(clamp(uv.x, 0.0, 0.999) * 5.0) / 4.0;
        c = vec3(g * 0.8);
      }
      return c;
    }

    void main() {
      vec2 baseUv = vScreenUv;
      vec3 glass = vec3(0.030, 0.033, 0.036);

      // 前面以外(背面・側面)は暗いガラス面のみ
      if (vFace < 0.01) { gl_FragColor = vec4(glass * 0.4, 1.0); return; }

      // ── 1. バレル歪曲 ──
      vec2 c = baseUv - 0.5;
      float r2 = dot(c, c);
      c *= 1.0 + 0.22 * r2;
      vec2 suv = c + 0.5;

      // 画面マスク(角の丸い管面)
      vec2 q = abs(suv - 0.5) - vec2(0.485);
      float sd = length(max(q + 0.06, 0.0)) - 0.06;
      float mask = smoothstep(0.0, -0.006, sd);
      if (mask < 0.001) { gl_FragColor = vec4(glass * vFace, 1.0); return; }

      // ── 2. 開口エンベロープ ──
      vec2 oc = (suv - 0.5) / vec2(max(uOpenX, 1e-3), max(uOpenY, 1e-3)) + 0.5;
      float inOpen = smoothstep(0.0, 0.006, oc.x) * smoothstep(1.0, 0.994, oc.x)
                   * smoothstep(0.0, 0.006, oc.y) * smoothstep(1.0, 0.994, oc.y);

      // ── 3. コンテンツ座標 ──
      vec2 cuv = oc;
      cuv += vec2(sin(cuv.y * 24.0 + uTime * 26.0),
                  sin(cuv.x * 21.0 - uTime * 23.0)) * 0.018 * uDegauss;
      cuv.y = fract(cuv.y + uRoll);
      float row = floor(cuv.y * 240.0);
      cuv.x += (hash(vec2(row, floor(uTime * 90.0))) - 0.5) * 0.014 * uJit;

      vec2 md = suv - uMouse;
      float mstr = exp(-dot(md, md) * 60.0) * uMouseOn;

      // ── 4. コンテンツ合成 ──
      vec3 col = vec3(0.0);
      if (uSnow > 0.001) {
        float n = hash(cuv * vec2(340.0, 255.0) + floor(uTime * 60.0));
        col += vec3(n) * uSnow;
      }
      if (uBars > 0.001) col += barsPattern(cuv) * uBars;
      if (uLabel > 0.001) {
        vec2 ab = vec2(0.0022, 0.0) * (1.0 + uDegauss * 8.0) + md * mstr * 0.06;
        vec3 lab;
        lab.r = texture2D(uLabelTex, cuv + ab).r;
        lab.g = texture2D(uLabelTex, cuv).g;
        lab.b = texture2D(uLabelTex, cuv - ab).b;
        lab += texture2D(uLabelTex, cuv - vec2(0.018, 0.0)).rgb * 0.14;
        col += lab * uLabel;
      }

      // ── 5. 走査線 & インターレースちらつき ──
      float scan = 0.76 + 0.24 * sin(cuv.y * 240.0 * 3.14159);
      scan *= 1.0 + 0.03 * sin(uTime * 60.0 + cuv.y * 240.0 * 3.14159);
      col *= scan;

      col = mix(vec3(1.7, 1.6, 1.45), col, smoothstep(0.0, 0.28, uOpenY));
      col *= inOpen;

      // ── 6. 残光 ──
      vec2 dc = suv - 0.5;
      float ax = mix(60.0, 900.0, uDotShape);
      float ay = mix(5000.0, 900.0, uDotShape);
      col += vec3(1.0, 0.97, 0.88) * uDot * exp(-(dc.x * dc.x * ax + dc.y * dc.y * ay));

      col *= 1.0 + uGlow;

      // ── 7. RGB アパーチャグリル(画面 UV 基準で表面に固定) ──
      float gx = mod(floor(baseUv.x * uRes.x), 3.0);
      vec3 grille = (gx < 0.5) ? vec3(1.12, 0.86, 0.86)
                  : (gx < 1.5) ? vec3(0.86, 1.12, 0.86)
                               : vec3(0.86, 0.86, 1.12);
      col *= grille;

      // ── 8. 管面の素の色 + ビネット + ガラス反射 ──
      col += glass;
      col *= 1.0 - 0.85 * pow(min(length(c) * 1.25, 1.0), 3.0);
      float refl = smoothstep(0.55, 0.0, distance(baseUv, vec2(0.26, 0.78))) * 0.05;
      refl += smoothstep(0.06, 0.0, abs((baseUv.y - 1.35 * baseUv.x) - 0.12)) * 0.02;
      col += refl;

      gl_FragColor = vec4(col * vFace, 1.0);
    }
  `,
});

// ── 状態 ─────────────────────────────────────────────────────────
const state = {
  on: false,
  tSwitch: 0,
  powerCount: 0,
  rollPos: 0,
  degauss: 0,
};

let displayMesh = null;

// ── モデル読み込み ─────────────────────────────────────────────────
new GLTFLoader().load(
  "/tv.glb",
  (gltf) => {
    const display = gltf.scene.getObjectByName("display");
    if (display) {
      display.material = screenMaterial;
      display.geometry.computeBoundingBox();
      const bb = display.geometry.boundingBox;
      uniforms.uMin.value.set(bb.min.x, bb.min.y);
      uniforms.uSize.value.set(bb.max.x - bb.min.x, bb.max.y - bb.min.y);
      displayMesh = display;
    } else {
      console.warn("display メッシュが見つかりませんでした");
    }
    // GLB の暗いベース色を底上げ(display は自前シェーダーなので除外)
    gltf.scene.traverse((o) => {
      if (o.isMesh && o.name !== "display" && o.material?.color) {
        o.material.color.multiplyScalar(2);
      }
    });
    scene.add(gltf.scene);
  },
  undefined,
  (err) => console.error("tv.glb の読み込みに失敗:", err),
);

// ── hover = 電源(レイキャスト) / クリック = 消磁 ──────────────────
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
let pointerInside = false;

function pickDisplay(e) {
  if (!displayMesh) return null;
  const r = canvas.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const hit = raycaster.intersectObject(displayMesh, false)[0];
  return hit ?? null;
}

function localUvFromHit(hit) {
  // 交点(ワールド)→ display ローカル → 画面 UV(0..1)
  const p = displayMesh.worldToLocal(hit.point.clone());
  return {
    x: (p.x - uniforms.uMin.value.x) / uniforms.uSize.value.x,
    y: (p.y - uniforms.uMin.value.y) / uniforms.uSize.value.y,
  };
}

canvas.addEventListener("pointermove", (e) => {
  const hit = pickDisplay(e);
  if (hit) {
    pointerInside = true;
    setPower(true);
    const uv = localUvFromHit(hit);
    uniforms.uMouse.value.set(uv.x, uv.y);
  } else if (pointerInside) {
    pointerInside = false;
    setPower(false);
  }
});
canvas.addEventListener("pointerleave", () => {
  if (pointerInside) {
    pointerInside = false;
    setPower(false);
  }
});
canvas.addEventListener("pointerdown", (e) => {
  unlockAudio();
  const hit = pickDisplay(e);
  if (hit && state.on) {
    state.degauss = 1;
    sndDegauss();
  }
});

function setPower(on) {
  if (state.on === on) return;
  state.on = on;
  state.tSwitch = performance.now() / 1000;
  if (on) {
    state.powerCount++;
    state.rollPos = Math.random();
    sndPowerOn();
  } else {
    sndPowerOff();
  }
}

// ── イージング ──
const clamp01 = (x) => Math.min(Math.max(x, 0), 1);
const easeOut = (x) => 1 - Math.pow(1 - clamp01(x), 3);
const easeIn = (x) => Math.pow(clamp01(x), 2);
const smooth = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

// ── サウンド(トグルで解禁) ────────────────────────────────────────
let actx = null,
  soundOn = false;
let humGain = null,
  whineGain = null,
  staticGain = null;

const soundBtn = document.getElementById("soundToggle");
soundBtn.addEventListener("click", () => {
  unlockAudio();
  soundOn = !soundOn;
  if (soundOn) actx.resume();
  soundBtn.classList.toggle("on", soundOn);
  soundBtn.textContent = soundOn ? "🔊 音 ON" : "🔈 音を出す（ブーン / ザー / プツン）";
});

function unlockAudio() {
  if (actx) return;
  actx = new (window.AudioContext || window.webkitAudioContext)();

  const hum = actx.createOscillator();
  hum.type = "sine";
  hum.frequency.value = 100;
  humGain = actx.createGain();
  humGain.gain.value = 0;
  hum.connect(humGain);
  humGain.connect(actx.destination);
  hum.start();

  const whine = actx.createOscillator();
  whine.type = "sine";
  whine.frequency.value = 15734;
  whineGain = actx.createGain();
  whineGain.gain.value = 0;
  whine.connect(whineGain);
  whineGain.connect(actx.destination);
  whine.start();

  const len = actx.sampleRate * 1.5;
  const buf = actx.createBuffer(1, len, actx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const noise = actx.createBufferSource();
  noise.buffer = buf;
  noise.loop = true;
  staticGain = actx.createGain();
  staticGain.gain.value = 0;
  noise.connect(staticGain);
  staticGain.connect(actx.destination);
  noise.start();
}
function sndPowerOn() {
  if (!actx || !soundOn) return;
  const t = actx.currentTime;
  const o = actx.createOscillator();
  o.type = "sine";
  o.frequency.setValueAtTime(65, t);
  o.frequency.exponentialRampToValueAtTime(40, t + 0.12);
  const g = actx.createGain();
  g.gain.setValueAtTime(0.14, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
  o.connect(g);
  g.connect(actx.destination);
  o.start(t);
  o.stop(t + 0.18);
}
function sndPowerOff() {
  if (!actx || !soundOn) return;
  const t = actx.currentTime;
  const o = actx.createOscillator();
  o.type = "square";
  o.frequency.setValueAtTime(340, t);
  o.frequency.exponentialRampToValueAtTime(50, t + 0.07);
  const g = actx.createGain();
  g.gain.setValueAtTime(0.07, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
  o.connect(g);
  g.connect(actx.destination);
  o.start(t);
  o.stop(t + 0.1);
}
function sndDegauss() {
  if (!actx || !soundOn) return;
  const t = actx.currentTime;
  const o = actx.createOscillator();
  o.type = "sawtooth";
  o.frequency.setValueAtTime(55, t);
  const lfo = actx.createOscillator();
  lfo.frequency.value = 9;
  const lfoG = actx.createGain();
  lfoG.gain.value = 14;
  lfo.connect(lfoG);
  lfoG.connect(o.frequency);
  const g = actx.createGain();
  g.gain.setValueAtTime(0.16, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
  o.connect(g);
  g.connect(actx.destination);
  o.start(t);
  lfo.start(t);
  o.stop(t + 0.55);
  lfo.stop(t + 0.55);
}

// ── リサイズ ──
window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ── ループ: エンベロープ計算 → uniform 反映 ────────────────────────
let prevT = performance.now() / 1000;

renderer.setAnimationLoop(() => {
  const now = performance.now() / 1000;
  const dt = Math.min(now - prevT, 0.05);
  prevT = now;
  const e = now - state.tSwitch;

  let openX = 0,
    openY = 0,
    glow = 0,
    snow = 0,
    bars = 0,
    label = 0;
  let jit = 0,
    dot = 0,
    dotShape = 1;

  if (state.on) {
    // ── 点灯: 輝点 → 水平線 → 垂直展開 ──
    openX = easeOut(e / 0.14);
    openY = 0.02 + easeOut((e - 0.1) / 0.38) * 0.98;
    glow = Math.exp(-e * 3.2) * 1.5;

    snow = 1.0 - smooth(0.9, 1.5, e) + 0.05;
    bars = smooth(0.9, 1.25, e) * (1.0 - smooth(2.2, 2.9, e));
    label = smooth(2.4, 3.1, e);
    jit = Math.exp(-e * 1.4) + 0.06;

    const rollSpeed = 1.7 * Math.exp(-e * 1.6) * (1.0 - label);
    state.rollPos = (state.rollPos + rollSpeed * dt) % 1;
    if (rollSpeed < 0.02) state.rollPos *= Math.pow(0.02, dt);
  } else {
    // ── 消灯: 垂直圧縮 → 水平線 → 残光ドット ──
    openY = 0.02 + (1 - easeIn(e / 0.1)) * 0.98;
    openX = e < 0.09 ? 1 : 1 - easeIn((e - 0.09) / 0.12);
    if (e < 0.2) glow = 1.2 * (1 - e / 0.2);
    if (e > 0.14) {
      dot = 1.6 * Math.exp(-(e - 0.14) * 2.0);
      dotShape = smooth(0.14, 0.32, e);
    }
    if (e > 0.2) {
      openX = 0;
      openY = 0;
    }
  }

  uniforms.uTime.value = now;
  uniforms.uOpenX.value = clamp01(openX);
  uniforms.uOpenY.value = clamp01(openY);
  uniforms.uGlow.value = glow;
  uniforms.uSnow.value = state.on ? snow : 0;
  uniforms.uBars.value = state.on ? bars : 0;
  uniforms.uLabel.value = state.on ? label : 0;
  uniforms.uRoll.value = state.rollPos;
  uniforms.uJit.value = state.on ? jit : 0;
  uniforms.uDot.value = dot;
  uniforms.uDotShape.value = dotShape;
  uniforms.uMouseOn.value += ((state.on ? 1 : 0) - uniforms.uMouseOn.value) * Math.min(dt * 6, 1);

  state.degauss *= Math.pow(0.05, dt);
  uniforms.uDegauss.value = state.degauss;

  // ── サウンドの持続系を追従 ──
  if (actx) {
    const on = soundOn && state.on ? 1 : 0;
    humGain.gain.setTargetAtTime(on * 0.012, actx.currentTime, 0.1);
    whineGain.gain.setTargetAtTime(on * 0.006, actx.currentTime, 0.15);
    staticGain.gain.setTargetAtTime(soundOn ? uniforms.uSnow.value * 0.05 : 0, actx.currentTime, 0.06);
  }

  controls.update();
  renderer.render(scene, camera);
});
