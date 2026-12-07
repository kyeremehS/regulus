"use client";

import { useEffect, useId, useRef, useState } from "react";

interface Source {
  sid: string;
  chunkId: string;
  documentId: string;
  documentTitle: string;
  sectionPath: string;
  pageNumber: number | null;
  sourceUrl: string;
  similarity: number;
}

interface PassageDetail extends Source {
  text: string;
  documentPublisher: string;
}

interface Trace {
  promptVersion: string;
  corpusVersion: string;
  model: string;
  provider: string;
  totalTokens: number;
  costUsd: number;
  latencyMs: number;
}

interface Message {
  role: "user" | "assistant";
  text: string;
  sources?: Source[];
  trace?: Trace;
  error?: string;
}

const EXAMPLES = [
  "What is the VAT flat rate scheme rate?",
  "What are the PAYE income tax bands?",
  "Who must register for VAT?",
  "What is the procedure for objecting to a tax assessment?",
];

const DISCLAIMER =
  "Regulus answers from public legal sources and is not professional advice. Verify against the official sources or consult a licensed professional before acting.";

/** Strip the duplicated document-title prefix and TOC dot-leaders from section paths. */
function displayPath(fullPath: string, title: string): string {
  let p = fullPath;
  if (title && p.startsWith(title)) {
    p = p.slice(title.length).replace(/^\s*>\s*/, "");
  }
  p = p.replace(/[.…]{4,}\s*\d*\s*$/, "").trim();
  return p || fullPath;
}

function CitationText({ text, onCite }: { text: string; onCite: (sid: string) => void }) {
  const parts = text.split(/(\[S\d+\])/g);
  return (
    <>
      {parts.map((part, i) => {
        const m = part.match(/^\[(S\d+)\]$/);
        return m ? (
          <button
            key={i}
            onClick={() => onCite(m[1])}
            className="mx-[2px] inline-flex h-[17px] min-w-[17px] -translate-y-px cursor-pointer items-center justify-center rounded-full border border-emerald-200 bg-emerald-50 px-1 align-baseline text-[10px] font-semibold leading-none text-emerald-700 transition-[background-color,border-color,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] hover:border-emerald-400 hover:bg-emerald-100 active:scale-95"
            title="Show cited passage"
          >
            {m[1]}
          </button>
        ) : (
          <span key={i}>{part}</span>
        );
      })}
    </>
  );
}

function ThinkingDots() {
  return (
    <span className="inline-flex items-end gap-1 py-1" aria-label="Thinking">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="think-dot h-1.5 w-1.5 rounded-full bg-stone-400"
          style={{ animationDelay: `${i * 180}ms` }}
        />
      ))}
    </span>
  );
}

function SendIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M8 13V3M8 3L3.5 7.5M8 3l4.5 4.5"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ExternalIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M6 3H4a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1v-2M10 3h3v3M13 3 7.5 8.5"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ChevronIcon({ open }: { open: boolean }) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
      className={`sources-chevron transition-transform duration-150 ${open ? "rotate-180" : ""}`}
    >
      <path
        d="M4 6.5 8 10.5l4-4"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Sources list, collapsed by default: one slim pill (count + best match), cards on expand. */
function SourcesDisclosure({
  sources,
  onOpen,
}: {
  sources: Source[];
  onOpen: (chunkId: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const regionId = useId();
  const best = Math.round(Math.max(...sources.map((s) => s.similarity)) * 100);

  return (
    <div className="flex max-w-[94%] flex-col sm:max-w-[88%]">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={regionId}
        className="press flex w-full cursor-pointer items-center justify-between rounded-xl border border-stone-200 bg-white px-3 py-2 text-left text-[12px] font-medium text-stone-500 transition-[background-color,border-color] duration-150 hover:border-stone-300 hover:bg-stone-50"
      >
        <span className="flex items-center gap-2">
          <span className="rounded-md border border-emerald-100 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
            {sources.length} sources
          </span>
          <span className="tabular-nums">top match {best}%</span>
        </span>
        <ChevronIcon open={open} />
      </button>

      {/* grid-rows 0fr→1fr: smooth, interruptible height animation; inert keeps
          collapsed cards out of the tab order */}
      <div
        className={`sources-collapse grid transition-[grid-template-rows,opacity] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] ${
          open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
        }`}
        id={regionId}
      >
        <div className="overflow-hidden" inert={!open}>
          <div className="grid grid-cols-1 gap-2 pt-2 sm:grid-cols-2">
            {sources.map((s) => (
              <button
                key={s.sid}
                onClick={() => onOpen(s.chunkId)}
                title={`${s.documentTitle} — ${s.sectionPath}`}
                className="lift press flex cursor-pointer items-center gap-2.5 rounded-xl border border-stone-200 bg-white px-3 py-2.5 text-left"
              >
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md border border-emerald-100 bg-emerald-50 text-[11px] font-semibold text-emerald-700">
                  {s.sid}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium text-stone-800">
                    {s.documentTitle}
                  </span>
                  <span className="block truncate text-[11.5px] text-stone-500">
                    {displayPath(s.sectionPath, s.documentTitle)}
                    {s.pageNumber != null && ` · p. ${s.pageNumber}`}
                  </span>
                </span>
                <span className="shrink-0 rounded-md bg-stone-100 px-1.5 py-0.5 text-[10.5px] font-semibold tabular-nums text-stone-500">
                  {Math.round(s.similarity * 100)}%
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function ChatPage() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [panelSource, setPanelSource] = useState<PassageDetail | null>(null);
  const [panelLoading, setPanelLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [messages]);

  async function openCitation(chunkId: string) {
    setPanelLoading(true);
    setPanelSource(null);
    try {
      const res = await fetch(`/api/sources/${encodeURIComponent(chunkId)}`);
      if (res.ok) setPanelSource(await res.json());
    } finally {
      setPanelLoading(false);
    }
  }

  function closePanel() {
    setPanelSource(null);
  }

  async function send(text: string) {
    const question = text.trim();
    if (!question || streaming) return;
    setInput("");
    setStreaming(true);
    setPanelSource(null);
    setMessages((m) => [
      ...m,
      { role: "user", text: question },
      { role: "assistant", text: "" },
    ]);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: question }),
      });
      if (!res.ok || !res.body) {
        throw new Error(`HTTP ${res.status}`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split("\n\n");
        buffer = events.pop() ?? "";
        for (const ev of events) {
          const line = ev.trim();
          if (!line.startsWith("data: ")) continue;
          let parsed: Record<string, unknown>;
          try {
            parsed = JSON.parse(line.slice(6));
          } catch {
            continue;
          }
          if (parsed.type === "text") {
            const delta = parsed.delta as string;
            setMessages((m) => {
              const copy = [...m];
              const last = copy[copy.length - 1];
              copy[copy.length - 1] = { ...last, text: last.text + delta };
              return copy;
            });
          } else if (parsed.type === "sources") {
            const sources = parsed.sources as Source[];
            setMessages((m) => {
              const copy = [...m];
              const last = copy[copy.length - 1];
              copy[copy.length - 1] = { ...last, sources };
              return copy;
            });
          } else if (parsed.type === "done") {
            const trace = parsed.trace as Trace;
            setMessages((m) => {
              const copy = [...m];
              const last = copy[copy.length - 1];
              copy[copy.length - 1] = { ...last, trace };
              return copy;
            });
          } else if (parsed.type === "error") {
            setMessages((m) => {
              const copy = [...m];
              const last = copy[copy.length - 1];
              copy[copy.length - 1] = { ...last, error: parsed.message as string };
              return copy;
            });
          }
        }
      }
    } catch (err) {
      setMessages((m) => {
        const copy = [...m];
        const last = copy[copy.length - 1];
        copy[copy.length - 1] = {
          ...last,
          error: `Could not get an answer (${String(err)}). Please retry.`,
        };
        return copy;
      });
    } finally {
      setStreaming(false);
    }
  }

  const panelOpen = panelSource !== null || panelLoading;
  const isLastAssistantStreaming =
    streaming && messages[messages.length - 1]?.role === "assistant";

  return (
    <div className="flex flex-1 flex-col bg-[#faf9f7] font-sans">
      {/* Header — brand mark, one hard fact (the corpus size) on the right */}
      <header className="sticky top-0 z-10 border-b border-stone-200/70 bg-white/80 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="grid h-7 w-7 place-items-center rounded-lg bg-emerald-700 text-[13px] font-semibold text-white">
              R
            </span>
            <span className="text-[15px] font-semibold tracking-tight text-stone-900">
              Regulus
            </span>
            <span className="hidden text-[13px] text-stone-400 sm:inline">
              Ghana tax & business regulation
            </span>
          </div>
          <span className="rounded-full border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-medium tabular-nums text-stone-500">
            20 sources · 1,856 passages
          </span>
        </div>
      </header>

      {/* Thread */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto">
        <div className="mx-auto flex max-w-3xl flex-col gap-7 px-4 py-8 sm:px-6">
          {messages.length === 0 && (
            <div className="mt-14 flex flex-col items-center gap-4 text-center">
              <span className="grid h-12 w-12 place-items-center rounded-2xl bg-emerald-700 text-xl font-semibold text-white">
                R
              </span>
              <div className="space-y-1.5">
                <h1 className="text-2xl font-semibold tracking-tight text-stone-900">
                  Ask Ghanaian tax & business law
                </h1>
                <p className="max-w-md text-[15px] leading-relaxed text-stone-500">
                  Every answer cites the exact passage it came from — or says
                  plainly when one cannot be found.
                </p>
              </div>
              <div className="mt-3 grid w-full max-w-lg grid-cols-1 gap-2 sm:grid-cols-2">
                {EXAMPLES.map((ex) => (
                  <button
                    key={ex}
                    onClick={() => send(ex)}
                    className="lift press cursor-pointer rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-left text-[13px] leading-snug text-stone-600"
                  >
                    {ex}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((msg, i) =>
            msg.role === "user" ? (
              <div key={i} className="msg-enter flex justify-end">
                <div className="max-w-[85%] rounded-2xl rounded-br-md bg-zinc-900 px-4 py-2.5 text-[15px] leading-6 text-stone-50 sm:max-w-[75%]">
                  {msg.text}
                </div>
              </div>
            ) : (
              <div key={i} className="msg-enter flex flex-col gap-3">
                {/* Assistant: open text (no card box) — the modern chat pattern */}
                <div className="max-w-[94%] text-[15px] leading-7 text-stone-800 sm:max-w-[88%]">
                  {msg.text ? (
                    <span className="whitespace-pre-wrap">
                      <CitationText
                        text={msg.text}
                        onCite={(sid) => {
                          const src = msg.sources?.find((s) => s.sid === sid);
                          if (src) openCitation(src.chunkId);
                        }}
                      />
                      {isLastAssistantStreaming && (
                        <span className="caret ml-0.5 inline-block h-[15px] w-[7px] translate-y-[2px] rounded-sm bg-emerald-600" />
                      )}
                    </span>
                  ) : msg.error ? null : (
                    <ThinkingDots />
                  )}
                  {msg.error && (
                    <p className="mt-2 text-[13px] font-medium text-red-600">
                      {msg.error}
                    </p>
                  )}
                  <p className="mt-4 border-t border-stone-200/70 pt-2 text-[11px] leading-snug text-stone-400">
                    {DISCLAIMER}
                  </p>
                </div>

                {/* Referencing: collapsed pill by default, cards on expand */}
                {msg.sources && msg.sources.length > 0 && (
                  <SourcesDisclosure
                    sources={msg.sources}
                    onOpen={(chunkId) => openCitation(chunkId)}
                  />
                )}

                {/* Trace: compact metadata pills */}
                {msg.trace && (
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-stone-400">
                    <span className="rounded-md bg-stone-200/60 px-1.5 py-0.5 font-medium">
                      {msg.trace.model.split("/").pop()}
                    </span>
                    <span className="tabular-nums">
                      {msg.trace.totalTokens} tok
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      ${msg.trace.costUsd < 0.0001 ? "0" : msg.trace.costUsd.toFixed(4)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {(msg.trace.latencyMs / 1000).toFixed(1)}s
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{msg.trace.promptVersion}</span>
                  </p>
                )}
              </div>
            ),
          )}
        </div>
      </div>

      {/* Composer */}
      <div className="border-t border-stone-200/70 bg-[#faf9f7]/90 px-4 py-3 backdrop-blur-md sm:px-6">
        <form
          className="mx-auto flex max-w-3xl items-center gap-1.5 rounded-2xl border border-stone-200 bg-white p-1.5 pl-4 shadow-sm transition-shadow duration-150 focus-within:border-stone-300 focus-within:shadow-[0_4px_16px_-6px_rgb(28_25_23_/_0.12)]"
          onSubmit={(e) => {
            e.preventDefault();
            send(input);
          }}
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask a question about Ghanaian tax or business law…"
            className="min-w-0 flex-1 bg-transparent py-2.5 text-[15px] text-stone-900 outline-none placeholder:text-stone-400"
            disabled={streaming}
            maxLength={4000}
          />
          <button
            type="submit"
            disabled={streaming || !input.trim()}
            aria-label="Send question"
            className="press grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-xl bg-zinc-900 text-white transition duration-150 hover:bg-stone-700 disabled:cursor-not-allowed disabled:bg-stone-200 disabled:text-stone-400"
          >
            <SendIcon />
          </button>
        </form>
        <p className="mx-auto mt-2 max-w-3xl text-center text-[11px] leading-snug text-stone-400">
          {DISCLAIMER}
        </p>
      </div>

      {/* Citation panel — mobile backdrop (blur), then the panel itself */}
      {panelOpen && (
        <div
          className="backdrop-enter fixed inset-0 z-20 bg-stone-900/20 backdrop-blur-[2px] lg:bg-transparent lg:backdrop-blur-none"
          onClick={closePanel}
        />
      )}
      {panelOpen && (
        <aside className="panel-enter fixed inset-x-0 bottom-0 top-20 z-30 overflow-y-auto rounded-t-3xl border-t border-stone-200 bg-white p-5 shadow-[0_-12px_40px_-12px_rgb(28_25_23_/_0.25)] sm:inset-x-4 lg:static lg:z-auto lg:mt-0 lg:w-96 lg:shrink-0 lg:rounded-none lg:border-l lg:border-t-0 lg:p-6 lg:shadow-none">
          <div className="mb-4 flex items-start gap-3">
            {panelSource && (
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md border border-emerald-100 bg-emerald-50 text-[12px] font-semibold text-emerald-700">
                {panelSource.sid}
              </span>
            )}
            <div className="min-w-0 flex-1">
              {panelLoading ? (
                <p className="text-sm text-stone-400">Loading passage…</p>
              ) : panelSource ? (
                <>
                  <p className="text-[14px] font-semibold leading-snug text-stone-900">
                    {panelSource.documentTitle}
                  </p>
                  <p className="mt-0.5 text-[12px] leading-snug text-stone-500">
                    {displayPath(panelSource.sectionPath, panelSource.documentTitle)}
                    {panelSource.pageNumber != null && ` · Page ${panelSource.pageNumber}`}
                  </p>
                </>
              ) : null}
            </div>
            <button
              onClick={closePanel}
              aria-label="Close cited passage"
              className="press -mr-1 grid h-7 w-7 shrink-0 cursor-pointer place-items-center rounded-lg text-stone-400 transition duration-150 hover:bg-stone-100 hover:text-stone-700"
            >
              <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
                <path
                  d="M2 2l8 8M10 2l-8 8"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                />
              </svg>
            </button>
          </div>
          {panelSource && (
            <>
              <div className="space-y-3 rounded-2xl border border-stone-200/80 border-l-[3px] border-l-emerald-500 bg-stone-50 p-4 text-[13px] leading-relaxed text-stone-700">
                {panelSource.text
                  .split(/\n+/)
                  .filter((para) => para.trim())
                  .map((para, pi) => (
                    <p key={pi} className="break-words">
                      {para}
                    </p>
                  ))}
              </div>
              <div className="mt-4 flex flex-col gap-2.5">
                <a
                  href={panelSource.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="press inline-flex w-fit cursor-pointer items-center gap-1.5 text-[13px] font-medium text-emerald-700 underline-offset-4 transition duration-150 hover:text-emerald-800 hover:underline"
                >
                  Open the official source PDF
                  <ExternalIcon />
                </a>
                <p className="break-all font-mono text-[10px] leading-relaxed text-stone-400">
                  {panelSource.chunkId}
                </p>
              </div>
            </>
          )}
        </aside>
      )}
    </div>
  );
}
