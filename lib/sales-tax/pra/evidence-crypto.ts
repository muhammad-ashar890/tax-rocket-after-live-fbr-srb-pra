import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const HEADER_BYTES = 29;
const MAX_EVIDENCE_BYTES = 4 * 1024 * 1024;

export type PraEvidenceVersion = 1 | 2;
export type PraEvidenceBinding = {
  id: string;
  userId: string;
  draftId: string;
  category: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
};

/** No generated fallback: uploads fail closed until an administrator configures a key. */
export function getPraEvidenceActiveVersion(): PraEvidenceVersion | null {
  const value = process.env.PRA_PREPARATION_EVIDENCE_ACTIVE_VERSION ?? "1";
  return value === "1" ? 1 : value === "2" ? 2 : null;
}

export function getPraEvidenceKey(version: PraEvidenceVersion): Buffer | null {
  const variable = version === 1
    ? process.env.PRA_PREPARATION_EVIDENCE_KEY_V1
    : process.env.PRA_PREPARATION_EVIDENCE_KEY_V2;
  if (!variable || !/^[A-Za-z0-9+/]{43}=$/.test(variable)) return null;
  const key = Buffer.from(variable, "base64");
  return key.length === 32 && key.toString("base64") === variable ? key : null;
}

function associatedData(binding: PraEvidenceBinding, version: PraEvidenceVersion): Buffer {
  return Buffer.from(
    JSON.stringify([
      `pra-preparation-evidence-v${version}`,
      binding.id,
      binding.userId,
      binding.draftId,
      binding.category,
      binding.fileName,
      binding.mimeType,
      binding.sizeBytes,
    ]),
    "utf8",
  );
}

export function encryptPraEvidence(
  plain: Buffer,
  binding: PraEvidenceBinding,
  key: Buffer,
  version: PraEvidenceVersion,
): Buffer {
  if (
    key.length !== 32 ||
    plain.length !== binding.sizeBytes ||
    plain.length < 1 ||
    plain.length > MAX_EVIDENCE_BYTES
  ) {
    throw new Error("Invalid PRA evidence encryption input");
  }
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, nonce, { authTagLength: 16 });
  cipher.setAAD(associatedData(binding, version));
  const encrypted = Buffer.concat([cipher.update(plain), cipher.final()]);
  return Buffer.concat([Buffer.from([version]), nonce, cipher.getAuthTag(), encrypted]);
}

export function decryptPraEvidence(
  stored: Uint8Array,
  binding: PraEvidenceBinding,
  key: Buffer,
  version: PraEvidenceVersion,
): Buffer {
  const bytes = Buffer.from(stored);
  if (
    key.length !== 32 ||
    !Number.isSafeInteger(binding.sizeBytes) ||
    binding.sizeBytes < 1 ||
    binding.sizeBytes > MAX_EVIDENCE_BYTES ||
    bytes.length !== binding.sizeBytes + HEADER_BYTES ||
    bytes[0] !== version
  ) {
    throw new Error("Invalid PRA evidence envelope");
  }
  const decipher = createDecipheriv("aes-256-gcm", key, bytes.subarray(1, 13), {
    authTagLength: 16,
  });
  decipher.setAAD(associatedData(binding, version));
  decipher.setAuthTag(bytes.subarray(13, 29));
  return Buffer.concat([decipher.update(bytes.subarray(29)), decipher.final()]);
}
