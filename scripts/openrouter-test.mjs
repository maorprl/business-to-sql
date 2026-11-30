import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { localTestHost, localTestPort } from "../src/ai/local-test-config.mjs";

const require = createRequire(import.meta.url);
const server = spawn(process.execPath, [
  require.resolve("next/dist/bin/next"), "dev", "--hostname", localTestHost, "--port", String(localTestPort),
], {
  stdio: "inherit",
  env: { ...process.env, NODE_ENV: "development", OPENROUTER_LOCAL_TEST: "1" },
});
server.on("exit", (code) => { process.exitCode = code ?? 1; });
server.on("error", () => {
  console.error("Could not start the local OpenRouter test server.");
  process.exitCode = 1;
});
