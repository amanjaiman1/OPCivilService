# Account personalisation

Echo reads each account's own records, so "Spectrum" means that account's
copy of *A Brief History of Modern India (Spectrum)* and "my meditation
habit" means its "Meditate 10 min". Nothing is learned across accounts and
nothing leaves the device.

## Where it lives

`profile.echo` (`EchoAccountData { v: 1, aliases?, receipts? }`), inside the
account's existing profile:

- It syncs with the profile and is in every backup, with no new table, SQL
  or snapshot key. Older clients keep the profile and ignore the field.
- Limits are in `src/lib/echo-account.ts` (`ECHO_ALIAS_LIMIT`; receipts
  kept 7 days, at most 200).

Rejected: a new snapshot key (older clients would drop it on save), a
Supabase table (not atomic with the snapshot), IndexedDB (not
cross-device).

## Aliases

"When I say Laxmikanth I mean Indian Polity" makes a proposal
(`personal.alias.set`) like any other change. It needs the person's yes
and gets a receipt.

- The id is `stableId("al", { accountId, phrase, kind })`, so the same
  phrase for the same kind of record is one alias. A leading article is
  stripped from the phrase.
- Aliases match at the alias tier (score 0.92), below an exact name.
- Aliases are per account. Switching account drops every cached context
  (generation check), so one account's aliases never resolve another's
  words.

## Other per-account context

- Time zone and week start come from the profile (context fields, never
  written). The device's day decides whether day-stamping writers may run.
- Permissions are per request: health for Life, diary for diary entries.
  Without them those clauses are refused with their reason.
- The account's names are protected while segmenting, so "Pride and
  Prejudice" or "Art and Culture" isn't split at "and".
