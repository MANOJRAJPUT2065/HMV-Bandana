// Turns out/frames/ + out/voice/ (from record.mjs) into out/hmv-hostel-hub-walkthrough.webm using the
// browser's own MediaRecorder, so no ffmpeg is needed. Runs in real time (~same length as the video).
import { readFileSync, writeFileSync, appendFileSync, statSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { launch } from "./common.mjs";

const OUT = new URL("./out/", import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1");
const { end, frames, voices = [] } = JSON.parse(readFileSync(`${OUT}frames/frames.json`, "utf8"));
const dest = `${OUT}hmv-hostel-hub-walkthrough.webm`;
writeFileSync(dest, Buffer.alloc(0));

const browser = await launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on("console", (m) => console.log("page:", m.text()));
page.on("pageerror", (e) => console.log("pageerror:", e.message));
let done;
const finished = new Promise((r) => (done = r));
await page.exposeFunction("pushChunk", (b64) => appendFileSync(dest, Buffer.from(b64, "base64")));
await page.exposeFunction("recDone", () => done());
await page.setContent(`<canvas id="c" width="1280" height="720"></canvas>`);
await page.evaluate(() => {
  const c = document.getElementById("c");
  const g = c.getContext("2d");
  g.fillStyle = "#000"; g.fillRect(0, 0, 1280, 720);
  let img = null;
  window.showFrame = (b64) => new Promise((res) => {
    const i = new Image();
    i.onload = () => { img = i; g.drawImage(i, 0, 0, 1280, 720); res(); };
    i.src = "data:image/jpeg;base64," + b64;
  });
  setInterval(() => { if (img) g.drawImage(img, 0, 0, 1280, 720); }, 100); // keep the stream ticking on still frames
  const ac = new AudioContext();
  const dest = ac.createMediaStreamDestination();
  window.loadVoices = async (list) => {
    await ac.resume();
    window.bufs = await Promise.all(list.map((b64) => ac.decodeAudioData(Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0)).buffer)));
  };
  window.startAll = (offsets) => {
    const now = ac.currentTime + 0.05;
    offsets.forEach((o, i) => { const src = ac.createBufferSource(); src.buffer = window.bufs[i]; src.connect(dest); src.start(now + o); });
    window.rec.start(1000);
  };
  const stream = new MediaStream([...c.captureStream(15).getVideoTracks(), ...dest.stream.getAudioTracks()]);
  const rec = new MediaRecorder(stream, { mimeType: "video/webm;codecs=vp9,opus", videoBitsPerSecond: 1_800_000, audioBitsPerSecond: 96_000 });
  let pending = Promise.resolve(); // write chunks in order, and all of them before finishing
  rec.ondataavailable = (e) => {
    pending = pending.then(async () => {
      const buf = new Uint8Array(await e.data.arrayBuffer());
      let s = ""; for (let k = 0; k < buf.length; k += 0x8000) s += String.fromCharCode(...buf.subarray(k, k + 0x8000));
      await window.pushChunk(btoa(s));
    });
  };
  rec.onerror = (e) => console.log("recorder error", e.error && e.error.message);
  rec.onstop = () => setTimeout(() => pending.then(() => window.recDone()), 300);
  window.rec = rec;
});

await page.evaluate((b64) => window.showFrame(b64), readFileSync(`${OUT}frames/${frames[0].name}`).toString("base64"));
const base = frames[0].t;
await page.evaluate((list) => window.loadVoices(list), voices.map((v) => readFileSync(`${OUT}voice/${v.name}`).toString("base64")));
console.log(`loaded ${voices.length} voice clips`);
await page.evaluate((offs) => window.startAll(offs), voices.map((v) => Math.max(0, v.t - base)));
const t0 = performance.now();
for (let i = 0; i < frames.length; i++) {
  const due = (frames[i].t - base) * 1000;
  const lag = due - (performance.now() - t0);
  if (lag > 0) await new Promise((r) => setTimeout(r, lag));
  await page.evaluate((b64) => window.showFrame(b64), readFileSync(`${OUT}frames/${frames[i].name}`).toString("base64"));
  if (i % 300 === 0) console.log(`frame ${i}/${frames.length} at ${(due / 1000).toFixed(0)} s`);
}
const tail = (end - base) * 1000 - (performance.now() - t0);
if (tail > 0) await new Promise((r) => setTimeout(r, tail));
await page.evaluate(() => window.rec.stop());
await finished;
await browser.close();
// MediaRecorder leaves out the duration and seek index; add them so players can open the file and jump around.
execFileSync(process.execPath, [new URL("./fix-seek.mjs", import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1"), dest], { stdio: "inherit" });
console.log(`Saved ${dest} (${(statSync(dest).size / 1e6).toFixed(1)} MB, ≈${((end - base) / 60).toFixed(1)} min)`);
