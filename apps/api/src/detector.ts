import { spawn, type ChildProcess } from "node:child_process";
import { createInterface } from "node:readline";
import type { FastifyBaseLogger } from "fastify";
import { config } from "./config.js";

// Le processus local ne reçoit ni accès PostgreSQL ni secrets OAuth ou Brevo.
export function startDetector(log: FastifyBaseLogger) {
  const token = config.VIGIL_INTERNAL_TOKEN;
  if (!token) throw new Error("VIGIL_INTERNAL_TOKEN requis pour la détection");
  let child: ChildProcess | undefined;
  let retry: NodeJS.Timeout | undefined;
  let stopped = false;
  let lastCycle = 0;
  function launch() {
    const processHandle = spawn("/opt/detector/bin/python", ["-u", "/opt/detector/anomaly_service.py"], {
      env: {
        VIGIL_INTERNAL_TOKEN: token,
        VIGIL_API_URL: "http://127.0.0.1:" + config.PORT,
        VIGIL_REPORT_CYCLES: "1",
        OMP_NUM_THREADS: "1", OPENBLAS_NUM_THREADS: "1", MKL_NUM_THREADS: "1",
        PYTHONDONTWRITEBYTECODE: "1",
      },
      stdio: ["ignore", "pipe", "inherit"],
    });
    child = processHandle;
    createInterface({ input: processHandle.stdout }).on("line", line => {
      if (line === "cycle-ok") lastCycle = Date.now();
    });
    processHandle.on("error", () => log.error("Démarrage du détecteur impossible"));
    processHandle.once("close", () => {
      lastCycle = 0;
      if (stopped) return;
      log.warn("Redémarrage du détecteur dans 30 secondes");
      retry = setTimeout(launch, 30000);
    });
  }
  launch();
  return {
    status: () => Date.now() - lastCycle < 60000 ? "running" : "pending",
    stop() {
      stopped = true;
      clearTimeout(retry);
      child?.kill();
    },
  };
}
