import fs from "fs";
import path from "path";
import crypto from "crypto";

import {
  formatKarachiStamp,
  type SalesTaxTraceEntry,
  type TraceInput,
} from "./trace-shared";

const LOG_DIR = path.join(process.cwd(), "logs");
const LOG_FILE = path.join(LOG_DIR, "sales-tax-trace.log");
const MAX_LOG_BYTES = 2 * 1024 * 1024;
const KEEP_RECENT_LINES = 1200;

let seqCounter = 0;

function isTestProcess(): boolean {
  if (process.env.NODE_ENV === "test") return true;
  if (typeof process !== "undefined" && Array.isArray(process.argv)) {
    return process.argv.some((arg) => /scripts[/\\]verify-/.test(arg));
  }
  return false;
}

export function traceUserTag(userKey: string | null | undefined): string {
  const clean = String(userKey ?? "").trim().toLowerCase();
  if (!clean) return "anon";
  return crypto.createHash("sha256").update(clean).digest("hex").slice(0, 12);
}

function compactSummary(entry: SalesTaxTraceEntry): string {
  const stepPart =
    typeof entry.step === "number"
      ? ` step=${entry.step + 1}${entry.stepLabel ? `(${entry.stepLabel})` : ""}`
      : "";
  const modePart = entry.mode ? ` mode=${entry.mode}` : "";
  const fieldsPart = entry.fields
    ? " " +
      Object.entries(entry.fields)
        .map(
          ([k, v]) =>
            `${k}=${JSON.stringify(v.value)}[${v.origin}]`,
        )
        .join(" ")
    : "";
  const dataPart = entry.data ? ` data=${JSON.stringify(entry.data)}` : "";
  return `[SALES-TAX-TRACE] #${entry.seq} ${entry.karachiTime} ${entry.side}/${entry.scope}:${entry.event}${stepPart}${modePart}${fieldsPart}${dataPart}`;
}

function maybeRotateLogFile() {
  try {
    if (!fs.existsSync(LOG_FILE)) return;
    const stat = fs.statSync(LOG_FILE);
    if (stat.size <= MAX_LOG_BYTES) return;
    const raw = fs.readFileSync(LOG_FILE, "utf8");
    const lines = raw.split("\n").filter(Boolean);
    const trimmed = lines.slice(-KEEP_RECENT_LINES).join("\n") + "\n";
    fs.writeFileSync(LOG_FILE, trimmed, "utf8");
  } catch {
    // Never fail application flow if trace rotation fails.
  }
}

export function appendServerTrace(
  userKey: string | null | undefined,
  input: TraceInput,
): SalesTaxTraceEntry | null {
  if (isTestProcess() || process.env.NEXT_PUBLIC_TAXROCKET_WEB_DIAGNOSTICS !== "1") return null;
  const now = new Date();
  seqCounter += 1;
  const entry: SalesTaxTraceEntry = {
    seq: seqCounter,
    ts: now.toISOString(),
    karachiTime: formatKarachiStamp(now),
    userTag: traceUserTag(userKey),
    ...input,
  };
  try {
    console.info(compactSummary(entry));
  } catch {
    // Ignore console failures.
  }
  try {
    fs.mkdirSync(LOG_DIR, { recursive: true });
    maybeRotateLogFile();
    fs.appendFileSync(LOG_FILE, `${JSON.stringify(entry)}\n`, "utf8");
  } catch {
    // Never break filing flows on read-only or restricted filesystems.
  }
  return entry;
}

export function readServerTrace(
  userKey: string | null | undefined,
  limit = 300,
): SalesTaxTraceEntry[] {
  if (isTestProcess()) return [];
  const tag = traceUserTag(userKey);
  try {
    if (!fs.existsSync(LOG_FILE)) return [];
    const raw = fs.readFileSync(LOG_FILE, "utf8");
    const lines = raw.split("\n").filter(Boolean);
    const out: SalesTaxTraceEntry[] = [];
    for (const line of lines) {
      try {
        const parsed = JSON.parse(line) as SalesTaxTraceEntry;
        if (parsed && parsed.userTag === tag) {
          out.push(parsed);
        }
      } catch {
        // Skip malformed lines.
      }
    }
    return out.slice(-Math.max(1, Math.min(limit, 1000)));
  } catch {
    return [];
  }
}

export function clearServerTrace(userKey: string | null | undefined): void {
  if (isTestProcess()) return;
  const tag = traceUserTag(userKey);
  try {
    if (!fs.existsSync(LOG_FILE)) return;
    const raw = fs.readFileSync(LOG_FILE, "utf8");
    const kept = raw
      .split("\n")
      .filter((line) => {
        if (!line.trim()) return false;
        try {
          const parsed = JSON.parse(line) as SalesTaxTraceEntry;
          return parsed.userTag !== tag;
        } catch {
          return false;
        }
      })
      .join("\n");
    fs.writeFileSync(LOG_FILE, kept ? `${kept}\n` : "", "utf8");
  } catch {
    // Ignore filesystem errors.
  }
}

export const SALES_TAX_TRACE_RELATIVE_PATH = "logs/sales-tax-trace.log";
