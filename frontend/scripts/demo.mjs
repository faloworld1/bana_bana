import { spawn } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const nextCli = require.resolve("next/dist/bin/next");
const child = spawn(process.execPath, [nextCli, "dev"], {
  cwd: process.cwd(),
  env: { ...process.env, NEXT_PUBLIC_DEMO_MODE: "true" },
  stdio: "inherit",
});

child.on("error", (error) => {
  console.error("Impossible de démarrer la démo Next.js.", error);
  process.exitCode = 1;
});

child.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exitCode = code ?? 1;
});
