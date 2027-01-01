import { useEffect, useRef, useState } from "react";
import { ArrowUp, ExternalLink, Search, X } from "lucide-react";
import type { CallStatus, GroundingSource, TranscriptEntry } from "../types";
import { extractDomain, formatTimeShort } from "../utils/audio";

interface SideRailProps {
  open: boolean;
  onClose: () => void;
  callStatus: CallStatus;
  transcript: TranscriptEntry[];
  interimUserText: string;
  sources: GroundingSource[];
  searchQueries: string[];
  searchEnabled: boolean;
  onSendText: (text: string) => void;
}

export function SideRail({
  open,
  onClose,
  callStatus,
  transcript,
  interimUserText,
  sources,
  searchQueries,
  searchEnabled,
  onSendText,
}: SideRailProps) {
  const [tab, setTab] = useState<"transcript" | "sources">("transcript");
  const [draft, setDraft] = useState("");
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (tab === "transcript") {
      scrollEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    }
  }, [transcript, interimUserText, tab]);

  if (!open) return null;

  const isLive = callStatus === "connected";

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim() || !isLive) return;
    onSendText(draft.trim());
    setDraft("");
  };

  return (
    <>
      {/* Mobile backdrop */}
      <div
        className="fixed inset-0 z-30 bg-black/55 backdrop-blur-[2px] lg:hidden"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside
        aria-label="Conversation notes and web sources"
        className="fixed inset-y-0 right-0 z-40 flex w-full max-w-[368px] flex-col border-l border-white/[0.08] bg-[#12151B] lg:static lg:z-auto lg:w-[360px] lg:max-w-none lg:shrink-0"
      >
        {/* Rail Header */}
        <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] px-4 py-3">
          <div className="flex items-center gap-1 rounded-lg bg-white/[0.05] p-1">
            <button
              type="button"
              onClick={() => setTab("transcript")}
              className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#D9A05B] ${
                tab === "transcript"
                  ? "bg-[#1F242D] text-[#F1F2F4]"
                  : "text-[#939AA6] hover:text-[#F1F2F4]"
              }`}
            >
              Transcript
              {transcript.length > 0 && (
                <span className="font-mono-tabular ml-1.5 text-[#666D7A]">
                  {transcript.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setTab("sources")}
              className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#D9A05B] ${
                tab === "sources"
                  ? "bg-[#1F242D] text-[#F1F2F4]"
                  : "text-[#939AA6] hover:text-[#F1F2F4]"
              }`}
            >
              Sources
              {sources.length > 0 && (
                <span className="font-mono-tabular ml-1.5 text-[#D9A05B]">
                  {sources.length}
                </span>
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close notes panel"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#939AA6] transition-colors hover:bg-white/[0.07] hover:text-[#F1F2F4] focus-visible:outline-2 focus-visible:outline-[#D9A05B]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="studio-scroll flex-1 overflow-y-auto px-5 py-4">
          {tab === "transcript" ? (
            transcript.length === 0 && !interimUserText ? (
              <div className="flex h-full flex-col items-center justify-center py-12 text-center">
                <p className="text-sm font-medium text-[#F1F2F4]">
                  {isLive ? "Listening for the conversation" : "No transcript yet"}
                </p>
                <p className="mt-1.5 max-w-[230px] text-xs leading-relaxed text-[#939AA6]">
                  {isLive
                    ? "Everything you and M.I.K.I. discuss appears here as it is spoken."
                    : "Start a live call and M.I.K.I. will greet you immediately and log your session notes here."}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {transcript.map((entry) => (
                  <article key={entry.id} className="py-4 first:pt-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span
                        className={`text-xs font-medium ${
                          entry.role === "assistant" ? "text-[#D9A05B]" : "text-[#C6CBD4]"
                        }`}
                      >
                        {entry.role === "assistant" ? "M.I.K.I." : "You"}
                      </span>
                      <div className="flex items-center gap-1.5 text-[11px] text-[#666D7A]">
                        {entry.hasSnapshot && (
                          <>
                            <span>Frame attached</span>
                            <span aria-hidden="true">·</span>
                          </>
                        )}
                        <span className="font-mono-tabular">
                          {formatTimeShort(entry.timestamp)}
                        </span>
                      </div>
                    </div>

                    <p className="mt-1.5 text-[14px] leading-[1.6] text-[#E6E8EC]">
                      {entry.text}
                    </p>

                    {entry.sources && entry.sources.length > 0 && (
                      <div className="mt-2.5 flex flex-col gap-1">
                        {entry.sources.slice(0, 3).map((src) => (
                          <a
                            key={src.url}
                            href={src.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="group inline-flex items-center gap-1.5 text-xs text-[#939AA6] transition-colors hover:text-[#D9A05B]"
                          >
                            <ExternalLink className="h-3 w-3 shrink-0 opacity-70" />
                            <span className="truncate">{src.title || extractDomain(src.url)}</span>
                          </a>
                        ))}
                      </div>
                    )}
                  </article>
                ))}

                {interimUserText && (
                  <article className="py-4">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-xs font-medium text-[#939AA6]">You</span>
                      <span className="text-[11px] text-[#666D7A]">Speaking…</span>
                    </div>
                    <p className="mt-1.5 text-[14px] leading-[1.6] text-[#939AA6] italic">
                      {interimUserText}
                    </p>
                  </article>
                )}

                <div ref={scrollEndRef} />
              </div>
            )
          ) : (
            <div>
              {!searchEnabled && (
                <p className="mb-4 border-b border-white/[0.06] pb-4 text-xs leading-relaxed text-[#939AA6]">
                  Live web search is currently turned off. Open Voice settings to re-enable it.
                </p>
              )}

              {searchQueries.length > 0 && (
                <div className="mb-5">
                  <h3 className="text-xs font-medium text-[#939AA6]">Searches run</h3>
                  <ul className="mt-2.5 space-y-2">
                    {searchQueries.map((query) => (
                      <li
                        key={query}
                        className="flex items-start gap-2 text-xs text-[#E6E8EC]"
                      >
                        <Search className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D9A05B]" />
                        <span>{query}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {sources.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-14 text-center">
                  <p className="text-sm font-medium text-[#F1F2F4]">No live sources yet</p>
                  <p className="mt-1.5 max-w-[230px] text-xs leading-relaxed text-[#939AA6]">
                    When M.I.K.I. checks live documentation, current facts, or release notes, verified references appear here.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-white/[0.06]">
                  {sources.map((src) => (
                    <a
                      key={src.url}
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group block py-3.5 first:pt-1"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-[13px] font-medium leading-snug text-[#F1F2F4] transition-colors group-hover:text-[#D9A05B]">
                          {src.title}
                        </span>
                        <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#666D7A] transition-colors group-hover:text-[#D9A05B]" />
                      </div>
                      <div className="mt-1 flex items-center gap-1.5 text-[11px] text-[#666D7A]">
                        <span className="truncate">{extractDomain(src.url)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular shrink-0">
                          {formatTimeShort(src.timestamp)}
                        </span>
                      </div>
                    </a>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Typed note composer */}
        <form
          onSubmit={handleSubmit}
          className="border-t border-white/[0.08] bg-[#12151B] p-3.5"
        >
          <div className="flex items-center gap-2 rounded-xl border border-white/[0.09] bg-[#181C24] px-3 py-1.5 focus-within:border-[#D9A05B]/60">
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              disabled={!isLive}
              placeholder={
                isLive ? "Type a note or question…" : "Start a call to send notes…"
              }
              aria-label="Send typed note to M.I.K.I."
              className="w-full bg-transparent py-1.5 text-sm text-[#F1F2F4] placeholder-[#666D7A] focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={!isLive || !draft.trim()}
              aria-label="Send note"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F1F2F4] text-[#0E1014] transition-colors hover:bg-white disabled:cursor-not-allowed disabled:bg-white/[0.08] disabled:text-[#666D7A] focus-visible:outline-2 focus-visible:outline-[#D9A05B]"
            >
              <ArrowUp className="h-4 w-4" />
            </button>
          </div>
        </form>
      </aside>
    </>
  );
}
