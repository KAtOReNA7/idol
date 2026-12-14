import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { readExecutionProfile } from "./execution-profile.mjs";

const [command, ...args] = process.argv.slice(2);
if (!["dev", "build"].includes(command)) throw new Error("Expected dev or build.");
const managedLinux = readExecutionProfile() === "managed-linux";

if (managedLinux && command === "build") {
  const result = spawnSync("bash", [
    fileURLToPath(new URL("./build-verified.sh", import.meta.url)), ...args,
  ], { stdio: "inherit" });
  if (result.error) throw result.error;
  process.exit(result.status ?? 1);
}

// Portable builds use Vite directly. Keep the Vinext plugin in vite.config.ts
// and let the Sites host pass its environment through the current process.
const portableBuild = !managedLinux && command === "build";
const useNativeConfig = portableBuild &&
  !args.some(arg => arg === "--configLoader" || arg.startsWith("--configLoader="));

// Import in this process so the preview owner retains its PID and signals.
const cli = new URL(managedLinux || portableBuild
  ? "../node_modules/vite/bin/vite.js"
  : "../node_modules/vinext/dist/cli.js", import.meta.url);
process.argv = [process.execPath, fileURLToPath(cli), command,
  ...(useNativeConfig ? ["--configLoader", "native"] : []),
  ...(!managedLinux && command === "dev" ? ["--port", "5173"] : []), ...args];
await import(cli.href);
