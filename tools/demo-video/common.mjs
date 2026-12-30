import { chromium } from "playwright-core";

export const APP = process.env.APP_URL || "http://localhost:5180";
export const PASSWORD = "Demo@1234"; // seed demo password (made-up accounts)

export async function launch(opts = {}) {
  // Use the Edge that ships with Windows (or Chrome) instead of downloading a browser.
  const channel = process.env.BROWSER_CHANNEL || "msedge";
  return chromium.launch({ channel, headless: opts.headless ?? true, slowMo: opts.slowMo ?? 0, args: ["--autoplay-policy=no-user-gesture-required"] });
}

export async function login(page, email) {
  await page.goto(`${APP}/login`);
  await page.getByLabel("Email or Roll Number").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 15000 });
}
