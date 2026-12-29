# Corrosion reports inputs

Use one row per co-located pair. Enter the lab’s final 30-day rates or measured films for exactly 30 days. Keep blanks separate. Supply your own exclusive upper bounds in Å per 30 days.

- `cuLimit` (number 0.001 to 100000000) — Copper bound (Å).

- `agLimit` (number 0.001 to 100000000) — Silver bound (Å).

- `basis` (optional text) — Limit reference.

## pairs

- `batch` (text) — Pair ID.
- `location` (text) — Position.
- `start` (YYYY-MM-DD) — Exposed.
- `end` (YYYY-MM-DD) — Retrieved.
- `unit` (Å/30d / nm/30d / Å film / nm film) — Reported units.
- `cu` (optional number 0 to 1000000000) — Copper.
- `ag` (optional number 0 to 1000000000) — Silver.
- `lot` (optional text) — Sample lot.
- `blankLot` (optional text) — Blank lot.
- `cuBlank` (optional number 0 to 1000000000) — Cu blank (Å).
- `agBlank` (optional number 0 to 1000000000) — Ag blank (Å).
- `method` (optional text) — Lab method / revision.
- `treatment` (reported separately / corrected by lab / unknown) — Lab blank treatment.

## Fictional input

```json
{
  "cuLimit": 300,
  "agLimit": 200,
  "basis": "Example project brief R3",
  "pairs": [
    {
      "batch": "A1",
      "location": "Inlet A",
      "start": "2027-01-01",
      "end": "2027-01-31",
      "unit": "Å/30d",
      "cu": 205,
      "ag": 125,
      "lot": "Set 1",
      "blankLot": "Set 1",
      "cuBlank": 3,
      "agBlank": 1,
      "method": "Lab method A",
      "treatment": "reported separately"
    },
    {
      "batch": "A2",
      "location": "Inlet A",
      "start": "2027-02-01",
      "end": "2027-03-03",
      "unit": "nm/30d",
      "cu": 24,
      "ag": 21.6,
      "lot": "Set 2",
      "blankLot": "Set 2",
      "cuBlank": 2,
      "agBlank": 1,
      "method": "Lab method A",
      "treatment": "reported separately"
    }
  ]
}
```
