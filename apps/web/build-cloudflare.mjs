import { spawnSync } from "node:child_process";

// Keep the standalone portfolio build independent of Cloudflare's API proxy.
const result = spawnSync("opennextjs-cloudflare build", {
  shell: true,
  stdio: "inherit",
  env: {
    ...process.env,
    VIGIL_PORTFOLIO: "false",
    NEXT_PUBLIC_API_URL: "https://vigil-web.oneclic.workers.dev",
  },
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
