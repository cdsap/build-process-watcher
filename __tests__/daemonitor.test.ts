import { bazelObservations, xcodeObservations } from '../src/lib/daemonitor_codec';
import { resolveCollector, encodeSnapshot, metricRequests, vmFlags, BackendTransport, flushOutbox, DaemonitorConfig } from '../src/lib/daemonitor';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

const sample = (extra = {}) => ({ pid: 42, start_time_ms: 1000, sampled_at_ms: 6000,
  type: 'GRADLE_DAEMON', resident_bytes: 106430464, heap_available: true,
  heap_used_mb: 25, heap_committed_mb: 80, max_heap_mb: 512,
  young_gc_time_seconds: .125, full_gc_time_seconds: .25, total_gc_time_seconds: 9,
  jit: { compiled_count: 20, failed_count: 0, invalid_count: 1, compilation_time_seconds: .015 },
  classes: { loaded: 200, loaded_total: 220, unloaded_total: 20, time_seconds: .03 }, ...extra });

describe('collector selection', () => {
  it('defaults supported runners to Daemonitor without requiring preinstalled binaries', () => {
    expect(resolveCollector('', '', 'linux', 'x64')).toEqual({ kind: 'daemonitor' });
    expect(resolveCollector('', '', 'linux', 'arm64')).toEqual({ kind: 'daemonitor' });
    expect(resolveCollector('', '', 'darwin', 'arm64')).toEqual({ kind: 'daemonitor' });
    expect(resolveCollector('', '', 'darwin', 'x64')).toEqual({ kind: 'daemonitor' });
    expect(resolveCollector('', '', 'win32', 'x64')).toEqual({ kind: 'daemonitor' });
    expect(resolveCollector('daemonitor', '', 'linux', 'x64')).toEqual({ kind: 'daemonitor' });
  });
  it('rejects the shell collector and runners Daemonitor 1.5.0 does not publish', () => {
    expect(() => resolveCollector('shell', '')).toThrow(/shell collector has been removed/);
    expect(() => resolveCollector('', '', 'win32', 'arm64')).toThrow(/does not support win32-arm64/);
    expect(() => resolveCollector('', '', 'linux', 'ppc64')).toThrow(/does not support linux-ppc64/);
    expect(() => resolveCollector('deamonitor', '')).toThrow(/collector/);
    expect(() => resolveCollector('daemonitor', '/does/not/exist')).toThrow();
  });
});

describe('Daemonitor delivery', () => {
  let directory: string;
  let config: DaemonitorConfig;
  const originalFetch = global.fetch;
  beforeEach(() => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), 'bpw-delivery-'));
    config = { stateDir: directory, binDir: '', logFile: '', runId: 'comparison-daemonitor', interval: 2,
      backendUrl: 'https://backend.example', exportToBigquery: true, predictionMode: 'forecast', predictionTarget: 'class_loading', predictionThrottleS: 30, freshnessDiagnostics: false };
  });
  afterEach(() => { global.fetch = originalFetch; fs.rmSync(directory, { recursive: true, force: true }); });
  it('refreshes a rejected token and retains the run export settings and payload', async () => {
    const replies = [new Response(JSON.stringify({ token: 'first' })), new Response('', { status: 401 }),
      new Response(JSON.stringify({ token: 'second' })), new Response('{}')];
    const fetcher = jest.fn(async () => replies.shift()!);
    global.fetch = fetcher as unknown as typeof fetch;
    const payload = { run_id: config.runId, data: 'sample' };
    await new BackendTransport(config).send(payload);
    const calls = fetcher.mock.calls as unknown as Array<[URL | string, RequestInit]>;
    expect(String(calls[0][0])).toContain('export_to_bigquery=true');
    expect(String(calls[2][0])).toContain('prediction_mode=forecast');
    expect(String(calls[2][0])).toContain('prediction_target=class_loading');
    expect(String(calls[2][0])).toContain('prediction_throttle_s=30');
    expect(calls[3][1].headers).toEqual(expect.objectContaining({ Authorization: 'Bearer second' }));
    expect(JSON.parse(calls[3][1].body as string)).toEqual(payload);
  });
  it('keeps an unacknowledged item durable and replays it before later samples', async () => {
    const payloads = [{ run_id: config.runId, data: 'one' }, { run_id: config.runId, data: 'two' }];
    const spool = path.join(directory, 'outbox.jsonl');
    fs.writeFileSync(spool, payloads.map(p => JSON.stringify(p) + '\n').join(''));
    const transport = new BackendTransport(config);
    const send = jest.spyOn(transport, 'send')
      .mockResolvedValueOnce()
      .mockRejectedValueOnce(new Error('offline'))
      .mockRejectedValueOnce(new Error('offline'))
      .mockRejectedValueOnce(new Error('offline'));
    expect(await flushOutbox(config, 1000, transport, 1)).toBe(false);
    const acknowledged = JSON.parse(fs.readFileSync(path.join(directory, 'progress.json'), 'utf8')).offset;
    expect(acknowledged).toBe(Buffer.byteLength(JSON.stringify(payloads[0]) + '\n'));
    expect(JSON.parse(fs.readFileSync(path.join(directory, 'progress.json'), 'utf8')).last_error).toBe('offline');
    send.mockResolvedValue(undefined);
    expect(await flushOutbox(config, 1000, transport, 1)).toBe(true);
    expect(send.mock.calls.map(c => c[0])).toEqual([payloads[0], payloads[1], payloads[1], payloads[1], payloads[1]]);
    expect(JSON.parse(fs.readFileSync(path.join(directory, 'progress.json'), 'utf8')).offset).toBe(fs.statSync(spool).size);
    expect(JSON.parse(fs.readFileSync(path.join(directory, 'progress.json'), 'utf8')).last_error).toBeUndefined();
  });
  it('retries a transient single upload failure within the same flush window', async () => {
    const payload = { run_id: config.runId, data: 'transient' };
    fs.writeFileSync(path.join(directory, 'outbox.jsonl'), JSON.stringify(payload) + '\n');
    const transport = new BackendTransport(config);
    const send = jest.spyOn(transport, 'send')
      .mockRejectedValueOnce(new Error('Metric ingest HTTP 503'))
      .mockResolvedValueOnce();
    expect(await flushOutbox(config, 1000, transport, 1)).toBe(true);
    expect(send).toHaveBeenCalledTimes(2);
  });
  it('never acknowledges a partial final spool line', async () => {
    fs.writeFileSync(path.join(directory, 'outbox.jsonl'), '{"run_id":');
    const transport = new BackendTransport(config);
    const send = jest.spyOn(transport, 'send').mockResolvedValue(undefined);
    expect(await flushOutbox(config, 1000, transport)).toBe(false);
    expect(send).not.toHaveBeenCalled();
  });
  it('batches progress checkpoints across many samples and flushes final offset accurately', async () => {
    const payloads = Array.from({ length: 45 }, (_, i) => ({ run_id: config.runId, data: `row-${i}` }));
    const spool = path.join(directory, 'outbox.jsonl');
    fs.writeFileSync(spool, payloads.map(p => JSON.stringify(p) + '\n').join(''));
    const transport = new BackendTransport(config);
    const send = jest.spyOn(transport, 'send').mockResolvedValue(undefined);
    expect(await flushOutbox(config, 5000, transport, 1)).toBe(true);
    expect(send).toHaveBeenCalledTimes(45);
    expect(JSON.parse(fs.readFileSync(path.join(directory, 'progress.json'), 'utf8')).offset).toBe(fs.statSync(spool).size);
  });
});

describe('Daemonitor BPW mapping', () => {
  it('encodes Gradle, test, and unknown workers as GradleWorkerMain with the daemon columns', () => {
    const row = (pid: number) =>
      `00:00:05 | ${pid} | GradleWorkerMain | 25.0MB | 80.0MB | 101.5MB | 0.375s | 20 | 0 | 1 | 0.015 | 200 | 20 | 0.03`;
    const result = encodeSnapshot({
      processes: [
        sample({ pid: 42, type: 'GRADLE_WORKER' }),
        sample({ pid: 43, type: 'TEST_WORKER' }),
        sample({ pid: 44, type: 'UNKNOWN_GRADLE_WORKER' }),
      ],
    }, 1000, new Map());
    expect(result.lines).toEqual([row(42), row(43), row(44)]);
  });
  it('preserves the legacy units, own RSS, loaded counter, and young plus full GC', () => {
    const result = encodeSnapshot({ processes: [sample()] }, 1000, new Map());
    expect(result.lines).toEqual([
      '00:00:05 | 42 | GradleDaemon | 25.0MB | 80.0MB | 101.5MB | 0.375s | 20 | 0 | 1 | 0.015 | 200 | 20 | 0.03',
    ]);
  });
  it('falls back to total_gc_time_seconds when generational GC counters are absent (e.g. ZGC)', () => {
    const result = encodeSnapshot(
      { processes: [sample({ young_gc_time_seconds: null, full_gc_time_seconds: null, total_gc_time_seconds: 0.42 })] },
      1000,
      new Map()
    );
    expect(result.lines).toEqual([
      '00:00:05 | 42 | GradleDaemon | 25.0MB | 80.0MB | 101.5MB | 0.420s | 20 | 0 | 1 | 0.015 | 200 | 20 | 0.03',
    ]);
  });
  it('retains unavailable samples only in raw capture, without inventing numeric heap', () => {
    const result = encodeSnapshot({ processes: [sample({ heap_available: false, heap_used_mb: null })] }, 1000, new Map());
    expect(result.lines).toEqual([]);
    expect(result.incomplete).toBe(1);
  });
  it('skips reused PIDs and duplicate observations without aborting collection', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const seen = new Map();
      expect(encodeSnapshot({ processes: [sample()] }, 1000, seen).lines).toHaveLength(1);
      expect(encodeSnapshot({ processes: [sample()] }, 1000, seen).lines).toHaveLength(0);
      const reused = encodeSnapshot({ processes: [sample({ start_time_ms: 2000, sampled_at_ms: 7000 })] }, 1000, seen);
      expect(reused.lines).toEqual([]);
      expect(reused.incomplete).toBe(1);
      expect(warn).toHaveBeenCalledWith(expect.stringMatching(/reused PID 42/));
    } finally {
      warn.mockRestore();
    }
  });
  it('does not include wrappers/Bazel or pre-run samples', () => {
    expect(encodeSnapshot({ processes: [sample({ type: 'BAZEL_SERVER' }), sample({ sampled_at_ms: 900 })] }, 1000, new Map()).lines).toEqual([]);
  });
  it('projects safe effective flag values without losing large integer precision', () => {
    expect(vmFlags({ availability: 'available', flags: {
      UseG1GC: { type: 'bool', value: 'true' }, UseZGC: { type: 'bool', value: 'false' },
      MaxHeapSize: { type: 'uint64_t', value: '18446744073709551615' },
      SecretPath: { type: 'ccstr', value: '/private/path' },
    } })).toEqual(['-XX:+UseG1GC', '-XX:-UseZGC', '-XX:MaxHeapSize=18446744073709551615']);
    expect(vmFlags({ availability: 'unavailable', flags: {} })).toEqual([]);
  });
});

describe('Daemonitor freshness ingestion', () => {
  it('sends each JVM sample with its own freshness record, including later snapshots', () => {
    const first = encodeSnapshot({ processes: [sample(), sample({ pid: 43, type: 'KOTLIN_DAEMON' })] }, 1000, new Map());
    const requests = metricRequests('multi-jvm', first.lines, { startedAtMs: 1000, collectedAtMs: 6100, sequence: 12 });
    expect(requests).toHaveLength(2);
    expect(requests.map(r => r.data)).toEqual(first.lines);
    expect(requests.map(r => r.freshness)).toEqual([
      { sample_id: '1000-13', sequence: 13, collected_at_unix_ms: 6100 },
      { sample_id: '1000-14', sequence: 14, collected_at_unix_ms: 6100 },
    ]);
    const next = metricRequests('multi-jvm', [first.lines[0]], { startedAtMs: 1000, collectedAtMs: 11100, sequence: 12 + requests.length });
    expect(next[0].freshness?.sequence).toBe(15);
    expect(next[0].freshness?.sample_id).toBe('1000-15');
  });
  it('retains batching without freshness and emits nothing for empty snapshots', () => {
    expect(metricRequests('run', ['one', 'two'])).toEqual([{ run_id: 'run', data: 'one\ntwo' }]);
    expect(metricRequests('run', [], { startedAtMs: 1000, collectedAtMs: 6100, sequence: 0 })).toEqual([]);
  });
});


describe('Daemonitor metric acquisition times', () => {
  it('keeps per-family capture times attached to each encoded JVM row', () => {
    const result = encodeSnapshot({ processes: [sample({ jvm_sampled_at_ms: { jit: 5100, classes: 5200 } }),
      sample({ pid: 43, jvm_sampled_at_ms: { jit: 4100, classes: 4200 } })] }, 1000, new Map());
    expect((result as any).measurements).toEqual([
      { process_start_time_ms: 1000, jit_sampled_at_ms: 5100, classes_sampled_at_ms: 5200 },
      { process_start_time_ms: 1000, jit_sampled_at_ms: 4100, classes_sampled_at_ms: 4200 },
    ]);
  });
});


it('sends timed samples individually even without freshness and guards row alignment', () => {
  const times = [{ jit_sampled_at_ms: 1000 }, { jit_sampled_at_ms: 2000 }];
  expect(metricRequests('timed', ['one', 'two'], undefined, times)).toEqual([
    { run_id: 'timed', data: 'one', metric_measurements: times[0] },
    { run_id: 'timed', data: 'two', metric_measurements: times[1] },
  ]);
  expect(() => metricRequests('timed', ['one'], undefined, times)).toThrow(/count/);
});

it('leaves acquisition times unknown instead of using snapshot times', () => {
  const encoded = encodeSnapshot({ processes: [sample()] }, 1000, new Map());
  expect(encoded.measurements).toEqual([{ process_start_time_ms: 1000 }]);
});

test('attributes concurrent Bazel observations and keeps them out of JVM samples', () => {
  const a = sample({ pid: 101, type: 'BAZEL_SERVER', project_path: '/a', bazel_output_base: '/default' });
  const b = sample({ pid: 102, type: 'BAZEL_SERVER', project_path: '/b', bazel_output_base: '/custom' });
  const invocations = [
    { workspace: '/a', outputBase: null, startedAtMs: 5000 },
    { workspace: '/b', outputBase: '/custom', startedAtMs: 5000 },
  ];
  const seen = new Map();
  expect(bazelObservations([a, b], invocations, 2000, seen).map(entry => entry.PID)).toEqual(['101', '102']);
  expect(bazelObservations([a, b], invocations, 2000, seen)).toEqual([]);
  expect(bazelObservations([a, { ...a, pid: 103 }, b], invocations, 2000, new Map()).map(entry => entry.PID)).toEqual(['102']);
  expect(encodeSnapshot({ processes: [a, b, sample()] }, 2000, new Map()).lines).toHaveLength(1);
});


test('attaches native actions only to the matching Bazel server incarnation', () => {
  const server = sample({ pid: 101, type: 'BAZEL_SERVER', project_path: '/a' });
  const unrelated = sample({ pid: 102, type: 'BAZEL_SERVER', project_path: '/b' });
  const action = sample({
    pid: 103, type: 'BAZEL_ACTION', start_time_ms: 5500, owner_pid: 101, owner_start_time_ms: 1000,
  });
  const processes = [
    server, unrelated, action,
    { ...action, pid: 104, owner_start_time_ms: 999 },
    { ...action, pid: 105, owner_pid: 102 },
    { ...action, pid: 106, resident_bytes: null, rss_memory_mb: 0 },
    { ...action, pid: 107, start_time_ms: 4999 },
  ];
  const invocations = [{ workspace: '/a', outputBase: null, startedAtMs: 5000 }];
  const result = bazelObservations(processes, invocations, 2000, new Map());
  expect(result.map(entry => entry.PID)).toEqual(['101', '103']);
  expect(result[1]).toMatchObject({ Kind: 'action', OwnerPID: '101', OwnerStartTimeMs: 1000, RSS: 101.5 });
  expect(encodeSnapshot({ processes }, 2000, new Map()).lines).toEqual([]);
});

test('maps Daemonitor 1.5.0 Xcode processes with optional physical footprint and owner lineage', () => {
  const build = sample({ pid: 201, type: 'XCODE_BUILD', start_time_ms: 1000, sampled_at_ms: 6000, resident_bytes: 52428800, physical_footprint_bytes: 62914560 });
  const service = sample({ pid: 202, type: 'XCODE_BUILD_SERVICE', start_time_ms: 1500, sampled_at_ms: 6000, resident_bytes: 209715200, physical_footprint_bytes: 314572800, owner_pid: 201, owner_start_time_ms: 1000 });
  const compiler = sample({ pid: 203, type: 'XCODE_COMPILER', start_time_ms: 2000, sampled_at_ms: 6000, resident_bytes: 104857600, owner_pid: 202, owner_start_time_ms: 1500 });
  const tool = sample({ pid: 204, type: 'XCODE_TOOL', start_time_ms: 2500, sampled_at_ms: 6000, resident_bytes: null, rss_memory_mb: 12.5 });
  const gradle = sample({ pid: 205, type: 'GRADLE_DAEMON' });
  const seen = new Map();
  const observations = xcodeObservations([build, service, compiler, tool, gradle], 1000, seen);
  expect(observations).toEqual([
    { Timestamp: 6000, ElapsedTime: 5, PID: '201', RSS: 50, PhysicalFootprintMB: 60, ProcessStartTimeMs: 1000, Kind: 'build' },
    { Timestamp: 6000, ElapsedTime: 5, PID: '202', RSS: 200, PhysicalFootprintMB: 300, ProcessStartTimeMs: 1500, Kind: 'build_service', OwnerPID: '201', OwnerStartTimeMs: 1000 },
    { Timestamp: 6000, ElapsedTime: 5, PID: '203', RSS: 100, ProcessStartTimeMs: 2000, Kind: 'compiler', OwnerPID: '202', OwnerStartTimeMs: 1500 },
    { Timestamp: 6000, ElapsedTime: 5, PID: '204', RSS: 12.5, ProcessStartTimeMs: 2500, Kind: 'tool' },
  ]);
  expect(xcodeObservations([build, service], 1000, seen)).toEqual([]);
  expect(xcodeObservations([{ ...build, start_time_ms: 9999, sampled_at_ms: 11000 }], 1000, seen)).toEqual([]);
  expect(encodeSnapshot({ processes: [build, service, compiler, tool, gradle] }, 1000, new Map()).lines).toHaveLength(1);
});
