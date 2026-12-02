# Account isolation

- **Who it belongs to.** The account id comes from the existing session
  (`useAccount()`); the app shell keys the Focus provider by it, so an
  account change unmounts everything Focus holds: the controller is
  disposed, its tick, storage and visibility listeners are removed, and the
  workspace and pill go.
- **This device.** The active session and the credit receipts are stored
  under the account's own keys (`upsc-chronicle-focus:<account>`,
  `upsc-chronicle-focus-credits:<account>`). A stored session is read only if
  it names the account reading it, so even another account reading the
  wrong key gets nothing (`tests/focus-integrity.test.ts` 12). Erasing the
  account from the device removes both keys.
- **Synced data.** History and preferences are inside the account's own
  profile, in its own row, under the existing RLS. A credit writes only
  through the store of the signed-in account; a result arriving after a
  switch finds no record there and writes nothing (13).
- **The read-back.** Uses the existing transport's `fetch`, which checks the
  signed-in user and the row's owner; no service role, no new endpoint, no
  new table or SQL.
- **The demo** keeps Focus in memory only: no storage, no server, nothing
  that survives the tab (checked in the preview browser scenario).
- **Preferences** (last mode, lengths, last subject, sound, notifications,
  automatic breaks) are per account, validated on read, with Reset to
  defaults. No device information is kept beyond the session itself.

In the browser: a session started by one account isn't shown to another
signed in on the same browser, and its history is empty
(`npm run test:e2e:focus`).
