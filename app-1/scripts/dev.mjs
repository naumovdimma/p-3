import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const appRoot = fileURLToPath(new URL("../", import.meta.url));
const workspaceRoot = path.resolve(appRoot, "..");
const backendRoot = path.join(workspaceRoot, "app-2");

function readDotEnv(filePath) {
  if (!existsSync(filePath)) return {};
  const values = {};
  for (const rawLine of readFileSync(filePath, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const match = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
    if (!match) continue;
    let value = match[2];
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    values[match[1]] = value;
  }
  return values;
}

async function backendIsRunning() {
  if (typeof fetch !== "function") return false;
  try {
    const response = await fetch("http://127.0.0.1:8000/api/health", {
      signal: AbortSignal.timeout(1000),
    });
    return response.ok;
  } catch {
    return false;
  }
}

let backend = null;
let shuttingDown = false;

if (!(await backendIsRunning())) {
  const backendEnv = {
    ...process.env,
    ...readDotEnv(path.join(backendRoot, ".env")),
    PORT: "8000",
  };
  backend = spawn(process.execPath, ["scripts/amazi-development.mjs"], {
    cwd: backendRoot,
    env: backendEnv,
    stdio: "inherit",
  });
  backend.on("exit", (code) => {
    if (!shuttingDown) console.error(`Backend exited with code ${code ?? 0}`);
    backend = null;
  });
}

const vite = spawn(
  process.execPath,
  [path.join(appRoot, "node_modules", "vite", "bin", "vite.js")],
  { cwd: appRoot, env: process.env, stdio: "inherit" },
);

const shutdown = (signal) => {
  if (shuttingDown) return;
  shuttingDown = true;
  vite.kill(signal);
  backend?.kill(signal);
};

process.once("SIGTERM", () => shutdown("SIGTERM"));
process.once("SIGINT", () => shutdown("SIGINT"));

vite.on("exit", (code, signal) => {
  shuttingDown = true;
  backend?.kill("SIGTERM");
  if (signal) process.kill(process.pid, signal);
  else process.exit(code ?? 0);
});
