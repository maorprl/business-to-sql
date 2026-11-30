import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import type { WorkflowRequest } from "./contracts";
import type { WorkflowCheckpoint } from "./controller";

const lifetime = 30 * 60 * 1000;
const limit = 1_000_000;
const context = Buffer.from("business-to-sql/alpha/checkpoint/v1");

export function checkpointKeyConfigured() {
  return /^[a-f0-9]{64}$/i.test(process.env.ALPHA_CHECKPOINT_KEY ?? "");
}

function key() {
  const secret = process.env.ALPHA_CHECKPOINT_KEY;
  if (!secret || !/^[a-f0-9]{64}$/i.test(secret)) throw new Error("Missing checkpoint encryption key");
  return Buffer.from(secret, "hex");
}

function inputHash(input: WorkflowRequest) {
  return createHash("sha256").update(JSON.stringify(input)).digest("hex");
}

export function sealCheckpoint(input: WorkflowRequest, checkpoint: WorkflowCheckpoint) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), nonce);
  cipher.setAAD(context);
  const data = Buffer.concat([
    cipher.update(JSON.stringify({ input: inputHash(input), checkpoint, expires: Date.now() + lifetime }), "utf8"),
    cipher.final(),
  ]);
  if (data.length > limit) throw new Error("Checkpoint exceeds the size limit");
  return Buffer.concat([nonce, cipher.getAuthTag(), data]).toString("base64url");
}

export function openCheckpoint(input: WorkflowRequest, token: string): WorkflowCheckpoint | undefined {
  if (token.length > Math.ceil((limit + 28) * 4 / 3) || !/^[A-Za-z0-9_-]+$/.test(token)) return undefined;
  try {
    const bytes = Buffer.from(token, "base64url");
    if (bytes.length <= 28 || bytes.toString("base64url") !== token) return undefined;
    const cipher = createDecipheriv("aes-256-gcm", key(), bytes.subarray(0, 12));
    cipher.setAAD(context);
    cipher.setAuthTag(bytes.subarray(12, 28));
    const payload = JSON.parse(Buffer.concat([cipher.update(bytes.subarray(28)), cipher.final()]).toString("utf8"));
    if (payload.input === inputHash(input) && payload.expires > Date.now()) return payload.checkpoint;
  } catch {
    return undefined;
  }
}
