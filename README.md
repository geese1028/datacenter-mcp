# DCFG Field Tools

[Open AI Tools on Data Center Field Guides](https://datacenterfieldguides.com/ai-auditor) · [Download a clean offline copy](https://datacenterfieldguides.com/downloads/ai-tools/dcfg-offline.zip) · [中文说明](README.zh-CN.md) · [Data Center Field Guides](https://datacenterfieldguides.com/)

Two jobs share one witness. The first starts 15 minutes late. Can the second finish before the witness leaves?

[Open the maintenance example](https://datacenterfieldguides.com/ai-auditor#window). The second job misses the booking by **10 minutes**. Change its transfer time to 4 minutes and run the review again. The shortfall increases to **14 minutes**. Export the schedule, exceptions and follow-up queue to Excel.

The browser application is free and runs locally. No subscription, API key, account or AI model is required. Extract the offline ZIP and open the single HTML file in a current browser. The Node.js CLI, MCP server, agent workflows and skills are free as well.

[![The fictional maintenance schedule shows Check B finishing ten minutes past the witness booking.](https://datacenterfieldguides.com/downloads/ai-tools/samples/maintenance-window.png)](https://datacenterfieldguides.com/ai-auditor#window)

[See what each example finds](examples/README.md) · [Download the ten Excel reports](https://datacenterfieldguides.com/downloads/ai-tools/samples/dcfg-sample-reports.zip) · [Inspect the maintenance report](https://datacenterfieldguides.com/downloads/ai-tools/samples/window.xlsx)

[AI Tools](https://datacenterfieldguides.com/ai-auditor) also includes [DCFG 3P Review](https://datacenterfieldguides.com/ai-auditor#review), [Data Center Auditor](https://datacenterfieldguides.com/ai-auditor#auditor) and [GB300 Clearance](https://datacenterfieldguides.com/ai-auditor#gb300). The offline bundle covers the ten local reviews below.

## Choose a task

| Open example | What the review produces | Local MCP tool |
| --- | --- | --- |
| [Maintenance window](https://datacenterfieldguides.com/ai-auditor#window) | Resource waits, dependency dates, access deadlines and remaining margin | `audit_maintenance_window` |
| [Procedure library](https://datacenterfieldguides.com/ai-auditor#library) | SOP, MOP and EOP coverage, conflicting revisions, overdue reviews and transfers | `audit_procedure_library` |
| [Handover evidence](https://datacenterfieldguides.com/ai-auditor#handover) | Missing records, unresolved retests and acceptance contradictions | `audit_handover` |
| [Shift exercise](https://datacenterfieldguides.com/ai-auditor#drill) | Three fictional, two-stage exercises with a debrief | `run_shift_drill` |
| [Telemetry integrity](https://datacenterfieldguides.com/ai-auditor#telemetry) | Missing values, gaps, repeated measurements, clock evidence and original row numbers | `audit_telemetry` |
| [CDU heat balance](https://datacenterfieldguides.com/ai-auditor#cdu) | Thermal duty, signed error, dew margin and approach against supplied limits | `audit_cdu_commissioning` |
| [Corrosion reports](https://datacenterfieldguides.com/ai-auditor#corrosion) | Copper and silver pairing, units, blank records and comparable exposures | `review_corrosion_report` |
| [CFD validation](https://datacenterfieldguides.com/ai-auditor#cfd) | Matched inlet errors, bias, MAE, RMSE, uncertainty and missing heights | `review_cfd_validation` |
| [Site due diligence](https://datacenterfieldguides.com/ai-auditor#diligence) | Lowest traceable net IT limit, excluded evidence and unresolved dependencies | `review_site_capacity` |
| [IDC intelligence](https://datacenterfieldguides.com/ai-auditor#idc) | Issuer events, matched CapEx periods and project phase evidence | `review_idc_evidence` |

## Bring your own data

Use approved, redacted records. Each tool opens with a fictional example. Choose **Start blank** for a new review. Open a JSON input or download a header template for each table and import UTF-8 CSV. CSV imports replace the selected table. Loading CSV over an example or public snapshot clears those settings. Enter the required review parameters before running.

- The [example files](examples/) include complete JSON inputs, separate settings and the corresponding CSV tables. [Download all examples](https://datacenterfieldguides.com/downloads/ai-tools/dcfg-examples.zip).
- Dates are inclusive. Use ISO 8601 timestamps with `Z` or an explicit offset. Supply units as labeled. Keep missing CSV cells empty and omit absent optional fields in JSON.
- **Save inputs** retains a local copy for subsequent work. Reloading the page discards unsaved inputs. Excel includes the review queue and evidence tables. Findings CSV contains only the flags. JSON contains the report. Use **Print / PDF** for a short briefing.
- A report keeps up to 10,000 entries per list and reports totals for larger sets. Printing shows up to 250 entries per list. Narrow the input to inspect further evidence. The browser accepts files up to 32 MiB. Tool-specific row limits also apply.
- The library accepts the [public procedure register](https://datacenterfieldguides.com/blog/data-center-procedure-register). Its imports start unverified. Supply controlled identifiers, review dates and transfer links before relying on the coverage matrix.

## Install the plugin and skills

The [portable plugin](https://datacenterfieldguides.com/downloads/ai-tools/dcfg-field-tools.zip) includes ten skills and a bundled local MCP server. Node.js 20 or newer is required for the server. The [skills-only archive](https://datacenterfieldguides.com/downloads/ai-tools/dcfg-skills.zip) contains the instructions and field references. For calculated results, connect the server or use the CLI.

For Codex clients with plugin marketplace support, use the repository as a marketplace.

```sh
codex plugin marketplace add https://github.com/geese1028/datacenter-mcp.git
codex plugin add dcfg-field-tools@dcfg-field
```

Try “Use $dcfg-maintenance-window on the fictional bookings. What changes with four minutes of travel?” The [skill folders](plugins/dcfg-field-tools/skills/) contain the full input formats. Third-party AI services may have their own charges and data policies.

### Install a single skill

The optional [skills CLI](https://github.com/vercel-labs/skills) v1.12.2 needs Node.js 22.20 or newer. Run the first command to list all ten skills. Use the second in the intended project directory to install just the maintenance check for Codex.

```sh
npx skills@1.12.2 add https://datacenterfieldguides.com --list
npx skills@1.12.2 add https://datacenterfieldguides.com --skill dcfg-maintenance-window -a codex
```

You can also use `geese1028/datacenter-mcp` as the source. Each skill includes a fictional JSON input and a link to its browser tool. A skill alone provides instructions. Calculations use the free web app, CLI or local MCP server.

The static [skill index](https://datacenterfieldguides.com/.well-known/agent-skills/index.json) links to ten individual ZIP files with SHA-256 digests. [AI catalog](https://datacenterfieldguides.com/.well-known/ai-catalog.json) and [llms.txt](https://datacenterfieldguides.com/llms.txt) list the available reviews and installation options. To rebuild these files from a source checkout, run `npm run desktop` then `npm run discovery`. Only the local package runs an MCP server.

### Desktop bundle

For desktop clients that support [MCP Bundles](https://github.com/modelcontextprotocol/mcpb), open [dcfg-field-tools.mcpb](https://datacenterfieldguides.com/downloads/ai-tools/dcfg-field-tools.mcpb) using the client's local extension installer. Review the requested permissions before installing. The unsigned bundle contains the same local server as the plugin. Use one server installation per client. Download the [SHA-256 checksum](https://datacenterfieldguides.com/downloads/ai-tools/dcfg-field-tools.mcpb.sha256) and [server metadata](https://datacenterfieldguides.com/downloads/ai-tools/server.json) to verify the file. The separate skills package is optional.

Run `npm run desktop` in a development checkout to reproduce the bundle from the included server. This packaging step lists the available tools, prompts and example resources over local stdio.

### Use another MCP client

Download and extract the plugin. Replace the example path with the absolute path to the extracted `server/index.mjs`. This server runs over stdio. There is no remote MCP service to sign in to.

```json
{
  "mcpServers": {
    "dcfg-field": {
      "command": "node",
      "args": ["/absolute/path/to/server/index.mjs"]
    }
  }
}
```

There are 17 MCP tools. In addition to the ten reviews, `query_public_idc` fetches the public data on request. The six original tools remain available for script screening, coolant flow, straight-pipe friction, paired corrosion bands, sample defect codes and title search. Equipment class stays undetermined for a temperature-only input. The warranty field is null. Keyword checks cannot approve work. The title index contains only links and public titles.

Clients that expose prompts can run `review_maintenance`, `review_commissioning` and `review_capacity`. The ten `dcfg://examples/<tool>` resources supply fictional JSON. Review results page findings and tables in groups of 25. Request `page` starting with 1 and follow `pages`. Use the offline interface for large data sets.

## Local CLI

```sh
git clone https://github.com/geese1028/datacenter-mcp.git
cd datacenter-mcp
npm ci --omit=dev --ignore-scripts
node bin/field.js list
node bin/field.js run window --demo --format text
node bin/field.js run telemetry examples/telemetry/settings.json --csv samples=examples/telemetry/samples.csv --out gaps.xlsx
node bin/field.js run cdu examples/cdu/input.json --format json
node bin/field.js template cfd points --out points.csv
node bin/field.js pack maintenance --demo
```

Use `-` for JSON on stdin. Output files must have a new name. To compare two local input snapshots, run `node bin/field.js compare window before.json after.json`. This compares flag codes, original row references and finding text. A changed row or removed finding still requires review.

### Multi-tool reviews

| CLI pack | Inputs | Question |
| --- | --- | --- |
| `maintenance` | Library, bookings, handover | Which conflicts belong on the review agenda? |
| `commissioning` | Telemetry, CDU, CFD, corrosion | Which measurements have an adequate basis? |
| `capacity` | IDC evidence, site limits | Do the phase, basis and evidence date match? |

Run `node bin/field.js pack commissioning examples/packs/commissioning.json` for a consolidated queue with the full component reports. The example cases are independent. Verify a crosswalk before linking them. These packs stay offline.

### Optional public research

```sh
node bin/field.js run idc --public --from 2026-01-01 --through 2026-12-31 --view all --ticker GDS
```

**Load public data**, `--public` and `query_public_idc` read the [DCFG calendar](https://datacenterfieldguides.com/calendar/) and [public feed](https://datacenterfieldguides.com/feed.json) from two fixed URLs. Filtering happens locally. No filter terms, local records or uploaded files are transmitted by this feature. Use `--calendar calendar_data.js` with a downloaded snapshot for an offline calendar query.

The snapshot changes over time. It cannot establish what was known at a historical date. A [Form 144](https://www.sec.gov/files/form144.pdf) describes a proposed transaction. Form 144/A amends a proposal. Review the transaction code in [Form 4](https://www.sec.gov/files/forms-3-4-5.pdf) separately. Use `all` to include amendments grouped under ownership. The `capex` view compares adjacent available USD periods of the same length without overlap. Include the earlier filing date in the filter and verify the accounting concept and rounding. The `projects` view requires local phase records.

## Interpretation and licensing

`INSUFFICIENT_EVIDENCE` means one or more checks lack a basis. `REVIEW_REQUIRED` calls for a reviewer. `NO_FLAGS_IN_SCOPE` means this screen found no flags in the supplied records. `IN_PROGRESS` is an unfinished exercise. None of these results grants operating permission, acceptance, qualification, a warranty or investment advice. Use your authorized procedure, project criteria and qualified reviewers.

The app has no application analytics or database. Its host can receive ordinary page requests. Public loads and external links require a network connection. Review exported files before sharing. AI clients may send their inputs and results to their providers.

To rebuild from source with development dependencies, run `npm ci` and `npm run release`. The release checks validate the file list, examples, public index, HTML script digest and test suite. [Download checksums](https://datacenterfieldguides.com/downloads/ai-tools/SHA256SUMS.txt). Container users may build the included Dockerfile and run it with `docker run -i --rm <image>`.

The code, public skill instructions and fictional examples are [MIT licensed](LICENSE). Third-party notices are included with the server and offline application. Commercial [Data Center Field Guides books](https://datacenterfieldguides.com/buy), illustrations and manuscripts remain copyright © 2026 Tristan Howard. All rights reserved. The tools distribute no book chapters, ebook files or commercial diagrams.
