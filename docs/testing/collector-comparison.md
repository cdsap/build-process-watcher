# Compare shell and Daemonitor collectors

BPW defaults to Daemonitor on Linux x64 and macOS, automatically downloading the pinned `1.4.1` release archive (`daemonitor-cli` and `daemonitor-cored`) with SHA-256 verification and runner tool-cache reuse. Set `collector: shell` to use the legacy collector for comparison. Windows and other runner architectures default to shell because automatic native installation is not supported there. Run the collectors in separate jobs against the same workload commit. Running both monitors over one build is useful for collection debugging, but cannot measure each collector's build overhead independently.

## Manual comparison workflow

Once these workflow changes are available on the repository's default branch, run **Compare BPW collectors** (`.github/workflows/collector-comparison.yml`) and select the BPW branch/ref to test. Provide:

- Public workload repository and ref.
- The build command to execute in that checkout, such as `./gradlew assemble --no-daemon`.
- Java version, identical for both jobs.
- Optional remote monitoring and BigQuery export flags.

The workflow resolves the workload ref once and passes that immutable SHA to both jobs. Both use Ubuntu, the same JDK, command, and five-second observation interval. Runner hardware, dependency downloads, and cache state can still vary; repeated runs with controlled cache conditions are needed for performance conclusions.

The Action downloads the pinned `1.4.1` release archive from `cdsap/daemonitor` GitHub Releases, verifies its SHA-256 checksum, extracts both `daemonitor-cli` and `daemonitor-cored` into the runner tool cache, and checks that `daemonitor-cli --version` is **1.3.3 or later within 1.x**. No Homebrew installation, Daemonitor source checkout, Go toolchain, or workflow installation step is needed (and it works inside Linux x64 Docker container jobs). Installation or startup failure fails the Action; it does not silently select shell.

Each run ID ends in `shell` or `daemonitor`. The comparison workflow sets `BPW_ARTIFACT_SUFFIX=-<collector>` so matrix jobs upload distinct artifacts (`build_process_watcher-compare-<attempt>-shell` and `build_process_watcher-compare-<attempt>-daemonitor`) without changing the default artifact name (`build_process_watcher-<job>-<attempt>`) for normal workflows. JSON report filenames also include the distinct run ID. Compare those exported JSON files using BPW's existing compare/import flow.

With remote monitoring enabled, both variants use the same BPW backend. Configure repository variables `BPW_BACKEND_URL` and `BPW_FRONTEND_URL` for custom endpoints, or leave them unset to use BPW's existing defaults. `export_to_bigquery` requires remote monitoring and a backend with BigQuery export configured.

## Use the new collector in another workflow

Set up your JDK, then start BPW. Homebrew is preinstalled on GitHub-hosted Ubuntu and macOS runners, and the Action locates it automatically. Self-hosted runners need Homebrew or an explicit `daemonitor_bin_dir` override.

```yaml
- uses: ./path/to/bpw
  with:
    run_id: comparison-${{ github.run_id }}-${{ github.run_attempt }}-daemonitor
    remote_monitoring: 'true'
    export_to_bigquery: 'true'

- run: ./gradlew assemble --no-daemon
```

Set `collector: daemonitor` explicitly when desired; it is optional on runners with automatic native support. Set `daemonitor_bin_dir` only to bypass installation with a preinstalled matching CLI/core pair. Leave `daemonitor_source_commit` unset for Homebrew releases. BPW records the hashes of both binaries in the collector artifact. Native collection supports Linux and macOS; Windows retains the shell path.

For unreleased development only, `scripts/build-daemonitor.sh <full-source-commit> <output-bin-dir>` remains available. Set `daemonitor_source_commit` only for those builds: BPW verifies the recorded SHA and both binary hashes against the helper's `build-info.json`.

## Data and completion

Daemonitor owns JVM/OS collection. BPW translates the existing process scope into its current fourteen-column log and the existing `/ingest` requests. Effective numeric/boolean VM flags are fetched from the incarnation-scoped metadata endpoint and written into the existing `process_info` sidecar. Omitted string/path flags remain omitted according to Daemonitor's privacy policy.

BPW writes requests to a local outbox before uploading. Successful acknowledgements advance a durable byte cursor. Freshness diagnostics use one request and a distinct sample ID per process observation, as required by the backend. The delivery cursor records the latest upload error until acknowledgement succeeds. Authentication includes the existing run export/prediction settings; one rejected token is refreshed. Upload failures leave pending requests for retry. Delivery is at least once: an ambiguous network failure after server acceptance can lead to a duplicate retry; this does not introduce a new server-side idempotency contract.

At the Action post-step, BPW requests collector shutdown, drains pending data (retrying transient upload errors with short backoff), and only then uses its existing authenticated finish endpoint. That endpoint stores completion in Firestore and schedules the optional BigQuery export. If delivery remains incomplete or the collector failed, the post-step emits a warning, archives the Daemonitor diagnostic/outbox files, and leaves the run explicitly unfinished without failing the user's CI build. The backend's existing stale-run auto-finish policy still applies; this is not a guarantee of eventual delivery after a runner disappears. Raw capture/outbox artifacts make a partial run inspectable.

Explicit shell selection retains its existing behavior. Selecting Daemonitor never silently falls back to shell, so a failed variant cannot masquerade as the control.

## Metric compatibility limits

- Daemonitor's used/committed heap includes survivor spaces. The shell currently uses Eden plus Old generation. An observed difference is not automatically a collector error.
- The legacy numeric-heap ingest contract cannot represent RSS-only samples while a JVM probe is pending/unavailable. Daemonitor records those samples in its raw capture and counts them in `done.json`, but omits them from legacy reports/uploads rather than inventing zero heap. Very short builds or missing-tool environments can therefore have few or no report samples.
- Raw captures retain the native family measurement timestamps; a five-second BPW interval does not mean JVM probes refresh every five seconds. Native cadence is ten seconds for heap/GC and twenty seconds for advanced JVM counters. BPW supplies a bounded five-second JVM-family probe budget instead of the native 750 ms default, allowing sequential JDK commands time to complete during a busy build. Probe failures remain visible in raw diagnostics; missing GC is still represented as zero by the legacy backend parser.
- PID reuse is rejected rather than merging two lifetimes into the current BPW export identity.
- Own-process RSS is used, not subtree totals. Wrapper/Bazel/toolchain expansion is outside this comparison.

Daemonitor artifacts include the collector/source manifest, selected raw metric snapshots, sanitized metadata, outbox, delivery cursor, completion status, and monitor log. Raw metric capture strips command line, working-directory, and project-path fields. Native source timestamps and optional metrics remain available for diagnosis without adding required fields to existing reports.

## Local verification

Build BPW, then run both Action main/post paths against a local test backend:

```bash
npm run build
npm test -- --runInBand
node scripts/verify-collector-comparison.mjs
```

The verification exercises automatic installation and default native selection, real native binaries and simultaneous Gradle/Kotlin HotSpot fixtures with freshness diagnostics enabled, the explicit shell collector, token refresh, metadata delivery, local reports, and finish-after-drain ordering. It also verifies that a simulated upload outage retains the outbox and prevents explicit run completion. It does not contact Firestore or BigQuery. Host process inspection and loopback/socket access are required. Pass a native binary directory as the first argument to bypass Homebrew installation; an optional second argument verifies a development source commit.

The workflow is supplied for Linux validation; a local macOS pass does not establish that a hosted workflow has run. No workflow dispatch, release, or cloud deployment is part of the local implementation.

## JIT and class activity timing

New collector samples carry optional `metric_measurements` on ingestion and `MetricMeasurements` in stored/exported JSON. This records `jit_sampled_at_ms`, `classes_sampled_at_ms`, and the process start time when available. Daemonitor supplies its acquisition timestamps; shell records completion of each successful `jstat` call. These times are separate from snapshot and upload timing.

Activity rates use counter deltas divided by acquisition-time deltas. Repeated cached acquisitions create no new activity point. A fresh unchanged counter produces zero; unavailable measurements, counter resets and JVM lifetime changes break the rate baseline. Cumulative counters continue to display across cached observations. HotSpot's `jstat -class` `Loaded` is already cumulative; BPW does not add `Unloaded` to it.

The fourteen-column log and CSV remain unchanged. An optional `.measurements.jsonl` sidecar preserves timing for the packed JSON report. Older JSON/CSV without acquisition metadata retains the legacy approximate rate calculation. Older backends accept the new request field but ignore it; accurate dashboard rates require the corresponding backend and frontend changes. The comparison workflow does not deploy either service.

For controlled collector comparisons, use similar JVM probe cadences and compare averages over comparable windows and final counters. A coarse measurement interval cannot recover shorter activity peaks.

## Frontend deployment boundary

Changes whose only frontend file is `frontend/public/compare-shared.js` do not trigger automatic Firebase deployment on merge. Publish these chart updates through the existing manual **Deploy Frontend** workflow after approving the backend/frontend rollout. Normal frontend changes retain automatic deployment; a change that also includes another frontend file can still trigger it. Recheck the frontend file list before merging the collector PR.
