import { useEffect, useState } from "react";
import { Check, X } from "lucide-react";
import {
  DEFAULT_VOICES,
  type SessionSettings,
  type VoiceOption,
} from "../types";

interface VoiceSettingsModalProps {
  open: boolean;
  onClose: () => void;
  settings: SessionSettings;
  isLive: boolean;
  onChange: (next: SessionSettings) => void;
}

export function VoiceSettingsModal({
  open,
  onClose,
  settings,
  isLive,
  onChange,
}: VoiceSettingsModalProps) {
  const [voices, setVoices] = useState<VoiceOption[]>(DEFAULT_VOICES);
  const [loadingVoices, setLoadingVoices] = useState(false);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoadingVoices(true);
    fetch("/api/voices")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { voices?: VoiceOption[] } | null) => {
        if (!active || !data?.voices?.length) return;
        const map = new Map<string, VoiceOption>();
        for (const v of DEFAULT_VOICES) map.set(v.id, v);
        for (const v of data.voices) {
          if (!map.has(v.id)) {
            map.set(v.id, {
              id: v.id,
              displayName: v.displayName || v.id,
              description: v.description || [v.accent, v.gender].filter(Boolean).join(" · ") || "Preset voice",
              accent: v.accent,
              gender: v.gender,
            });
          }
        }
        setVoices(Array.from(map.values()));
      })
      .catch(() => {
        // Keep curated presets silently if list endpoint fails
      })
      .finally(() => {
        if (active) setLoadingVoices(false);
      });
    return () => {
      active = false;
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="voice-settings-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[86vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-white/[0.1] bg-[#15181E]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/[0.08] px-6 py-4">
          <div>
            <h2
              id="voice-settings-title"
              className="font-display text-lg font-medium text-[#F1F2F4]"
            >
              Voice & Call Preferences
            </h2>
            {isLive && (
              <p className="mt-0.5 text-xs text-[#939AA6]">
                Voice selection applies on the next call. Reply style and search update immediately.
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close voice settings"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#939AA6] transition-colors hover:bg-white/[0.07] hover:text-[#F1F2F4] focus-visible:outline-2 focus-visible:outline-[#D9A05B]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="studio-scroll flex-1 space-y-6 overflow-y-auto px-6 py-5">
          {/* Answer length */}
          <section>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-medium text-[#F1F2F4]">Response length</h3>
              <div className="flex items-center gap-1 rounded-lg bg-white/[0.05] p-1">
                <button
                  type="button"
                  onClick={() => onChange({ ...settings, detailMode: "concise" })}
                  className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    settings.detailMode === "concise"
                      ? "bg-[#F1F2F4] text-[#0E1014]"
                      : "text-[#939AA6] hover:text-[#F1F2F4]"
                  }`}
                >
                  Concise
                </button>
                <button
                  type="button"
                  onClick={() => onChange({ ...settings, detailMode: "detailed" })}
                  className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    settings.detailMode === "detailed"
                      ? "bg-[#F1F2F4] text-[#0E1014]"
                      : "text-[#939AA6] hover:text-[#F1F2F4]"
                  }`}
                >
                  Detailed
                </button>
              </div>
            </div>
            <p className="mt-1.5 text-xs text-[#939AA6]">
              {settings.detailMode === "concise"
                ? "Keeps answers under 3 sentences unless you ask for more depth."
                : "Allows fuller spoken walkthroughs while staying calm and conversational."}
            </p>
          </section>

          <hr className="border-white/[0.07]" />

          {/* Toggles */}
          <section className="space-y-4">
            <label className="flex cursor-pointer items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-[#F1F2F4]">Live web search</p>
                <p className="text-xs text-[#939AA6]">
                  Verify live facts, versions, and documentation instead of guessing.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.searchEnabled}
                onClick={() =>
                  onChange({ ...settings, searchEnabled: !settings.searchEnabled })
                }
                className={`relative h-6 w-11 shrink-0 rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9A05B] ${
                  settings.searchEnabled ? "bg-[#D9A05B]" : "bg-white/[0.14]"
                }`}
              >
                <span
                  className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-[#0E1014] transition-transform ${
                    settings.searchEnabled ? "translate-x-5" : "translate-x-0"
                  }`}
                />
              </button>
            </label>

            <label className="flex cursor-pointer items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-[#F1F2F4]">Greet on call start</p>
                <p className="text-xs text-[#939AA6]">
                  M.I.K.I. speaks first immediately, confirms audio and video, and asks what to tackle.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.autoGreet}
                onClick={() => onChange({ ...settings, autoGreet: !settings.autoGreet })}
                className={`relative h-6 w-11 shrink-0 rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9A05B] ${
                  settings.autoGreet ? "bg-[#D9A05B]" : "bg-white/[0.14]"
                }`}
              >
                <span
                  className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-[#0E1014] transition-transform ${
                    settings.autoGreet ? "translate-x-5" : "translate-x-0"
                  }`}
                />
              </button>
            </label>

            <div className="flex items-center justify-between gap-4 pt-1">
              <div>
                <p className="text-sm font-medium text-[#F1F2F4]">Visual review cadence</p>
                <p className="text-xs text-[#939AA6]">
                  How frequently camera or shared screen frames are sent.
                </p>
              </div>
              <div className="flex items-center gap-1 rounded-lg bg-white/[0.05] p-1">
                <button
                  type="button"
                  onClick={() => onChange({ ...settings, frameRate: 0.5 })}
                  className={`font-mono-tabular whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    settings.frameRate === 0.5
                      ? "bg-[#F1F2F4] text-[#0E1014]"
                      : "text-[#939AA6] hover:text-[#F1F2F4]"
                  }`}
                >
                  0.5 fps
                </button>
                <button
                  type="button"
                  onClick={() => onChange({ ...settings, frameRate: 1 })}
                  className={`font-mono-tabular whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    settings.frameRate === 1
                      ? "bg-[#F1F2F4] text-[#0E1014]"
                      : "text-[#939AA6] hover:text-[#F1F2F4]"
                  }`}
                >
                  1 fps
                </button>
              </div>
            </div>
          </section>

          <hr className="border-white/[0.07]" />

          {/* Voice picker */}
          <section>
            <div className="flex items-baseline justify-between">
              <h3 className="text-sm font-medium text-[#F1F2F4]">Assistant voice</h3>
              {loadingVoices && (
                <span className="text-xs text-[#666D7A]">Loading voices…</span>
              )}
            </div>
            <div className="mt-3 divide-y divide-white/[0.06] border-t border-white/[0.06]">
              {voices.slice(0, 14).map((voice) => {
                const selected = settings.voiceName === voice.id;
                return (
                  <button
                    key={voice.id}
                    type="button"
                    onClick={() => onChange({ ...settings, voiceName: voice.id })}
                    className="flex w-full items-center justify-between gap-3 py-3 text-left transition-colors hover:bg-white/[0.025] focus-visible:outline-2 focus-visible:outline-[#D9A05B]"
                  >
                    <div className="min-w-0">
                      <p
                        className={`text-sm font-medium ${
                          selected ? "text-[#D9A05B]" : "text-[#F1F2F4]"
                        }`}
                      >
                        {voice.displayName}
                      </p>
                      <p className="truncate text-xs text-[#939AA6]">{voice.description}</p>
                    </div>
                    {selected && (
                      <Check className="h-4 w-4 shrink-0 text-[#D9A05B]" aria-hidden="true" />
                    )}
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        <div className="flex justify-end border-t border-white/[0.08] px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 items-center justify-center rounded-lg bg-[#F1F2F4] px-5 text-sm font-medium text-[#0E1014] transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9A05B]"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
