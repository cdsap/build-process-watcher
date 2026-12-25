# v0.8.3

## Changed

- Upgraded the bundled collector from Daemonitor 1.4.1 to **Daemonitor 1.5.0** across Linux x64, Linux arm64, macOS x64, macOS arm64, and Windows x64, updating the pinned archive and binary SHA-256 digests.
- Public snippets use `cdsap/build-process-watcher@v0.8.3`.

---

# v0.8.2

## Added

- **Bazel native-action RSS on Linux.** The live dashboard and JSON replay show separate RSS traces for the Bazel server and each observed native action. Build Process Watcher uses the owning server's PID and start time to keep actions from different servers separate. These samples stay out of BigQuery and predictions.
- Native-action traces require a matched Daemonitor CLI and Core pair built with [Daemonitor #877](https://github.com/cdsap/daemonitor/pull/877). Supply the pair with `daemonitor_bin_dir`. The bundled Daemonitor 1.4.1 still shows Bazel server RSS.

## Fixed

- Omit unavailable heap traces and the Heap toggle in RSS-only dashboards and replay. Mixed runs still show heap for processes that report it.

## Changed

- Separate process metadata parsing from filesystem access.
- Public snippets use `cdsap/build-process-watcher@v0.8.2`.

---

# v0.8.1

## Added

- Build Process Watcher automatically detects local Bazel server builds on Linux and macOS when `bazel` is on `PATH` before the Action starts. The live dashboard and JSON replay show the server's resident memory (RSS) over time. Bazel observations stay out of BigQuery and predictions, including in mixed Gradle and Bazel runs.

## Changed

- Updated the prediction guide with the supported mode and target combinations, a complete workflow example, and provider availability guidance.
- Public snippets use `cdsap/build-process-watcher@v0.8.1`.

## Rollout

Deploy the updated backend and frontend before publishing the Action tag for hosted live monitoring. Self-hosted remote monitoring also requires the updated backend and frontend. Local collection and JSON artifact generation work without a backend.

---

# v0.8.0

Released 2026-12-08.

## Added

- Added `prediction_mode` on the root action: `disabled` (default), `forecast`, `predict`, `bqml-boosted`, or `tabpfn`. Active modes enable Remote Mode and request timeline forecasts in `process_forecasts`.
- Added `prediction_throttle_s` for forecast issuance cadence. It defaults to `20` and accepts integers from `1` to `3600`.
- Added `prediction_target`: `memory` (default) or experimental `class_loading` with `predict`, `forecast`, or `tabpfn`.
- Added Daemonitor 1.4.1 as the collector on Linux x64, Linux arm64, macOS x64, macOS arm64, and Windows x64. The Action downloads the pinned CLI and Core binaries and checks the archive and both binary SHA-256 digests before running them.

## Changed

- Removed the shell collector. `collector: shell` fails, and runners outside the Daemonitor platform set fail.
- Active prediction modes no longer enable finished-run BigQuery export. Set `export_to_bigquery: 'true'` independently. The backend still needs `BIGQUERY_EXPORT_DATASET`.
- Public snippets use `cdsap/build-process-watcher@v0.8.0`.

## Migration

Replace `predictive_reliability` with an explicit `prediction_mode`. The backend rejects the former parameter. Historical reliability records stay readable, and old JSON artifacts stay readable without forecasts. Request `export_to_bigquery: 'true'` separately when finished-run export is needed.

Prediction stays experimental, advisory, and disabled by default. It is not an OOM, timeout, or build-failure guarantee. TabPFN requires an available VM and stays disabled by default; selecting the mode does not start that VM. `/start` and `/composite` still expose only `interval`.

---

# v0.7.0

Released 2026-09-30.

## Added

- Added opt-in predictive reliability checkpoints to the public action contract and dashboard.
- Added checkpoint markers to the live run memory graph, with risk, confidence, forecast, and signal details in hover content.
- Added experiment-oriented dashboard presentation for multi-metric build analysis.

## Changed

- Refactored prediction checkpoint evaluation, storage integration, and remote-provider boundaries without exposing provider internals.
- Refactored monitor-log parsing into a shared domain helper used by chart, CSV, and JSON report generation.
- Updated action runtime-path handling and Windows execution behavior.
- Updated the public action snippets to use `cdsap/build-process-watcher@v0.7.0`.

## Release scope

Predictive reliability remains opt-in and advisory. Existing runs without prediction checkpoints retain their legacy dashboard and report behavior.
