# Telemetry integrity inputs

Use one value and source timestamp per point. Enter the planned interval, the allowed timing error and the repeat count to investigate. Preserve original row order. Omit the value field for a missing JSON measurement. Leave its CSV cell empty.

- `interval` (number 0.001 to 86400) — Expected interval (s).

- `tolerance` (number 0 to 86400) — Timing tolerance (s).

- `repeats` (integer 3 to 100000) — Flat run (samples).

## samples

- `point` (text) — Point.
- `time` (ISO time with UTC offset) — Sample time.
- `value` (optional number -1000000000000 to 1000000000000) — Value.
- `quality` (optional text) — Quality. GOOD, VALID or OK only for trusted records
- `received` (optional ISO time with UTC offset) — Recorded at.
- `event` (optional text) — Shared event ID.

## Fictional input

```json
{
  "interval": 1,
  "tolerance": 0.25,
  "repeats": 3,
  "samples": [
    {
      "point": "T1",
      "time": "2027-01-14T21:00:00Z",
      "value": 23.1,
      "quality": "GOOD",
      "received": "2027-01-14T21:00:00.100Z"
    },
    {
      "point": "T1",
      "time": "2027-01-14T21:00:01Z",
      "value": 23.1,
      "quality": "GOOD"
    },
    {
      "point": "T1",
      "time": "2027-01-14T21:00:02Z",
      "value": 23.1,
      "quality": "GOOD",
      "event": "E1"
    },
    {
      "point": "T1",
      "time": "2027-01-14T21:00:05Z",
      "value": 23.4,
      "quality": "BAD",
      "received": "2027-01-14T21:00:06Z"
    },
    {
      "point": "T2",
      "time": "2027-01-14T21:00:03Z",
      "value": 23.8,
      "quality": "GOOD",
      "event": "E1"
    },
    {
      "point": "T2",
      "time": "2027-01-14T21:00:04Z",
      "value": 23.9,
      "quality": "GOOD"
    }
  ]
}
```
