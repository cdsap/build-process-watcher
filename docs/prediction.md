# Timeline prediction (experimental)

Prediction is disabled by default and remains an advisory signal for triage, not a guaranteed OOM, timeout, or build-failure outcome. Do not use it as a production decision or reliability guarantee.

Use the root action at `cdsap/build-process-watcher@v0.8.1`. Published `v0.7.0` does not accept these inputs. See the [v0.8.1 notes](../RELEASE_NOTES.md#v0.8.1).

## Mode choice

| Mode | Model / behavior | Targets | Availability |
|------|------------------|---------|--------------|
| `disabled` / omitted | No prediction request | — | Default; local monitoring remains possible |
| `forecast` | TimesFM time-series forecasts | Memory, class loading | Requires the configured hosted provider |
| `predict` | TabFM tabular prediction; distinct from TabPFN | Memory, class loading | Requires the configured hosted provider |
| `bqml-boosted` | Trained BigQuery ML boosted-tree forecasts | Memory | Requires the configured trained-model provider |
| `tabpfn` | TabPFN GPU inference on a VM | Memory, class loading | **TabPFN is disabled by default; available only when its VM/provider is available.** Selecting the input does not start the VM or guarantee forecasts. |

Active modes automatically enable Remote Mode. They do not enable finished-run BigQuery metrics export: request `export_to_bigquery: 'true'` separately when needed. A provider's use of BigQuery does not enable that export.

The `prediction_mode` output reports the selected request, not provider readiness or successful inference. Forecasts can be absent while eligible history accumulates, when a provider is unavailable, or while work is queued. A returned forecast may use a last-value fallback; absence of results does not guarantee fallback data.

## Workflow example

```yaml
name: Monitor Gradle
on: [push]
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: '21'
      - uses: cdsap/build-process-watcher@v0.8.1
        with:
          prediction_mode: forecast
          prediction_target: memory
          prediction_throttle_s: '20'
      - run: ./gradlew build
```

For the memory target, substitute `predict` for TabFM, `bqml-boosted` for BigQuery ML, or `tabpfn` for TabPFN. Use `disabled` for monitoring without predictions. For class counts, set `prediction_target: class_loading` and use `forecast`, `predict`, or `tabpfn`.

`freshness_diagnostics: 'true'` independently enables Remote Mode to measure collection-to-dashboard timing. Prediction and BigQuery export retain their own settings.

## Cadence

`prediction_throttle_s` defaults to `20` and accepts integer seconds from `1–3600`. It controls forecast issuance cadence in elapsed-time buckets. The output reports the selected cadence, not a delivery guarantee.

Collection `interval` controls sample polling. Forecast horizons (+10/+30/+60 seconds) describe future targets relative to an issuance. Neither is the issuance cadence. Queueing and provider latency can delay delivery.

## Reading forecasts

The default `prediction_target: memory` can add optional `process_forecasts` for eligible Gradle/Kotlin daemon heap-used and RSS samples, in MB. It does not predict every monitored process or GC/JIT/class-loading metrics. The dashboard overlays actual memory samples with dashed forecast traces. Issuance time identifies when a prediction was made; target times stay fixed when replay advances.

The experimental `class_loading` target uses a count-based panel for `GradleDaemon` and `KotlinCompileDaemon` in the live dashboard and JSON replay. It shows actual cumulative classes, the predicted total at +60 seconds, and the predicted additional classes. Each PID has its own history. Managed `predict` and `forecast` requests use their configured provider. TabPFN requires its VM and provider. [Class-loading guide](class-loading-prediction.md)

Use Live/Replay to inspect the timeline and Latest/Last 3/All to choose issuance history. Check the observed method and fallback indication rather than inferring model success from the requested mode. Accuracy summaries depend on matched actual samples and their counts. Where available, mean absolute error gives the typical error magnitude and bias gives the direction of the error. See the [forecast data contract](process-forecast-contract.md) for fields and timestamp semantics. Historical artifacts without forecasts or optional timing fields remain valid.
