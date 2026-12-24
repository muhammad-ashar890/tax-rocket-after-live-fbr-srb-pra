"use server";

import type { Prisma } from "@prisma/client";
import { supplierReview } from "@/lib/sales-tax/pra/supplier-review";
import { createHash } from "node:crypto";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { SALES_TAX_ENABLED } from "@/lib/feature-flags";
import { canLinkPraDraft } from "@/lib/sales-tax/pra/return-link";

function paisa(raw: unknown) {
  if (typeof raw !== "string") return null;
  const m = /^(\d{1,15}|\d{1,3}(?:,\d{3}){1,4})(?:\.(\d{1,2}))?$/.exec(raw.trim());
  return m ? BigInt(m[1].replace(/,/g, "") + (m[2] ?? "").padEnd(2, "0")) : null;
}

type Edit = { token: string; items: { id: string; amount: string; evidenceId?:string | null }[] };
const fail = (error: string) => ({ success: false as const, error });

export async function praAllocationAction(draftId: string, transactionId: string, edit?: Edit) {
  try {
    if (!SALES_TAX_ENABLED || !draftId || !transactionId) return fail("Select a PRA payment.");
    const email = (await getServerSession(authOptions))?.user?.email;
    if (!email) return fail("Sign in to reconcile payments.");
    const owner = await prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (!owner) return fail("Sign in to reconcile payments.");
    const userId = owner.id;
    return await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${"pra-draft:" + userId}, 0))::text`;
      await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId} FOR NO KEY UPDATE`;
      await tx.$queryRaw`SELECT "id" FROM "PraPreparationDraft" WHERE "id" = ${draftId} AND "userId" = ${userId} FOR UPDATE`;
      const payment = await tx.praPreparationBankTransaction.findFirst({
        where: { id: transactionId, userId, draftId, category: {in:["SUPPLIER_PAYMENT","CUSTOMER_RECEIPT"]} },
        include: { allocations: true, draft: { include: { salesTaxFiling: { include: { business: true } } } } },
      });
      const filing = payment?.draft.salesTaxFiling;
      if (!payment || !filing || filing.authority !== "PRA" || filing.status !== "DRAFT" ||
          filing.userId !== userId || filing.business.userId !== userId)
        return fail("Choose a reviewed supplier payment or customer receipt in a linked PRA draft.");
      const receipt = payment.category === "CUSTOMER_RECEIPT";
      const debit = paisa(receipt ? payment.creditText : payment.debitText), credit = (receipt ? payment.debitText : payment.creditText)?.trim();
      if (!debit || (credit && credit !== "-" && paisa(credit) !== 0n))
        return fail("Review the transaction direction and amount.");
      const months = await linkedMonths(tx, userId, payment.draft.periodStart, filing);
      if (!months.has(draftId)) return fail("Check the registration and month of this return.");
      const records = await tx.praPreparationWorkpaper.findMany({
        where: { draftId: { in: [...months.keys()] }, kind: "INVOICE", schemaVersion: { in: [1,2,3] },
          data: { path: ["direction"], equals: receipt ? "SALES" : "PURCHASE" } },
        include: { bankAllocations: { orderBy: { transactionId: "asc" } } },
        orderBy: { id: "asc" },
      });
      const invoices = records.flatMap(r => {
        const data = r.data as Record<string, string>;
        const total = paisa(data.total);
        if (!total) return [];
        let paid = 0n, assigned = 0n;
        for (const a of r.bankAllocations) {
          if (a.transactionId === transactionId) assigned = a.amountPaisa;
          else paid += a.amountPaisa;
        }
        if (!assigned && paid >= total) return [];
        return [{ id: r.id, month: months.get(r.draftId)!, number: data.number, party: data.counterparty || "",
          evidenceId: payment.allocations.find(a=>a.workpaperId===r.id)?.evidenceId ?? null,
          linkedRevision: payment.allocations.find(a=>a.workpaperId===r.id)?.invoiceRevision ?? null,
          revision: r.revision, total: String(total), available: String(total - paid), assigned: String(assigned) }];
      });
      const detached = payment.allocations.filter(a => !invoices.some(i => i.id === a.workpaperId));
      const token = createHash("sha256").update(JSON.stringify([draftId, transactionId, String(debit), invoices,
        detached.map(a => [a.workpaperId, String(a.amountPaisa)])])).digest("hex");
      if (!edit) return { success: true as const, saved: false as const, token, invoices,
        debit: String(debit), detached: detached.length };
      if (edit.token !== token) return fail("Payments or invoices changed. Reload and review again.");
      if (!Array.isArray(edit.items) || edit.items.length > invoices.length ||
          new Set(edit.items.map(i => i.id)).size !== edit.items.length || (detached.length && edit.items.length))
        return fail("Clear unavailable links first and select each invoice once.");
      const entries = [];
      let sum = 0n;
      for (const item of edit.items) {
        const invoice = invoices.find(i => i.id === item.id);
        const value = paisa(item.amount);
        if (!invoice || !value || value > BigInt(invoice.available)) return fail("Check the outstanding invoice amounts.");
        const evidenceId = item.evidenceId === undefined ? invoice.evidenceId : item.evidenceId;
        if (evidenceId && !await tx.praPreparationEvidence.findFirst({where:{id:evidenceId,userId,draftId},select:{id:true}}))
          return fail("Choose supporting evidence from this payment draft.");
        sum += value;
        entries.push({ transactionId, workpaperId: invoice.id, amountPaisa: value, evidenceId, invoiceRevision:invoice.revision });
      }
      if (sum > debit) return fail("The split exceeds the transaction amount.");
      await tx.praBankAllocation.deleteMany({ where: { transactionId } });
      if (entries.length) await tx.praBankAllocation.createMany({ data: entries });
      await tx.praPreparationDraft.update({ where: { id: draftId }, data: { reviewedAt: null } });
      await tx.taxAuditEvent.create({ data: { userId, praPreparationDraftId: draftId,
        eventType: "PRA_BANK_ALLOCATION_SAVED", eventDataJson: JSON.stringify({ transactionId, count: entries.length, paisa: String(sum) }) } });
      return { success: true as const, saved: true as const };
    }, { isolationLevel: "Serializable" });
  } catch { return fail("Could not reconcile this payment. Reload and try again."); }
}

async function linkedMonths(tx: Prisma.TransactionClient, userId: string, periodStart: Date,
    filing: {businessId: string; business: {registrationNo: string}}) {
  const drafts = await tx.praPreparationDraft.findMany({
    where: { userId, periodStart: { lte: periodStart },
      salesTaxFiling: { userId, businessId: filing.businessId, authority: "PRA" } },
    select: { id: true, periodStart: true, periodEnd: true, registrationNo: true,
      salesTaxFiling: { select: { periodYear: true, periodMonth: true } } },
  });
  const months = new Map<string, string>();
  for (const d of drafts) {
    const start = d.periodStart.toISOString().slice(0, 10);
    if (d.salesTaxFiling && canLinkPraDraft({ draftRegistration: d.registrationNo,
      profileRegistration: filing.business.registrationNo, periodStart: start,
      periodEnd: d.periodEnd.toISOString().slice(0, 10), year: d.salesTaxFiling.periodYear,
      month: d.salesTaxFiling.periodMonth })) months.set(d.id, start.slice(0, 7));
  }
  return months;
}

export async function praSupplierReviewAction(draftId: string) {
  try {
    if (!SALES_TAX_ENABLED || !draftId) return fail("Reopen the monthly return.");
    const email = (await getServerSession(authOptions))?.user?.email;
    if (!email) return fail("Sign in to review payments.");
    const owner = await prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (!owner) return fail("Sign in to review payments.");
    const userId = owner.id;
    return await prisma.$transaction(async tx => {
      const draft = await tx.praPreparationDraft.findFirst({
        where: { id: draftId, userId, salesTaxFiling: { userId, authority: "PRA", status: "DRAFT" } },
        include: { salesTaxFiling: { include: { business: true } } },
      });
      const filing = draft?.salesTaxFiling;
      if (!draft || !filing || filing.business.userId !== userId) return fail("Linked return unavailable.");
      const months = await linkedMonths(tx, userId, draft.periodStart, filing);
      if (!months.has(draftId)) return fail("Check the registration and return month.");
      const records = await tx.praPreparationWorkpaper.findMany({
        where: { draftId: { in: [...months.keys()] }, kind: "INVOICE",
          data: { path: ["direction"], equals: "PURCHASE" } },
        select: { id: true, draftId: true, data: true, schemaVersion: true,
          bankAllocations: { select: { amountPaisa: true, transaction: {
            select: { draftId: true, userId: true, dateText: true, category: true, draft: { select: { periodStart: true } } }
          } } } },
        orderBy: { id: "asc" },
      });
      const report = supplierReview(records.map(r => {
        if (![1,2,3].includes(r.schemaVersion)) throw Error("Unknown invoice version");
        const data = r.data as Record<string,string>;
        return { id: r.id, month: months.get(r.draftId)!, number: data.number, date: data.date ?? "",
          utilityReview: data.utilityReview, supplierAtl: data.supplierAtl, bankReview: data.bankReview, supplierDeposit: data.supplierDeposit,
          registration: data.counterpartyRegistration ?? "", name: data.counterparty ?? "", total: paisa(data.total),
          payments: r.bankAllocations.map(({ transaction: t, amountPaisa }) => {
            if (t.userId !== userId || t.category !== "SUPPLIER_PAYMENT" ||
                (!months.has(t.draftId) && t.draft.periodStart <= draft.periodStart))
              throw Error("Check linked payments");
            return { month: t.draft.periodStart.toISOString().slice(0,7), date: t.dateText ?? "", amount: amountPaisa };
          }) };
      }), draft.periodEnd.toISOString().slice(0,10));
      return { success: true as const, report };
    }, { isolationLevel: "RepeatableRead" });
  } catch { return fail("Could not verify the complete supplier review. Check invoice and payment links, then retry."); }
}
