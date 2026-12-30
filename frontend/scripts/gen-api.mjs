import { existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";

const fileCandidate = path.resolve("../backend/openapi.json");
const source = existsSync(fileCandidate)
  ? fileCandidate
  : "http://localhost:8000/openapi.json";
const outFile = path.resolve("src/api/schema.d.ts");

console.log(`Generating API types from ${source} -> ${outFile}`);
const bin = process.platform === "win32" ? "npx.cmd" : "npx";
try {
  execFileSync(bin, ["openapi-typescript", source, "-o", outFile], {
    stdio: "inherit",
    // Node 20+ refuses to spawn .cmd files on Windows without a shell
    shell: process.platform === "win32",
  });
} catch {
  if (!existsSync(fileCandidate)) {
    console.warn(
      "Note: ../backend/openapi.json not found and http://localhost:8000/openapi.json is unreachable. Keep existing src/api/schema.d.ts until backend exports openapi.json.",
    );
    process.exit(0);
  }
  process.exit(1);
}
