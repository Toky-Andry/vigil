import type { FastifyInstance } from "fastify";
import { corsOrigins } from "../config.js";
import { z } from "zod";
import { subscribe, onMemberRemoved } from "../events/bus.js";
import { canAccessWorkspace, findSession, onSessionRevoked, sessionKey } from "../auth.js";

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
    if (!session?.emailVerified || session.expires_at.getTime() <= Date.now()) {
      close();
      return;
    }
    const query = z.object({ workspace: z.uuid().optional() }).safeParse(req.query);
    const workspace = query.success ? query.data.workspace ?? session.id : null;
    const removed = () => socket.close(1008, "workspace unavailable");
    if (!workspace) return removed();
    socket.once("close", onMemberRemoved(workspace, session.id, removed));
    if (!(await canAccessWorkspace(session.id, workspace))) return removed();
    if (socket.readyState !== socket.OPEN) return;
    const expiry = setTimeout(close, session.expires_at.getTime() - Date.now());
    const unsubscribe = subscribe(async (event, eventWorkspace) => {
      if (workspace !== eventWorkspace) return;
      try {
        if (!(await canAccessWorkspace(session.id, workspace))) return removed();
        if (socket.readyState === socket.OPEN) socket.send(JSON.stringify(event));
      } catch {
        socket.close(1011, "stream unavailable");
      }
    });
    socket.once("close", () => {
      clearTimeout(expiry);
      unsubscribe();
    });
  });
}
