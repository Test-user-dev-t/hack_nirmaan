// Runs the API and the web app together. Stops both when either one exits.
import { spawn } from "node:child_process";

const children = ["dev:api", "dev:web"].map((script) =>
  spawn("npm", ["run", script], { stdio: "inherit", detached: true })
);

let stopping = false;
function stopAll(code) {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    try {
      process.kill(-child.pid, "SIGTERM");
    } catch {
      // Already stopped.
    }
  }
  process.exitCode = code;
}

for (const child of children) child.on("exit", (code) => stopAll(code ?? 0));
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => stopAll(0));
