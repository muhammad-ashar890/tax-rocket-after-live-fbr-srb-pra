"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  Check,
  Copy,
  Download,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  formatKarachiStamp,
  formatTraceText,
  type SalesTaxTraceEntry,
  type TraceFieldValue,
  type TraceScope,
} from "@/lib/sales-tax/trace-shared";

export type ClientTracePayload = {
  scope: TraceScope;
  event: string;
  route?: string;
  step?: number;
  stepLabel?: string;
  mode?: string;
  fields?: Record<string, TraceFieldValue>;
  data?: Record<string, unknown>;
};

const WEB_DIAGNOSTICS_ENABLED = process.env.NEXT_PUBLIC_TAXROCKET_WEB_DIAGNOSTICS === "1";

let clientSeq = 0;

export function emitClientTrace(
  payload: ClientTracePayload,
  onLocalRecord?: (entry: SalesTaxTraceEntry) => void,
) {
  if (!WEB_DIAGNOSTICS_ENABLED) return;
  clientSeq += 1;
  const now = new Date();
  const entry: SalesTaxTraceEntry = {
    seq: clientSeq,
    ts: now.toISOString(),
    karachiTime: formatKarachiStamp(now),
    side: "client",
    ...payload,
  };
  onLocalRecord?.(entry);
  if (typeof window !== "undefined") {
    try {
      void fetch("/api/sales-tax/trace", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        keepalive: true,
      }).catch(() => {});
    } catch {
      // Ignore network errors for diagnostics.
    }
  }
}

export function SalesTaxTraceButton({
  localEntries,
  onClearedLocal,
}: {
  localEntries: SalesTaxTraceEntry[];
  onClearedLocal?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [serverEntries, setServerEntries] = useState<SalesTaxTraceEntry[]>([]);
  const [logFile, setLogFile] = useState("logs/sales-tax-trace.log");
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  const loadEntries = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/sales-tax/trace?limit=300", {
        cache: "no-store",
      });
      if (!res.ok) return;
      const json = (await res.json()) as {
        success?: boolean;
        logFile?: string;
        entries?: SalesTaxTraceEntry[];
      };
      if (json.success && Array.isArray(json.entries)) {
        setServerEntries(json.entries);
        if (json.logFile) setLogFile(json.logFile);
      }
    } catch {
      // Ignore transient load error.
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      void loadEntries();
    }
  }, [open, loadEntries]);

  const displayEntries =
    serverEntries.length > 0 ? serverEntries : localEntries;

  async function handleCopy() {
    const text = formatTraceText(displayEntries);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored.
    }
  }

  async function handleClear() {
    try {
      await fetch("/api/sales-tax/trace", { method: "DELETE" });
    } catch {
      // Ignore.
    }
    setServerEntries([]);
    onClearedLocal?.();
  }

  // A diagnostic control must not shift the server-rendered wizard during hydration.
  const [mounted, setMounted] = useState(false);
  useEffect(() => { if (WEB_DIAGNOSTICS_ENABLED) setMounted(true); }, []);
  if (!mounted || !WEB_DIAGNOSTICS_ENABLED) return null;

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => setOpen(true)}
        className="gap-1.5 text-xs text-muted-foreground"
        title="View A-to-Z Sales Tax diagnostic trace log"
      >
        <Activity className="h-3.5 w-3.5" />
        Trace log
      </Button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Sales Tax A-to-Z Trace Log"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="flex max-h-[85vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border bg-background shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3.5">
              <div>
                <h2 className="text-sm font-semibold text-foreground">
                  Business Sales Tax A-to-Z Trace Log
                </h2>
                <p className="text-xs text-muted-foreground">
                  Server &amp; wizard field origins, DB lookup results, and step transitions (saved on disk at{" "}
                  <code className="rounded bg-muted px-1 py-0.5 text-[11px]">
                    {logFile}
                  </code>
                  ).
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void loadEntries()}
                  disabled={loading}
                  className="h-8 gap-1.5 text-xs"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
                  Refresh
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void handleCopy()}
                  className="h-8 gap-1.5 text-xs"
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copied ? "Copied" : "Copy log"}
                </Button>
                <Button asChild size="sm" variant="outline" className="h-8 gap-1.5 text-xs">
                  <a href="/api/sales-tax/trace?format=text" download="sales-tax-trace.log">
                    <Download className="h-3.5 w-3.5" />
                    Download .log
                  </a>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => void handleClear()}
                  className="h-8 gap-1 text-xs text-destructive"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Clear
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setOpen(false)}
                  aria-label="Close trace log"
                  className="h-8 w-8 p-0"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </div>

            <div className="flex-1 space-y-2.5 overflow-y-auto p-4 font-mono text-xs">
              {displayEntries.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  No trace events recorded yet. Interact with any step or refresh.
                </p>
              ) : (
                displayEntries.map((entry, idx) => (
                  <div
                    key={`${entry.ts}-${entry.seq}-${idx}`}
                    className="rounded-xl border bg-card p-3"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] text-muted-foreground">
                        #{entry.seq} · {entry.karachiTime} PKT
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                          entry.side === "server"
                            ? "bg-blue-100 text-blue-800"
                            : "bg-emerald-100 text-emerald-800"
                        }`}
                      >
                        {entry.side}/{entry.scope}
                      </span>
                      <span className="font-semibold text-foreground">
                        {entry.event}
                      </span>
                      {typeof entry.step === "number" && (
                        <span className="rounded bg-muted px-1.5 py-0.5 text-[11px] text-foreground">
                          Step {entry.step + 1}
                          {entry.stepLabel ? `: ${entry.stepLabel}` : ""}
                        </span>
                      )}
                      {entry.mode && (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[11px] text-amber-900">
                          {entry.mode}
                        </span>
                      )}
                    </div>

                    {entry.fields && Object.keys(entry.fields).length > 0 && (
                      <div className="mt-2 grid gap-1 rounded-lg bg-muted/40 p-2">
                        {Object.entries(entry.fields).map(([key, item]) => (
                          <div
                            key={key}
                            className="flex flex-wrap items-baseline justify-between gap-2 text-[11px]"
                          >
                            <span>
                              <span className="text-muted-foreground">{key}:</span>{" "}
                              <span className="font-medium text-foreground">
                                {JSON.stringify(item.value)}
                              </span>
                            </span>
                            <span className="rounded border bg-background px-1.5 py-0.5 text-[10px] text-muted-foreground">
                              origin: {item.origin}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    {entry.data && Object.keys(entry.data).length > 0 && (
                      <pre className="mt-2 overflow-x-auto rounded-lg bg-muted/30 p-2 text-[11px] text-muted-foreground">
                        {JSON.stringify(entry.data, null, 2)}
                      </pre>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
