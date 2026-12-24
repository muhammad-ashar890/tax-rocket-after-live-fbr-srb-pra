import { getServerSession } from "next-auth/next";
import { NextRequest, NextResponse } from "next/server";

import { authOptions } from "@/lib/auth";
import { SALES_TAX_ENABLED } from "@/lib/feature-flags";
import {
  appendServerTrace,
  clearServerTrace,
  readServerTrace,
  SALES_TAX_TRACE_RELATIVE_PATH,
} from "@/lib/sales-tax/trace-server";
import {
  formatTraceText,
  type TraceFieldValue,
  type TraceInput,
  type TraceScope,
} from "@/lib/sales-tax/trace-shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_SCOPES = new Set<TraceScope>(["page", "wizard", "action", "srb"]);

function sanitizeEvent(raw: unknown): TraceInput | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const event = typeof obj.event === "string" ? obj.event.trim().slice(0, 120) : "";
  if (!event) return null;
  const rawScope = typeof obj.scope === "string" ? obj.scope : "wizard";
  const scope: TraceScope = ALLOWED_SCOPES.has(rawScope as TraceScope)
    ? (rawScope as TraceScope)
    : "wizard";
  return {
    side: "client",
    scope,
    event,
    route: typeof obj.route === "string" ? obj.route.slice(0, 200) : undefined,
    step: typeof obj.step === "number" ? obj.step : undefined,
    stepLabel:
      typeof obj.stepLabel === "string" ? obj.stepLabel.slice(0, 80) : undefined,
    mode: typeof obj.mode === "string" ? obj.mode.slice(0, 80) : undefined,
    fields:
      obj.fields && typeof obj.fields === "object"
        ? (obj.fields as Record<string, TraceFieldValue>)
        : undefined,
    data:
      obj.data && typeof obj.data === "object"
        ? (obj.data as Record<string, unknown>)
        : undefined,
  };
}

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  const email = session?.user?.email;
  if (!email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  // Sales Tax module gate — see lib/feature-flags.ts.
  if (!SALES_TAX_ENABLED || process.env.NEXT_PUBLIC_TAXROCKET_WEB_DIAGNOSTICS !== "1") {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const limitParam = Number(req.nextUrl.searchParams.get("limit") ?? 300);
  const limit = Number.isFinite(limitParam) ? Math.min(Math.max(limitParam, 1), 1000) : 300;
  const entries = readServerTrace(email, limit);

  if (req.nextUrl.searchParams.get("format") === "text") {
    return new NextResponse(formatTraceText(entries), {
      status: 200,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Content-Disposition": 'attachment; filename="sales-tax-trace.log"',
      },
    });
  }

  return NextResponse.json({
    success: true,
    logFile: SALES_TAX_TRACE_RELATIVE_PATH,
    entries,
  });
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  const email = session?.user?.email;
  if (!email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  // Sales Tax module gate — see lib/feature-flags.ts.
  if (!SALES_TAX_ENABLED || process.env.NEXT_PUBLIC_TAXROCKET_WEB_DIAGNOSTICS !== "1") {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const list = Array.isArray((body as { events?: unknown[] })?.events)
    ? (body as { events: unknown[] }).events
    : [body];

  let recorded = 0;
  for (const item of list.slice(0, 25)) {
    const clean = sanitizeEvent(item);
    if (!clean) continue;
    appendServerTrace(email, clean);
    recorded += 1;
  }

  return NextResponse.json({ success: true, recorded });
}

export async function DELETE() {
  const session = await getServerSession(authOptions);
  const email = session?.user?.email;
  if (!email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  // Sales Tax module gate — see lib/feature-flags.ts.
  if (!SALES_TAX_ENABLED || process.env.NEXT_PUBLIC_TAXROCKET_WEB_DIAGNOSTICS !== "1") {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  clearServerTrace(email);
  return NextResponse.json({ success: true });
}
