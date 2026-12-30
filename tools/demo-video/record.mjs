// Records a ~5 minute walkthrough of HMV Hostel Hub through the real UI.
// Needs: backend on API_URL (fresh seed), frontend on APP_URL.
// Captures frames with the CDP screencast into out/frames/ (no ffmpeg needed); encode.mjs turns them into a WebM.
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { APP, PASSWORD, launch } from "./common.mjs";
import { closeTts, speakable, synth } from "./tts.mjs";

const API = process.env.API_URL || "http://localhost:8002/api/v1";
const OUT = new URL("./out/", import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1");
mkdirSync(OUT, { recursive: true });
const SIZE = { width: 1280, height: 720 };
const t0 = Date.now();
const log = (s) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0).padStart(3)}s] ${s}`);

const browser = await launch({ headless: true });
const ctx = await browser.newContext({ viewport: SIZE });

// Caption bar that survives page loads (text kept in sessionStorage).
await ctx.addInitScript(() => {
  const draw = () => {
    const raw = sessionStorage.getItem("__cap");
    let el = document.getElementById("__cap");
    if (!raw) { el?.remove(); return; }
    const { title, text, card } = JSON.parse(raw);
    if (!el) {
      el = document.createElement("div");
      el.id = "__cap";
      document.documentElement.appendChild(el);
    }
    el.style.cssText = card
      ? "position:fixed;inset:0;z-index:2147483647;display:flex;flex-direction:column;align-items:center;justify-content:center;background:linear-gradient(135deg,#5B2A86,#3b1a5a);color:#fff;font:600 22px system-ui;text-align:center;padding:40px;pointer-events:none"
      : "position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:2147483647;max-width:1100px;background:rgba(36,18,56,.92);color:#fff;font:500 19px/1.35 system-ui;padding:12px 22px;border-radius:14px;box-shadow:0 6px 24px rgba(0,0,0,.35);pointer-events:none;border-left:6px solid #0F9D8A";
    el.innerHTML = card
      ? `<div style="font-size:46px;font-weight:800;margin-bottom:14px">${title}</div><div style="opacity:.9;max-width:900px;line-height:1.5">${text}</div>`
      : (title ? `<b style="color:#7fe3d3">${title}</b> · ` : "") + text;
  };
  window.__drawCap = draw;
  document.addEventListener("DOMContentLoaded", draw);
  new MutationObserver(() => { if (!document.getElementById("__cap") && sessionStorage.getItem("__cap")) draw(); })
    .observe(document, { childList: true, subtree: false });
});

const page = await ctx.newPage();
page.setDefaultTimeout(8000);
const FRAMES = `${OUT}frames/`;
rmSync(FRAMES, { recursive: true, force: true });
mkdirSync(FRAMES, { recursive: true });
const frames = [];
const cdp = await ctx.newCDPSession(page);
cdp.on("Page.screencastFrame", ({ data, metadata, sessionId }) => {
  const name = `${String(frames.length).padStart(5, "0")}.jpg`;
  writeFileSync(FRAMES + name, Buffer.from(data, "base64"));
  frames.push({ name, t: metadata.timestamp });
  cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
});
await cdp.send("Page.startScreencast", { format: "jpeg", quality: 82, maxWidth: SIZE.width, maxHeight: SIZE.height });
const wait = (ms) => page.waitForTimeout(ms);
const VOICE = `${OUT}voice/`;
rmSync(VOICE, { recursive: true, force: true });
mkdirSync(VOICE, { recursive: true });
const voices = [];
let speechEnd = 0;
let lastTitle = "";
// Shows a caption and speaks it. The next caption waits until this one has been spoken.
async function cap(title, text, ms = 0, card = false, say = null) {
  log(`${title}: ${text.replace(/<[^>]+>/g, "")}`);
  // Speak the title and the first sentence; the full detail stays on screen as text.
  const first = text.split(/<br\s*\/?>|(?<=[.!?])\s+(?=[A-Z])/)[0];
  const spoken = say ?? speakable((title && title !== lastTitle ? `${title}. ` : "") + first);
  lastTitle = title;
  const name = `${String(voices.length).padStart(3, "0")}.wav`;
  const dur = await synth(spoken, VOICE + name);
  const left = speechEnd - Date.now();
  if (left > 0) await wait(left);
  await page.evaluate((v) => { sessionStorage.setItem("__cap", JSON.stringify(v)); window.__drawCap?.(); },
    { title, text, card }).catch(() => {});
  voices.push({ t: Date.now() / 1000, name, dur });
  speechEnd = Date.now() + dur + 400;
  if (ms) await wait(card ? Math.max(ms, dur + 400) : dur + 400);
}
const DEST = "Home, Ludhiana";
// The card/row of the outpass this demo created, holding the given button.
const ourOutpass = (button) => page.locator("div, li")
  .filter({ hasText: DEST }).filter({ has: page.getByRole("button", { name: button }) }).last();
async function noCap() { await page.evaluate(() => { sessionStorage.removeItem("__cap"); window.__drawCap?.(); }).catch(() => {}); }
async function go(path, ms = 2500) {
  await page.goto(`${APP}${path}`);
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.evaluate(() => window.__drawCap?.()).catch(() => {});
  await wait(ms);
}
async function scroll(px = 500, steps = 4, gap = 700) {
  for (let i = 0; i < steps; i++) { await page.mouse.wheel(0, px); await wait(gap); }
}
async function top() { await page.evaluate(() => window.scrollTo({ top: 0, behavior: "smooth" })); await wait(600); }
async function tryDo(label, fn) {
  try { await fn(); } catch (e) { log(`  (skipped ${label}: ${e.message.split("\n")[0]})`); }
}
async function loginAs(email, who) {
  await page.evaluate(() => { const c = sessionStorage.getItem("__cap"); localStorage.clear(); if (c) sessionStorage.setItem("__cap", c); }).catch(() => {});
  await go("/login", 800);
  await cap("Sign in", `Logging in as <b>${who}</b> (${email})`, 0, false, `Now, logging in as ${who}.`);
  await page.getByLabel("Email or Roll Number").pressSequentially(email, { delay: 35 });
  await page.getByLabel("Password", { exact: true }).pressSequentially(PASSWORD, { delay: 35 });
  await wait(500);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 15000 });
  await page.waitForLoadState("networkidle").catch(() => {});
  await wait(1500);
}
async function apiLogin(email) {
  const r = await fetch(`${API}/auth/login`, { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: email, password: PASSWORD }) });
  return (await r.json()).access_token;
}
function istLocal(minutesFromNow) {
  const d = new Date(Date.now() + minutesFromNow * 60000 + 5.5 * 3600000);
  return d.toISOString().slice(0, 16);
}

// ---------------------------------------------------------------- 1. intro
await go("/login", 300);
await cap("HMV Hostel Hub", "Girls' hostel app for Hans Raj Mahila Maha Vidyalaya, Jalandhar<br>Kirti · Pragati · Ojasvi<br><br><span style='font-size:17px;opacity:.8'>Student project · not an official HMV system · all people shown are made up</span>", 7000, true);
await cap("How it works", "One app, five roles: <b>Student</b>, <b>Warden</b>, <b>Gate guard</b>, <b>Facility staff</b> and <b>Chief warden</b>.<br>Every rule is checked on the server, and each role only sees what it is allowed to see.", 7000, true);
await noCap();
await cap("Login", "Sign in with college email or roll number. New accounts must change their password; 5 wrong tries lock the account for 15 minutes.", 5000);

// ---------------------------------------------------------------- 2. student
await loginAs("student01@hmv.test", "Aanya, a student in Kirti hostel");
await cap("Student · Home", "Quick actions for every facility, today's menu, her outpass and notices. The red SOS button is on every screen.", 6000);
await scroll(350, 3, 900); await top();

await go("/student/outpass", 1500);
await cap("Outpass", "Going home for the weekend: she applies for a HOME outpass. LOCAL outpasses must end before the 8 PM curfew.", 2500);
await tryDo("outpass form", async () => {
  await page.locator("#op-type").selectOption("HOME");
  await page.locator("#op-dest").pressSequentially(DEST, { delay: 40 });
  await page.locator("#op-start").fill(istLocal(3));
  await page.locator("#op-end").fill(istLocal(60 * 26));
  await page.locator("#op-reason").pressSequentially("Weekend visit to family", { delay: 30 });
  await wait(1200);
  await page.getByRole("button", { name: /Submit Outpass Request/i }).click();
  await wait(2500);
});
await cap("Outpass", "The request is PENDING. Overlapping dates are refused by the server, and she can cancel while it is pending or approved.", 4500);

await go("/student/cafe", 1500);
await cap("Cafe", "Pre-order for pickup and pay at the counter. Prices in ₹, green dot = veg, sold-out items can't be ordered.", 3000);
await tryDo("cafe order", async () => {
  const card = (name) => page.locator("div.flex-col").filter({ has: page.getByRole("heading", { name, exact: true }) }).last();
  await card("Masala Chai").getByRole("button", { name: "Add", exact: true }).click(); await wait(600);
  await page.getByRole("button", { name: "Add one Masala Chai" }).click(); await wait(600);
  await card("Veg Sandwich").getByRole("button", { name: "Add", exact: true }).click(); await wait(800);
  await scroll(400, 2, 500);
  await page.getByRole("button", { name: /Place Pickup Order/i }).click();
  await wait(2500);
});
await cap("Cafe", "The order gets a token number. At most 2 active orders per student.", 4000);

await go("/student/library", 1500);
await cap("Library", "Search by title, author, ISBN or subject. Max 3 books for 14 days, one renewal, ₹2/day fine. Reserve a book that is out.", 5000);
await scroll(400, 3, 800); await top();

await go("/student/mess", 1500);
await cap("Mess", "Weekly menu for her hostel, a 1–5 rating per meal, and special diet requests (Jain, no onion/garlic, medical).", 5000);
await go("/student/gym", 1500);
await cap("Gym (women only)", "1-hour slots, 06–08 and 17–20, 15 per slot. One booking a day; 3 no-shows in 30 days blocks booking for a week.", 5000);
await go("/student/health", 1500);
await cap("Health & care", "Book a doctor or counsellor slot, ask for first aid, or request a discreet care kit — medical staff only see \"Care kit\" and the room.", 5500);
await go("/student/reports", 1500);
await cap("Confidential report", "For harassment, ragging or any safety worry. Goes only to the chief warden, and she can stay anonymous.", 5000);

await go("/student", 1500);
await cap("SOS", "In an emergency she holds the SOS button for 2 seconds (no accidental taps).", 2500);
await tryDo("sos", async () => {
  await page.getByRole("button", { name: "Open emergency SOS alert" }).click();
  await wait(1500);
  const hold = page.getByRole("button", { name: "Hold for 2 seconds to send SOS" });
  const box = await hold.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down(); await wait(2600); await page.mouse.up();
  await wait(2500);
});
await cap("SOS", "Sent instantly to her warden, the gate guard and the chief warden — over WebSocket, with sound. Not acknowledged in 2 minutes → escalated.", 5000);
await tryDo("close sos", async () => { await page.getByRole("button", { name: /^Close$/ }).first().click(); });

// ---------------------------------------------------------------- 3. warden
await loginAs("warden.kirti@hmv.test", "the Kirti hostel warden");
await cap("Warden · Dashboard", "The live SOS banner is already showing Aanya's alert, with her room. She can only ever see Kirti hostel.", 6000);
await tryDo("ack sos", async () => {
  await page.getByRole("button", { name: /Acknowledge/i }).first().click(); await wait(2500);
});
await cap("Warden · Dashboard", "Acknowledging records who and when. Students out now, late returns and open complaints are at a glance.", 4500);

await go("/warden/outpasses", 1500);
await cap("Outpass approvals", "A HOME outpass needs the guardian's OK first: the warden calls the guardian, marks it, and a (mock) SMS is logged.", 3500);
await tryDo("guardian confirm", async () => {
  await ourOutpass(/Guardian Confirmed/i).getByRole("button", { name: /Guardian Confirmed/i }).click(); await wait(2500);
  await ourOutpass(/^Approve$/i).getByRole("button", { name: /^Approve$/i }).click(); await wait(2500);
});
await cap("Outpass approvals", "Approved. Aanya gets a notification and a live QR code for the gate.", 4000);

await go("/warden/rooms", 2000);
await cap("Rooms & allotment", "Floor-by-floor grid. One bed per student and one student per bed — enforced by the database. Full rooms are refused.", 6000);
await scroll(450, 2, 900); await top();
await go("/warden/roll-call", 1500);
await cap("Night roll call", "Mark present/absent per floor. Students with an outpass are auto ON_LEAVE; absent without one alerts the warden and chief.", 6000);
await go("/warden/complaints", 1500);
await cap("Complaints", "Assign maintenance staff, set priority, track status. WATER and SAFETY start HIGH; over 48 hours open = overdue.", 5500);

// ---------------------------------------------------------------- 4. student QR
await loginAs("student01@hmv.test", "Aanya again");
await go("/student/outpass", 1500);
await cap("Gate QR", "Her approved outpass shows a signed QR code. It is valid for 60 seconds and refreshes on screen.", 2000);
await tryDo("live qr", async () => { await ourOutpass(/Live QR/i).getByRole("button", { name: /Live QR/i }).click(); await wait(5500); });
await tryDo("close qr", async () => { await page.getByRole("button", { name: "Close QR code" }).click(); });

// ---------------------------------------------------------------- 5. guard
let qrToken = null;
await tryDo("fetch token", async () => {
  const tok = await apiLogin("student01@hmv.test");
  const list = await (await fetch(`${API}/outpasses?mine=true&status=APPROVED`, { headers: { Authorization: `Bearer ${tok}` } })).json();
  const ours = list.items.find((o) => o.destination === DEST);
  if (!ours) throw new Error("demo outpass is not APPROVED");
  const qr = await (await fetch(`${API}/outpasses/${ours.id}/qr`, { headers: { Authorization: `Bearer ${tok}` } })).json();
  qrToken = qr.token;
});
await loginAs("guard.kirti@hmv.test", "the Kirti gate guard");
await cap("Gate scan", "The guard scans the QR with the phone camera. (Here we paste the same signed token, since this recording has no camera.)", 3500);
await tryDo("guard scan", async () => {
  await page.locator("#qr-token").fill(qrToken);
  await wait(800);
  await page.getByRole("button", { name: /Verify OUT/i }).click();
  await page.getByRole("status").first().waitFor();
  log(`  scan result: ${(await page.getByRole("status").first().innerText()).replace(/\s+/g, " ")}`);
  await wait(3000);
});
await cap("Gate scan", "ALLOWED — exit recorded. The same token can't be used twice; wrong hostel, expired or unapproved passes are DENIED. Every scan is logged.", 5500);
await scroll(500, 2, 700);
await cap("Gate status", "Below the scanner the guard sees, live: who is late, who is out right now, and who is approved to leave today.", 4000);
await go("/guard/logs", 1500);
await cap("Gate log", "Every scan and every refused visitor, with time and guard.", 4000);
await go("/guard/visitors", 1500);
await cap("Visitors", "Only her 2 approved guardians, 10:00–18:00, in the visitor lounge. The guard enters the 6-digit visit code and checks photo ID.", 5500);

// ---------------------------------------------------------------- 6. staff
await loginAs("cafe@hmv.test", "cafe staff");
await cap("Cafe board", "Orders arrive as a kanban. Staff move them Placed → Preparing → Ready → Picked up; the student is notified at each step.", 3000);
await tryDo("cafe kanban", async () => {
  await page.getByRole("button", { name: /Start Preparing/i }).first().click(); await wait(2000);
  await page.getByRole("button", { name: /Mark Ready/i }).first().click(); await wait(2000);
});
await wait(2500);
await loginAs("library@hmv.test", "library staff");
await cap("Library desk", "Look up a student by roll number, issue, return and renew. Fines and the reservation queue are handled automatically.", 6000);
await scroll(400, 2, 900);
await loginAs("medical@hmv.test", "medical room staff");
await cap("Medical board", "Doctor appointments plus care-kit and first-aid requests with the room to deliver to — no other details.", 6000);

// ---------------------------------------------------------------- 7. chief
await loginAs("chief@hmv.test", "the chief warden");
await cap("Chief warden · Dashboard", "All three hostels: occupancy, students out now, late returns, complaints by category, SOS in the last 30 days, facility use this week.", 7000);
await scroll(450, 3, 1200); await top();
await go("/chief/reports", 1500);
await cap("Confidential reports", "Only the chief warden can open these — wardens and staff get 403 from the server.", 5000);
await go("/chief/settings", 1500);
await cap("Settings", "Curfew per hostel, visiting hours, gym capacity, doctor and counselling hours, and the emergency contacts (112, 181).", 5500);
await scroll(450, 2, 900);
await go("/chief/users", 1500);
await cap("Users", "Create wardens, guards, staff and students; role changes are written to the audit log.", 4500);

// ---------------------------------------------------------------- 8. outro
await cap("That's HMV Hostel Hub", "Backend: FastAPI + PostgreSQL · Frontend: React PWA<br>Run it: <code>docker compose up</code> in backend/, then <code>npm run dev</code> in frontend/<br>Demo password for every account: Demo@1234", 7000, true);

await wait(Math.max(500, speechEnd - Date.now()));
await cdp.send("Page.stopScreencast").catch(() => {});
const end = Date.now() / 1000;
await ctx.close();
await browser.close();
closeTts();
writeFileSync(`${FRAMES}frames.json`, JSON.stringify({ end, frames, voices }));
log(`Captured ${frames.length} frames over ${(end - frames[0].t).toFixed(0)} s → run: node encode.mjs`);
