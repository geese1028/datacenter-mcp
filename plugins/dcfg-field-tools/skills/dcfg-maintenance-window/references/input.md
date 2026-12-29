# Maintenance window inputs

Rows set priority. Each job needs every listed resource exclusively for its entire duration. Enter the earliest resource release deadline. Include closeout in the duration if it belongs in this window.

## jobs

- `id` (text) — Job.
- `resources` (text) — Exclusive resources. Use | between identifiers. Use the same ID for one person across jobs.
- `ready` (ISO time with UTC offset) — Ready at.
- `duration` (integer 1 to 43200) — Duration (min).
- `delay` (integer 0 to 43200) — Delay (min).
- `transfer` (integer 0 to 43200) — Transfer (min).
- `accessEnd` (ISO time with UTC offset) — Access ends.
- `availableUntil` (ISO time with UTC offset) — Resource leaves.
- `after` (optional text) — Wait for. Earlier job IDs separated by |

## Fictional input

```json
{
  "jobs": [
    {
      "id": "Check A",
      "resources": "Witness 1",
      "ready": "2027-01-14T21:10Z",
      "duration": 15,
      "delay": 15,
      "transfer": 0,
      "accessEnd": "2027-01-14T22:00Z",
      "availableUntil": "2027-01-14T21:45Z"
    },
    {
      "id": "Check B",
      "resources": "Witness 1",
      "ready": "2027-01-14T21:30Z",
      "duration": 15,
      "delay": 0,
      "transfer": 0,
      "accessEnd": "2027-01-14T22:00Z",
      "availableUntil": "2027-01-14T21:45Z"
    }
  ]
}
```
