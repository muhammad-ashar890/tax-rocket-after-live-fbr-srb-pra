export type TraceSide = "server" | "client";
export type TraceScope = "page" | "wizard" | "action" | "srb";

export type TraceFieldValue = {
  value: unknown;
  origin: string;
};

export type SalesTaxTraceEntry = {
  seq: number;
  ts: string;
  karachiTime: string;
  userTag?: string;
  side: TraceSide;
  scope: TraceScope;
  event: string;
  route?: string;
  step?: number;
  stepLabel?: string;
  mode?: string;
  fields?: Record<string, TraceFieldValue>;
  data?: Record<string, unknown>;
};

export type TraceInput = Omit<SalesTaxTraceEntry, "seq" | "ts" | "karachiTime" | "userTag">;

export function formatKarachiStamp(date = new Date()): string {
  try {
    return new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Karachi",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).format(date);
  } catch {
    return date.toISOString();
  }
}

function safeJson(value: unknown): string {
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

export function formatTraceText(entries: SalesTaxTraceEntry[]): string {
  if (entries.length === 0) {
    return "No Sales Tax diagnostic trace entries recorded yet.";
  }
  const lines: string[] = [
    `=== TaxRocket Business Sales Tax A-to-Z Trace (${entries.length} events) ===`,
    "",
  ];
  for (const entry of entries) {
    const stepPart =
      typeof entry.step === "number"
        ? ` | step=${entry.step + 1}${entry.stepLabel ? ` (${entry.stepLabel})` : ""}`
        : "";
    const modePart = entry.mode ? ` | mode=${entry.mode}` : "";
    const routePart = entry.route ? ` | route=${entry.route}` : "";
    lines.push(
      `[#${entry.seq}] ${entry.karachiTime} PKT | ${entry.side.toUpperCase()}/${entry.scope} | ${entry.event}${stepPart}${modePart}${routePart}`,
    );
    if (entry.fields && Object.keys(entry.fields).length > 0) {
      for (const [key, field] of Object.entries(entry.fields)) {
        lines.push(
          `    field.${key} = ${safeJson(field.value)}  [origin: ${field.origin}]`,
        );
      }
    }
    if (entry.data && Object.keys(entry.data).length > 0) {
      lines.push(`    data = ${safeJson(entry.data)}`);
    }
    lines.push("");
  }
  return lines.join("\n");
}
