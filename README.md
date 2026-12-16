# Orkin tools

Snapshot of each tool's live code, taken December 16, 2026. Each folder is a standalone web page: open its `index.html`.

| Folder | What it is |
| --- | --- |
| `prospector-311/` | THE PROSPECTOR, Branch 311 |
| `prospector-311-tester/` | Tester copy of the Prospector |
| `prospector-984/` | THE PROSPECTOR, Branch 984 |
| `contractor-311/` | The ContRACtor, Branch 311 |
| `contractor-test-kit/` | Test scripts for the ContRACtor |
| `customer-notes-builder/` | Customer Notes Builder |
| `customer-notes-builder-tester/` | Tester copy of the Customer Notes Builder |
| `property-graph/` | Property graph |
| `roof-auto-measure/` | Roof auto-measure (has its own README) |
| `contractor-build-guide/`, `prospector-build-guide/` | How to build each tool for another branch |
| `upgrade-spec-schedule/` | Upgrade spec and schedule |
| `older/` | Earlier standalone copies: the call lists, PROTool 984 and the November 21 Prospector |
| `other/` | Pages that aren't Orkin tools: Daily debriefing, Wrong Ticker |

## Not included

`saved-reports.json`, the Orkin report data that loads into the Prospector and ContRACtor, is left out on purpose because it holds customer information. `.gitignore` blocks it. Load reports in the tool itself.

Some example names, addresses and an account number in code comments were replaced with made-up ones. Nothing else was changed.
