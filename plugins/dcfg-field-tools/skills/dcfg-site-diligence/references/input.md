# Site due diligence inputs

Use a single boundary, design condition and contingency. Each limit must already be a net IT figure or be converted with a documented factor. Shared or serial limits are never added.

- `campus` (text) — Site or phase.

- `claim` (number 0.001 to 1000000) — Claim (MW IT).

- `asOf` (YYYY-MM-DD) — As of.

- `condition` (text) — Condition and contingency.

## limits

- `domain` (Utility / Electrical / Standby / Cooling / Space) — Boundary.
- `amount` (number 0 to 1000000) — Limit (MW).
- `netFactor` (number 0 to 1) — IT fraction.
- `other` (number 0 to 1000000) — Other commitments (MW IT).
- `status` (verified / tentative / unverified) — Evidence.
- `basis` (optional text) — Conversion basis.
- `record` (optional text) — Source record.
- `validFrom` (optional YYYY-MM-DD) — From.
- `validTo` (optional YYYY-MM-DD) — Through.
- `sameCase` (yes / no / unknown) — Same condition.

## dependencies · optional

- `item` (text) — Dependency.
- `state` (verified / open / unverified) — Status.
- `source` (optional text) — Source.
- `owner` (optional text) — Role.
- `due` (optional YYYY-MM-DD) — Next check.

## Fictional input

```json
{
  "campus": "Phase A",
  "claim": 32,
  "asOf": "2027-01-14",
  "condition": "Example peak-day case A with one resource unavailable",
  "limits": [
    {
      "domain": "Utility",
      "amount": 50,
      "netFactor": 0.8,
      "other": 2,
      "status": "tentative",
      "basis": "Example conversion sheet",
      "record": "Record 1",
      "validFrom": "2027-01-01",
      "validTo": "2027-12-31",
      "sameCase": "yes"
    },
    {
      "domain": "Electrical",
      "amount": 40,
      "netFactor": 1,
      "other": 2,
      "status": "verified",
      "basis": "Net IT from exercise",
      "record": "Record 2",
      "validFrom": "2027-01-01",
      "validTo": "2027-12-31",
      "sameCase": "yes"
    },
    {
      "domain": "Standby",
      "amount": 36,
      "netFactor": 1,
      "other": 2,
      "status": "verified",
      "basis": "Net IT from exercise",
      "record": "Record 3",
      "validFrom": "2027-01-01",
      "validTo": "2027-12-31",
      "sameCase": "yes"
    },
    {
      "domain": "Cooling",
      "amount": 31,
      "netFactor": 1,
      "other": 2,
      "status": "verified",
      "basis": "Net IT from exercise",
      "record": "Record 4",
      "validFrom": "2027-01-01",
      "validTo": "2027-12-31",
      "sameCase": "yes"
    },
    {
      "domain": "Space",
      "amount": 37,
      "netFactor": 1,
      "other": 2,
      "status": "verified",
      "basis": "Net IT from exercise",
      "record": "Record 5",
      "validFrom": "2027-01-01",
      "validTo": "2027-12-31",
      "sameCase": "yes"
    }
  ],
  "dependencies": [
    {
      "item": "Diverse routes",
      "state": "open",
      "owner": "Site team",
      "due": "2027-02-14"
    }
  ]
}
```
