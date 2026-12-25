import type { DebateSession } from "./types";

/**
 * Storage adapter interface so the in-memory Map can be swapped cleanly
 * for SQLite, Postgres, or Redis without touching route handlers.
 */
export interface SessionStore {
  get(id: string): DebateSession | undefined;
  set(session: DebateSession): DebateSession;
  delete(id: string): boolean;
  size(): number;
}

const MAX_SESSIONS = 200;

declare global {
  var __debateAuthorSessions: Map<string, DebateSession> | undefined;
}

function getBackingMap(): Map<string, DebateSession> {
  if (!globalThis.__debateAuthorSessions) {
    globalThis.__debateAuthorSessions = new Map<string, DebateSession>();
  }
  return globalThis.__debateAuthorSessions;
}

export const sessionStore: SessionStore = {
  get(id: string) {
    return getBackingMap().get(id);
  },
  set(session: DebateSession) {
    const map = getBackingMap();
    if (map.size >= MAX_SESSIONS && !map.has(session.id)) {
      const oldestKey = map.keys().next().value;
      if (oldestKey) map.delete(oldestKey);
    }
    session.updatedAt = new Date().toISOString();
    map.set(session.id, session);
    return session;
  },
  delete(id: string) {
    return getBackingMap().delete(id);
  },
  size() {
    return getBackingMap().size;
  },
};

export function createSessionId(): string {
  return `dta_${crypto.randomUUID().slice(0, 12)}`;
}
