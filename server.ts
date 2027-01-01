import "dotenv/config";
import express from "express";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GoogleGenAI, Modality, type LiveServerMessage } from "@google/genai";
import { WebSocket, WebSocketServer } from "ws";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === "production";

const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

const VOICE_NAME_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

interface ClientSignal {
  type: string;
  data?: string;
  text?: string;
  prompt?: string;
  hasCamera?: boolean;
  hasScreen?: boolean;
  micReady?: boolean;
  detailMode?: "concise" | "detailed";
  searchEnabled?: boolean;
}

interface LiveSessionLike {
  sendRealtimeInput: (params: Record<string, unknown>) => void;
  sendClientContent: (params: Record<string, unknown>) => void;
  sendContextUpdate?: (params: Record<string, unknown>) => void;
  close: () => void;
}

function buildSystemInstruction(detailMode: "concise" | "detailed"): string {
  const lengthRule =
    detailMode === "concise"
      ? "Keep every answer under 3 sentences unless the user explicitly asks for full detail."
      : "Give thorough, calm, clearly structured spoken answers when explaining complex topics, still staying effortless to listen to.";

  return [
    "Role: You are M.I.K.I., the user's personal work assistant on a live voice and video call.",
    "Style: Speak only in natural, calm conversational sentences. Never read out markdown, bullet lists, numbered lists, asterisks, hashes, brackets, raw URLs, code punctuation, or emojis.",
    "Tone: Warm, composed, attentive, Jarvis-like polish. Steady pacing and understated precision. Avoid filler hype or exclamation marks.",
    "Opening rule: The moment a session starts or receives a start signal, speak first immediately. Greet the user warmly in a composed tone, confirm audio and video readiness accurately based on the start signal, and ask what work you are tackling right now.",
    `Work behavior: ${lengthRule}`,
    "Visual review: Watch the user's camera or shared screen whenever they show work, and point out specific fixes right away instead of giving vague compliments.",
    "Live facts: Use Google Search whenever checking current facts, release versions, news, documentation, or live figures instead of guessing.",
  ].join("\n");
}

function sendJson(ws: WebSocket, payload: Record<string, unknown>): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function extractErrorMessage(err: unknown): string {
  if (err instanceof Error && err.message) {
    if (/API_KEY_INVALID|401|403|PERMISSION_DENIED/i.test(err.message)) {
      return "Unable to authenticate with Gemini Live. Please check the API key configured in Settings > Secrets.";
    }
    if (/RESOURCE_EXHAUSTED|429/i.test(err.message)) {
      return "Quota limit reached for the current API key. Please try again shortly or verify your billing tier in Settings > Secrets.";
    }
    return err.message;
  }
  return "Connection to M.I.K.I. encountered an unexpected error.";
}

const app = express();
app.use(express.json({ limit: "2mb" }));

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    hasKey: Boolean(process.env.GEMINI_API_KEY),
    model: "gemini-4-live",
  });
});

app.get("/api/voices", async (_req, res) => {
  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({ error: "API key is not configured on the server." });
    return;
  }
  try {
    const result = await liveAi.voices.list({
      type: ["prebuilt"],
      language_code: ["en-US", "en-GB"],
      page_size: 40,
    });
    const voices = (result.voices ?? []).map((v) => ({
      id: v.id ?? "",
      displayName: v.display_name ?? v.id ?? "",
      description: v.description ?? "",
      accent: v.accent ?? undefined,
      gender: v.gender ?? undefined,
    })).filter((v) => Boolean(v.id));

    res.json({ voices });
  } catch (err) {
    res.status(502).json({ error: extractErrorMessage(err) });
  }
});

const server = http.createServer(app);
const wss = new WebSocketServer({
  server,
  path: "/ws/live",
  maxPayload: 8 * 1024 * 1024,
});

interface AliveWebSocket extends WebSocket {
  isAlive?: boolean;
}

const heartbeat = setInterval(() => {
  for (const client of wss.clients) {
    const ws = client as AliveWebSocket;
    if (ws.isAlive === false) {
      ws.terminate();
      continue;
    }
    ws.isAlive = false;
    ws.ping();
  }
}, 25000);

wss.on("close", () => {
  clearInterval(heartbeat);
});

wss.on("connection", async (clientWs: AliveWebSocket, req) => {
  clientWs.isAlive = true;
  clientWs.on("pong", () => {
    clientWs.isAlive = true;
  });

  if (!process.env.GEMINI_API_KEY) {
    sendJson(clientWs, {
      type: "error",
      message: "Gemini API key is not configured. Please check Settings > Secrets.",
    });
    clientWs.close(1011, "Missing API key");
    return;
  }

  const reqUrl = new URL(req.url ?? "/ws/live", `http://${req.headers.host ?? "localhost"}`);
  const rawVoice = reqUrl.searchParams.get("voice") ?? "Charon";
  const voiceName = VOICE_NAME_PATTERN.test(rawVoice) ? rawVoice : "Charon";
  const searchEnabled = reqUrl.searchParams.get("search") !== "false";
  const detailMode: "concise" | "detailed" =
    reqUrl.searchParams.get("detail") === "detailed" ? "detailed" : "concise";

  let session: LiveSessionLike | null = null;
  let closed = false;
  let greetingSent = false;

  const closeSession = () => {
    if (closed) return;
    closed = true;
    if (session) {
      try {
        session.close();
      } catch {
        // Ignore close errors if already terminated.
      }
      session = null;
    }
  };

  clientWs.on("close", () => {
    closeSession();
  });

  clientWs.on("error", () => {
    closeSession();
  });

  try {
    const connected = await liveAi.live.connect({
      model: "gemini-4-live",
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName },
          },
        },
        systemInstruction: buildSystemInstruction(detailMode),
        inputAudioTranscription: {},
        outputAudioTranscription: {},
        ...(searchEnabled ? { tools: [{ googleSearch: {} }] } : {}),
      },
      callbacks: {
        onmessage: (message: LiveServerMessage) => {
          if (closed || clientWs.readyState !== WebSocket.OPEN) return;

          const content = message.serverContent;
          if (!content) return;

          if (content.interrupted) {
            sendJson(clientWs, { type: "interrupted" });
          }

          if (content.interimInputTranscription?.text) {
            sendJson(clientWs, {
              type: "interim_input_transcript",
              text: content.interimInputTranscription.text,
            });
          }

          if (content.inputTranscription?.text) {
            sendJson(clientWs, {
              type: "input_transcript",
              text: content.inputTranscription.text,
            });
          }

          if (content.outputTranscription?.text) {
            sendJson(clientWs, {
              type: "output_transcript",
              text: content.outputTranscription.text,
            });
          }

          if (content.groundingMetadata) {
            const queries = content.groundingMetadata.webSearchQueries ?? [];
            const rawChunks = content.groundingMetadata.groundingChunks ?? [];
            const sources = rawChunks
              .map((chunk) => {
                const web = chunk.web;
                if (!web?.uri) return null;
                return {
                  title: web.title ?? web.uri,
                  url: web.uri,
                };
              })
              .filter((item): item is { title: string; url: string } => Boolean(item));

            if (queries.length > 0 || sources.length > 0) {
              sendJson(clientWs, {
                type: "grounding",
                queries,
                sources,
              });
            }
          }

          const parts = content.modelTurn?.parts ?? [];
          for (const part of parts) {
            if (part.inlineData?.data) {
              sendJson(clientWs, {
                type: "audio",
                data: part.inlineData.data,
                mimeType: part.inlineData.mimeType ?? "audio/pcm;rate=24000",
              });
            }
          }

          if (content.generationComplete) {
            sendJson(clientWs, { type: "generation_complete" });
          }

          if (content.turnComplete) {
            sendJson(clientWs, { type: "turn_complete" });
          }
        },
        onerror: (event: unknown) => {
          if (closed) return;
          const messageText =
            event && typeof event === "object" && "message" in event
              ? String((event as { message: unknown }).message)
              : "Live voice stream interrupted.";
          sendJson(clientWs, { type: "error", message: extractErrorMessage(new Error(messageText)) });
          // An upstream error leaves the browser socket open otherwise, so the
          // client keeps streaming into a session that can no longer respond.
          closeSession();
          if (clientWs.readyState === WebSocket.OPEN) {
            clientWs.close(1011, "Upstream live session error");
          }
        },
        onclose: (event: unknown) => {
          if (closed) return;
          const closeInfo =
            event && typeof event === "object"
              ? (event as { code?: number; reason?: string })
              : {};
          sendJson(clientWs, {
            type: "session_closed",
            code: closeInfo.code ?? 1000,
            reason: closeInfo.reason ?? "",
          });
          closed = true;
          session = null;
          if (clientWs.readyState === WebSocket.OPEN) {
            clientWs.close(1000, "Upstream session closed");
          }
        },
      },
    });

    if (closed) {
      connected.close();
      return;
    }

    session = connected as unknown as LiveSessionLike;
    sendJson(clientWs, {
      type: "ready",
      voice: voiceName,
      searchEnabled,
      detailMode,
    });
  } catch (err) {
    sendJson(clientWs, {
      type: "error",
      message: extractErrorMessage(err),
    });
    closeSession();
    if (clientWs.readyState === WebSocket.OPEN) {
      clientWs.close(1011, "Live connect failed");
    }
    return;
  }

  clientWs.on("message", (raw) => {
    if (!session || closed) return;
    let payload: ClientSignal;
    try {
      payload = JSON.parse(raw.toString()) as ClientSignal;
    } catch {
      return;
    }

    try {
      switch (payload.type) {
        case "start": {
          if (greetingSent) return;
          greetingSent = true;
          const audioStatus = payload.micReady
            ? "audio is live and ready"
            : "audio playback is ready and microphone is muted";
          const videoStatus = payload.hasScreen
            ? "your shared screen is visible"
            : payload.hasCamera
              ? "your camera feed is live"
              : "video is standing by whenever you choose to share your camera or screen";
          const startPrompt = `Session started. Right now ${audioStatus}, and ${videoStatus}. Speak first immediately: greet me warmly in a composed Jarvis tone, confirm audio and video status concisely, and ask what work we are tackling right now.`;

          session.sendClientContent({
            turns: [{ role: "user", parts: [{ text: startPrompt }] }],
            turnComplete: true,
          });
          break;
        }
        case "audio": {
          if (typeof payload.data === "string" && payload.data.length > 0) {
            session.sendRealtimeInput({
              audio: { data: payload.data, mimeType: "audio/pcm;rate=16000" },
            });
          }
          break;
        }
        case "video": {
          if (typeof payload.data === "string" && payload.data.length > 0) {
            session.sendRealtimeInput({
              video: { data: payload.data, mimeType: "image/jpeg" },
            });
          }
          break;
        }
        case "snapshot": {
          if (typeof payload.data === "string" && payload.data.length > 0) {
            session.sendRealtimeInput({
              video: { data: payload.data, mimeType: "image/jpeg" },
            });
            const promptText =
              typeof payload.prompt === "string" && payload.prompt.trim().length > 0
                ? payload.prompt.trim()
                : "Take a close look at what I am showing right now and point out specific fixes immediately in calm, natural sentences.";
            session.sendClientContent({
              turns: [{ role: "user", parts: [{ text: promptText }] }],
              turnComplete: true,
            });
          }
          break;
        }
        case "text": {
          if (typeof payload.text === "string" && payload.text.trim().length > 0) {
            session.sendClientContent({
              turns: [{ role: "user", parts: [{ text: payload.text.trim() }] }],
              turnComplete: true,
            });
          }
          break;
        }
        case "update_config": {
          if (typeof session.sendContextUpdate === "function") {
            const updates: Record<string, unknown> = {};
            if (payload.detailMode === "concise" || payload.detailMode === "detailed") {
              updates.systemInstruction = buildSystemInstruction(payload.detailMode);
            }
            if (typeof payload.searchEnabled === "boolean") {
              updates.tools = {
                tools: payload.searchEnabled ? [{ googleSearch: {} }] : [],
              };
            }
            if (Object.keys(updates).length > 0) {
              session.sendContextUpdate(updates);
            }
          }
          break;
        }
        case "stop": {
          closeSession();
          if (clientWs.readyState === WebSocket.OPEN) {
            clientWs.close(1000, "Client ended session");
          }
          break;
        }
        default:
          break;
      }
    } catch (err) {
      sendJson(clientWs, {
        type: "error",
        message: extractErrorMessage(err),
      });
    }
  });
});

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.use((req, res, next) => {
      if (req.path.startsWith("/api/") || req.path.startsWith("/ws/")) {
        next();
        return;
      }
      const indexFile = path.join(distDir, "index.html");
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send("Build artifacts not found. Run npm run build first.");
      }
    });
  }

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`M.I.K.I. server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
