# Cloud verification

Every applied change is read back, first from the store, then from the
cloud's copy of the account.

## Lifecycle

```
proposed → validated → approved → applying → applied_locally
        → pending_sync → cloud_synchronized → content_verified
```

| Ending | When |
|---|---|
| `applied_locally` | the target has no cloud (offline or a test target) |
| `pending_sync` (`cloud_not_confirmed`) | the push wasn't confirmed; sync will carry it later |
| `content_verified` | the store and the cloud copy both hold exactly the change |
| `conflicted` (`concurrent_change`) | after the push, the cloud's record differs from the device's; the report's status is `conflicted` |
| `verification_failed` | the read-back found something other than the change |

## What "exactly" means

`agents/readback.ts` compares the record before and after:

- `changedPaths` compares lists by id (`topics+<id>` for an added topic,
  `topics.<id>.status` for a changed field), not by position.
- `pathAllowed` accepts only the paths the field's registry entry allows
  (`K+*`, `K.<id>.*`).
- A collection-wide check makes sure nothing else in the collection
  changed.
- A handler's `holds` check confirms its own change. A topic's confidence
  is checked only when it was said. A new habit's `createdOn` isn't
  checked, since the store stamps it.

In the lab (in-memory cloud and the real sync engine) all 10 demo actions
end `content_verified`, typed and by voice. Unit tests cover
`pending_sync`, `conflicted` and failed read-backs.
