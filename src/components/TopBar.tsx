import { Phone, PhoneOff } from "lucide-react";
import type { AppView, CallStatus } from "../types";

interface TopBarProps {
  activeView: AppView;
  onChangeView: (view: AppView) => void;
  onOpenVoiceSettings: () => void;
  callStatus: CallStatus;
  onStartCall: () => void;
  onEndCall: () => void;
}

export function TopBar({
  activeView,
  onChangeView,
  onOpenVoiceSettings,
  callStatus,
  onStartCall,
  onEndCall,
}: TopBarProps) {
  const isLive = callStatus === "connected";
  const isConnecting = callStatus === "connecting";

  return (
    <header className="flex h-16 shrink-0 items-center justify-between gap-8 border-b border-white/[0.08] bg-[#0E1014]/95 px-5 backdrop-blur-sm sm:px-7">
      {/* Zone 1: Single-element display wordmark */}
      <button
        type="button"
        onClick={() => onChangeView("studio")}
        className="font-display shrink-0 whitespace-nowrap text-lg font-semibold tracking-[0.14em] text-[#F1F2F4] transition-opacity hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#D9A05B]"
      >
        M.I.K.I.
      </button>

      {/* Zone 2: Clean single-line navigation links */}
      <nav aria-label="Primary" className="flex items-center gap-6 sm:gap-8">
        <button
          type="button"
          onClick={() => onChangeView("studio")}
          className={`relative shrink-0 whitespace-nowrap py-1 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#D9A05B] ${
            activeView === "studio"
              ? "text-[#F1F2F4]"
              : "text-[#939AA6] hover:text-[#F1F2F4]"
          }`}
        >
          Studio
          {activeView === "studio" && (
            <span className="absolute right-0 -bottom-[21px] left-0 h-[2px] bg-[#D9A05B]" />
          )}
        </button>

        <button
          type="button"
          onClick={() => onChangeView("history")}
          className={`relative shrink-0 whitespace-nowrap py-1 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#D9A05B] ${
            activeView === "history"
              ? "text-[#F1F2F4]"
              : "text-[#939AA6] hover:text-[#F1F2F4]"
          }`}
        >
          History
          {activeView === "history" && (
            <span className="absolute right-0 -bottom-[21px] left-0 h-[2px] bg-[#D9A05B]" />
          )}
        </button>

        <button
          type="button"
          onClick={onOpenVoiceSettings}
          className="shrink-0 whitespace-nowrap py-1 text-sm font-medium text-[#939AA6] transition-colors hover:text-[#F1F2F4] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#D9A05B]"
        >
          Voice
        </button>
      </nav>

      {/* Zone 3: Single primary action */}
      <div className="shrink-0">
        {isLive ? (
          <button
            type="button"
            onClick={onEndCall}
            className="inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-[#D15757]/15 px-4 text-sm font-medium text-[#F5B0B0] ring-1 ring-[#D15757]/40 transition-colors hover:bg-[#D15757]/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D15757]"
          >
            <PhoneOff className="h-4 w-4" aria-hidden="true" />
            End Call
          </button>
        ) : (
          <button
            type="button"
            onClick={onStartCall}
            disabled={isConnecting}
            className="inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-[#F1F2F4] px-4 text-sm font-medium text-[#0E1014] transition-colors hover:bg-white disabled:cursor-wait disabled:opacity-70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9A05B]"
          >
            <Phone className="h-4 w-4" aria-hidden="true" />
            {isConnecting ? "Connecting…" : "Start Call"}
          </button>
        )}
      </div>
    </header>
  );
}
