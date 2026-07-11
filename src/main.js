import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const canvas = document.getElementById('app');

// ---- レンダラー ----
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;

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
  new THREE.MeshStandardMaterial({ color: 0x1b1d22, roughness: 0.9 })
);
floor.rotation.x = -Math.PI / 2;
floor.position.y = -1.6;
scene.add(floor);

// ---- 画面用シェーダーマテリアル ----
const screenMaterial = new THREE.ShaderMaterial({
  uniforms: {
    uTime: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    precision highp float;
    varying vec2 vUv;
    uniform float uTime;

    // 疑似ノイズ
    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
    }

    void main() {
      vec2 uv = vUv;
      float t = uTime;

      // 動くプラズマ模様
      float wave = 0.0;
      wave += sin((uv.x * 8.0) + t * 1.5);
      wave += sin((uv.y * 10.0) - t * 1.2);
      wave += sin((uv.x + uv.y) * 6.0 + t * 2.0);
      wave += sin(length(uv - 0.5) * 14.0 - t * 3.0);
      wave *= 0.25;

      // ネオン系グラデーション
      vec3 col;
      col.r = 0.5 + 0.5 * sin(wave * 3.14159 + t + 0.0);
      col.g = 0.5 + 0.5 * sin(wave * 3.14159 + t + 2.094);
      col.b = 0.5 + 0.5 * sin(wave * 3.14159 + t + 4.188);

      // 走査線(スキャンライン)
      float scan = 0.85 + 0.15 * sin(uv.y * 800.0 - t * 20.0);
      col *= scan;

      // 微細なノイズ(砂嵐風)
      float noise = hash(uv * 500.0 + t) * 0.08;
      col += noise;

      // 中心を明るく、周辺を暗く(ビネット)
      float vig = smoothstep(1.1, 0.2, length(uv - 0.5));
      col *= vig;

      gl_FragColor = vec4(col, 1.0);
    }
  `,
});

// ---- モデル読み込み ----
new GLTFLoader().load(
  '/tv.glb',
  (gltf) => {
    const display = gltf.scene.getObjectByName('display');
    if (display) {
      display.material = screenMaterial;
    } else {
      console.warn('display メッシュが見つかりませんでした');
    }
    scene.add(gltf.scene);
  },
  undefined,
  (err) => console.error('tv.glb の読み込みに失敗:', err)
);

// ---- リサイズ ----
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---- ループ ----
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  screenMaterial.uniforms.uTime.value = clock.getElapsedTime();
  controls.update();
  renderer.render(scene, camera);
});
