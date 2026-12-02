# Data Guardian compatibility

Focus adds no snapshot key, table or schema version: its synced data is
`profile.focus` and `journal[].focusCredits`, inside records that already
exist. Data Guardian (the independent repository, unchanged) backs up and
restores each account's row as JSON, so both travel with every backup.

| Question | Answer | Evidence |
| --- | --- | --- |
| Is Focus history in backups? | Yes, inside the profile | Snapshot round trip test (`tests/focus-integrity.test.ts`) |
| Preferences? | Yes, `profile.focus.prefs` | Same |
| Credit markers? | Yes, inside the journal day with the minutes | Same |
| Schema | `STORE_VERSION` and `APP_SNAPSHOT_SCHEMA` stay 20 | `npm run test:db` (data guardian checks pass) |
| Export and the in-app restore from file | The export is the snapshot; it includes both | Admin DG8 scenario passes (`npm run test:e2e:admin`, 37/37) |
| Does a restore restart a timer? | No: active sessions are device-local and outside the snapshot | Test 15 |
| Does a restored session get credited again silently? | No: if the restore rolled the credit back, the session can be credited again only through the normal confirmation, and on the device that credited it the summary first says it was added before and asks for a tick | Test 15 |

Not verified here: a full disaster recovery through the separate Data
Guardian repository (its encrypted backups and recovery plans). Nothing in
that repository needs to change for Focus, since it handles the row as a
whole.
