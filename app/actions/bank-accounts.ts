"use server";

import { unlink } from "fs/promises";
import path from "path";

import { getServerSession } from "next-auth/next";

import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { COMPLETED_FILING_STATUSES } from "@/lib/tax/filing-status";
import { validatePakistaniIban } from "@/lib/tax/iban";

export type BankAccountInput = {
  id?: string;
  bankName: string;
  accountLabel: string;
  accountNumberMasked?: string;
  /**
   * Not asked for here: it is read from the bank statement (a required field of
   * the statement review). Kept only so an IBAN already on the account is
   * carried through a re-save instead of being wiped.
   */
  iban?: string;
  currency?: string;
};

async function getOwnedDraft(draftId: string) {
  const session = await getServerSession(authOptions);
  const email = session?.user?.email;
  if (!email) throw new Error("Unauthorized");

  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });
  if (!user) throw new Error("User profile not found");

  const draft = await prisma.filingDraft.findFirst({
    where: { id: draftId, userId: user.id },
    select: { id: true, userId: true, status: true },
  });
  if (!draft) throw new Error("Filing draft not found");

  return draft;
}

export async function saveBankAccountsAction(
  draftId: string,
  accounts: BankAccountInput[],
) {
  try {
    const draft = await getOwnedDraft(draftId);
    if (accounts.length === 0) {
      return { success: false, error: "Add at least one bank account" };
    }

    const normalized = accounts.map((account) => ({
      bankName: account.bankName.trim(),
      accountLabel: account.accountLabel.trim(),
      accountNumberMasked: account.accountNumberMasked?.trim() || null,
      currency: account.currency?.trim().toUpperCase() || "PKR",
    }));

    const existing = await prisma.bankAccount.findMany({
      where: { filingDraftId: draft.id, userId: draft.userId },
      select: { id: true, iban: true },
    });
    const existingIds = new Set(existing.map((account) => account.id));
    const existingIbanById = new Map(
      existing.map((account) => [account.id, account.iban] as const),
    );

    // The IBAN comes from the statement. A re-save of this list must neither
    // require it nor erase it; anything typed in is still validated.
    const ibans: (string | null)[] = [];
    for (const account of accounts) {
      const typed = (account.iban ?? "").trim();
      if (typed) {
        const validation = validatePakistaniIban(typed);
        if (!validation.valid) {
          return {
            success: false,
            error: `${account.bankName.trim() || "Bank account"} — ${account.accountLabel.trim() || "unnamed"}: ${validation.error}`,
          };
        }
        ibans.push(validation.iban);
      } else {
        ibans.push(
          (account.id ? existingIbanById.get(account.id) : null) ?? null,
        );
      }
    }
    const present = ibans.filter((iban): iban is string => Boolean(iban));
    if (new Set(present).size !== present.length) {
      return {
        success: false,
        error: "Each bank account needs its own IBAN — one IBAN is used twice",
      };
    }

    if (
      normalized.some((account) => !account.bankName || !account.accountLabel)
    ) {
      return {
        success: false,
        error: "Bank name and account label are required",
      };
    }

    const labels = normalized.map((account) =>
      account.accountLabel.toLowerCase(),
    );
    if (new Set(labels).size !== labels.length) {
      return {
        success: false,
        error: "Each bank account needs a unique label",
      };
    }

    // Files on disk are unlinked only after the database transaction commits, so
    // a failed save never leaves rows pointing at deleted files.
    let removed: {
      bankName: string;
      accountLabel: string;
      documents: number;
      statements: number;
      transactions: number;
      ledgerEntries: number;
      fileUrls: string[];
    }[] = [];
    const completedFiling = (COMPLETED_FILING_STATUSES as readonly string[]).includes(
      draft.status,
    );

    const saved = await prisma.$transaction(async (tx) => {
      const savedAccounts = [];
      for (const [accountIndex, account] of accounts.entries()) {
        const normalizedAccount = {
          bankName: account.bankName.trim(),
          accountLabel: account.accountLabel.trim(),
          accountNumberMasked: account.accountNumberMasked?.trim() || null,
          iban: ibans[accountIndex],
          currency: account.currency?.trim().toUpperCase() || "PKR",
        };

        if (account.id) {
          if (!existingIds.has(account.id)) {
            throw new Error("Bank account does not belong to this filing");
          }
          savedAccounts.push(
            await tx.bankAccount.update({
              where: { id: account.id },
              data: normalizedAccount,
              select: {
                id: true,
                bankName: true,
                accountLabel: true,
                accountNumberMasked: true,
                iban: true,
                currency: true,
              },
            }),
          );
        } else {
          savedAccounts.push(
            await tx.bankAccount.upsert({
              where: {
                filingDraftId_accountLabel: {
                  filingDraftId: draft.id,
                  accountLabel: normalizedAccount.accountLabel,
                },
              },
              // Never null out an IBAN already read from a statement.
              update: normalizedAccount.iban
                ? normalizedAccount
                : {
                    bankName: normalizedAccount.bankName,
                    accountNumberMasked: normalizedAccount.accountNumberMasked,
                    currency: normalizedAccount.currency,
                  },
              create: {
                ...normalizedAccount,
                filingDraftId: draft.id,
                userId: draft.userId,
              },
              select: {
                id: true,
                bankName: true,
                accountLabel: true,
                accountNumberMasked: true,
                iban: true,
                currency: true,
              },
            }),
          );
        }
      }

      const keepIds = savedAccounts.map((account) => account.id);
      const staleIds = existing
        .map((account) => account.id)
        .filter((id) => !keepIds.includes(id));

      if (staleIds.length > 0) {
        const staleAccounts = await tx.bankAccount.findMany({
          where: { id: { in: staleIds } },
          select: { id: true, bankName: true, accountLabel: true },
        });
        const linked = await tx.bankAccount.findMany({
          where: {
            id: { in: staleIds },
            OR: [
              { documents: { some: {} } },
              { statements: { some: {} } },
              { transactions: { some: {} } },
              { ledgerEntries: { some: {} } },
            ],
          },
          select: { bankName: true, accountLabel: true },
        });

        // A completed filing is never rewritten: its attachments stay put and
        // the account can only be removed after they are handled elsewhere.
        if (linked.length > 0 && completedFiling) {
          throw new Error(
            `Remove linked documents or statements before removing: ${linked.map((account) => `${account.bankName} — ${account.accountLabel}`).join(", ")}`,
          );
        }

        // Removing an account in the wizard takes its own draft attachments with
        // it. Without this the user was stranded between two steps: the account
        // could not be removed while documents/statements still pointed at it,
        // and those slots only exist for an account that is still in the list.
        const statements = await tx.bankStatement.findMany({
          where: { bankAccountId: { in: staleIds } },
          select: { id: true, bankAccountId: true },
        });
        const statementIds = statements.map((statement) => statement.id);
        const documents = await tx.document.findMany({
          where: { bankAccountId: { in: staleIds } },
          select: { id: true, bankAccountId: true, fileUrl: true },
        });
        const transactions = await tx.bankTransaction.findMany({
          where: {
            OR: [
              { bankAccountId: { in: staleIds } },
              { bankStatementId: { in: statementIds } },
            ],
          },
          select: { id: true, bankAccountId: true, bankStatementId: true },
        });
        const ledgerEntries = await tx.ledgerEntry.findMany({
          where: { bankAccountId: { in: staleIds } },
          select: { id: true, bankAccountId: true },
        });

        await tx.bankTransaction.deleteMany({
          where: {
            OR: [
              { bankAccountId: { in: staleIds } },
              { bankStatementId: { in: statementIds } },
            ],
          },
        });
        await tx.ledgerEntry.deleteMany({ where: { bankAccountId: { in: staleIds } } });
        await tx.document.deleteMany({ where: { bankAccountId: { in: staleIds } } });
        await tx.bankStatement.deleteMany({ where: { bankAccountId: { in: staleIds } } });
        await tx.bankAccount.deleteMany({ where: { id: { in: staleIds } } });

        removed = staleAccounts.map((account) => {
          const accountStatements = statements.filter((statement) => statement.bankAccountId === account.id);
          const accountStatementIds = new Set(accountStatements.map((statement) => statement.id));
          const accountDocuments = documents.filter((document) => document.bankAccountId === account.id);
          return {
            bankName: account.bankName,
            accountLabel: account.accountLabel,
            documents: accountDocuments.length,
            statements: accountStatements.length,
            transactions: transactions.filter(
              (transaction) =>
                transaction.bankAccountId === account.id ||
                (transaction.bankStatementId ? accountStatementIds.has(transaction.bankStatementId) : false),
            ).length,
            ledgerEntries: ledgerEntries.filter((entry) => entry.bankAccountId === account.id).length,
            fileUrls: accountDocuments.map((document) => document.fileUrl),
          };
        });
      }

      return savedAccounts;
    });

    for (const account of removed) {
      for (const fileUrl of account.fileUrls) {
        await unlink(path.join(process.cwd(), "uploads", fileUrl)).catch(() => undefined);
      }
    }

    return {
      success: true,
      accounts: saved,
      // Reported so the wizard can say what went with the removed account
      // instead of deleting documents silently.
      removed: removed.map(({ fileUrls: _fileUrls, ...summary }) => summary),
    };
  } catch (error) {
    console.error("Error saving bank accounts:", error);
    return {
      success: false,
      error:
        error instanceof Error ? error.message : "Failed to save bank accounts",
    };
  }
}

export async function getBankAccountsAction(draftId: string) {
  try {
    const draft = await getOwnedDraft(draftId);
    const accounts = await prisma.bankAccount.findMany({
      where: { filingDraftId: draft.id, userId: draft.userId },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        bankName: true,
        accountLabel: true,
        accountNumberMasked: true,
        iban: true,
        currency: true,
      },
    });
    // Self-heal for statements mapped before the IBAN was written back to the
    // account: the IBAN sits on the mapped statement document, and every
    // reader of the account (the wizard's pipeline gate included) asks the
    // account for it. Adopting it here frees drafts that were stuck on the
    // Documents step with every document mapped but Continue disabled and
    // no Save IBAN button (that button only shows when the statement itself
    // has no IBAN). A valid IBAN already on the account is never replaced.
    const healed = await Promise.all(
      accounts.map(async (account) => {
        if (validatePakistaniIban(account.iban).valid) return account;
        const statementDocument = await prisma.document.findFirst({
          where: {
            filingDraftId: draft.id,
            userId: draft.userId,
            bankAccountId: account.id,
            documentType: "bank_statement",
            extractionStatus: "MAPPED",
          },
          orderBy: { createdAt: "desc" },
          select: { extractedData: true },
        });
        if (!statementDocument?.extractedData) return account;
        let ibanValue: string | null = null;
        try {
          const parsed = JSON.parse(statementDocument.extractedData) as {
            fields?: Array<{ label?: unknown; value?: unknown }>;
          };
          const field = (parsed.fields ?? []).find((entry) =>
            /(^|_)iban(_|$)/.test(
              String(entry.label ?? "")
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, "_")
                .replace(/^_+|_+$/g, ""),
            ),
          );
          if (field) ibanValue = String(field.value ?? "");
        } catch {
          return account;
        }
        const validation = validatePakistaniIban(ibanValue);
        if (!validation.valid) return account;
        await prisma.bankAccount.update({
          where: { id: account.id },
          data: { iban: validation.iban },
        });
        return { ...account, iban: validation.iban };
      }),
    );
    return { success: true, accounts: healed };
  } catch (error) {
    console.error("Error fetching bank accounts:", error);
    return {
      success: false,
      error: "Failed to fetch bank accounts",
      accounts: [],
    };
  }
}
