"use client";

import { useEffect, useRef, useState } from "react";
import { Check, CloudOff, RotateCcw, TriangleAlert } from "lucide-react";
import { useSyncStatus } from "@/components/account/account-session";
import { Tooltip } from "@/components/ui/tooltip";
import type { AccountMode } from "@/lib/account/session";
import { saveLabel, type SaveStatus } from "@/lib/diary-session";
import styles from "./diary.module.css";

/**
 * How the entry's save stands, in the writing header: "Saving…", then
 * "Saved on this device", "Waiting to sync", "Synced" (once a sync has
 * finished after the save), or "Couldn't save — try again". The words
 * change in place, quietly; only a settled state is announced, so a
 * screen reader isn't told "Saving" at every pause. It's the one part of
 * the editor that listens to the sync, which changes on every save.
 */
export function SaveIndicator({ status, changes, uploads, mode, onRetry }: { status: SaveStatus; changes: boolean; uploads: boolean; mode: AccountMode; onRetry: () => void }) {
  const { sync } = useSyncStatus();
  const label = saveLabel(status, { mode, status: sync.status, pending: sync.pending, lastSyncedAt: sync.lastSyncedAt }, { changes, uploads });
  const [said, setSaid] = useState("");
  const last = useRef("");
  useEffect(() => {
    if (label.tone === "busy" || label.text === last.current) return;
    last.current = label.text;
    setSaid(label.tone === "quiet" ? "" : label.text);
  }, [label.text, label.tone]);

  const icon =
    label.tone === "problem" ? (
      <TriangleAlert className="h-3.5 w-3.5" aria-hidden />
    ) : label.tone === "done" ? (
      <Check className="h-3.5 w-3.5" strokeWidth={2.6} aria-hidden />
    ) : label.tone === "pending" && label.text === "Saved on this device" ? (
      <CloudOff className="h-3.5 w-3.5" aria-hidden />
    ) : (
      <span className={styles.saveDot} aria-hidden />
    );

  return (
    <div className={styles.saveState} data-tone={label.tone} data-testid="diary-save-state">
      <Tooltip content={label.detail} describe={false}>
        <span className={styles.saveText} tabIndex={0} aria-label={`${label.text}. ${label.detail}`}>
          <span key={label.text} className={styles.saveSwap}>
            {icon}
            <span data-testid="diary-save-text" className={styles.saveLong}>
              {label.text}
            </span>
            <span aria-hidden className={styles.saveShort}>
              {label.short}
            </span>
          </span>
        </span>
      </Tooltip>
      {label.retry && (
        <button type="button" className={styles.saveRetry} onClick={onRetry}>
          <RotateCcw className="h-3 w-3" aria-hidden /> Try again
        </button>
      )}
      <span className="sr-only" role="status" aria-live="polite">
        {said}
      </span>
    </div>
  );
}
