import type { FastifyInstance } from "fastify";
import { corsOrigins } from "../config.js";
import { subscribe } from "../events/bus.js";
import { findSession, onSessionRevoked, sessionKey } from "../auth.js";

// Les navigateurs n'appliquent pas CORS aux WebSockets : on vérifie l'origine ici.
export async function streamRoutes(app: FastifyInstance) {
  app.get("/ws", { websocket: true }, async (socket, req) => {
    const origin = req.headers.origin;
    if (origin && !corsOrigins.includes(origin)) {
      socket.close(1008, "origin not allowed");
      return;
    }
    const key = sessionKey(req);
    const close = () => socket.close(1008, "authentication required");
    if (!key) {
      close();
      return;
    }
    // La déconnexion peut survenir pendant la lecture de la session.
    socket.once("close", onSessionRevoked(key, close));
    const session = await findSession(key);
    if (socket.readyState !== socket.OPEN) return;
    if (!session || session.expires_at.getTime() <= Date.now()) {
      close();
      return;
    }
    const expiry = setTimeout(close, session.expires_at.getTime() - Date.now());
    const unsubscribe = subscribe((event) => {
      if (socket.readyState === socket.OPEN) socket.send(JSON.stringify(event));
    });
    socket.once("close", () => {
      clearTimeout(expiry);
      unsubscribe();
    });
  });
}
