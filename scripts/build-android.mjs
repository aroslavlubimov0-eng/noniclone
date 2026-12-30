import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";

const isWindows = process.platform === "win32";
const npx = isWindows ? "npx.cmd" : "npx";

function run(command, args, cwd = process.cwd()) {
  const result = spawnSync(command, args, {
    cwd,
    stdio: "inherit",
    shell: isWindows
  });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

if (!existsSync("android")) {
  run(npx, ["cap", "add", "android"]);
}
run(npx, ["cap", "sync", "android"]);

const gradle = isWindows ? "gradlew.bat" : "./gradlew";
run(gradle, ["assembleDebug"], "android");

console.log("APK: android/app/build/outputs/apk/debug/app-debug.apk");
