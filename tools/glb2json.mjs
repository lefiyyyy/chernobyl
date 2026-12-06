// glb2json.mjs <in.glb> <out.json>: GLB -> glTF 2.0 JSON. Meshopt-compressed buffer views are decoded here (so the page
// needs no WebAssembly), everything is packed into one buffer, embedded as a base64 data URI.
import fs from 'node:fs';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
const [inp, out] = process.argv.slice(2); const b = fs.readFileSync(inp);
if (b.readUInt32LE(0) !== 0x46546c67) throw new Error('not glb');
let o = 12, json = null, bin = null;
while (o < b.length) { const len = b.readUInt32LE(o), type = b.readUInt32LE(o + 4), d = b.subarray(o + 8, o + 8 + len);
  if (type === 0x4e4f534a) json = JSON.parse(d.toString('utf8')); else if (type === 0x004e4942) bin = d; o += 8 + len; }
if (json.buffers[0].uri) throw new Error('buffer 0 has a uri');
await MeshoptDecoder.ready;
const parts = []; let off = 0;
for (const bv of json.bufferViews) {
  const ext = bv.extensions && bv.extensions.EXT_meshopt_compression; let data;
  if (ext) {
    if ((ext.buffer || 0) !== 0) throw new Error('meshopt source not in buffer 0');
    const src = new Uint8Array(bin.buffer, bin.byteOffset + (ext.byteOffset || 0), ext.byteLength);
    data = new Uint8Array(ext.count * ext.byteStride);
    MeshoptDecoder.decodeGltfBuffer(data, ext.count, ext.byteStride, src, ext.mode, ext.filter || 'NONE');
    delete bv.extensions.EXT_meshopt_compression; if (!Object.keys(bv.extensions).length) delete bv.extensions;
  } else {
    if ((bv.buffer || 0) !== 0) throw new Error('view in another buffer');
    data = bin.subarray(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength);
  }
  const pad = (16 - (off % 16)) % 16; if (pad) { parts.push(Buffer.alloc(pad)); off += pad; }
  bv.buffer = 0; bv.byteOffset = off; bv.byteLength = data.length; parts.push(Buffer.from(data.buffer, data.byteOffset, data.byteLength)); off += data.length;
}
const all = Buffer.concat(parts);
json.buffers = [{ byteLength: all.length, uri: 'data:application/octet-stream;base64,' + all.toString('base64') }];
for (const k of ['extensionsUsed', 'extensionsRequired']) if (json[k]) { json[k] = json[k].filter((e) => e !== 'EXT_meshopt_compression'); if (!json[k].length) delete json[k]; }
fs.writeFileSync(out, JSON.stringify(json));
