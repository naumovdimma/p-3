import http from "node:http";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, symlinkSync, unlinkSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const appRoot = fileURLToPath(new URL("../", import.meta.url));
const managedRuntimeBin = path.join(appRoot, "vendor", ".amazi-php-runtime", "bin");
const managedPhp = path.join(managedRuntimeBin, "php");

const exposeManagedCommand = (name) => {
  const target = path.join(managedRuntimeBin, name);
  if (!existsSync(target)) return;
  mkdirSync("/tmp/bin", { recursive: true });
  const link = path.join("/tmp/bin", name);
  try {
    unlinkSync(link);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  symlinkSync(target, link);
};

exposeManagedCommand("php");
exposeManagedCommand("composer");

const port = Number(process.env.PORT);
const phpPort = Number(process.env.PHP_PORT || 8001);

if (!Number.isInteger(port) || port < 1) {
  throw new Error("PORT must be configured");
}

if (!Number.isInteger(phpPort) || phpPort < 1 || phpPort === port) {
  throw new Error("PHP_PORT must be a valid port different from PORT");
}

// The managed runtime keeps PHP's temp dir inside vendor; after a clean
// checkout or workspace restore the empty directory may be missing. PHP then
// discards large JSON POST bodies (for example BTI scans) before the app sees
// them, so make sure it exists before starting the server.
if (existsSync(managedPhp)) {
  mkdirSync(path.join(appRoot, "vendor", ".amazi-php-runtime", "tmp"), { recursive: true });
}

const php = spawn(
  existsSync(managedPhp) ? managedPhp : "php",
  ["-S", `127.0.0.1:${phpPort}`, "-t", "backend/web", "backend/web/router.php"],
  {
    stdio: "inherit",
    env: { ...process.env, PHP_CLI_SERVER_WORKERS: process.env.PHP_CLI_SERVER_WORKERS ?? "4" },
  },
);

php.on("error", (error) => {
  console.error(`Unable to start PHP backend: ${error.message}`);
  process.exitCode = 1;
});

php.on("exit", (code, signal) => {
  if (!server.listening) {
    process.exitCode = code ?? 1;
    return;
  }
  console.error(`PHP backend exited${signal ? ` with ${signal}` : ` with code ${code}`}`);
  process.exitCode = code ?? 1;
  server.close(() => process.exit(process.exitCode));
});

const server = http.createServer((request, response) => {
  const upstream = http.request(
    {
      hostname: "127.0.0.1",
      port: phpPort,
      method: request.method,
      path: request.url,
      headers: request.headers,
    },
    (upstreamResponse) => {
      response.writeHead(upstreamResponse.statusCode || 502, upstreamResponse.headers);
      upstreamResponse.pipe(response);
    },
  );

  upstream.on("error", () => {
    if (!response.headersSent) {
      response.writeHead(502, { "content-type": "application/json; charset=utf-8" });
    }
    response.end(JSON.stringify({ error: "PHP backend is not running" }));
  });

  request.pipe(upstream);
});

server.listen(port, "0.0.0.0");

const shutdown = () => {
  server.close();
  php.kill("SIGTERM");
};

process.once("SIGTERM", shutdown);
process.once("SIGINT", shutdown);
