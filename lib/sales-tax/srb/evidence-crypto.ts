import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

// V1/V2 envelopes: version byte, 12-byte random nonce, 16-byte GCM tag, ciphertext.
// File names and identifiers remain plaintext database metadata.
const HEADER_BYTES = 29;
export type SrbEvidenceBinding = {
  id: string;
  userId: string;
  filingId: string;
  statementId: string;
  rowId: string;
  allocationId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
};

/** No fallback or generated default: wrong/missing keys must fail closed. */
export type SrbEvidenceVersion = 1 | 2;
export function getSrbEvidenceActiveVersion(): SrbEvidenceVersion | null {
  const value = process.env.SRB_EVIDENCE_ACTIVE_VERSION ?? "1";
  return value === "1" ? 1 : value === "2" ? 2 : null;
}
export function getSrbEvidenceKey(version: SrbEvidenceVersion = 1): Buffer | null {
  const value = version === 1 ? process.env.SRB_EVIDENCE_KEY_V1 : process.env.SRB_EVIDENCE_KEY_V2;
  if (!value || !/^[A-Za-z0-9+/]{43}=$/.test(value)) return null;
  const key = Buffer.from(value, "base64");
  return key.length === 32 && key.toString("base64") === value ? key : null;
}
function aad(b: SrbEvidenceBinding, version: SrbEvidenceVersion): Buffer {
  return Buffer.from(JSON.stringify([`srb-bank-evidence-v${version}`, b.id, b.userId, b.filingId, b.statementId, b.rowId, b.allocationId, b.fileName, b.mimeType, b.sizeBytes]), "utf8");
}

export function encryptSrbEvidence(plain: Buffer, binding: SrbEvidenceBinding, key: Buffer, version: SrbEvidenceVersion = 1): Buffer {
  if ((version !== 1 && version !== 2) || key.length !== 32 || plain.length !== binding.sizeBytes || plain.length < 1 || plain.length > 2 * 1024 * 1024) throw new Error("Invalid evidence encryption input");
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, nonce, { authTagLength: 16 });
  cipher.setAAD(aad(binding, version));
  const encrypted = Buffer.concat([cipher.update(plain), cipher.final()]);
  return Buffer.concat([Buffer.from([version]), nonce, cipher.getAuthTag(), encrypted]);
}

export function decryptSrbEvidence(stored: Uint8Array, binding: SrbEvidenceBinding, key: Buffer, version: SrbEvidenceVersion = 1): Buffer {
  const bytes = Buffer.from(stored);
  if ((version !== 1 && version !== 2) || key.length !== 32 || !Number.isSafeInteger(binding.sizeBytes) || binding.sizeBytes < 1 || binding.sizeBytes > 2 * 1024 * 1024 || bytes.length !== binding.sizeBytes + HEADER_BYTES || bytes[0] !== version) throw new Error("Invalid evidence envelope");
  const decipher = createDecipheriv("aes-256-gcm", key, bytes.subarray(1, 13), { authTagLength: 16 });
  decipher.setAAD(aad(binding, version));
  decipher.setAuthTag(bytes.subarray(13, 29));
  return Buffer.concat([decipher.update(bytes.subarray(29)), decipher.final()]);
}
