import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

const ps1 = fileURLToPath(new URL("./tts.ps1", import.meta.url));
const proc = spawn("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", ps1], { stdio: ["pipe", "pipe", "inherit"] });
const waiting = [];
createInterface({ input: proc.stdout }).on("line", (l) => waiting.shift()?.(Number(l)));

/** Speaks `text` into a WAV at `file`; resolves to its duration in ms. */
export function synth(text, file) {
  return new Promise((res) => { waiting.push(res); proc.stdin.write(JSON.stringify({ text, file }) + "\n"); });
}
export function closeTts() { proc.stdin.end(); }

/** Caption HTML → words that read well aloud. */
export function speakable(s) {
  return s
    .replace(/<br\s*\/?>/g, ". ").replace(/<[^>]+>/g, "")
    .replace(/₹(\d+)\/day/g, "$1 rupees a day").replace(/₹/g, "rupees")
    .replace(/(\d{2})–(\d{2})/g, "$1 to $2").replace(/[–—]/g, ", ").replace(/→/g, " then ")
    .replace(/\bSOS\b/g, "S O S").replace(/\bQR\b/g, "Q R").replace(/\bHMV\b/g, "H M V").replace(/\bPWA\b/g, "P W A")
    .replace(/\bIST\b/g, "I S T").replace(/Demo@1234/g, "Demo at 1 2 3 4").replace(/\b403\b/g, "4 0 3")
    .replace(/·/g, ",").replace(/\s+/g, " ").trim();
}
