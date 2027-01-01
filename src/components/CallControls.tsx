import {
  Camera,
  CameraOff,
  Mic,
  MicOff,
  Monitor,
  MonitorOff,
  PanelRight,
  PhoneOff,
  ScanEye,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { AssistantPhase, CallStatus, VideoSourceMode } from "../types";
import { formatDuration } from "../utils/audio";

interface CallControlsProps {
  callStatus: CallStatus;
  phase: AssistantPhase;
  durationSec: number;
  micMuted: boolean;
  speakerMuted: boolean;
  videoMode: VideoSourceMode;
  sideRailOpen: boolean;
  onToggleMic: () => void;
  onToggleSpeaker: () => void;
  onToggleCamera: () => void;
  onToggleScreenShare: () => void;
  onSendSnapshot: () => void;
  onToggleSideRail: () => void;
  onEndCall: () => void;
}

function getPhaseLabel(callStatus: CallStatus, phase: AssistantPhase, micMuted: boolean): string {
  if (callStatus === "connecting") return "Connecting";
  if (callStatus === "error") return "Error";
  if (callStatus !== "connected") return "Ready";
  if (phase === "speaking") return "Speaking";
  if (phase === "searching") return "Searching web";
  if (micMuted) return "Mic muted";
  return "Listening";
}

export function CallControls({
  callStatus,
  phase,
  durationSec,
  micMuted,
  speakerMuted,
  videoMode,
  sideRailOpen,
  onToggleMic,
  onToggleSpeaker,
  onToggleCamera,
  onToggleScreenShare,
  onSendSnapshot,
  onToggleSideRail,
  onEndCall,
}: CallControlsProps) {
  const isLive = callStatus === "connected";
  const phaseLabel = getPhaseLabel(callStatus, phase, micMuted);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-[#15181E]/95 px-3 py-2.5 backdrop-blur-md sm:px-4">
      {/* Left: Quiet live state + tabular duration */}
      <div className="hidden min-w-[128px] items-center gap-2.5 px-1 sm:flex">
        <span
          className={`text-xs font-medium ${
            phase === "speaking" || phase === "searching"
              ? "text-[#D9A05B]"
              : isLive
                ? "text-[#F1F2F4]"
                : "text-[#939AA6]"
          }`}
        >
          {phaseLabel}
        </span>
        {isLive && (
          <>
            <span className="text-white/20" aria-hidden="true">
              ·
            </span>
            <span className="font-mono-tabular text-xs text-[#939AA6]">
              {formatDuration(durationSec)}
            </span>
          </>
        )}
      </div>

      {/* Center: Tactile hardware-inspired controls */}
      <div className="flex flex-1 items-center justify-center gap-2 sm:flex-initial">
        <button
          type="button"
          onClick={onToggleMic}
          aria-pressed={micMuted}
          aria-label={micMuted ? "Unmute microphone" : "Mute microphone"}
          title={micMuted ? "Unmute microphone" : "Mute microphone"}
          className={`inline-flex h-11 min-w-[44px] items-center justify-center gap-2 rounded-xl px-3 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9A05B] ${
            micMuted
              ? "bg-[#D15757]/15 text-[#F5B0B0] hover:bg-[#D15757]/25"
              : "bg-white/[0.06] text-[#F1F2F4] hover:bg-white/[0.11]"
          }`}
        >
          {micMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          <span className="hidden md:inline whitespace-nowrap">{micMuted ? "Unmute" : "Mute"}</span>
        </button>

        <button
          type="button"
          onClick={onToggleSpeaker}
          aria-pressed={speakerMuted}
          aria-label={speakerMuted ? "Unmute speaker" : "Mute speaker"}
          title={speakerMuted ? "Unmute speaker" : "Mute speaker"}
          className={`inline-flex h-11 w-11 items-center justify-center rounded-xl transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9A05B] ${
            speakerMuted
              ? "bg-[#D15757]/15 text-[#F5B0B0] hover:bg-[#D15757]/25"
              : "bg-white/[0.06] text-[#F1F2F4] hover:bg-white/[0.11]"
          }`}
        >
          {speakerMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        </button>

        <button
          type="button"
          onClick={onToggleCamera}
          aria-pressed={videoMode === "camera"}
          aria-label={videoMode === "camera" ? "Turn off camera" : "Turn on camera"}
          title={videoMode === "camera" ? "Turn off camera" : "Turn on camera"}
          className={`inline-flex h-11 min-w-[44px] items-center justify-center gap-2 rounded-xl px-3 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9A05B] ${
            videoMode === "camera"
              ? "bg-[#D9A05B]/18 text-[#F2CFA0] hover:bg-[#D9A05B]/26"
              : "bg-white/[0.06] text-[#F1F2F4] hover:bg-white/[0.11]"
          }`}
        >
          {videoMode === "camera" ? (
            <Camera className="h-4 w-4" />
          ) : (
            <CameraOff className="h-4 w-4" />
          )}
          <span className="hidden md:inline whitespace-nowrap">Camera</span>
        </button>

        <button
          type="button"
          onClick={onToggleScreenShare}
          aria-pressed={videoMode === "screen"}
          aria-label={videoMode === "screen" ? "Stop sharing screen" : "Share screen"}
          title={videoMode === "screen" ? "Stop sharing screen" : "Share screen"}
          className={`inline-flex h-11 min-w-[44px] items-center justify-center gap-2 rounded-xl px-3 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9A05B] ${
            videoMode === "screen"
              ? "bg-[#D9A05B]/18 text-[#F2CFA0] hover:bg-[#D9A05B]/26"
              : "bg-white/[0.06] text-[#F1F2F4] hover:bg-white/[0.11]"
          }`}
        >
          {videoMode === "screen" ? (
            <MonitorOff className="h-4 w-4" />
          ) : (
            <Monitor className="h-4 w-4" />
          )}
          <span className="hidden md:inline whitespace-nowrap">
            {videoMode === "screen" ? "Stop Share" : "Share Screen"}
          </span>
        </button>

        {isLive && videoMode !== "none" && (
          <button
            type="button"
            onClick={onSendSnapshot}
            title="Ask M.I.K.I. to inspect this exact frame"
            className="inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#F1F2F4] px-3.5 text-sm font-medium text-[#0E1014] transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9A05B]"
          >
            <ScanEye className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Check Frame</span>
          </button>
        )}

        {isLive && (
          <button
            type="button"
            onClick={onEndCall}
            aria-label="End call"
            title="End call"
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#D15757] text-white transition-colors hover:bg-[#BF4A4A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D15757] sm:hidden"
          >
            <PhoneOff className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Right: Toggle Transcript & Sources rail */}
      <div className="flex items-center justify-end gap-2 sm:min-w-[128px]">
        <button
          type="button"
          onClick={onToggleSideRail}
          aria-pressed={sideRailOpen}
          aria-label="Toggle transcript panel"
          title="Toggle transcript and sources"
          className={`inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-3 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9A05B] ${
            sideRailOpen
              ? "bg-white/[0.11] text-[#F1F2F4]"
              : "bg-white/[0.05] text-[#939AA6] hover:bg-white/[0.1] hover:text-[#F1F2F4]"
          }`}
        >
          <PanelRight className="h-4 w-4" aria-hidden="true" />
          <span className="hidden lg:inline">Notes</span>
        </button>
      </div>
    </div>
  );
}
