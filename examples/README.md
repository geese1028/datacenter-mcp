# What the ten reviews find

All cases here are fictional. The limits, timestamps and capacities illustrate the inputs. They are unsuitable as site criteria. [Open the browser app](https://datacenterfieldguides.com/ai-auditor) or download the [inputs](https://datacenterfieldguides.com/downloads/ai-tools/dcfg-examples.zip) and [ten Excel reports](https://datacenterfieldguides.com/downloads/ai-tools/samples/dcfg-sample-reports.zip).

## Follow one booking

Both checks need the same witness. Check A is ready at 21:10 UTC, starts 15 minutes late and takes another 15 minutes. The witness is free at 21:40. Check B was booked for 21:30, takes 15 minutes and now ends at 21:55. The witness leaves at 21:45. The site remains accessible until 22:00.

[Change the transfer time](https://datacenterfieldguides.com/ai-auditor#window) for Check B to four minutes. Its finish moves to 21:59. The access window still covers it. The witness booking falls short by 14 minutes. Look for the resource named in the review log before changing the plan.

## Reproduce each result

Open the review to try its built-in case. The JSON inputs also work with the local CLI and MCP tools. Each Excel file contains a summary, a review queue and the relevant evidence tables.

| Review | What to check in the example | Files |
| --- | --- | --- |
| [Window](https://datacenterfieldguides.com/ai-auditor#window) | Check B runs ten minutes past the booking before travel is added. | [JSON](window/input.json) · [Excel](https://datacenterfieldguides.com/downloads/ai-tools/samples/window.xlsx) |
| [Procedures](https://datacenterfieldguides.com/ai-auditor#library) | One of the two documents is overdue. R2 also lacks a verified backout reference. | [JSON](library/input.json) · [Excel](https://datacenterfieldguides.com/downloads/ai-tools/samples/library.xlsx) |
| [Handover](https://datacenterfieldguides.com/ai-auditor#handover) | The claimed remedy for D1 has no linked retest. One blocking item remains. | [JSON](handover/input.json) · [Excel](https://datacenterfieldguides.com/downloads/ai-tools/samples/handover.xlsx) |
| [Exercise](https://datacenterfieldguides.com/ai-auditor#drill) | Answer B then C in the freshness exercise to match the completed debrief. Check the separate source times. | [JSON](drill/input.json) · [Excel](https://datacenterfieldguides.com/downloads/ai-tools/samples/drill.xlsx) |
| [Telemetry](https://datacenterfieldguides.com/ai-auditor#telemetry) | Six rows contain one gap interval, one untrusted reading and one repeated run. Investigate the repeat before assigning a cause. | [JSON](telemetry/input.json) · [Excel](https://datacenterfieldguides.com/downloads/ai-tools/samples/telemetry.xlsx) |
| [CDU](https://datacenterfieldguides.com/ai-auditor#cdu) | The second observation has a signed difference of −30.48% of the stated liquid duty and a 2 K dew margin. | [JSON](cdu/input.json) · [Excel](https://datacenterfieldguides.com/downloads/ai-tools/samples/cdu.xlsx) |
| [Corrosion](https://datacenterfieldguides.com/ai-auditor#corrosion) | Silver in the second pair reaches or exceeds the supplied bound. Confirm the laboratory uncertainty. | [JSON](corrosion/input.json) · [Excel](https://datacenterfieldguides.com/downloads/ai-tools/samples/corrosion.xlsx) |
| [CFD](https://datacenterfieldguides.com/ai-auditor#cfd) | The mean absolute error is 1.233 K across three matched points. At the high point the absolute error is 3 K. | [JSON](cfd/input.json) · [Excel](https://datacenterfieldguides.com/downloads/ai-tools/samples/cfd.xlsx) |
| [Site capacity](https://datacenterfieldguides.com/ai-auditor#diligence) | Cooling limits the 32 MW IT claim to at most 29 MW IT in this case. The utility boundary remains unverified. Available capacity is unresolved. | [JSON](diligence/input.json) · [Excel](https://datacenterfieldguides.com/downloads/ai-tools/samples/diligence.xlsx) |
| [IDC evidence](https://datacenterfieldguides.com/ai-auditor#idc) | Among three fictional events, one is a proposal and one is an estimate. Two dated milestones refer to the same phase. | [JSON](idc/input.json) · [Excel](https://datacenterfieldguides.com/downloads/ai-tools/samples/idc.xlsx) |

## Run locally

After `npm ci` at the repository root, reproduce the window report with the commands below. Choose a new output filename for each run. The CLI protects existing reports from accidental replacement.

```sh
node bin/field.js run window --demo --format text
node bin/field.js run window --demo --out review-window.xlsx
node bin/field.js pack commissioning --demo
```

Review each case independently. The three [workflow inputs](packs/) illustrate how to group related checks. No common site or shared equipment is implied. For a new review, use approved, redacted records and your own criteria. [Installation and scope](https://github.com/geese1028/datacenter-mcp#readme) · [中文说明](https://github.com/geese1028/datacenter-mcp/blob/main/README.zh-CN.md) · [Public field guides](https://datacenterfieldguides.com/)
