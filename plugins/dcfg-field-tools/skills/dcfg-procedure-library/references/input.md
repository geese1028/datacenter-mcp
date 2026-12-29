# Procedure library inputs

One row per current document. One set of required types applies to all services. Each row uses one receiving role for every outgoing link. Include linked targets across services. List direct transfers as ID@revision. Records imported from the twelve-column register need controlled IDs and review dates.

- `asOf` (YYYY-MM-DD) — Review date.

- `required` (SOP|MOP|EOP / SOP|MOP / SOP|EOP / MOP|EOP / SOP / MOP / EOP / inventory only) — Required types.

## documents

- `id` (text) — ID.
- `area` (text) — Service.
- `type` (SOP / MOP / EOP) — Type.
- `title` (optional text) — Title or section.
- `revision` (optional text) — Revision.
- `state` (current / draft / retired / unverified) — State.
- `owner` (optional text) — Owner.
- `receiver` (optional text) — Receiving role.
- `reviewBy` (optional YYYY-MM-DD) — Review due.
- `trigger` (optional text) — Trigger.
- `evidence` (optional text) — Evidence.
- `limit` (optional text) — Decision limit.
- `ack` (optional text) — Acknowledgment.
- `links` (optional text) — Next documents. ID@revision separated by |
- `ponr` (optional text) — Point of no return.
- `backout` (optional text) — Back-out reference.
- `safeState` (optional text) — Stabilized state.

## Fictional input

```json
{
  "asOf": "2027-01-14",
  "required": "SOP|MOP|EOP",
  "documents": [
    {
      "id": "R1",
      "area": "Bay 4",
      "type": "SOP",
      "title": "Coverage check",
      "revision": "3",
      "state": "current",
      "owner": "Shift lead",
      "receiver": "Planner",
      "reviewBy": "2027-04-30",
      "trigger": "Work request",
      "evidence": "Duty record A",
      "limit": "Roster confirmed",
      "ack": "Read back in log",
      "links": "R2@1"
    },
    {
      "id": "R2",
      "area": "Bay 4",
      "type": "MOP",
      "title": "Planned exercise",
      "revision": "2",
      "state": "current",
      "owner": "Planner",
      "receiver": "Shift lead",
      "reviewBy": "2026-12-09",
      "trigger": "Exercise begins",
      "evidence": "Signed exercise form",
      "limit": "Window on booking",
      "ack": "Return receipt",
      "ponr": "See exercise card section 4",
      "links": "R9@3"
    }
  ]
}
```
