// Turns out/frames/ (from record.mjs) into out/hmv-hostel-hub-walkthrough.webm using the
// browser's own MediaRecorder, so no ffmpeg is needed. Runs in real time (~same length as the video).
import { readFileSync, writeFileSync, appendFileSync, statSync } from "node:fs";
import { launch } from "./common.mjs";

const OUT = new URL("./out/", import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1");
const { end, frames } = JSON.parse(readFileSync(`${OUT}frames/frames.json`, "utf8"));
const dest = `${OUT}hmv-hostel-hub-walkthrough.webm`;
writeFileSync(dest, Buffer.alloc(0));

const browser = await launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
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
  const rec = new MediaRecorder(c.captureStream(15), { mimeType: "video/webm;codecs=vp9", videoBitsPerSecond: 1_800_000 });
  rec.ondataavailable = async (e) => {
    const buf = new Uint8Array(await e.data.arrayBuffer());
    let s = ""; for (let k = 0; k < buf.length; k += 0x8000) s += String.fromCharCode(...buf.subarray(k, k + 0x8000));
    await window.pushChunk(btoa(s));
  };
  rec.onstop = () => setTimeout(() => window.recDone(), 1500);
  window.rec = rec;
});

await page.evaluate((b64) => window.showFrame(b64), readFileSync(`${OUT}frames/${frames[0].name}`).toString("base64"));
await page.evaluate(() => window.rec.start(1000));
const t0 = performance.now();
const base = frames[0].t;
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
console.log(`Saved ${dest} (${(statSync(dest).size / 1e6).toFixed(1)} MB, ≈${((end - base) / 60).toFixed(1)} min)`);
