// Visits every page for every role and reports failed API calls, console errors and error screens.
import { APP, launch, login } from "./common.mjs";

const ROLES = {
  "student01@hmv.test": ["/student", "/student/outpass", "/student/visitors", "/student/complaints", "/student/mess",
    "/student/gym", "/student/cafe", "/student/library", "/student/health", "/student/reports", "/student/fees",
    "/student/notices", "/emergency-contacts", "/notifications", "/profile"],
  "warden.kirti@hmv.test": ["/warden", "/warden/rooms", "/warden/students", "/warden/outpasses", "/warden/roll-call",
    "/warden/visitors", "/warden/complaints", "/warden/notices", "/warden/fees", "/profile"],
  "guard.kirti@hmv.test": ["/guard", "/guard/logs", "/guard/visitors", "/guard/sos"],
  "gym@hmv.test": ["/staff"], "cafe@hmv.test": ["/staff"], "library@hmv.test": ["/staff"], "mess@hmv.test": ["/staff"],
  "maintenance@hmv.test": ["/staff"], "medical@hmv.test": ["/staff"], "counsellor@hmv.test": ["/staff"],
  "chief@hmv.test": ["/chief", "/chief/users", "/chief/settings", "/chief/reports", "/warden/rooms", "/notifications"],
};

const browser = await launch();
let problems = 0;
for (const [email, routes] of Object.entries(ROLES)) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  const issues = [];
  page.on("response", (r) => {
    const u = r.url();
    if (u.includes("/api/v1/") && r.status() >= 400) issues.push(`${r.status()} ${r.request().method()} ${u.split("/api/v1")[1]}`);
  });
  page.on("console", (m) => { if (m.type() === "error" && !m.text().includes("WebSocket")) issues.push(`console: ${m.text().slice(0, 160)}`); });
  page.on("pageerror", (e) => issues.push(`pageerror: ${e.message.slice(0, 160)}`));
  await login(page, email);
  for (const route of routes) {
    const before = issues.length;
    await page.goto(`${APP}${route}`);
    await page.waitForLoadState("networkidle").catch(() => {});
    await page.waitForTimeout(600);
    const text = await page.locator("body").innerText();
    if (/something went wrong|couldn.t load|failed to load|access denied/i.test(text)) issues.push(`error screen on ${route}`);
    const fresh = issues.slice(before);
    console.log(`${fresh.length ? "✗" : "✓"} ${email.padEnd(24)} ${route}${fresh.length ? "\n    " + fresh.join("\n    ") : ""}`);
    problems += fresh.length;
  }
  await ctx.close();
}
await browser.close();
console.log(problems ? `\n${problems} problem(s)` : "\nAll pages OK");
process.exit(problems ? 1 : 0);
