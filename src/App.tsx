import { useCallback, useEffect, useState } from "react";
import { AlertCircle, Camera, Monitor, Phone, ScanEye, X } from "lucide-react";
import { CallControls } from "./components/CallControls";
import { HistoryView } from "./components/HistoryView";
import { MikiOrb } from "./components/MikiOrb";
import { SideRail } from "./components/SideRail";
import { TopBar } from "./components/TopBar";
import { VoiceSettingsModal } from "./components/VoiceSettingsModal";
import { useMikiSession } from "./hooks/useMikiSession";
import type { AppView, SavedSession, SessionSettings } from "./types";
import {
  clearAllSessions,
  deleteSession,
  loadSessions,
  loadSettings,
  saveSettings,
} from "./utils/storage";

export default function App() {
  const [activeView, setActiveView] = useState<AppView>("studio");
  const [voiceModalOpen, setVoiceModalOpen] = useState(false);
  const [sideRailOpen, setSideRailOpen] = useState(true);
  const [settings, setSettings] = useState<SessionSettings>(() => loadSettings());
  const [sessions, setSessions] = useState<SavedSession[]>(() => loadSessions());

  const handleSessionSaved = useCallback((saved: SavedSession) => {
    setSessions((prev) => [saved, ...prev.filter((item) => item.id !== saved.id)].slice(0, 30));
  }, []);

  const session = useMikiSession(settings, handleSessionSaved);

  const handleSettingsChange = useCallback(
    (next: SessionSettings) => {
      setSettings(next);
      saveSettings(next);
      if (
        next.detailMode !== settings.detailMode ||
        next.searchEnabled !== settings.searchEnabled
      ) {
        session.syncLiveSettings({
          detailMode: next.detailMode,
          searchEnabled: next.searchEnabled,
        });
      }
    },
    [session, settings.detailMode, settings.searchEnabled]
  );

  // Open side rail automatically on mobile only when user clicks it; keep open on desktop
  useEffect(() => {
    if (window.innerWidth < 1024) {
      setSideRailOpen(false);
    }
  }, []);

  const handleStartCall = useCallback(() => {
    setActiveView("studio");
    void session.startCall();
  }, [session]);

  const handleDeleteSession = useCallback((id: string) => {
    setSessions(deleteSession(id));
  }, []);

  const handleClearAllSessions = useCallback(() => {
    clearAllSessions();
    setSessions([]);
  }, []);

  const isLive = session.callStatus === "connected";
  const isConnecting = session.callStatus === "connecting";
  const hasVideo = session.videoMode !== "none";
  const showFlash = session.lastSnapshotFlash > 0;
  const [flashActive, setFlashActive] = useState(false);

  useEffect(() => {
    if (!showFlash) return;
    setFlashActive(true);
    const id = window.setTimeout(() => setFlashActive(false), 320);
    return () => window.clearTimeout(id);
  }, [session.lastSnapshotFlash, showFlash]);

  const activeError = session.error || session.videoError || session.micPermissionError;

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[#0E1014] text-[#F1F2F4]">
      <TopBar
        activeView={activeView}
        onChangeView={setActiveView}
        onOpenVoiceSettings={() => setVoiceModalOpen(true)}
        callStatus={session.callStatus}
        onStartCall={handleStartCall}
        onEndCall={() => session.endCall()}
      />

      {activeView === "history" ? (
        <HistoryView
          sessions={sessions}
          onDelete={handleDeleteSession}
          onClearAll={handleClearAllSessions}
          onStartNewCall={handleStartCall}
        />
      ) : (
        <main className="relative flex flex-1 overflow-hidden">
          {/* Primary Live Stage */}
          <section className="flex min-w-0 flex-1 flex-col justify-between px-4 pt-4 pb-4 sm:px-6 sm:pt-5 sm:pb-5">
            {/* Inline Error / Notice Banner */}
            {activeError && (
              <div
                role="alert"
                className="mx-auto mb-3 flex w-full max-w-2xl items-start justify-between gap-3 rounded-xl border border-[#D15757]/35 bg-[#D15757]/10 px-4 py-2.5 text-sm text-[#F5C2C2]"
              >
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#E07474]" />
                  <p className="leading-snug">{activeError}</p>
                </div>
                <button
                  type="button"
                  onClick={session.clearError}
                  aria-label="Dismiss message"
                  className="shrink-0 rounded p-0.5 text-[#F5C2C2]/70 transition-colors hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            {/* Center Viewport */}
            <div className="relative flex min-h-0 flex-1 flex-col items-center justify-center">
              {hasVideo ? (
                /* Video / Screen Share Primary Frame */
                <div className="relative flex h-full max-h-[calc(100vh-190px)] w-full max-w-[1160px] items-center justify-center overflow-hidden rounded-2xl border border-white/[0.09] bg-[#0A0B0E]">
                  <video
                    ref={session.videoRef}
                    autoPlay
                    playsInline
                    muted
                    className={`h-full w-full ${
                      session.videoMode === "screen" ? "object-contain" : "object-cover -scale-x-100"
                    }`}
                  />

                  {/* Subtle shutter confirmation when inspecting a frame */}
                  {flashActive && (
                    <div
                      className="pointer-events-none absolute inset-0 bg-white/18 transition-opacity duration-300"
                      aria-hidden="true"
                    />
                  )}

                  {/* Measured bottom scrim for captions & source label */}
                  <div
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-36 bg-gradient-to-t from-black/82 via-black/42 to-transparent"
                    aria-hidden="true"
                  />

                  {/* Compact M.I.K.I. acoustic presence docked top-right */}
                  <div className="absolute top-3.5 right-3.5 flex items-center gap-2 rounded-2xl border border-white/[0.1] bg-[#0E1014]/78 px-2 py-1 backdrop-blur-md">
                    <MikiOrb
                      callStatus={session.callStatus}
                      phase={session.phase}
                      inputLevelRef={session.inputLevelRef}
                      outputLevelRef={session.outputLevelRef}
                      size="compact"
                    />
                    <span className="pr-2 text-xs font-medium text-[#F1F2F4]">
                      {session.phase === "speaking"
                        ? "Speaking"
                        : session.phase === "searching"
                          ? "Checking web"
                          : isLive
                            ? "Watching"
                            : "Preview"}
                    </span>
                  </div>

                  {/* Quiet source identifier top-left */}
                  <div className="absolute top-3.5 left-3.5 rounded-lg bg-[#0E1014]/72 px-2.5 py-1 text-xs font-medium text-[#E6E8EC] backdrop-blur-md">
                    {session.videoMode === "screen" ? "Shared screen" : "Camera preview"}
                    {isLive && (
                      <span className="font-mono-tabular ml-1.5 text-[#939AA6]">
                        · {settings.frameRate} fps
                      </span>
                    )}
                  </div>

                  {/* Live caption overlay over scrim */}
                  <div className="absolute inset-x-6 bottom-5 flex items-end justify-between gap-4">
                    <div className="max-w-2xl">
                      {isLive && session.liveCaption ? (
                        <p className="line-clamp-2 text-sm leading-relaxed text-[#F5F6F8] sm:text-[15px]">
                          {session.liveCaption}
                        </p>
                      ) : !isLive ? (
                        <p className="text-sm text-[#D6D9E0]">
                          Your video is ready. Start the call and M.I.K.I. will greet you and watch along.
                        </p>
                      ) : null}
                    </div>

                    {isLive && (
                      <button
                        type="button"
                        onClick={() => session.sendSnapshot()}
                        className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#F1F2F4]/95 px-3 text-xs font-medium text-[#0E1014] transition-colors hover:bg-white"
                      >
                        <ScanEye className="h-3.5 w-3.5" />
                        Inspect now
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                /* Audio-First Calm Acoustic Studio Center */
                <div className="flex w-full max-w-2xl flex-col items-center px-4 text-center">
                  <MikiOrb
                    callStatus={session.callStatus}
                    phase={session.phase}
                    inputLevelRef={session.inputLevelRef}
                    outputLevelRef={session.outputLevelRef}
                    size="large"
                  />

                  {!isLive && !isConnecting ? (
                    <>
                      <h1 className="font-display mt-2 text-[clamp(2rem,3.6vw,2.75rem)] leading-[1.12] font-medium tracking-tight text-balance text-[#F1F2F4]">
                        Ready when you are.
                      </h1>
                      <p className="mt-3 max-w-md text-[15px] leading-relaxed text-[#939AA6]">
                        A calm voice and video work assistant. Share your camera or screen for immediate fixes, and check live facts as you work.
                      </p>

                      <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
                        <button
                          type="button"
                          onClick={handleStartCall}
                          className="inline-flex h-12 items-center gap-2.5 whitespace-nowrap rounded-xl bg-[#F1F2F4] px-6 text-sm font-medium text-[#0E1014] transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9A05B]"
                        >
                          <Phone className="h-4 w-4" aria-hidden="true" />
                          Start Live Call
                        </button>
                        <button
                          type="button"
                          onClick={() => void session.toggleScreenShare()}
                          className="inline-flex h-12 items-center gap-2 whitespace-nowrap rounded-xl border border-white/[0.1] bg-[#15181E] px-5 text-sm font-medium text-[#E6E8EC] transition-colors hover:bg-[#1D2129] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9A05B]"
                        >
                          <Monitor className="h-4 w-4 text-[#939AA6]" aria-hidden="true" />
                          Share Screen
                        </button>
                        <button
                          type="button"
                          onClick={() => void session.toggleCamera()}
                          className="inline-flex h-12 items-center gap-2 whitespace-nowrap rounded-xl border border-white/[0.1] bg-[#15181E] px-5 text-sm font-medium text-[#E6E8EC] transition-colors hover:bg-[#1D2129] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9A05B]"
                        >
                          <Camera className="h-4 w-4 text-[#939AA6]" aria-hidden="true" />
                          Camera
                        </button>
                      </div>

                      <div className="mt-7 flex flex-wrap items-center justify-center gap-2 text-xs text-[#666D7A]">
                        <span>Voice: {settings.voiceName}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {settings.detailMode === "concise" ? "Concise answers" : "Detailed answers"}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {settings.searchEnabled ? "Live search on" : "Live search off"}
                        </span>
                      </div>
                    </>
                  ) : isConnecting ? (
                    <div className="mt-4">
                      <p className="font-display text-xl font-medium text-[#F1F2F4]">
                        Connecting to M.I.K.I.
                      </p>
                      <p className="mt-1.5 text-sm text-[#939AA6]">
                        Preparing live audio and confirming readiness.
                      </p>
                    </div>
                  ) : (
                    /* Active audio-only spoken caption stage */
                    <div className="mt-4 w-full max-w-xl">
                      <p className="text-xs font-medium text-[#D9A05B]">
                        {session.phase === "speaking"
                          ? "M.I.K.I."
                          : session.phase === "searching"
                            ? "Checking live web sources"
                            : session.micMuted
                              ? "Microphone muted"
                              : "Listening"}
                      </p>
                      <p className="mt-2.5 min-h-[60px] text-[clamp(1.05rem,1.8vw,1.35rem)] leading-[1.55] font-normal text-balance text-[#F1F2F4]">
                        {session.liveCaption ||
                          (settings.autoGreet
                            ? "One moment, joining the call…"
                            : "Speak naturally whenever you are ready.")}
                      </p>
                      {session.interimUserText && (
                        <p className="mt-3 text-sm text-[#939AA6] italic">
                          {session.interimUserText}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Bottom Dock */}
            <div className="mx-auto mt-4 w-full max-w-[920px] shrink-0">
              <CallControls
                callStatus={session.callStatus}
                phase={session.phase}
                durationSec={session.durationSec}
                micMuted={session.micMuted}
                speakerMuted={session.speakerMuted}
                videoMode={session.videoMode}
                sideRailOpen={sideRailOpen}
                onToggleMic={session.toggleMic}
                onToggleSpeaker={session.toggleSpeaker}
                onToggleCamera={() => void session.toggleCamera()}
                onToggleScreenShare={() => void session.toggleScreenShare()}
                onSendSnapshot={() => session.sendSnapshot()}
                onToggleSideRail={() => setSideRailOpen((prev) => !prev)}
                onEndCall={() => session.endCall()}
              />
            </div>
          </section>

          {/* Right Rail: Transcript & Live Web Sources */}
          <SideRail
            open={sideRailOpen}
            onClose={() => setSideRailOpen(false)}
            callStatus={session.callStatus}
            transcript={session.transcript}
            interimUserText={session.interimUserText}
            sources={session.sources}
            searchQueries={session.searchQueries}
            searchEnabled={settings.searchEnabled}
            onSendText={session.sendTextMessage}
          />
        </main>
      )}

      <VoiceSettingsModal
        open={voiceModalOpen}
        onClose={() => setVoiceModalOpen(false)}
        settings={settings}
        isLive={isLive}
        onChange={handleSettingsChange}
      />
    </div>
  );
}
