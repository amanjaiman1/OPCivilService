import { nameTokens } from "../language/tokens";
import { stableId } from "../hash";
import type { EntityKind } from "../types";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — personal aliases
   What a word means to one account: "Laxmi" is this student's
   Laxmikanth, "eco" might be someone else's Economics optional. An
   alias is only ever used for the account that confirmed it, and only
   once confirmed: Echo can suggest one (after a clarification picked
   the record), never adopt one by itself. Phase 01 keeps them in
   memory, with export and deletion, so nothing about a person is
   stored that they can't see and remove. Phase 02 decides where they
   live (the account's synced profile, with the same rules).
   ════════════════════════════════════════════════════════════════ */

export const MAX_ALIASES_PER_ACCOUNT = 200;
export const MAX_ALIAS_WORDS = 5;

export interface PersonalAlias {
  /** The alias's own id. */
  id: string;
  accountId: string;
  /** Normalised words, as the tokenizer reads them. */
  phrase: string[];
  kind: EntityKind;
  /** The record it names, in this account. */
  recordId: string;
  confirmedAt: string;
}

export interface AliasSuggestion {
  suggestionId: string;
  accountId: string;
  phrase: string[];
  kind: EntityKind;
  recordId: string;
}

export interface AliasExport {
  format: "echo.aliases/1";
  accountId: string;
  aliases: { phrase: string; kind: EntityKind; recordId: string; confirmedAt: string }[];
}

export type AliasRefusal = "empty_phrase" | "phrase_too_long" | "limit_reached" | "unknown_suggestion" | "wrong_account";

/**
 * In-memory aliases, partitioned by account. Every read and write names
 * the account; there is no call that returns another account's aliases.
 */
export class PersonalAliasStore {
  private readonly confirmed = new Map<string, PersonalAlias[]>();
  private readonly pending = new Map<string, AliasSuggestion>();

  /** A suggestion to show the person. Inactive until `confirm`. */
  suggest(accountId: string, phrase: string, kind: EntityKind, recordId: string): AliasSuggestion | AliasRefusal {
    const words = nameTokens(phrase);
    if (!words.length) return "empty_phrase";
    if (words.length > MAX_ALIAS_WORDS) return "phrase_too_long";
    const suggestion: AliasSuggestion = { suggestionId: stableId("as", { accountId, words, kind, recordId }), accountId, phrase: words, kind, recordId };
    this.pending.set(suggestion.suggestionId, suggestion);
    return suggestion;
  }

  /** The person said yes. Replaces an earlier alias with the same words and kind. */
  confirm(accountId: string, suggestionId: string, at: string): PersonalAlias | AliasRefusal {
    const s = this.pending.get(suggestionId);
    if (!s) return "unknown_suggestion";
    if (s.accountId !== accountId) return "wrong_account";
    const list = (this.confirmed.get(accountId) ?? []).filter((a) => !(a.kind === s.kind && same(a.phrase, s.phrase)));
    if (list.length >= MAX_ALIASES_PER_ACCOUNT) return "limit_reached";
    const alias: PersonalAlias = { id: s.suggestionId, accountId, phrase: s.phrase, kind: s.kind, recordId: s.recordId, confirmedAt: at };
    this.confirmed.set(accountId, [...list, alias]);
    this.pending.delete(suggestionId);
    return alias;
  }

  /** This account's confirmed aliases. */
  list(accountId: string): PersonalAlias[] {
    return [...(this.confirmed.get(accountId) ?? [])];
  }

  export(accountId: string): AliasExport {
    return {
      format: "echo.aliases/1",
      accountId,
      aliases: this.list(accountId).map((a) => ({ phrase: a.phrase.join(" "), kind: a.kind, recordId: a.recordId, confirmedAt: a.confirmedAt })),
    };
  }

  /** Removes one alias; true when there was one. */
  delete(accountId: string, aliasId: string): boolean {
    const list = this.confirmed.get(accountId) ?? [];
    const next = list.filter((a) => a.id !== aliasId);
    if (next.length === list.length) return false;
    this.confirmed.set(accountId, next);
    return true;
  }

  /** Removes everything kept for the account, suggestions included. */
  deleteAll(accountId: string): number {
    const n = this.confirmed.get(accountId)?.length ?? 0;
    this.confirmed.delete(accountId);
    for (const [id, s] of this.pending) if (s.accountId === accountId) this.pending.delete(id);
    return n;
  }
}

function same(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((w, i) => w === b[i]);
}
