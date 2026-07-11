import { readFileSync } from 'node:fs';

const path = process.argv[2] ?? 'tv.glb';
const buf = readFileSync(path);
const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);

// ---- GLBヘッダー ----
const magic = dv.getUint32(0, true);
if (magic !== 0x46546c67) throw new Error('GLBファイルではありません');
console.log('=== GLB ヘッダー ===');
console.log('magic  :', 'glTF');
console.log('version:', dv.getUint32(4, true));
console.log('length :', dv.getUint32(8, true), 'bytes');

// ---- チャンク走査 ----
let offset = 12;
let json = null;
const chunks = [];
while (offset < buf.byteLength) {
  const len = dv.getUint32(offset, true);
  const type = dv.getUint32(offset + 4, true);
  const name = type === 0x4e4f534a ? 'JSON' : type === 0x004e4942 ? 'BIN' : `0x${type.toString(16)}`;
  const start = offset + 8;
  chunks.push({ name, len });
  if (name === 'JSON') {
    json = JSON.parse(new TextDecoder().decode(buf.subarray(start, start + len)));
  }
  offset = start + len;
}
console.log('\n=== チャンク ===');
chunks.forEach((c) => console.log(`${c.name.padEnd(5)}: ${c.len} bytes`));

// ---- glTF JSON 概要 ----
console.log('\n=== glTF 概要 ===');
console.log('generator :', json.asset?.generator);
console.log('version   :', json.asset?.version);
console.log('meshes    :', json.meshes?.length ?? 0);
console.log('materials :', json.materials?.length ?? 0);
console.log('accessors :', json.accessors?.length ?? 0);
console.log('nodes     :', json.nodes?.length ?? 0);

console.log('\n=== ノード / メッシュ ===');
json.nodes?.forEach((n, i) => {
  const meshName = n.mesh != null ? json.meshes[n.mesh]?.name : '-';
  console.log(`node[${i}] ${n.name ?? ''}  → mesh: ${meshName ?? '(無名)'}`);
});

console.log('\n=== マテリアル ===');
json.materials?.forEach((m, i) => {
  const c = m.pbrMetallicRoughness?.baseColorFactor;
  const rgb = c ? '#' + c.slice(0, 3).map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('') : '?';
  console.log(`material[${i}] ${m.name ?? ''}  color:${rgb} metal:${m.pbrMetallicRoughness?.metallicFactor ?? '-'} rough:${m.pbrMetallicRoughness?.roughnessFactor ?? '-'}${m.emissiveFactor ? ' emissive:[' + m.emissiveFactor.join(', ') + ']' : ''}`);
});

// ---- 全JSONを見たい場合 ----
if (process.argv.includes('--full')) {
  console.log('\n=== 完全な glTF JSON ===');
  console.log(JSON.stringify(json, null, 2));
}
