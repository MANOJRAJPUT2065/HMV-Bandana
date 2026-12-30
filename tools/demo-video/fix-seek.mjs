// Makes a MediaRecorder WebM seekable: gives every Cluster a real size, writes the Duration and adds Cues
// (a seek index at each video keyframe). Audio/video data are copied untouched, nothing is re-encoded.
// Usage: node fix-seek.mjs <in.webm> [out.webm]
import { readFileSync, writeFileSync } from "node:fs";

const [src, dest = src] = process.argv.slice(2);
const buf = readFileSync(src);
const ID = { EBML: 0x1a45dfa3, Segment: 0x18538067, SeekHead: 0x114d9b74, Info: 0x1549a966, Tracks: 0x1654ae6b,
  Cluster: 0x1f43b675, Cues: 0x1c53bb6b, Void: 0xec, Timestamp: 0xe7, SimpleBlock: 0xa3, BlockGroup: 0xa0, Block: 0xa1,
  Duration: 0x4489, TimestampScale: 0x2ad7b1, TrackEntry: 0xae, TrackNumber: 0xd7, TrackType: 0x83 };
const TOP = new Set([ID.SeekHead, ID.Info, ID.Tracks, ID.Cluster, ID.Cues, 0x1254c367 /* Tags */, 0x1941a469 /* Attachments */, 0x1043a770 /* Chapters */]);

function readVint(pos, keepMarker) {
  const first = buf[pos];
  let len = 1;
  while (len <= 8 && !(first & (0x80 >> (len - 1)))) len++;
  let value = keepMarker ? first : first & (0xff >> len);
  let allOnes = (first & (0xff >> len)) === 0xff >> len;
  for (let i = 1; i < len; i++) { value = value * 256 + buf[pos + i]; if (buf[pos + i] !== 0xff) allOnes = false; }
  return { value, len, unknown: !keepMarker && allOnes };
}
function readHeader(pos) {
  const id = readVint(pos, true);
  const size = readVint(pos + id.len, false);
  return { id: id.value, start: pos, dataStart: pos + id.len + size.len, size: size.unknown ? null : size.value };
}
const readUint = (s, e) => { let v = 0; for (let i = s; i < e; i++) v = v * 256 + buf[i]; return v; };

// ---- parse
const ebml = readHeader(0);
const ebmlBytes = buf.subarray(0, ebml.dataStart + ebml.size);
const seg = readHeader(ebmlBytes.length);
if (seg.id !== ID.Segment) throw new Error("no Segment");
const segEnd = seg.size === null ? buf.length : seg.dataStart + seg.size;
let info = null, tracks = null; const clusters = [];
let pos = seg.dataStart;
while (pos < segEnd) {
  const h = readHeader(pos);
  if (h.id === ID.Cluster) {
    const kids = []; let p = h.dataStart; const end = h.size === null ? segEnd : h.dataStart + h.size;
    while (p < end) {
      const k = readHeader(p);
      if (h.size === null && TOP.has(k.id)) break; // unknown-size cluster ends where the next top-level element starts
      if (k.size === null) throw new Error("unknown-size element inside a cluster");
      kids.push(k); p = k.dataStart + k.size;
    }
    clusters.push({ kids, end: p }); pos = p; continue;
  }
  if (h.size === null) throw new Error(`unknown size for element 0x${h.id.toString(16)}`);
  if (h.id === ID.Info) info = h; else if (h.id === ID.Tracks) tracks = h;
  pos = h.dataStart + h.size; // old SeekHead/Cues/Void are dropped and rebuilt
}
if (!info || !tracks || !clusters.length) throw new Error("missing Info/Tracks/Clusters");

// video track number
let videoTrack = 1;
for (let p = tracks.dataStart; p < tracks.dataStart + tracks.size;) {
  const te = readHeader(p); let num = 0, type = 0;
  for (let q = te.dataStart; q < te.dataStart + te.size;) { const k = readHeader(q);
    if (k.id === ID.TrackNumber) num = readUint(k.dataStart, k.dataStart + k.size);
    if (k.id === ID.TrackType) type = readUint(k.dataStart, k.dataStart + k.size);
    q = k.dataStart + k.size; }
  if (type === 1) videoTrack = num;
  p = te.dataStart + te.size;
}

// ---- encode helpers (fixed 8-byte sizes so lengths are easy to predict)
const idBytes = (id) => { const out = []; while (id > 0) { out.unshift(id & 0xff); id = Math.floor(id / 256); } return Buffer.from(out); };
const size8 = (n) => { const b = Buffer.alloc(8); b[0] = 0x01; let v = n; for (let i = 7; i >= 1; i--) { b[i] = v & 0xff; v = Math.floor(v / 256); } return b; };
const el = (id, payload) => Buffer.concat([idBytes(id), size8(payload.length), payload]);
const uint8 = (n) => { const b = Buffer.alloc(8); b.writeBigUInt64BE(BigInt(n)); return b; };
const float8 = (f) => { const b = Buffer.alloc(8); b.writeDoubleBE(f); return b; };

// ---- clusters with known sizes; find keyframe cue times and the duration
let durationTicks = 0; const cueTimes = [];
const clusterBufs = clusters.map(({ kids }) => {
  let ts = 0, cue = null;
  for (const k of kids) {
    if (k.id === ID.Timestamp) ts = readUint(k.dataStart, k.dataStart + k.size);
    let blk = null, key = false;
    if (k.id === ID.SimpleBlock) { blk = k.dataStart; }
    if (k.id === ID.BlockGroup) { for (let q = k.dataStart; q < k.dataStart + k.size;) { const g = readHeader(q); if (g.id === ID.Block) blk = g.dataStart; q = g.dataStart + g.size; } }
    if (blk !== null) {
      const tn = readVint(blk, false);
      const rel = buf.readInt16BE(blk + tn.len);
      const flags = buf[blk + tn.len + 2];
      key = k.id === ID.SimpleBlock ? (flags & 0x80) !== 0 : false;
      durationTicks = Math.max(durationTicks, ts + rel);
      if (tn.value === videoTrack && key && cue === null) cue = ts + rel;
    }
  }
  cueTimes.push(cue);
  return el(ID.Cluster, Buffer.concat(kids.map((k) => buf.subarray(k.start, k.dataStart + k.size))));
});
const frameTicks = 67; // last frame shown ~1/15 s
const durationMs = durationTicks + frameTicks;

// ---- Info with Duration (replace any existing one)
const infoKids = [];
for (let p = info.dataStart; p < info.dataStart + info.size;) { const k = readHeader(p); if (k.id !== ID.Duration) infoKids.push(buf.subarray(k.start, k.dataStart + k.size)); p = k.dataStart + k.size; }
infoKids.push(el(ID.Duration, float8(durationMs)));
const infoBuf = el(ID.Info, Buffer.concat(infoKids));
const tracksBuf = buf.subarray(tracks.start, tracks.dataStart + tracks.size);

// ---- layout: SeekHead, Info, Tracks, Cues, Clusters (positions relative to segment data start)
const seekEntry = (id, p) => el(0x4dbb, Buffer.concat([el(0x53ab, idBytes(id)), el(0x53ac, uint8(p))]));
const seekHeadLen = el(ID.SeekHead, Buffer.concat([seekEntry(ID.Info, 0), seekEntry(ID.Tracks, 0), seekEntry(ID.Cues, 0)])).length;
const infoPos = seekHeadLen, tracksPos = infoPos + infoBuf.length, cuesPos = tracksPos + tracksBuf.length;
const buildCues = (firstClusterPos) => {
  let p = firstClusterPos; const points = [];
  clusterBufs.forEach((cb, i) => {
    if (cueTimes[i] !== null) points.push(el(0xbb, Buffer.concat([el(0xb3, uint8(cueTimes[i])),
      el(0xb7, Buffer.concat([el(0xf7, uint8(videoTrack)), el(0xf1, uint8(p))]))])));
    p += cb.length;
  });
  return el(ID.Cues, Buffer.concat(points));
};
const cuesLen = buildCues(0).length; // same length whatever the positions (fixed-width numbers)
const cuesBuf = buildCues(cuesPos + cuesLen);
const seekHead = el(ID.SeekHead, Buffer.concat([seekEntry(ID.Info, infoPos), seekEntry(ID.Tracks, tracksPos), seekEntry(ID.Cues, cuesPos)]));
const segPayload = Buffer.concat([seekHead, infoBuf, tracksBuf, cuesBuf, ...clusterBufs]);
writeFileSync(dest, Buffer.concat([ebmlBytes, el(ID.Segment, segPayload)]));
console.log(`${clusters.length} clusters, ${cueTimes.filter((c) => c !== null).length} cues, duration ${(durationMs / 1000).toFixed(1)} s → ${dest}`);
