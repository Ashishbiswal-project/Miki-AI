export type CallStatus =
  | "idle"
  | "connecting"
  | "connected"
  | "reconnecting"
  | "error";

export type AssistantPhase = "idle" | "listening" | "speaking" | "searching";

export type VideoSourceMode = "none" | "camera" | "screen";

export type DetailMode = "concise" | "detailed";

export type AppView = "studio" | "history";

export interface GroundingSource {
  title: string;
  url: string;
  query?: string;
  timestamp: number;
}

export interface TranscriptEntry {
  id: string;
  role: "user" | "assistant";
  text: string;
  timestamp: number;
  streaming?: boolean;
  hasSnapshot?: boolean;
  sources?: GroundingSource[];
}

export interface VoiceOption {
  id: string;
  displayName: string;
  description: string;
  accent?: string;
  gender?: string;
}

export interface SessionSettings {
  voiceName: string;
  searchEnabled: boolean;
  detailMode: DetailMode;
  autoGreet: boolean;
  frameRate: number; // frames per second (max 1)
}

export interface SavedSession {
  id: string;
  startedAt: number;
  endedAt: number;
  durationSec: number;
  voiceName: string;
  title: string;
  entries: TranscriptEntry[];
  sources: GroundingSource[];
  searchQueries: string[];
}

export const DEFAULT_VOICES: VoiceOption[] = [
  {
    id: "Charon",
    displayName: "Charon",
    description: "Composed, measured, warm baritone",
    gender: "male",
  },
  {
    id: "Orus",
    displayName: "Orus",
    description: "Calm, authoritative, studio clear",
    gender: "male",
  },
  {
    id: "Fenrir",
    displayName: "Fenrir",
    description: "Grounded, steady, conversational",
    gender: "male",
  },
  {
    id: "Zephyr",
    displayName: "Zephyr",
    description: "Smooth, bright, relaxed cadence",
    gender: "female",
  },
  {
    id: "Kore",
    displayName: "Kore",
    description: "Poised, articulate, crisp diction",
    gender: "female",
  },
  {
    id: "Aoede",
    displayName: "Aoede",
    description: "Warm, thoughtful, calm tone",
    gender: "female",
  },
  {
    id: "Puck",
    displayName: "Puck",
    description: "Light, agile, friendly energy",
    gender: "male",
  },
];

export const DEFAULT_SETTINGS: SessionSettings = {
  voiceName: "Charon",
  searchEnabled: true,
  detailMode: "concise",
  autoGreet: true,
  frameRate: 1,
};
