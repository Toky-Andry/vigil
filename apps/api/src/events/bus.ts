import { EventEmitter } from "node:events";

export type LiveEvent =
  | { type: "metric"; server_id: string }
  | { type: "incident"; action: "opened" | "resolved"; server_id: string };

const emitter = new EventEmitter();

export function onMemberRemoved(workspace: string, user: string, listener: () => void) {
  const key = `removed:${workspace}:${user}`;
  emitter.on(key, listener);
  return () => emitter.off(key, listener);
}

export function notifyMemberRemoved(workspace: string, user: string) {
  emitter.emit(`removed:${workspace}:${user}`);
}

export function publish(event: LiveEvent, workspaceId: string): void {
  emitter.emit("event", event, workspaceId);
}

export function subscribe(listener: (event: LiveEvent, workspaceId: string) => void): () => void {
  emitter.on("event", listener);
  return () => emitter.off("event", listener);
}