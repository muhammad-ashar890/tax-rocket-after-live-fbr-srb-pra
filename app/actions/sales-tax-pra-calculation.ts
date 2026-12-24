"use server";

import type { Prisma } from "@prisma/client";
import { createHash, randomUUID } from "node:crypto";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { SALES_TAX_ENABLED } from "@/lib/feature-flags";
import { prisma } from "@/lib/prisma";
import { PRA_PREPARATION_WORKSPACE_ENABLED } from "@/lib/sales-tax/pra/rollout";
import { capitalKey, capitalDraftMonth, capitalFormat, capitalSourceStatus } from "@/lib/sales-tax/pra/capital-ledger";
import { validatePraWorkpaper, type PraWorkpaper } from "@/lib/sales-tax/pra/workpapers";
import { digitalReceiptMatches, calculateDraftAssumptions, type PraDraftDecision, type PraDraftAdjustments } from "@/lib/sales-tax/pra/draft-calculation";

const LIMIT = 500;
type CapitalRow = { planId: string; sourceWorkpaperId: string; invoice: string; supplier: string; amount: string; capTreatment: string; recordedDraftId: string; month: string; sourceStatus: "missing" | "unknown" | "changed" | "unchanged"; currentSourceRevision: number | null };
type Snapshot = { receiptMatches?: ReturnType<typeof digitalReceiptMatches>; periodStart: string; periodEnd: string; rows: PraWorkpaper[]; capital: CapitalRow[]; activeCapitalPlanCount: number; fingerprint: string };
const dateOnly = (value: Date) => value.toISOString().slice(0, 10);

/** Lock the draft while reading the complete bounded workpaper snapshot. */
async function readSnapshot(draftId: string, userId: string): Promise<Snapshot | null> {
  return prisma.$transaction(tx => lockedSnapshot(tx, draftId, userId));
}

async function lockedSnapshot(tx: Prisma.TransactionClient, draftId: string, userId: string): Promise<Snapshot | null> {
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId} FOR NO KEY UPDATE`;
    await tx.$queryRaw`SELECT "id" FROM "PraPreparationDraft" WHERE "id" = ${draftId} AND "userId" = ${userId} FOR UPDATE`;
    const draft = await tx.praPreparationDraft.findFirst({ where: { id: draftId, userId }, select: { periodStart: true, periodEnd: true, registrationNo: true } });
    if (!draft) return null;
    const records = await tx.praPreparationWorkpaper.findMany({ where: { draftId }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: LIMIT + 1 });
    if (records.length > LIMIT) throw new Error("Workpaper limit exceeded.");
    const rows: PraWorkpaper[] = records.map((row) => {
      if (![1, 2, 3].includes(row.schemaVersion)) throw new Error("Unsupported workpaper version.");
      const parsed = validatePraWorkpaper(row.kind, row.data);
      if (!parsed.ok) throw new Error("Invalid workpaper.");
      return { id: row.id, kind: parsed.kind, data: parsed.data, evidenceId: row.evidenceId, revision: row.revision, updatedAt: row.updatedAt.toISOString() };
    });
    const periodStart = dateOnly(draft.periodStart), periodEnd = dateOnly(draft.periodEnd);
    const month = capitalDraftMonth(draft.periodStart, draft.periodEnd);
    const businessKey = capitalKey(draft.registrationNo);
    if (!businessKey) throw new Error("Missing business registration.");
    const plans = await tx.praCapitalPlan.findMany({ where: { userId, businessKey, status: "ACTIVE" }, include: { entries: { where: { month: month ?? "", status: "ACTIVE" } } }, orderBy: { id: "asc" }, take: LIMIT + 1 });
    if (plans.length > LIMIT) throw new Error("Capital plan limit exceeded.");
    const sources = await tx.praPreparationWorkpaper.findMany({ where: { id: { in: plans.map((p) => p.sourceWorkpaperId) }, draft: { userId } }, select: { id: true, revision: true, kind: true, schemaVersion: true } });
    const sourceById = new Map(sources.map((source) => [source.id, source]));
    const capital: CapitalRow[] = plans.flatMap((p) => p.entries.map((entry) => ({ planId: p.id, sourceWorkpaperId: p.sourceWorkpaperId, invoice: p.sourceInvoice, supplier: p.sourceSupplier, amount: capitalFormat(entry.amountPaisa), capTreatment: p.capTreatment, recordedDraftId: entry.draftId, month: entry.month, sourceStatus: capitalSourceStatus(p.sourceRevision, sourceById.get(p.sourceWorkpaperId)), currentSourceRevision: sourceById.get(p.sourceWorkpaperId)?.revision ?? null })));
    // All active plans matter to the ordinary working, even when no month
    // entry has been recorded. Hash IDs so a changed plan set is stale.
    const activePlanIds = plans.map((plan) => plan.id);
    const receiptMatches = rows.some(r=>r.data.ledger === "digital")
      ? digitalReceiptMatches(rows, await tx.praPreparationBankTransaction.findMany({
          where:{draftId,userId,category:"CUSTOMER_RECEIPT"},
          select:{id:true,dateText:true,creditText:true,debitText:true,category:true},
        })) : undefined;
    const fingerprint = createHash("sha256").update(JSON.stringify({ draftId, businessKey, periodStart, periodEnd, rows, capital, activePlanIds, receiptMatches })).digest("hex");
    return { periodStart, periodEnd, rows, capital, receiptMatches, activeCapitalPlanCount: activePlanIds.length, fingerprint };
}
async function ownerId(): Promise<string | null> {
  // Sales Tax module gate — see lib/feature-flags.ts.
  if (!SALES_TAX_ENABLED) throw new Error("Not available");
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) return null;
  return (await prisma.user.findUnique({ where: { email: session.user.email }, select: { id: true } }))?.id ?? null;
}
function validId(value: unknown): value is string { return typeof value === "string" && value.length > 0 && value.length <= 200; }

type Choices = Parameters<typeof import("./sales-tax-pra-phase3").calculatePraOrdinaryWorkingAction>[0];
type Entry = {
  id: string; savedAt: string; approvedAt: string | null; version: number;
  choices: Choices; payable: string; excessInput: string;
};
type AdvancedRequest = { draftId: string; fingerprint: string; periodStart: string; periodEnd: string; decisions: Record<string, PraDraftDecision>; capitalPlanIds: string[]; adjustments: PraDraftAdjustments; capMode: "none" | "reference" | "" };
type AdvancedEntry = { id:string; savedAt:string; request:AdvancedRequest; result:Extract<ReturnType<typeof calculateDraftAssumptions>,{ok:true}> };
// PostgreSQL JSONB may reorder object keys between reads.
function advancedRequestKey(request: AdvancedRequest) {
  return JSON.stringify(request, (_, value) => value && typeof value === "object" && !Array.isArray(value)
    ? Object.fromEntries(Object.entries(value).sort(([a],[b]) => a.localeCompare(b))) : value);
}
function evaluateAdvanced(snapshot:Snapshot,input:AdvancedRequest) {
    if (snapshot.fingerprint !== input.fingerprint || snapshot.periodStart !== input.periodStart || snapshot.periodEnd !== input.periodEnd) return { success: false as const, error: "Saved draft or records changed. Reload the draft and review every selection again." };
    if (!input.adjustments || typeof input.adjustments.priorCredit !== "string" || typeof input.adjustments.additions !== "string" || typeof input.adjustments.otherCredits !== "string") return { success: false as const, error: "Enter all three adjustment assumptions, including explicit zero." };
    if (!Array.isArray(input.capitalPlanIds) || input.capitalPlanIds.length > LIMIT || input.capitalPlanIds.some((id) => !validId(id)) || new Set(input.capitalPlanIds).size !== input.capitalPlanIds.length) return { success: false as const, error: "Choose valid, non-duplicate capital entries." };
    const chosen = snapshot.capital.filter((entry) => input.capitalPlanIds.includes(entry.planId));
    if (chosen.length !== input.capitalPlanIds.length) return { success: false as const, error: "Capital entries changed. Reload and review again." };
    if (chosen.some((entry) => input.decisions[entry.sourceWorkpaperId]?.choice === "include")) return { success: false as const, error: "The same source purchase is included as a workpaper and a ledger instalment. Exclude one before calculating." };
    if (snapshot.receiptMatches?.some(m => !m.receiptId && input.adjustments.ledgerIds?.includes(m.id)))
      return { success:false as const,error:"Match each selected digital settlement to a unique customer receipt before using a credit." };
    const result = calculateDraftAssumptions(snapshot.rows, input.decisions, input.capMode, snapshot.periodStart, snapshot.periodEnd, input.adjustments, chosen);
    return { success: true as const, result };
}
type Command = {kind:"save-advanced"; request:AdvancedRequest; previous:string | null} | { kind: "read" } | { kind: "save"; choices: Choices; previous: string | null }
  | { kind: "approve"; id: string; confirmed: true };

// Approval here applies only to the local estimate. Never populate the portal
// approval fields. A new version must be saved after a calculation rule change.
const ENGINE = 1;
export async function praEstimateAction(draftId: string, command: Command) {
  const fail = (error: string) => ({ success: false as const, error });
  try {
    const userId = await ownerId();
    if (!userId || !validId(draftId)) return fail("Sign in and reopen the return.");
    const { buildPraOrdinaryWorking } = await import("@/lib/sales-tax/pra/phase3-working");
    const { canLinkPraDraft } = await import("@/lib/sales-tax/pra/return-link");
    return await prisma.$transaction(async tx => {
      const snap = await lockedSnapshot(tx, draftId, userId);
      if (!snap) return fail("Draft not found.");
      const filing = await tx.salesTaxFiling.findFirst({
        where: { userId, authority: "PRA", status: "DRAFT", praPreparationDraft: { id: draftId, userId } },
        select: { id: true, updatedAt: true, figures: true, periodYear: true, periodMonth: true,
          business: { select: { userId: true, registrationNo: true } },
          praPreparationDraft: { select: { registrationNo: true } } },
      });
      if (!filing?.praPreparationDraft || filing.business.userId !== userId || !canLinkPraDraft({
        draftRegistration: filing.praPreparationDraft.registrationNo, profileRegistration: filing.business.registrationNo,
        year: filing.periodYear, month: filing.periodMonth, periodStart: snap.periodStart, periodEnd: snap.periodEnd,
      })) return fail("Reopen the matching PRA monthly return.");
      const store = filing.figures as { format: string; entries: Entry[]; advanced?:AdvancedEntry[] } | null;
      if (store !== null && (store.format !== "pra-estimates-v1" || !Array.isArray(store.entries)))
        return fail("This return has a different figures format. No changes made.");
      const entries = store?.entries ?? [];
      const advanced = store?.advanced ?? [];
      const latest = entries[0];
      const calculate = (c: Choices) => {
        if (c.draftId !== draftId || c.periodStart !== snap.periodStart || c.periodEnd !== snap.periodEnd ||
            c.fingerprint !== snap.fingerprint) return null;
        const result = buildPraOrdinaryWorking({ ...c, rows: snap.rows, capital: snap.capital,
          hasActiveCapitalPlan: snap.activeCapitalPlanCount > 0 });
        return result.ok ? result.estimate : null;
      };
      const estimate = latest?.version === ENGINE ? calculate(latest.choices) : null;
      let current = !!estimate && latest.payable === estimate.payable && latest.excessInput === estimate.excessInput;
      if (command.kind === "save-advanced") {
        const request = command.request;
        if (request.draftId !== draftId || JSON.stringify(request).length > 100000) return fail("Invalid advanced estimate.");
        const evaluated = evaluateAdvanced(snap, request);
        if (!evaluated.success || !evaluated.result.ok) return fail("Records changed or need review. Recalculate first.");
        const same = advanced[0] && advancedRequestKey(advanced[0].request) === advancedRequestKey(request);
        if (!same) {
          if ((advanced[0]?.id ?? null) !== command.previous) return fail("Another advanced estimate was saved. Refresh first.");
          advanced.unshift({id:randomUUID(),savedAt:new Date().toISOString(),request,result:evaluated.result});

        }
      } else if (command.kind === "save") {
        if ((latest?.id ?? null) !== command.previous) return fail("Another version was saved. Reload first.");
        const { cap, decisions, otherCases, recordCompleteness, fingerprint, periodStart, periodEnd } = command.choices;
        const choices: Choices = { draftId, cap, otherCases, recordCompleteness, fingerprint, periodStart, periodEnd,
          decisions: Object.fromEntries(Object.entries(decisions).map(([id, d]) => [id,
            d.purchaseUse === "mixed-assumed" ? { purchaseUse: d.purchaseUse, mixedAmount: d.mixedAmount }
              : { purchaseUse: d.purchaseUse }])) };
        if (JSON.stringify(choices).length > 100000) return fail("Purchase choices exceed the save limit.");
        const amounts = calculate(choices);
        if (!amounts) return fail("Records changed or need review. Recalculate first.");
        entries.unshift({ id: randomUUID(), savedAt: new Date().toISOString(), approvedAt: null,
          version: ENGINE, choices, ...amounts });
        entries.splice(10);
        current = true;
      } else if (command.kind === "approve") {
        if (!current || latest.id !== command.id || command.confirmed !== true || latest.approvedAt)
          return fail("Only the latest unchanged estimate can be approved. Reload first.");
        latest.approvedAt = new Date().toISOString();
      } else if (command.kind !== "read") return fail("Unknown operation.");
      if (command.kind !== "read") {
        const write = await tx.salesTaxFiling.updateMany({
          where: { id: filing.id, userId, authority: "PRA", status: "DRAFT", updatedAt: filing.updatedAt },
          data: { figures: { format: "pra-estimates-v1", entries, advanced } },
        });
        if (write.count !== 1) return fail("Return changed. Reload before continuing.");
      }
      return { success: true as const, current, advanced: advanced.map(entry => ({...entry, current: entry.request.fingerprint === snap.fingerprint})), entries: entries.map(({ choices, ...entry }) => ({
        ...entry, cap: choices.cap,
      })), choices: current ? entries[0].choices : null };
    }, { isolationLevel: "Serializable" });
  } catch { return fail("Could not access saved estimates. Reload and try again."); }
}

export async function getPraBankInvoicesAction(draftId: string) {
  try {
    const userId = await ownerId();
    if (!PRA_PREPARATION_WORKSPACE_ENABLED || !userId || !validId(draftId)) return {success:false as const,error:"Choose a valid draft."};
    return await prisma.$transaction(async tx => {
      const snapshot = await lockedSnapshot(tx, draftId, userId);
      if (!snapshot) return {success:false as const,error:"Draft not found."};
      const links = await tx.praBankAllocation.groupBy({
        by:["workpaperId","invoiceRevision"], where:{workpaper:{draftId},transaction:{userId}}, _sum:{amountPaisa:true}
      });
      return {success:true as const,invoices:snapshot.rows.flatMap(({id,revision,kind,data}) => {
        if (kind !== "INVOICE" || !data.number || !data.total) return [];
        const saved = links.filter(l => l.workpaperId === id);
        return [{number:data.number,total:data.total,direction:data.direction,party:data.counterparty ?? "",date:data.date ?? "",
          linkedPaisa:String(saved.reduce((sum,l)=>sum+(l._sum.amountPaisa ?? 0n),0n)),
          staleLinks:saved.some(l=>l.invoiceRevision !== revision)}];
      })};
    });
  } catch {return {success:false as const,error:"Could not load invoice payment links."};}
}

export async function getPraCalculationSnapshotAction(draftId: string) {
  try {
    if (!PRA_PREPARATION_WORKSPACE_ENABLED) return { success: false as const, error: "PRA preparation is unavailable." };
    const userId = await ownerId();
    if (!userId || !validId(draftId)) return { success: false as const, error: "Sign in and choose a valid draft." };
    const snapshot = await readSnapshot(draftId, userId);
    if (!snapshot) return { success: false as const, error: "Draft not found." };
    return { success: true as const, ...snapshot };
  } catch {
    return { success: false as const, error: "Could not load a complete calculation snapshot. No calculation was made." };
  }
}

export async function calculatePraSnapshotAction(input: AdvancedRequest) {
  try {
    if (!PRA_PREPARATION_WORKSPACE_ENABLED) return { success: false as const, error: "PRA preparation is unavailable." };
    const userId = await ownerId();
    if (!userId || !validId(input?.draftId) || !/^[a-f0-9]{64}$/.test(input?.fingerprint ?? "") || !input?.decisions || typeof input.decisions !== "object" || Array.isArray(input.decisions)) return { success: false as const, error: "Invalid calculation request." };
    const snapshot = await readSnapshot(input.draftId, userId);
    if (!snapshot) return { success: false as const, error: "Draft not found." };
    return evaluateAdvanced(snapshot,input);
  } catch {
    return { success: false as const, error: "Could not verify saved records. No calculation was made; reload and try again." };
  }
}
