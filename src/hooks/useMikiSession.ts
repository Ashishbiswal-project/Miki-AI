import { useCallback, useEffect, useRef, useState } from "react";
import type {
  AssistantPhase,
  CallStatus,
  GroundingSource,
  SavedSession,
  SessionSettings,
  TranscriptEntry,
  VideoSourceMode,
} from "../types";
import {
  captureVideoFrameBase64,
  computeRms,
  downsampleTo16k,
  float32ToPcm16Base64,
  pcm16Base64ToFloat32,
} from "../utils/audio";
import { saveSession } from "../utils/storage";

interface ServerMessage {
  type: string;
  data?: string;
  text?: string;
  message?: string;
  queries?: string[];
  sources?: Array<{ title: string; url: string }>;
  voice?: string;
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function mergeTranscriptText(prev: string, incoming: string): string {
  if (!prev) return incoming;
  if (!incoming) return prev;
  // Avoid doubling if API resends a cumulative segment.
  if (incoming.startsWith(prev)) return incoming;
  const needsSpace =
    !/\s$/.test(prev) &&
    !/^\s/.test(incoming) &&
    !/^[.,!?;:'"’”)\]]/.test(incoming);
  return needsSpace ? `${prev} ${incoming}` : `${prev}${incoming}`;
}

export interface UseMikiSessionReturn {
  callStatus: CallStatus;
  phase: AssistantPhase;
  error: string | null;
  micMuted: boolean;
  speakerMuted: boolean;
  videoMode: VideoSourceMode;
  durationSec: number;
  liveCaption: string;
  interimUserText: string;
  transcript: TranscriptEntry[];
  sources: GroundingSource[];
  searchQueries: string[];
  inputLevelRef: React.MutableRefObject<number>;
  outputLevelRef: React.MutableRefObject<number>;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  lastSnapshotFlash: number;
  micPermissionError: string | null;
  videoError: string | null;
  startCall: () => Promise<void>;
  endCall: (onSaved?: (session: SavedSession) => void) => void;
  toggleMic: () => void;
  toggleSpeaker: () => void;
  toggleCamera: () => Promise<void>;
  toggleScreenShare: () => Promise<void>;
  stopVideo: () => void;
  sendSnapshot: (prompt?: string) => void;
  sendTextMessage: (text: string) => void;
  syncLiveSettings: (next: Partial<Pick<SessionSettings, "detailMode" | "searchEnabled">>) => void;
  clearError: () => void;
}

export function useMikiSession(
  settings: SessionSettings,
  onSessionSaved?: (session: SavedSession) => void
): UseMikiSessionReturn {
  const [callStatus, setCallStatus] = useState<CallStatus>("idle");
  const [phase, setPhase] = useState<AssistantPhase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [micMuted, setMicMuted] = useState(false);
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [videoMode, setVideoMode] = useState<VideoSourceMode>("none");
  const [durationSec, setDurationSec] = useState(0);
  const [liveCaption, setLiveCaption] = useState("");
  const [interimUserText, setInterimUserText] = useState("");
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);
  const [sources, setSources] = useState<GroundingSource[]>([]);
  const [searchQueries, setSearchQueries] = useState<string[]>([]);
  const [lastSnapshotFlash, setLastSnapshotFlash] = useState(0);
  const [micPermissionError, setMicPermissionError] = useState<string | null>(null);
  const [videoError, setVideoError] = useState<string | null>(null);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const onSessionSavedRef = useRef(onSessionSaved);
  onSessionSavedRef.current = onSessionSaved;

  const wsRef = useRef<WebSocket | null>(null);
  const callStatusRef = useRef<CallStatus>("idle");
  callStatusRef.current = callStatus;

  const micMutedRef = useRef(false);
  micMutedRef.current = micMuted;

  const speakerMutedRef = useRef(false);
  speakerMutedRef.current = speakerMuted;

  const videoModeRef = useRef<VideoSourceMode>("none");
  videoModeRef.current = videoMode;

  const inputAudioCtxRef = useRef<AudioContext | null>(null);
  const outputAudioCtxRef = useRef<AudioContext | null>(null);
  const outputGainRef = useRef<GainNode | null>(null);
  const outputAnalyserRef = useRef<AnalyserNode | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const micSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const nextStartTimeRef = useRef(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());

  const videoStreamRef = useRef<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const frameIntervalRef = useRef<number | null>(null);
  const timerIntervalRef = useRef<number | null>(null);
  const meterRafRef = useRef<number | null>(null);
  const sessionStartedAtRef = useRef<number>(0);

  const inputLevelRef = useRef(0);
  const outputLevelRef = useRef(0);

  // Refs for streaming transcript assembly and session saving without stale closures
  const activeAssistantIdRef = useRef<string | null>(null);
  const activeUserIdRef = useRef<string | null>(null);
  const transcriptRef = useRef<TranscriptEntry[]>([]);
  const sourcesRef = useRef<GroundingSource[]>([]);
  const queriesRef = useRef<string[]>([]);
  const pendingTurnSourcesRef = useRef<GroundingSource[]>([]);
  const searchingTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    transcriptRef.current = transcript;
  }, [transcript]);

  useEffect(() => {
    sourcesRef.current = sources;
  }, [sources]);

  useEffect(() => {
    queriesRef.current = searchQueries;
  }, [searchQueries]);

  const stopOutputPlayback = useCallback(() => {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // Already stopped
      }
      src.disconnect();
    }
    activeSourcesRef.current.clear();
    if (outputAudioCtxRef.current) {
      nextStartTimeRef.current = outputAudioCtxRef.current.currentTime;
    } else {
      nextStartTimeRef.current = 0;
    }
    outputLevelRef.current = 0;
  }, []);

  const stopFrameLoop = useCallback(() => {
    if (frameIntervalRef.current !== null) {
      window.clearInterval(frameIntervalRef.current);
      frameIntervalRef.current = null;
    }
  }, []);

  const stopVideoStream = useCallback(() => {
    stopFrameLoop();
    if (videoStreamRef.current) {
      for (const track of videoStreamRef.current.getTracks()) {
        track.stop();
      }
      videoStreamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setVideoMode("none");
  }, [stopFrameLoop]);

  const startFrameLoop = useCallback(() => {
    stopFrameLoop();
    if (!canvasRef.current) {
      canvasRef.current = document.createElement("canvas");
    }
    const fps = Math.min(1, Math.max(0.25, settingsRef.current.frameRate || 1));
    const intervalMs = Math.round(1000 / fps);

    frameIntervalRef.current = window.setInterval(() => {
      const ws = wsRef.current;
      const videoEl = videoRef.current;
      const canvas = canvasRef.current;
      if (
        !ws ||
        ws.readyState !== WebSocket.OPEN ||
        callStatusRef.current !== "connected" ||
        !videoEl ||
        !canvas ||
        videoModeRef.current === "none"
      ) {
        return;
      }
      const frame = captureVideoFrameBase64(videoEl, canvas, 960, 0.7);
      if (frame) {
        ws.send(JSON.stringify({ type: "video", data: frame }));
      }
    }, intervalMs);
  }, [stopFrameLoop]);

  // Attach video stream whenever videoMode or ref mounts
  useEffect(() => {
    if (videoRef.current && videoStreamRef.current && videoRef.current.srcObject !== videoStreamRef.current) {
      videoRef.current.srcObject = videoStreamRef.current;
      videoRef.current.play().catch(() => {});
    }
  }, [videoMode, callStatus]);

  const stopAudioPipeline = useCallback(() => {
    stopOutputPlayback();

    if (processorRef.current) {
      processorRef.current.onaudioprocess = null;
      try {
        processorRef.current.disconnect();
      } catch {
        // ignore
      }
      processorRef.current = null;
    }
    if (micSourceRef.current) {
      try {
        micSourceRef.current.disconnect();
      } catch {
        // ignore
      }
      micSourceRef.current = null;
    }
    if (micStreamRef.current) {
      for (const track of micStreamRef.current.getTracks()) {
        track.stop();
      }
      micStreamRef.current = null;
    }
    if (inputAudioCtxRef.current) {
      inputAudioCtxRef.current.close().catch(() => {});
      inputAudioCtxRef.current = null;
    }
    if (outputAudioCtxRef.current) {
      outputAudioCtxRef.current.close().catch(() => {});
      outputAudioCtxRef.current = null;
    }
    outputGainRef.current = null;
    outputAnalyserRef.current = null;
    inputLevelRef.current = 0;
    outputLevelRef.current = 0;
  }, [stopOutputPlayback]);

  // Real-time output audio analyser loop
  useEffect(() => {
    const dataArray = new Uint8Array(128);
    const tick = () => {
      const analyser = outputAnalyserRef.current;
      if (analyser && activeSourcesRef.current.size > 0 && !speakerMutedRef.current) {
        analyser.getByteTimeDomainData(dataArray);
        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) {
          const normalized = (dataArray[i] - 128) / 128;
          sum += normalized * normalized;
        }
        const rms = Math.min(1, Math.sqrt(sum / dataArray.length) * 3.8);
        outputLevelRef.current = outputLevelRef.current * 0.65 + rms * 0.35;
      } else {
        outputLevelRef.current *= 0.85;
      }
      if (micMutedRef.current || callStatusRef.current !== "connected") {
        inputLevelRef.current *= 0.82;
      }
      meterRafRef.current = window.requestAnimationFrame(tick);
    };
    meterRafRef.current = window.requestAnimationFrame(tick);
    return () => {
      if (meterRafRef.current !== null) {
        window.cancelAnimationFrame(meterRafRef.current);
      }
    };
  }, []);

  const persistCurrentSession = useCallback(
    (overrideCallback?: (saved: SavedSession) => void) => {
      const entries = transcriptRef.current.map((e) => ({ ...e, streaming: false }));
      if (entries.length === 0 || sessionStartedAtRef.current === 0) return;

      const endedAt = Date.now();
      const duration = Math.max(1, Math.round((endedAt - sessionStartedAtRef.current) / 1000));
      const firstUserMsg = entries.find((e) => e.role === "user")?.text;
      const firstAssistantMsg = entries.find((e) => e.role === "assistant")?.text;
      const rawTitle = firstUserMsg || firstAssistantMsg || "Live Work Session";
      const title = rawTitle.length > 58 ? `${rawTitle.slice(0, 58).trim()}…` : rawTitle;

      const saved: SavedSession = {
        id: makeId("session"),
        startedAt: sessionStartedAtRef.current,
        endedAt,
        durationSec: duration,
        voiceName: settingsRef.current.voiceName,
        title,
        entries,
        sources: sourcesRef.current,
        searchQueries: queriesRef.current,
      };
      saveSession(saved);
      overrideCallback?.(saved);
      onSessionSavedRef.current?.(saved);
    },
    []
  );

  const playPcmChunk = useCallback((base64Data: string) => {
    const ctx = outputAudioCtxRef.current;
    const gain = outputGainRef.current;
    if (!ctx || !gain) return;
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }

    const float32 = pcm16Base64ToFloat32(base64Data);
    if (float32.length === 0) return;

    const audioBuffer = ctx.createBuffer(1, float32.length, 24000);
    audioBuffer.copyToChannel(float32, 0);

    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(gain);

    const now = ctx.currentTime;
    if (nextStartTimeRef.current < now + 0.02) {
      nextStartTimeRef.current = now + 0.04;
    }

    source.start(nextStartTimeRef.current);
    nextStartTimeRef.current += audioBuffer.duration;
    activeSourcesRef.current.add(source);
    setPhase("speaking");

    source.onended = () => {
      source.disconnect();
      activeSourcesRef.current.delete(source);
      if (activeSourcesRef.current.size === 0 && callStatusRef.current === "connected") {
        setPhase("listening");
      }
    };
  }, []);

  const handleServerMessage = useCallback(
    (msg: ServerMessage) => {
      switch (msg.type) {
        case "ready": {
          setCallStatus("connected");
          setPhase("listening");
          sessionStartedAtRef.current = Date.now();
          setDurationSec(0);
          if (timerIntervalRef.current !== null) {
            window.clearInterval(timerIntervalRef.current);
          }
          timerIntervalRef.current = window.setInterval(() => {
            if (sessionStartedAtRef.current > 0) {
              setDurationSec(Math.floor((Date.now() - sessionStartedAtRef.current) / 1000));
            }
          }, 1000);

          if (videoModeRef.current !== "none") {
            startFrameLoop();
          }

          if (settingsRef.current.autoGreet && wsRef.current?.readyState === WebSocket.OPEN) {
            wsRef.current.send(
              JSON.stringify({
                type: "start",
                micReady: Boolean(micStreamRef.current) && !micMutedRef.current,
                hasCamera: videoModeRef.current === "camera",
                hasScreen: videoModeRef.current === "screen",
              })
            );
          }
          break;
        }
        case "audio": {
          if (msg.data) {
            playPcmChunk(msg.data);
          }
          break;
        }
        case "interrupted": {
          stopOutputPlayback();
          activeAssistantIdRef.current = null;
          setTranscript((prev) =>
            prev.map((item) => (item.streaming ? { ...item, streaming: false } : item))
          );
          setPhase("listening");
          break;
        }
        case "interim_input_transcript": {
          if (typeof msg.text === "string") {
            setInterimUserText(msg.text);
          }
          break;
        }
        case "input_transcript": {
          if (typeof msg.text === "string" && msg.text.trim()) {
            const incoming = msg.text.trim();
            setInterimUserText("");
            activeAssistantIdRef.current = null;
            setTranscript((prev) => {
              const activeId = activeUserIdRef.current;
              if (activeId) {
                return prev.map((entry) =>
                  entry.id === activeId
                    ? { ...entry, text: mergeTranscriptText(entry.text, incoming) }
                    : entry
                );
              }
              const newId = makeId("user");
              activeUserIdRef.current = newId;
              return [
                ...prev,
                {
                  id: newId,
                  role: "user",
                  text: incoming,
                  timestamp: Date.now(),
                  streaming: true,
                },
              ];
            });
          }
          break;
        }
        case "output_transcript": {
          if (typeof msg.text === "string" && msg.text.length > 0) {
            const incoming = msg.text;
            activeUserIdRef.current = null;
            setInterimUserText("");
            setLiveCaption((prev) => {
              const next = activeAssistantIdRef.current ? mergeTranscriptText(prev, incoming) : incoming.trim();
              return next;
            });
            setTranscript((prev) => {
              const finalized = prev.map((e) =>
                e.role === "user" && e.streaming ? { ...e, streaming: false } : e
              );
              const activeId = activeAssistantIdRef.current;
              if (activeId) {
                return finalized.map((entry) =>
                  entry.id === activeId
                    ? {
                        ...entry,
                        text: mergeTranscriptText(entry.text, incoming),
                        sources:
                          pendingTurnSourcesRef.current.length > 0
                            ? [...pendingTurnSourcesRef.current]
                            : entry.sources,
                      }
                    : entry
                );
              }
              const newId = makeId("miki");
              activeAssistantIdRef.current = newId;
              return [
                ...finalized,
                {
                  id: newId,
                  role: "assistant",
                  text: incoming.trim(),
                  timestamp: Date.now(),
                  streaming: true,
                  sources:
                    pendingTurnSourcesRef.current.length > 0
                      ? [...pendingTurnSourcesRef.current]
                      : undefined,
                },
              ];
            });
          }
          break;
        }
        case "grounding": {
          setPhase("searching");
          if (searchingTimeoutRef.current !== null) {
            window.clearTimeout(searchingTimeoutRef.current);
          }
          searchingTimeoutRef.current = window.setTimeout(() => {
            if (activeSourcesRef.current.size > 0) {
              setPhase("speaking");
            } else if (callStatusRef.current === "connected") {
              setPhase("listening");
            }
          }, 2600);

          const queries = Array.isArray(msg.queries) ? msg.queries : [];
          if (queries.length > 0) {
            setSearchQueries((prev) => {
              const merged = new Set([...prev, ...queries]);
              return Array.from(merged);
            });
          }

          const incomingSources = Array.isArray(msg.sources) ? msg.sources : [];
          if (incomingSources.length > 0) {
            const now = Date.now();
            const enriched: GroundingSource[] = incomingSources.map((s) => ({
              title: s.title,
              url: s.url,
              query: queries[0],
              timestamp: now,
            }));

            setSources((prev) => {
              const seen = new Set(prev.map((item) => item.url));
              const additions = enriched.filter((item) => {
                if (seen.has(item.url)) return false;
                seen.add(item.url);
                return true;
              });
              return additions.length > 0 ? [...additions, ...prev] : prev;
            });

            // Attach to current assistant turn if active
            const mergedTurnMap = new Map<string, GroundingSource>();
            for (const s of [...pendingTurnSourcesRef.current, ...enriched]) {
              if (!mergedTurnMap.has(s.url)) mergedTurnMap.set(s.url, s);
            }
            pendingTurnSourcesRef.current = Array.from(mergedTurnMap.values());

            const activeId = activeAssistantIdRef.current;
            if (activeId) {
              const turnSources = [...pendingTurnSourcesRef.current];
              setTranscript((prev) =>
                prev.map((entry) =>
                  entry.id === activeId ? { ...entry, sources: turnSources } : entry
                )
              );
            }
          }
          break;
        }
        case "turn_complete": {
          activeAssistantIdRef.current = null;
          activeUserIdRef.current = null;
          pendingTurnSourcesRef.current = [];
          setTranscript((prev) =>
            prev.map((item) => (item.streaming ? { ...item, streaming: false } : item))
          );
          if (activeSourcesRef.current.size === 0 && callStatusRef.current === "connected") {
            setPhase("listening");
          }
          break;
        }
        case "error": {
          setError(msg.message || "Connection error with M.I.K.I.");
          setCallStatus("error");
          setPhase("idle");
          break;
        }
        case "session_closed": {
          if (callStatusRef.current === "connected" || callStatusRef.current === "connecting") {
            persistCurrentSession();
            stopFrameLoop();
            stopAudioPipeline();
            if (timerIntervalRef.current !== null) {
              window.clearInterval(timerIntervalRef.current);
              timerIntervalRef.current = null;
            }
            setCallStatus("idle");
            setPhase("idle");
          }
          break;
        }
        default:
          break;
      }
    },
    [persistCurrentSession, playPcmChunk, startFrameLoop, stopAudioPipeline, stopFrameLoop, stopOutputPlayback]
  );

  const endCall = useCallback(
    (onSaved?: (saved: SavedSession) => void) => {
      persistCurrentSession(onSaved);
      stopFrameLoop();
      if (timerIntervalRef.current !== null) {
        window.clearInterval(timerIntervalRef.current);
        timerIntervalRef.current = null;
      }
      if (searchingTimeoutRef.current !== null) {
        window.clearTimeout(searchingTimeoutRef.current);
        searchingTimeoutRef.current = null;
      }
      if (wsRef.current) {
        try {
          if (wsRef.current.readyState === WebSocket.OPEN) {
            wsRef.current.send(JSON.stringify({ type: "stop" }));
          }
          wsRef.current.close();
        } catch {
          // ignore
        }
        wsRef.current = null;
      }
      stopAudioPipeline();
      activeAssistantIdRef.current = null;
      activeUserIdRef.current = null;
      pendingTurnSourcesRef.current = [];
      sessionStartedAtRef.current = 0;
      setInterimUserText("");
      setCallStatus("idle");
      setPhase("idle");
    },
    [persistCurrentSession, stopAudioPipeline, stopFrameLoop]
  );

  const startCall = useCallback(async () => {
    setError(null);
    setMicPermissionError(null);
    setCallStatus("connecting");
    setPhase("idle");
    setTranscript([]);
    setSources([]);
    setSearchQueries([]);
    setLiveCaption("");
    setInterimUserText("");
    setDurationSec(0);
    activeAssistantIdRef.current = null;
    activeUserIdRef.current = null;
    pendingTurnSourcesRef.current = [];

    try {
      // Create and unlock output audio context (24kHz) during user gesture
      const outCtx = new AudioContext({ sampleRate: 24000 });
      const gain = outCtx.createGain();
      gain.gain.value = speakerMutedRef.current ? 0 : 1;
      const analyser = outCtx.createAnalyser();
      analyser.fftSize = 256;
      gain.connect(analyser);
      analyser.connect(outCtx.destination);
      await outCtx.resume().catch(() => {});

      outputAudioCtxRef.current = outCtx;
      outputGainRef.current = gain;
      outputAnalyserRef.current = analyser;
      nextStartTimeRef.current = outCtx.currentTime;

      // Request microphone stream (still allow call to proceed gracefully if mic denied)
      try {
        const micStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        micStreamRef.current = micStream;

        const inCtx = new AudioContext({ sampleRate: 16000 });
        await inCtx.resume().catch(() => {});
        inputAudioCtxRef.current = inCtx;

        const source = inCtx.createMediaStreamSource(micStream);
        const processor = inCtx.createScriptProcessor(4096, 1, 1);
        micSourceRef.current = source;
        processorRef.current = processor;

        processor.onaudioprocess = (event) => {
          const channel = event.inputBuffer.getChannelData(0);
          if (micMutedRef.current) {
            inputLevelRef.current = 0;
            return;
          }
          const rms = computeRms(channel);
          inputLevelRef.current = inputLevelRef.current * 0.55 + rms * 0.45;

          const ws = wsRef.current;
          if (!ws || ws.readyState !== WebSocket.OPEN || callStatusRef.current !== "connected") {
            return;
          }
          const resampled = downsampleTo16k(channel, inCtx.sampleRate);
          const base64 = float32ToPcm16Base64(resampled);
          ws.send(JSON.stringify({ type: "audio", data: base64 }));
        };

        source.connect(processor);
        processor.connect(inCtx.destination);
      } catch {
        setMicMuted(true);
        setMicPermissionError(
          "Microphone access was declined. You can still listen, show video, or type notes to M.I.K.I."
        );
      }

      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      const params = new URLSearchParams({
        voice: settingsRef.current.voiceName,
        search: String(settingsRef.current.searchEnabled),
        detail: settingsRef.current.detailMode,
      });
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws/live?${params.toString()}`);
      wsRef.current = ws;

      ws.onmessage = (event) => {
        try {
          const parsed = JSON.parse(event.data as string) as ServerMessage;
          handleServerMessage(parsed);
        } catch {
          // ignore malformed messages
        }
      };

      ws.onerror = () => {
        setError("Unable to reach the live voice server. Please try starting the call again.");
        setCallStatus("error");
        setPhase("idle");
      };

      ws.onclose = () => {
        if (wsRef.current === ws) {
          wsRef.current = null;
          if (callStatusRef.current === "connected" || callStatusRef.current === "connecting") {
            persistCurrentSession();
            stopFrameLoop();
            stopAudioPipeline();
            if (timerIntervalRef.current !== null) {
              window.clearInterval(timerIntervalRef.current);
              timerIntervalRef.current = null;
            }
            setCallStatus((prev) => (prev === "error" ? "error" : "idle"));
            setPhase("idle");
          }
        }
      };
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not initialize audio hardware for the call."
      );
      stopAudioPipeline();
      setCallStatus("error");
      setPhase("idle");
    }
  }, [handleServerMessage, persistCurrentSession, stopAudioPipeline, stopFrameLoop]);

  const toggleMic = useCallback(() => {
    setMicMuted((prev) => {
      const next = !prev;
      if (micStreamRef.current) {
        for (const track of micStreamRef.current.getAudioTracks()) {
          track.enabled = !next;
        }
      }
      return next;
    });
  }, []);

  const toggleSpeaker = useCallback(() => {
    setSpeakerMuted((prev) => {
      const next = !prev;
      if (outputGainRef.current && outputAudioCtxRef.current) {
        outputGainRef.current.gain.setTargetAtTime(
          next ? 0 : 1,
          outputAudioCtxRef.current.currentTime,
          0.02
        );
      }
      return next;
    });
  }, []);

  const toggleCamera = useCallback(async () => {
    setVideoError(null);
    if (videoModeRef.current === "camera") {
      stopVideoStream();
      return;
    }
    stopVideoStream();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" },
        audio: false,
      });
      videoStreamRef.current = stream;
      setVideoMode("camera");
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      if (callStatusRef.current === "connected") {
        startFrameLoop();
      }
      const track = stream.getVideoTracks()[0];
      if (track) {
        track.onended = () => stopVideoStream();
      }
    } catch {
      setVideoError("Camera permission was declined or no camera was detected.");
    }
  }, [startFrameLoop, stopVideoStream]);

  const toggleScreenShare = useCallback(async () => {
    setVideoError(null);
    if (videoModeRef.current === "screen") {
      stopVideoStream();
      return;
    }
    stopVideoStream();
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 5, max: 10 } },
        audio: false,
      });
      videoStreamRef.current = stream;
      setVideoMode("screen");
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      if (callStatusRef.current === "connected") {
        startFrameLoop();
      }
      const track = stream.getVideoTracks()[0];
      if (track) {
        track.onended = () => stopVideoStream();
      }
    } catch {
      setVideoError("Screen sharing was cancelled or is not supported in this browser.");
    }
  }, [startFrameLoop, stopVideoStream]);

  const sendSnapshot = useCallback((prompt?: string) => {
    const ws = wsRef.current;
    const videoEl = videoRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN || !videoEl || videoModeRef.current === "none") {
      return;
    }
    if (!canvasRef.current) {
      canvasRef.current = document.createElement("canvas");
    }
    const frame = captureVideoFrameBase64(videoEl, canvasRef.current, 1280, 0.78);
    if (!frame) return;

    const noteText =
      prompt?.trim() || "Take a close look at what I'm showing and point out specific fixes.";
    ws.send(JSON.stringify({ type: "snapshot", data: frame, prompt: noteText }));
    setLastSnapshotFlash(Date.now());
    activeAssistantIdRef.current = null;
    activeUserIdRef.current = null;
    setTranscript((prev) => [
      ...prev.map((item) => (item.streaming ? { ...item, streaming: false } : item)),
      {
        id: makeId("user"),
        role: "user",
        text: noteText,
        timestamp: Date.now(),
        hasSnapshot: true,
      },
    ]);
  }, []);

  const sendTextMessage = useCallback((text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;

    ws.send(JSON.stringify({ type: "text", text: trimmed }));
    activeAssistantIdRef.current = null;
    activeUserIdRef.current = null;
    setTranscript((prev) => [
      ...prev.map((item) => (item.streaming ? { ...item, streaming: false } : item)),
      {
        id: makeId("user"),
        role: "user",
        text: trimmed,
        timestamp: Date.now(),
      },
    ]);
  }, []);

  const syncLiveSettings = useCallback(
    (next: Partial<Pick<SessionSettings, "detailMode" | "searchEnabled">>) => {
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN && callStatusRef.current === "connected") {
        ws.send(JSON.stringify({ type: "update_config", ...next }));
      }
    },
    []
  );

  const clearError = useCallback(() => {
    setError(null);
    setVideoError(null);
    setMicPermissionError(null);
  }, []);

  // Restart frame interval if user adjusts frameRate mid-call
  useEffect(() => {
    if (callStatus === "connected" && videoMode !== "none") {
      startFrameLoop();
    }
  }, [settings.frameRate, callStatus, videoMode, startFrameLoop]);

  // Cleanup everything on unmount
  useEffect(() => {
    return () => {
      stopFrameLoop();
      if (timerIntervalRef.current !== null) {
        window.clearInterval(timerIntervalRef.current);
      }
      if (searchingTimeoutRef.current !== null) {
        window.clearTimeout(searchingTimeoutRef.current);
      }
      if (wsRef.current) {
        try {
          wsRef.current.close();
        } catch {
          // ignore
        }
      }
      stopVideoStream();
      stopAudioPipeline();
    };
  }, [stopAudioPipeline, stopFrameLoop, stopVideoStream]);

  return {
    callStatus,
    phase,
    error,
    micMuted,
    speakerMuted,
    videoMode,
    durationSec,
    liveCaption,
    interimUserText,
    transcript,
    sources,
    searchQueries,
    inputLevelRef,
    outputLevelRef,
    videoRef,
    lastSnapshotFlash,
    micPermissionError,
    videoError,
    startCall,
    endCall,
    toggleMic,
    toggleSpeaker,
    toggleCamera,
    toggleScreenShare,
    stopVideo: stopVideoStream,
    sendSnapshot,
    sendTextMessage,
    syncLiveSettings,
    clearError,
  };
}
