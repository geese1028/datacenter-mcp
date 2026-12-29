# CFD validation inputs

One operating case per review. List all planned points, including missing readings. Error is prediction minus measurement. Use the tolerances agreed for this case.

- `caseId` (text) — Case.

- `limit` (number 0 to 100) — Max point error (K).

- `meanLimit` (number 0 to 100) — Max mean absolute error (K).

- `mesh` (optional text) — Grid refinement record.

- `boundary` (optional text) — Boundary condition record.

- `heights` (low, mid, high / as supplied) — Height coverage.

## points

- `rack` (text) — Rack.
- `height` (low / mid / high / other) — Position.
- `sensor` (optional text) — Sensor ID.
- `observed` (optional number -100 to 200) — Measured (°C).
- `predicted` (optional number -100 to 200) — Model (°C).
- `uncertainty` (optional number 0 to 100) — Measurement ± (K).
- `matched` (yes / no / unknown) — Same case and point.

## Fictional input

```json
{
  "caseId": "Trial 4",
  "limit": 2,
  "meanLimit": 1.2,
  "mesh": "Grid comparison 2",
  "boundary": "Duty log A",
  "heights": "low, mid, high",
  "points": [
    {
      "rack": "A",
      "height": "low",
      "sensor": "S1",
      "observed": 22,
      "predicted": 22.5,
      "uncertainty": 0.3,
      "matched": "yes"
    },
    {
      "rack": "A",
      "height": "mid",
      "sensor": "S2",
      "observed": 24,
      "predicted": 23.8,
      "uncertainty": 0.3,
      "matched": "yes"
    },
    {
      "rack": "A",
      "height": "high",
      "sensor": "S3",
      "observed": 29,
      "predicted": 26,
      "uncertainty": 0.4,
      "matched": "yes"
    }
  ]
}
```
