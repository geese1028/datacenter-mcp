# Handover evidence inputs

List each required deliverable once. Record the evidence actually in hand. Signatures, custody boundaries and the final decision stay with the designated people.

- `asOf` (YYYY-MM-DD) — As of.

- `receiver` (optional text) — Receiving role.

## items

- `id` (text) — Item.
- `scope` (text) — Required scope.
- `critical` (blocking / routine) — Priority.
- `expected` (text) — Required revision.
- `supplied` (optional text) — Received revision.
- `evidence` (optional text) — Record reference.
- `requiresTest` (yes / no) — Test required.
- `witness` (optional text) — Witness record.
- `result` (met / exception / unverified / out of scope) — Test result.
- `decision` (pending / accepted / deferred / returned) — Disposition.
- `authorization` (optional text) — Decision record.
- `owner` (optional text) — Accountable role.
- `due` (optional YYYY-MM-DD) — Next check.

## defects · optional

- `id` (text) — Defect.
- `item` (text) — Item ID.
- `condition` (text) — Open condition.
- `owner` (optional text) — Owner.
- `due` (optional YYYY-MM-DD) — Due.
- `state` (open / reported fixed / retested) — State.
- `proof` (optional text) — Retest reference.

## Fictional input

```json
{
  "asOf": "2027-01-14",
  "receiver": "Operations lead",
  "items": [
    {
      "id": "H1",
      "scope": "Alarm history export",
      "critical": "blocking",
      "expected": "R4",
      "supplied": "R3",
      "evidence": "Receipt 7",
      "requiresTest": "yes",
      "result": "unverified",
      "decision": "accepted",
      "authorization": "Record 1",
      "owner": "Controls lead",
      "due": "2027-01-10"
    },
    {
      "id": "H2",
      "scope": "Document index",
      "critical": "routine",
      "expected": "R2",
      "supplied": "R2",
      "evidence": "Register 9",
      "requiresTest": "no",
      "result": "out of scope",
      "decision": "accepted",
      "authorization": "Receipt 9",
      "owner": "Custodian"
    }
  ],
  "defects": [
    {
      "id": "D1",
      "item": "H1",
      "condition": "Time source unresolved",
      "owner": "Controls lead",
      "due": "2027-01-18",
      "state": "reported fixed"
    }
  ]
}
```
