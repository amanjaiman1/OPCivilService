/** What the Data Guardian Admin API returns (supabase/migrations/20261225120000_data_guardian.sql). */

export type DgHealthState = "healthy" | "overdue" | "verification_pending" | "failed" | "recovery_required" | "not_configured" | "unknown";

export interface DgIssue {
  severity: "critical" | "warning";
  code: string;
  count?: number;
  error?: string | null;
  at?: string;
  hours?: number;
  days?: number;
  previous?: number;
  current?: number;
}

export interface DgHealth {
  state: DgHealthState;
  issues: DgIssue[];
  monitoringEnabled: boolean;
  expectedIntervalHours: number;
  graceHours: number;
  nextExpectedAt: string | null;
  missingSnapshots: number;
  lastDecryptionVerifiedAt: string | null;
  critical: number;
}

export interface DgBackup {
  backupId: string;
  createdAt: string;
  accountCount: number;
  encryptedBytes: number;
  encryptedSha256: string;
  manifestSha256: string;
  manifestVersion: number;
  formatVersion: number;
  postQuantum: boolean;
  encryption: { ageVersion?: string; stanzaTypes?: string[]; recipients?: number };
  sourceLabel: string;
  toolVersion: string | null;
  signingFingerprint: string;
  registeredVia: "import" | "report";
  registeredAt: string;
  signatureVerifiedAt: string | null;
  uploadVerifiedAt: string | null;
  packageVerifiedAt: string | null;
  decryptionVerifiedAt: string | null;
  recoveryTestedAt: string | null;
}

export interface DgTrust {
  manifestKeyConfigured: boolean;
  manifestKeyFingerprint: string | null;
  recoveryKeyConfigured: boolean;
  recoveryKeyFingerprint: string | null;
  sourceLabel: string;
  recoveryEnabled: boolean;
  massRecoveryEnabled: boolean;
  problems: string[];
}

export interface DgOverview {
  health: DgHealth;
  latestBackup: DgBackup | null;
  latestAttempt: string | null;
  recoveryPoints: number;
  failures30d: number;
  lastFailure: { at: string; error: string | null } | null;
  current: { snapshots: number; accounts: number; missingSnapshots: number };
  recoveries: { executed: number; rollbacks: number; failed: number; planned: number; lastExecutedAt: string | null; lastVerifiedExecutedAt: string | null };
  trust: DgTrust;
}

export type Counts = Record<string, number>;

export interface DgRecovery {
  id: string;
  planId: string | null;
  incidentId: string | null;
  mode: "account" | "missing" | "rollback";
  status: "planned" | "executed" | "failed" | "invalidated" | "expired";
  actorId: string;
  actorEmail: string | null;
  targetUser: string;
  targetEmail: string | null;
  reason: string;
  backupId: string | null;
  manifestSha256: string | null;
  snapshotSha256: string;
  backupSnapshotVersion: number | null;
  backupSchemaVersion: number | null;
  expectedVersion: number;
  previousVersion: number | null;
  resultingVersion: number | null;
  counts: {
    current?: Counts | null;
    recovered?: Counts;
    currentFiles?: number;
    recoveredFiles?: number;
    missingFiles?: number;
    destructive?: { removed: number; before: number; lists: Record<string, [number, number]>; profileReset: boolean } | null;
    currentUpdatedAt?: string | null;
    backupUpdatedAt?: string | null;
    currentSchema?: number | null;
    currentBytes?: number | null;
    recoveredBytes?: number;
  };
  safetyHistoryId: number | null;
  safetyCopyAvailable: boolean;
  rollbackOf: string | null;
  rolledBack: boolean;
  verified: boolean | null;
  failure: string | null;
  createdAt: string;
  expiresAt: string;
  executedAt: string | null;
}

export interface DgAccount {
  found: boolean;
  query?: string;
  userId?: string;
  identityExists?: boolean;
  email?: string | null;
  createdAt?: string;
  lastSignInAt?: string | null;
  suspended?: boolean;
  ledger?: { initializedAt: string; reason: string } | null;
  snapshot?: { version: number; schemaVersion: number; updatedAt: string; lastDevice: string | null; bytes: number; counts: Counts; files: number; blank: boolean } | null;
  snapshotMissing?: boolean;
  historyCopies?: number;
  lastSyncEventAt?: string | null;
  recoveries?: DgRecovery[];
}

export interface Paged<T> {
  total: number;
  limit: number;
  offset: number;
  items: T[];
}
