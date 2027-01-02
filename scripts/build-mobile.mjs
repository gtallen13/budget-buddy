import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const rootDir = process.cwd();
const apiDir = path.join(rootDir, "src", "app", "api");
const stashRoot = path.join(rootDir, ".mobile-api-stash");
const stashedApiDir = path.join(stashRoot, "api");
const outDir = path.join(rootDir, "out");

function removeEmptyDir(dir) {
  if (fs.existsSync(dir) && fs.readdirSync(dir).length === 0) {
    fs.rmdirSync(dir);
  }
}

function restoreApiDir() {
  if (fs.existsSync(stashedApiDir)) {
    if (!fs.existsSync(apiDir)) {
      fs.renameSync(stashedApiDir, apiDir);
    } else {
      console.warn(
        "[build:mobile] Both src/app/api and .mobile-api-stash/api exist; leaving stash intact for safety."
      );
      return;
    }
  }
  removeEmptyDir(stashRoot);
}

// Crash recovery from any interrupted prior mobile build
if (fs.existsSync(stashedApiDir) && !fs.existsSync(apiDir)) {
  console.log("[build:mobile] Recovering stashed src/app/api from a previous run...");
  restoreApiDir();
}

let stashed = false;
function handleSignal(signal) {
  console.warn(`\n[build:mobile] Caught ${signal}, restoring src/app/api...`);
  if (stashed) {
    restoreApiDir();
    stashed = false;
  }
  process.exit(130);
}

process.on("SIGINT", () => handleSignal("SIGINT"));
process.on("SIGTERM", () => handleSignal("SIGTERM"));

let exitCode = 1;
try {
  if (fs.existsSync(apiDir)) {
    fs.mkdirSync(stashRoot, { recursive: true });
    fs.renameSync(apiDir, stashedApiDir);
    stashed = true;
    console.log("[build:mobile] Temporarily stashed src/app/api for static export.");
  }

  const nextBin = path.join(
    rootDir,
    "node_modules",
    ".bin",
    process.platform === "win32" ? "next.cmd" : "next"
  );

  const result = spawnSync(nextBin, ["build"], {
    cwd: rootDir,
    stdio: "inherit",
    shell: process.platform === "win32",
    env: {
      ...process.env,
      MOBILE_BUILD: "true",
    },
  });

  if (result.error) {
    throw result.error;
  }
  exitCode = result.status ?? 1;
} finally {
  if (stashed) {
    restoreApiDir();
    stashed = false;
    console.log("[build:mobile] Restored src/app/api.");
  }
}

if (exitCode !== 0) {
  process.exit(exitCode);
}

const indexHtml = path.join(outDir, "index.html");
if (!fs.existsSync(indexHtml)) {
  console.error(`[build:mobile] Expected static export entry not found: ${indexHtml}`);
  process.exit(1);
}

console.log("[build:mobile] Static export complete: out/index.html verified.");
