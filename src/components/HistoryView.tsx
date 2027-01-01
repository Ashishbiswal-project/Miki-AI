import { useMemo, useState } from "react";
import { Check, Copy, ExternalLink, Search, Trash2 } from "lucide-react";
import type { SavedSession } from "../types";
import { extractDomain, formatDuration, formatTimeShort } from "../utils/audio";

interface HistoryViewProps {
  sessions: SavedSession[];
  onDelete: (id: string) => void;
  onClearAll: () => void;
  onStartNewCall: () => void;
}

export function HistoryView({
  sessions,
  onDelete,
  onClearAll,
  onStartNewCall,
}: HistoryViewProps) {
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(sessions[0]?.id ?? null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return sessions;
    return sessions.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.entries.some((e) => e.text.toLowerCase().includes(q)) ||
        s.sources.some((src) => src.title.toLowerCase().includes(q))
    );
  }, [query, sessions]);

  const activeSession =
    filtered.find((s) => s.id === selectedId) ?? filtered[0] ?? null;

  const handleCopy = async (session: SavedSession) => {
    const text = session.entries
      .map((e) => `${e.role === "assistant" ? "M.I.K.I." : "You"}: ${e.text}`)
      .join("\n\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(session.id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  if (sessions.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center px-6 py-20 text-center">
        <h1 className="font-display text-2xl font-medium text-[#F1F2F4]">
          No saved sessions yet
        </h1>
        <p className="mt-2 max-w-sm text-sm leading-relaxed text-[#939AA6]">
          Completed voice and video calls are stored locally in your browser so you can revisit advice and cited sources anytime.
        </p>
        <button
          type="button"
          onClick={onStartNewCall}
          className="mt-6 inline-flex h-11 items-center justify-center rounded-lg bg-[#F1F2F4] px-5 text-sm font-medium text-[#0E1014] transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9A05B]"
        >
          Start Your First Call
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-[1200px] flex-1 flex-col overflow-hidden px-5 py-7 sm:px-7">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/[0.08] pb-5">
        <div>
          <h1 className="font-display text-2xl font-medium tracking-tight text-[#F1F2F4]">
            Session History
          </h1>
          <p className="mt-1 text-sm text-[#939AA6]">
            {sessions.length} saved {sessions.length === 1 ? "call" : "calls"} stored on this device
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 rounded-lg border border-white/[0.09] bg-[#15181E] px-3 py-2">
            <Search className="h-4 w-4 text-[#666D7A]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search transcripts…"
              className="w-44 bg-transparent text-sm text-[#F1F2F4] placeholder-[#666D7A] focus:outline-none sm:w-56"
            />
          </div>
          <button
            type="button"
            onClick={onClearAll}
            className="inline-flex h-9 items-center whitespace-nowrap rounded-lg px-3 text-xs font-medium text-[#939AA6] transition-colors hover:bg-white/[0.06] hover:text-[#F5B0B0]"
          >
            Clear All
          </button>
        </div>
      </div>

      <div className="grid flex-1 grid-cols-1 gap-8 overflow-hidden pt-6 md:grid-cols-[320px_1fr]">
        {/* List */}
        <div className="studio-scroll overflow-y-auto divide-y divide-white/[0.06] md:pr-2">
          {filtered.map((s) => {
            const isSelected = activeSession?.id === s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setSelectedId(s.id)}
                className={`block w-full py-4 text-left transition-colors ${
                  isSelected ? "text-[#F1F2F4]" : "text-[#939AA6] hover:text-[#F1F2F4]"
                }`}
              >
                <p
                  className={`line-clamp-2 text-sm font-medium ${
                    isSelected ? "text-[#D9A05B]" : "text-[#F1F2F4]"
                  }`}
                >
                  {s.title}
                </p>
                <div className="mt-1.5 flex items-center gap-1.5 text-xs text-[#666D7A]">
                  <span>
                    {new Date(s.startedAt).toLocaleDateString([], {
                      month: "short",
                      day: "numeric",
                    })}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular">{formatDuration(s.durationSec)}</span>
                  <span aria-hidden="true">·</span>
                  <span>{s.voiceName}</span>
                </div>
              </button>
            );
          })}
          {filtered.length === 0 && (
            <p className="py-10 text-sm text-[#939AA6]">No sessions match that search.</p>
          )}
        </div>

        {/* Detail */}
        {activeSession && (
          <div className="studio-scroll overflow-y-auto border-t border-white/[0.08] pt-6 md:border-t-0 md:border-l md:pt-0 md:pl-8">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
              <div>
                <h2 className="font-display text-xl font-medium text-[#F1F2F4]">
                  {activeSession.title}
                </h2>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#939AA6]">
                  <span>
                    {new Date(activeSession.startedAt).toLocaleString([], {
                      month: "short",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular">
                    {formatDuration(activeSession.durationSec)}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{activeSession.entries.length} turns</span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleCopy(activeSession)}
                  className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg bg-white/[0.06] px-3 text-xs font-medium text-[#F1F2F4] transition-colors hover:bg-white/[0.11]"
                >
                  {copiedId === activeSession.id ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#D9A05B]" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(activeSession.id)}
                  aria-label="Delete session"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-white/[0.06] text-[#939AA6] transition-colors hover:bg-[#D15757]/20 hover:text-[#F5B0B0]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="divide-y divide-white/[0.06] py-2">
              {activeSession.entries.map((entry) => (
                <article key={entry.id} className="py-4">
                  <div className="flex items-baseline justify-between gap-2">
                    <span
                      className={`text-xs font-medium ${
                        entry.role === "assistant" ? "text-[#D9A05B]" : "text-[#C6CBD4]"
                      }`}
                    >
                      {entry.role === "assistant" ? "M.I.K.I." : "You"}
                    </span>
                    <span className="font-mono-tabular text-[11px] text-[#666D7A]">
                      {formatTimeShort(entry.timestamp)}
                    </span>
                  </div>
                  <p className="mt-1.5 max-w-prose text-[15px] leading-[1.65] text-[#E6E8EC]">
                    {entry.text}
                  </p>
                </article>
              ))}
            </div>

            {activeSession.sources.length > 0 && (
              <div className="mt-4 border-t border-white/[0.08] pt-5 pb-8">
                <h3 className="text-xs font-medium text-[#939AA6]">Referenced web sources</h3>
                <div className="mt-3 space-y-2.5">
                  {activeSession.sources.map((src) => (
                    <a
                      key={src.url}
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between gap-3 text-sm text-[#E6E8EC] transition-colors hover:text-[#D9A05B]"
                    >
                      <span className="truncate">{src.title}</span>
                      <span className="inline-flex shrink-0 items-center gap-1.5 text-xs text-[#666D7A]">
                        {extractDomain(src.url)}
                        <ExternalLink className="h-3 w-3" />
                      </span>
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
