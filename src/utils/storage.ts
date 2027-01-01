import { DEFAULT_SETTINGS, type SavedSession, type SessionSettings } from "../types";

const SETTINGS_KEY = "miki_settings_v1";
const SESSIONS_KEY = "miki_sessions_v1";
const MAX_SAVED_SESSIONS = 30;

export function loadSettings(): SessionSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<SessionSettings>;
    return {
      voiceName: typeof parsed.voiceName === "string" ? parsed.voiceName : DEFAULT_SETTINGS.voiceName,
      searchEnabled:
        typeof parsed.searchEnabled === "boolean"
          ? parsed.searchEnabled
          : DEFAULT_SETTINGS.searchEnabled,
      detailMode: parsed.detailMode === "detailed" ? "detailed" : "concise",
      autoGreet:
        typeof parsed.autoGreet === "boolean" ? parsed.autoGreet : DEFAULT_SETTINGS.autoGreet,
      frameRate:
        typeof parsed.frameRate === "number" && parsed.frameRate > 0 && parsed.frameRate <= 1
          ? parsed.frameRate
          : DEFAULT_SETTINGS.frameRate,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: SessionSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadSessions(): SavedSession[] {
  try {
    const raw = localStorage.getItem(SESSIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedSession[]) : [];
  } catch {
    return [];
  }
}

export function saveSession(session: SavedSession): SavedSession[] {
  const existing = loadSessions().filter((s) => s.id !== session.id);
  const next = [session, ...existing].slice(0, MAX_SAVED_SESSIONS);
  try {
    localStorage.setItem(SESSIONS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function deleteSession(id: string): SavedSession[] {
  const next = loadSessions().filter((s) => s.id !== id);
  try {
    localStorage.setItem(SESSIONS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function clearAllSessions(): void {
  try {
    localStorage.removeItem(SESSIONS_KEY);
  } catch {
    // Ignore storage errors
  }
}
