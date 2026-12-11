# Spike — Automatic build-system discovery

**Decision proposed** — Ship automatic discovery for local Bazel server RSS first. Keep the existing action invocation. Users run their normal build and see the detected process in live monitoring and replay. Bazel telemetry stays out of BigQuery and every prediction path, including training and inference.

## Current impact

| Area | Current behavior and required change |
| --- | --- |
| Daemonitor discovery | The action launches `ps --watch` and filters snapshots through a Gradle/Kotlin process-type allowlist before writing raw data or samples. The macOS trials below confirm that direct snapshots expose warm Bazel servers and their workspace and output-base metadata. Admit Bazel server observations to the detector and resolve the active invocation separately. See [runner](../../src/lib/daemonitor_runner.ts) and [codec](../../src/lib/daemonitor_codec.ts). |
| Sample transport and storage | The codec drops RSS-only samples. The backend parses text telemetry into samples with integer heap fields. Add a structured RSS-only ingest shape with explicit metric availability and process origin. Keep the current text path for Gradle and older clients. Verify that omitted heap stays absent through storage and responses. See [ingest](../../backend/internal/handlers/ingest.go) and [models](../../backend/internal/models/models.go). |
| Live and offline views | Render process identity and RSS using existing charts. Show JVM panels only where samples provide those metrics. Verify JSON round trips, local artifacts, and legacy replay. Compare should tolerate missing heap and show RSS where supported. Audit CSV import because it currently coerces missing heap to zero. See [dashboard](../../frontend/public/run-dashboard.js), [replay](../../frontend/public/replay.js), [compare](../../frontend/public/compare-shared.js), and [action cleanup](../../src/cleanup.ts). |
| BigQuery and predictions | Action configuration is established before the build starts. Ingest can schedule predictions immediately, while export runs after completion and re-reads persisted data. Eligibility has to be established before side effects. See [action startup](../../src/index_with_backend.ts), [prediction job handler](../../backend/internal/handlers/prediction_jobs.go), and [export queue](../../backend/internal/exportqueue/queue.go). |

## Discovery and attribution

Start discovery when the action starts and continue through the build. Use small detectors behind a shared contract, with Gradle and Bazel as the first implementations. Each detector consumes local process observations and emits an attributed process identity, build system, and role. Keep metric collection and analytics policy outside detectors. Put only the classifier inputs that are needed into memory and send only derived identities and metrics to the backend.

- Treat workspace markers such as `MODULE.bazel` and `WORKSPACE` as hints. Monorepos can contain both Bazel and Gradle configuration, and builds can run from nested workspaces.
- Correlate the actual Bazel client invocation with the local server using workspace and output-base evidence. Record a process identity as PID plus start time so warm servers can be recognized and PID reuse cannot merge unrelated series. Begin the series within the observed build window, even when the server started earlier.
- Use Daemonitor snapshots to locate and sample the server for a known workspace and output base. Prototype a local invocation signal, such as process-start events, to obtain that context automatically. Verify that the signal can resolve explicit output bases and distinguish overlapping invocations. Keep `bazel info server_pid` as a validation oracle outside the capture window because the command itself contacts the server.
- Allow several detectors to run concurrently and associate observations at process level. Attribute confidently or leave the process unclassified. A credible Bazel invocation with no attributable server, such as batch execution, should produce a concise diagnostic. The first slice covers local server mode. Future detectors can add Xcode and standalone Kotlin roles using platform-specific signals. In-process Kotlin remains attributed to its host process unless build events provide finer detail.

## Warm-server trial results

The reported test ran 12 trials on macOS with Bazel 9.3.3 and five-second polling for both the collector and `ps --watch --format jsonl`. Two warm servers were present, one per workspace. The active workspace alternated, and the trials covered default and explicit output bases. Both servers appeared in every populated snapshot. Their `project_path` and `bazel_output_base` matched the ground truth from `bazel info server_pid`.

Builds took 70–138 ms. No snapshot captured a build client. The active server had the larger CPU increase in all nine trials with samples on both sides of the build window. Three captures lacked a post-build sample. The four incremental builds that regenerated an output file produced the following CPU increases.

| Output base | Active workspace | Expected PID | Active / idle CPU increase |
| --- | --- | ---: | ---: |
| Default | A | 43477 | 217 / 6 ms |
| Default | B | 43562 | 204 / 27 ms |
| Custom | A | 44428 | 247 / 11 ms |
| Custom | B | 44495 | 302 / 24 ms |

The result supports matching a known invocation to its warm server. The CPU ranking used an already known build window and an idle peer. Keep CPU delta as diagnostic evidence and require an invocation signal for automatic attribution.

### Invocation probe

The [local probe](../../scripts/probe-bazel-discovery.mjs) inserts a `bazel` executable ahead of the real one on `PATH`. It records the workspace and explicit `--output_base` before handing off to Bazel. A future action can install the shim for subsequent steps without a build-system input. The probe itself uses an explicit setup command so it can be tried outside an action.

```sh
probe_dir=$(mktemp -d)
node scripts/probe-bazel-discovery.mjs install "$probe_dir/bin" "$(command -v bazel)" "$probe_dir/invocations.jsonl"
export PATH="$probe_dir/bin:$PATH"
# Run the normal builds while Daemonitor writes snapshots.jsonl at five-second intervals.
node scripts/probe-bazel-discovery.mjs match "$probe_dir/invocations.jsonl" snapshots.jsonl
```

The probe covers Bazel calls resolved through `PATH` and equals-form startup options. Absolute executable paths and launchers that bypass `PATH` require another signal. Startup options inherited from Bazel rc files or other launchers can make workspace-only matching ambiguous. The matcher reports ambiguity when multiple server identities fit its observations. The probe keeps its local log scoped to invocation metadata and has no live ingest, export, or prediction integration.

On macOS arm64 with Bazel 9.3.3, the probe captured two warm builds launched concurrently and matched both to their live ground-truth PIDs using five-second Daemonitor snapshots. Workspace A used its default output base and matched PID 54973. Workspace B used an explicit output base and matched PID 54974. The matcher also selected the expected PID in all four recorded incremental captures when given their recorded invocation context. The live test used the normal local user account outside the Codex sandbox, where process enumeration was blocked. GitHub-hosted runner behavior still needs verification.

The [hosted validation run](https://github.com/cdsap/build-process-watcher/actions/runs/48757510516) passed on macOS 15 and Ubuntu 24.04. The [workflow](../../.github/workflows/test-bazel-discovery.yml) built the same pinned Daemonitor revision and installed the probe for subsequent steps through `GITHUB_PATH`. Both jobs matched concurrent warm builds with default and explicit output bases to real server PIDs, preserved the exit status of a failed Bazel command, and verified direct SIGTERM delivery with a controlled delegate. GitHub job cancellation and installation through the production action remain separate checks.

## Analytics isolation

Use server-owned eligibility derived from persisted process origin. For the first release, keep the existing Gradle ingest stream and introduce an observation-only stream for Bazel, presented under the same logical run in live and replay. Separate storage or an equivalently enforced query boundary is necessary because the existing consumers read data at run scope. A run may start before the build system is known, and a mixed run may discover Bazel after Gradle analytics have already begun.

- Reject attempts to opt observation-only data into analytics, including when action inputs request export or prediction. Gate prediction scheduling, queued job execution, and all inputs to model inference or training. Preserve existing Gradle behavior and verify the training boundary in any external provider or dataset pipeline before enabling Bazel.
- Ensure BigQuery cannot receive Bazel samples or process metadata through explicit finish, stale cleanup, export retries, or mixed runs. Verify at the sink boundary as well as the scheduling boundary.
- Keep unclassified observations out of analytics. Preserve legacy Gradle behavior through the existing trusted ingestion contract and verify how older clients and historical artifacts are identified before changing server defaults.
- In a Bazel-only run, hide prediction controls and panels. In a mixed run, display prediction information only for eligible Gradle data. Verify that retries and late discovery cannot reclassify previously persisted Bazel observations.

## Prototype and exit criteria

1. Extend the hosted path-based invocation fixture to cold starts, nested workspaces, multiple output bases within one workspace, and a Gradle-only repo with Bazel markers. Compare attribution with the known server PID from each fixture and evaluate coverage for launchers that bypass the shim.
2. Prove that a structured Bazel RSS sample travels through live ingest, action artifact export, and replay using an unchanged workflow. Verify that charts and exports preserve absent heap and older Gradle artifacts still open.
3. Exercise a Bazel-only run and a mixed Gradle/Bazel run with analytics explicitly enabled. Verify zero Bazel rows in both BigQuery tables, zero Bazel prediction work or model inputs, and existing Gradle behavior through append, finish, stale cleanup, job delivery, and retries.
4. Add a fixture detector for a second build system using the same discovery and observation contracts. Verify it can surface an RSS-only process without introducing a new action input or changing analytics workers.

Bazel workers, remote executors, JVM metrics for Bazel, full Xcode coverage, and compiler-level Kotlin attribution are follow-up scope. The proposed transport and isolation design still needs validation.

## Production implementation and rollout

The Action installs the existing probe when a `bazel` executable is already on `PATH` at startup on Linux or macOS. It records attributable local server RSS to a display-only field in the live response and replay JSON. The backend stores this field separately from JVM samples and VM metadata. Prediction and BigQuery consumers continue to read the JVM fields. Install a backend that accepts the observation payload before rolling out the updated Action to remote monitoring users.

The initial attribution still depends on calls through the installed shim. Install Bazel before starting the Action so its executable is discoverable. Explicit equals-form output bases are supported. Output bases supplied by rc files and direct executable paths can require a different discovery signal. Batch mode has no warm server to sample.

The bundled Action was smoke-tested on macOS with the packaged Daemonitor 1.4.1 and Bazel 9.3.3. An incremental build completed before the next watch update. Post-action collection read the next core snapshot, delivered the matched server's RSS to a local HTTP test receiver, and wrote the same observation into the replay report. Mixed-run tests exercise the backend's analytics boundaries without sending data to production services.
