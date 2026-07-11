import * as THREE from 'three';
import { writeFileSync } from 'node:fs';

// Node には FileReader が無いので最小限のポリフィルを用意
globalThis.FileReader = class {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then((buf) => {
      this.result = buf;
      this.onloadend?.();
    });
  }
};

const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js');

// ---- マテリアル ----
const bodyMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.5, metalness: 0.2 });
const screenMat = new THREE.MeshStandardMaterial({
  color: 0x0a0a1a, roughness: 0.1, metalness: 0.0,
  emissive: 0x1133aa, emissiveIntensity: 0.6,
});
const standMat = new THREE.MeshStandardMaterial({ color: 0x2b2b2b, roughness: 0.4, metalness: 0.6 });
const buttonMat = new THREE.MeshStandardMaterial({ color: 0x555555, roughness: 0.3, metalness: 0.5 });

const tv = new THREE.Group();
tv.name = 'TV';

// ---- 本体(フレーム)----
const W = 3.2, H = 1.9, D = 0.18, bezel = 0.06;
const body = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), bodyMat);
body.name = 'Body';
tv.add(body);

// ---- 画面 ----
const screen = new THREE.Mesh(
  new THREE.PlaneGeometry(W - bezel * 2, H - bezel * 2),
  screenMat
);
screen.name = 'Screen';
screen.position.z = D / 2 + 0.002;
tv.add(screen);

// ---- スタンドの首 ----
const neck = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.4, 0.12), standMat);
neck.name = 'Neck';
neck.position.y = -H / 2 - 0.15;
tv.add(neck);

// ---- スタンドの土台 ----
const base = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.8, 0.08, 48), standMat);
base.name = 'Base';
base.position.y = -H / 2 - 0.35;
tv.add(base);

// ---- 電源ボタン ----
const button = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.05, 24), buttonMat);
button.name = 'PowerButton';
button.rotation.x = Math.PI / 2;
button.position.set(W / 2 - 0.15, -H / 2 + 0.12, D / 2);
tv.add(button);

// ---- エクスポート ----
const exporter = new GLTFExporter();
exporter.parse(
  tv,
  (result) => {
    const buf = Buffer.from(result);
    writeFileSync('tv.glb', buf);
    writeFileSync('public/tv.glb', buf);
    console.log(`tv.glb を出力しました (${result.byteLength} bytes)`);
  },
  (err) => { console.error('エクスポート失敗:', err); process.exit(1); },
  { binary: true }
);
