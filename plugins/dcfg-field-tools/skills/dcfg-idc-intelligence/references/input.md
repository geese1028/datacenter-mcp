# IDC intelligence inputs

Dates filter event dates inclusively. Public data is a current snapshot, unsuitable for historical backtests. Enter verified milestones separately using a stable phase ID. MW totals cannot be inferred from article mentions.

- `ticker` (optional text) — Tickers. Separate by comma. Leave blank for all. Research matches titles.

- `from` (YYYY-MM-DD) — From.

- `through` (YYYY-MM-DD) — Through.

- `view` (all / earnings / insider / proposed / material / ownership / buyback / credit / research / upcoming / capex / projects) — View.

- `search` (optional text) — Title, form or project contains.

- `snapshot` (optional text) — Snapshot label.

## records · optional

- `id` (text) — Event ID.
- `ticker` (text) — Ticker.
- `date` (YYYY-MM-DD) — Event date.
- `kind` (earnings / insider / proposed / material / ownership / buyback / credit / research) — Type.
- `status` (reported / scheduled / estimated / proposed / published) — Status.
- `form` (optional text) — Form.
- `title` (text) — Title.
- `url` (optional text) — HTTPS source.
- `period` (optional YYYY-MM-DD) — Matched period end.
- `capex` (optional text) — Matched CapEx. USD and duration, e.g. $0.85B (91d)

## projects · optional

- `ticker` (text) — Ticker.
- `phase` (text) — Project and phase.
- `date` (YYYY-MM-DD) — Evidence date.
- `stage` (announced / contracted / financed / energized / delivered / in service / cancelled) — Stage.
- `mw` (number 0 to 1000000) — Phase MW.
- `evidence` (primary / secondary / unverified) — Evidence.
- `url` (optional text) — HTTPS source.

## Fictional input

```json
{
  "from": "2027-01-01",
  "through": "2027-03-31",
  "view": "all",
  "snapshot": "Fictional exercise",
  "records": [
    {
      "id": "F1",
      "ticker": "EXM",
      "date": "2027-01-06",
      "kind": "proposed",
      "status": "proposed",
      "form": "Form 144",
      "title": "Proposed transaction",
      "url": "https://example.org/notice"
    },
    {
      "id": "F2",
      "ticker": "EXM",
      "date": "2027-01-12",
      "kind": "insider",
      "status": "reported",
      "form": "Form 4",
      "title": "Ownership change",
      "url": "https://example.org/filing"
    },
    {
      "id": "F3",
      "ticker": "EXM",
      "date": "2027-03-10",
      "kind": "earnings",
      "status": "estimated",
      "title": "Quarterly results expected"
    }
  ],
  "projects": [
    {
      "ticker": "EXM",
      "phase": "Site A-1",
      "date": "2027-01-07",
      "stage": "announced",
      "mw": 24,
      "evidence": "secondary",
      "url": "https://example.org/story"
    },
    {
      "ticker": "EXM",
      "phase": "Site A-1",
      "date": "2027-02-01",
      "stage": "contracted",
      "mw": 24,
      "evidence": "primary",
      "url": "https://example.org/contract"
    }
  ]
}
```
