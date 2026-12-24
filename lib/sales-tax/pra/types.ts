export const PRA_EVIDENCE_CATEGORIES = [
  "SALES",
  "PURCHASES",
  "WITHHOLDING",
  "TAX_PAYMENT",
  "REFUND",
  "OTHER",
] as const;

export type PraEvidenceCategory = (typeof PRA_EVIDENCE_CATEGORIES)[number];

export type PraPreparationEvidenceInfo = {
  id: string;
  category: PraEvidenceCategory;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
  downloadUrl: string;
};

export type PraPreparationEvidenceLinkInfo = {
  id: string;
  note: string | null;
  evidence: PraPreparationEvidenceInfo;
};

export type PraPreparationBankTransactionInfo = {
  id: string;
  sourceRow: number;
  dateText: string | null;
  description: string;
  debitText: string | null;
  creditText: string | null;
  category: string;
  allocationCount?: number;
  reviewNote: string | null;
  reviewedAt: string | null;
  evidenceLinks: PraPreparationEvidenceLinkInfo[];
};

export type PraPreparationBankStatementInfo = {
  bankName?: string | null;
  accountLabel?: string | null;
  id: string;
  fileName: string;
  sha256: string;
  rowCount: number;
  warnings: string[];
  createdAt: string;
  transactions: PraPreparationBankTransactionInfo[];
};

export type PraPreparationDraftInfo = {
  id: string;
  salesTaxFilingId?: string | null;
  businessName: string;
  registrationNo: string;
  branchBusinessId: string | null;
  serviceDescription: string | null;
  periodStart: string;
  periodEnd: string;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
  statementCount: number;
  transactionCount: number;
  evidenceCount: number;
};

export type PraPreparationDraftDetails = PraPreparationDraftInfo & {
  statements: PraPreparationBankStatementInfo[];
  evidence: PraPreparationEvidenceInfo[];
};
