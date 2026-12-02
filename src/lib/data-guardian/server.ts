/* ════════════════════════════════════════════════════════════════
   DATA GUARDIAN ON THE SERVER
   Signature checks with keys the server trusts independently: they come
   from the deployment's environment, never from a package being checked.

   DATA_GUARDIAN_MANIFEST_PUBLIC_KEY   Ed25519 public key (PEM) that signs
                                       manifests and status reports. Its
                                       private half is in Data Guardian's
                                       GitHub secrets.
   DATA_GUARDIAN_RECOVERY_PUBLIC_KEY   Ed25519 public key (PEM) that signs
                                       recovery plans. Its private half is
                                       ONLY on the owner's Mac, so nothing
                                       held by GitHub or Vercel can
                                       authorise a restore.
   DATA_GUARDIAN_SOURCE_LABEL          the production backups' label ("doordie").
   DATA_GUARDIAN_RECOVERY_ENABLED      "true" to allow executing recoveries.
                                       Off by default: previews still work.
   DATA_GUARDIAN_MASS_RECOVERY_ENABLED "true" to allow the Mass recovery
                                       batch runner as well. Off by default.

   Server only.
   ════════════════════════════════════════════════════════════════ */

import { createHash, createPublicKey, verify, type KeyObject } from "node:crypto";

export interface DgConfig {
  manifestKey: KeyObject | null;
  manifestKeyFingerprint: string | null;
  recoveryKey: KeyObject | null;
  recoveryKeyFingerprint: string | null;
  sourceLabel: string;
  recoveryEnabled: boolean;
  massRecoveryEnabled: boolean;
  problems: string[];
}

function loadKey(pem: string | undefined, name: string, problems: string[]): KeyObject | null {
  if (!pem?.trim()) return null;
  try {
    const key = createPublicKey(pem.replace(/\\n/g, "\n"));
    if (key.asymmetricKeyType !== "ed25519") {
      problems.push(`${name} is not an Ed25519 public key.`);
      return null;
    }
    return key;
  } catch {
    problems.push(`${name} is not a valid PEM public key.`);
    return null;
  }
}

/** The same fingerprint Data Guardian prints and writes into manifests. */
export function keyFingerprint(key: KeyObject): string {
  const der = key.export({ type: "spki", format: "der" });
  return `sha256:${createHash("sha256").update(der).digest("hex").slice(0, 32)}`;
}

export function dgConfig(env: Record<string, string | undefined> = process.env): DgConfig {
  const problems: string[] = [];
  const manifestKey = loadKey(env.DATA_GUARDIAN_MANIFEST_PUBLIC_KEY, "DATA_GUARDIAN_MANIFEST_PUBLIC_KEY", problems);
  const recoveryKey = loadKey(env.DATA_GUARDIAN_RECOVERY_PUBLIC_KEY, "DATA_GUARDIAN_RECOVERY_PUBLIC_KEY", problems);
  if (manifestKey && recoveryKey && keyFingerprint(manifestKey) === keyFingerprint(recoveryKey)) {
    problems.push("The recovery key must differ from the manifest key: the manifest key is held by GitHub Actions.");
  }
  return {
    manifestKey,
    manifestKeyFingerprint: manifestKey ? keyFingerprint(manifestKey) : null,
    recoveryKey: problems.some((p) => p.includes("must differ")) ? null : recoveryKey,
    recoveryKeyFingerprint: recoveryKey ? keyFingerprint(recoveryKey) : null,
    sourceLabel: /^[a-z0-9-]{1,40}$/.test(env.DATA_GUARDIAN_SOURCE_LABEL ?? "") ? (env.DATA_GUARDIAN_SOURCE_LABEL as string) : "doordie",
    recoveryEnabled: env.DATA_GUARDIAN_RECOVERY_ENABLED === "true",
    massRecoveryEnabled: env.DATA_GUARDIAN_RECOVERY_ENABLED === "true" && env.DATA_GUARDIAN_MASS_RECOVERY_ENABLED === "true",
    problems,
  };
}

/** Ed25519 over the exact bytes. False for anything malformed. */
export function verifySignature(key: KeyObject | null, text: string, signatureBase64: string): boolean {
  if (!key) return false;
  const sig = signatureBase64.trim();
  if (!/^[A-Za-z0-9+/]{86}==$/.test(sig)) return false;
  try {
    return verify(null, Buffer.from(text, "utf8"), key, Buffer.from(sig, "base64"));
  } catch {
    return false;
  }
}

export const sha256Hex = (text: string) => createHash("sha256").update(Buffer.from(text, "utf8")).digest("hex");
export const manifestDigest = (text: string) => `sha256:${sha256Hex(text)}`;
