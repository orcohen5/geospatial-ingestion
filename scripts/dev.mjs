import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { fileURLToPath } from "node:url";
import path from "node:path";
import fs from "node:fs";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

async function getFreePort(startPort) {
  let port = startPort;
  while (port < startPort + 50) {
    const isFree = await isPortFree(port);
    if (isFree) return port;
    port += 1;
  }
  throw new Error(`No free ports found starting at ${startPort}.`);
}

function isPortFree(port) {
  return new Promise((resolve) => {
    const server = createServer();
    server.once("error", () => resolve(false));
    server.once("listening", () => {
      server.close(() => resolve(true));
    });
    server.listen(port, "127.0.0.1");
  });
}

function run(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      stdio: "inherit",
      shell: true,
      ...options
    });
    child.on("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${command} ${args.join(" ")} exited with ${code}`));
    });
  });
}

function runDetached(command, args, options = {}) {
  const child = spawn(command, args, {
    stdio: "inherit",
    shell: true,
    ...options
  });
  return child;
}

async function main() {
  const apiPort = await getFreePort(3000);
  const uiPort = await getFreePort(5173);

  fs.rmSync(path.join(rootDir, "backend", "api", "dist"), { recursive: true, force: true });
  fs.rmSync(path.join(rootDir, "backend", "worker", "dist"), { recursive: true, force: true });
  fs.rmSync(path.join(rootDir, "backend", "watcher", "dist"), { recursive: true, force: true });
  fs.rmSync(path.join(rootDir, "backend", "shared", "dist"), { recursive: true, force: true });
  fs.rmSync(path.join(rootDir, "ui", "app", "dist"), { recursive: true, force: true });

  await run("npm", ["--workspace", "backend/shared", "run", "build"], { cwd: rootDir });
  await run("npm", ["--workspace", "backend/api", "run", "build"], { cwd: rootDir });
  await run("npm", ["--workspace", "backend/worker", "run", "build"], { cwd: rootDir });
  await run("npm", ["--workspace", "backend/watcher", "run", "build"], { cwd: rootDir });

  const uiEnv = {
    ...process.env,
    VITE_API_URL: `http://localhost:${apiPort}`
  };
  await run("npm", ["--workspace", "ui/app", "run", "build"], { cwd: rootDir, env: uiEnv });

  const defaultDbUrl = "postgres://postgres:postgres@localhost:5433/geospatial";
  const sharedEnv = {
    ...process.env,
    API_PORT: String(apiPort),
    ROOT_DIR: rootDir,
    DB_URL: process.env.DB_URL ?? defaultDbUrl
  };
  runDetached("node", ["backend/api/dist/server.js"], { cwd: rootDir, env: sharedEnv });
  runDetached("node", ["backend/worker/dist/worker.js"], { cwd: rootDir, env: sharedEnv });
  runDetached("node", ["backend/watcher/dist/file-watcher.js"], { cwd: rootDir, env: sharedEnv });
  runDetached("npm", ["--workspace", "ui/app", "run", "start", "--", "--port", String(uiPort)], {
    cwd: rootDir,
    env: sharedEnv
  });

  console.log(`[dev] API running on http://localhost:${apiPort}`);
  console.log(`[dev] UI running on http://localhost:${uiPort}`);
  console.log(`[dev] DB URL: ${sharedEnv.DB_URL}`);
}

main().catch((error) => {
  console.error("[dev] failed", error);
  process.exit(1);
});
