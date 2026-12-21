import next from "./.open-next/worker.js";
export * from "./.open-next/worker.js";

const api = "https://vigil-api-k43a.onrender.com";
const worker = {
  async scheduled() {
    const response = await fetch(api + "/health", {
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(90000),
    });
    if (!response.ok || (await response.json()).status !== "ok") {
      throw new Error("Échec du contrôle quotidien API/PostgreSQL (HTTP " + response.status + ")");
    }
    console.info("Vigil • API et PostgreSQL disponibles");
  },

  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname !== "/health" && url.pathname !== "/ws" && !url.pathname.startsWith("/api/v1/")) {
      return next.fetch(request, env, ctx);
    }

    const target = new URL(api);
    target.pathname = url.pathname;
    target.search = url.search;
    const headers = new Headers();
    for (const name of ["accept", "content-type", "origin", "x-vigil-workspace", "x-api-key",
      "authorization", "upgrade", "sec-websocket-key", "sec-websocket-version", "sec-websocket-protocol"]) {
      const value = request.headers.get(name);
      if (value) headers.set(name, value);
    }
    const cookies = request.headers.get("cookie")?.split(/;\s*/)
      .filter(item => /^(?:__Host-vigil_session|vigil_google|vigil_github)=/.test(item));
    if (cookies?.length) headers.set("cookie", cookies.join("; "));

    // Keep OAuth redirects in the browser. Never forward credentials to a redirect target.
    return fetch(target, {
      method: request.method,
      headers,
      body: request.body,
      redirect: "manual",
      cache: "no-store",
    });
  },
};

export default worker;
