import * as fs from 'fs';
import * as path from 'path';
import { MetricMeasurements } from './log_samples';

export const DAEMONITOR_HEADER = 'Elapsed_Time | PID | Name | Heap_Used_MB | Heap_Capacity_MB | RSS_MB | GC_Time_S | JIT_Compiled | JIT_Failed | JIT_Invalid | JIT_Time_S | Classes_Loaded | Classes_Unloaded | Class_Time_S';

export const NATIVE_PROCESS_NAMES: Record<string, string> = {
    GRADLE_DAEMON: 'GradleDaemon',
    KOTLIN_DAEMON: 'KotlinCompileDaemon',
    GRADLE_WORKER: 'GradleWorkerMain',
    TEST_WORKER: 'GradleWorkerMain',
    UNKNOWN_GRADLE_WORKER: 'GradleWorkerMain',
};

export const isNonNegativeNumber = (v: unknown): v is number =>
    typeof v === 'number' && Number.isFinite(v) && v >= 0;

const isMetricTimestamp = (value: unknown): value is number =>
    isNonNegativeNumber(value) && Number.isSafeInteger(value) && value > 0;

export function daemonitorSupports(platform: NodeJS.Platform, arch: string): boolean {
    return (
        (platform === 'linux' && (arch === 'x64' || arch === 'arm64')) ||
        (platform === 'darwin' && (arch === 'x64' || arch === 'arm64')) ||
        (platform === 'win32' && arch === 'x64')
    );
}

export function daemonitorBinaryNames(platform: NodeJS.Platform = process.platform): readonly [string, string] {
    return platform === 'win32'
        ? ['daemonitor-cli.exe', 'daemonitor-cored.exe']
        : ['daemonitor-cli', 'daemonitor-cored'];
}

export function resolveCollector(
    value: string,
    binDir: string,
    platform: NodeJS.Platform = process.platform,
    arch: string = process.arch
): { kind: 'daemonitor'; binDir?: string } {
    if (value === 'shell') {
        throw new Error('The shell collector has been removed. Build Process Watcher collects with Daemonitor.');
    }
    if (value && value !== 'daemonitor') throw new Error('collector must be daemonitor');
    if (!daemonitorSupports(platform, arch)) {
        throw new Error(
            `Daemonitor does not support ${platform}-${arch}. Supported runners are Linux x64, Linux arm64, macOS x64, macOS arm64, and Windows x64.`
        );
    }
    if (!binDir) return { kind: 'daemonitor' };
    const absolute = path.resolve(binDir);
    for (const file of daemonitorBinaryNames(platform)) {
        fs.accessSync(path.join(absolute, file), fs.constants.X_OK);
    }
    return { kind: 'daemonitor', binDir: absolute };
}

export interface NativeProcess {
    project_path?: string;
    bazel_output_base?: string;
    owner_pid?: number;
    owner_start_time_ms?: number;
    physical_footprint_bytes?: number | null;
    jvm_sampled_at_ms?: { jit?: number; classes?: number } | null;
    pid: number;
    start_time_ms: number;
    sampled_at_ms: number;
    type: string;
    resident_bytes?: number | null;
    rss_memory_mb?: number | null;
    heap_available?: boolean;
    heap_used_mb?: number | null;
    heap_committed_mb?: number | null;
    young_gc_time_seconds?: number | null;
    full_gc_time_seconds?: number | null;
    total_gc_time_seconds?: number | null;
    jit?: {
        compiled_count?: number | null;
        failed_count?: number | null;
        invalid_count?: number | null;
        compilation_time_seconds?: number | null;
    } | null;
    classes?: {
        loaded?: number | null;
        unloaded_total?: number | null;
        time_seconds?: number | null;
    } | null;
}

interface BazelInvocation {
    startedAtMs: number;
    workspace: string | null;
    outputBase: string | null;
}

export interface BazelObservation {
    Timestamp: number;
    ElapsedTime: number;
    PID: string;
    RSS: number;
    ProcessStartTimeMs: number;
    Kind?: 'action';
    OwnerPID?: string;
    OwnerStartTimeMs?: number;
}

export type XcodeObservationKind = 'build' | 'build_service' | 'compiler' | 'tool';

const XCODE_PROCESS_KINDS: Record<string, XcodeObservationKind> = {
    XCODE_BUILD: 'build',
    XCODE_BUILD_SERVICE: 'build_service',
    XCODE_COMPILER: 'compiler',
    XCODE_TOOL: 'tool',
};

export interface XcodeObservation {
    Timestamp: number;
    ElapsedTime: number;
    PID: string;
    RSS: number;
    PhysicalFootprintMB?: number;
    ProcessStartTimeMs: number;
    Kind: XcodeObservationKind;
    OwnerPID?: string;
    OwnerStartTimeMs?: number;
}

export function xcodeObservations(
    processes: NativeProcess[],
    startedAt: number,
    seen: Map<number, { start: number; at: number }>
): XcodeObservation[] {
    const observations: XcodeObservation[] = [];
    for (const process of processes) {
        const kind = XCODE_PROCESS_KINDS[process.type];
        if (!kind) continue;
        const { pid, start_time_ms: start, sampled_at_ms: at } = process;
        if (![pid, start, at].every(value => Number.isSafeInteger(value) && value > 0) ||
            at < Math.max(start, startedAt)) continue;
        const rss = isNonNegativeNumber(process.resident_bytes) ? process.resident_bytes / 1048576 : process.rss_memory_mb;
        if (!isNonNegativeNumber(rss)) continue;
        const prior = seen.get(pid);
        if (prior && (prior.start !== start || prior.at >= at)) continue;
        seen.set(pid, { start, at });
        const hasOwner =
            Number.isSafeInteger(process.owner_pid) &&
            (process.owner_pid ?? 0) > 0 &&
            process.owner_pid !== pid &&
            Number.isSafeInteger(process.owner_start_time_ms) &&
            (process.owner_start_time_ms ?? 0) > 0 &&
            (process.owner_start_time_ms ?? 0) <= start;
        observations.push({
            Timestamp: at,
            ElapsedTime: Math.floor((at - startedAt) / 1000),
            PID: String(pid),
            RSS: rss,
            ...(isNonNegativeNumber(process.physical_footprint_bytes)
                ? { PhysicalFootprintMB: process.physical_footprint_bytes / 1048576 }
                : {}),
            ProcessStartTimeMs: start,
            Kind: kind,
            ...(hasOwner ? { OwnerPID: String(process.owner_pid), OwnerStartTimeMs: process.owner_start_time_ms } : {}),
        });
    }
    return observations;
}

export function bazelObservations(
    processes: NativeProcess[],
    invocations: BazelInvocation[],
    startedAt: number,
    seen: Map<number, { start: number; at: number }>
): BazelObservation[] {
    const servers = processes.filter(process => process.type === 'BAZEL_SERVER');
    const matched = new Map<number, { start: number; invokedAt: number }>();
    for (const invocation of invocations) {
        const candidates = servers.filter(server =>
            invocation.workspace && server.project_path === invocation.workspace &&
            (!invocation.outputBase || invocation.outputBase === server.bazel_output_base)
        );
        if (candidates.length !== 1) continue;
        const server = candidates[0];
        if (![server.pid, server.start_time_ms, server.sampled_at_ms].every(value => Number.isSafeInteger(value) && value > 0) ||
            server.sampled_at_ms < Math.max(server.start_time_ms, startedAt, invocation.startedAtMs)) continue;
        const prior = matched.get(server.pid);
        matched.set(server.pid, {
            start: server.start_time_ms,
            invokedAt: Math.min(invocation.startedAtMs, prior?.invokedAt ?? Infinity),
        });
    }

    const observations: BazelObservation[] = [];
    for (const process of processes) {
        const isAction = process.type === 'BAZEL_ACTION';
        const ownerPID = isAction ? process.owner_pid : process.pid;
        const ownerStart = isAction ? process.owner_start_time_ms : process.start_time_ms;
        if ((process.type !== 'BAZEL_SERVER' && !isAction) || ownerPID === undefined) continue;
        const owner = matched.get(ownerPID);
        if (!owner || owner.start !== ownerStart) continue;

        const { pid, start_time_ms: start, sampled_at_ms: at } = process;
        if (![pid, start, at].every(value => Number.isSafeInteger(value) && value > 0) ||
            at < Math.max(start, startedAt, owner.invokedAt) ||
            (isAction && (pid === ownerPID || start < Math.max(owner.start, owner.invokedAt)))) continue;
        // Native action snapshots use null bytes and a compatibility zero when RSS is unavailable.
        if (isAction && !isNonNegativeNumber(process.resident_bytes)) continue;
        const rss = isNonNegativeNumber(process.resident_bytes) ? process.resident_bytes / 1048576 : process.rss_memory_mb;
        if (!isNonNegativeNumber(rss)) continue;
        const prior = seen.get(pid);
        if (prior && (prior.start !== start || prior.at >= at)) continue;
        seen.set(pid, { start, at });
        observations.push({
            Timestamp: at,
            ElapsedTime: Math.floor((at - startedAt) / 1000),
            PID: String(pid),
            RSS: rss,
            ProcessStartTimeMs: start,
            ...(isAction ? { Kind: 'action', OwnerPID: String(ownerPID), OwnerStartTimeMs: owner.start } : {}),
        });
    }
    return observations;
}

export interface NativeSnapshot {
    processes: NativeProcess[] | null;
    [key: string]: unknown;
}

export function encodeSnapshot(
    snapshot: NativeSnapshot,
    startedAtMs: number,
    seen: Map<number, { start: number; at: number }>
) {
    const lines: string[] = [];
    const measurements: MetricMeasurements[] = [];
    let incomplete = 0;
    if (snapshot.processes === null) return { lines, incomplete, measurements };
    if (!Array.isArray(snapshot.processes)) throw new Error('Invalid Daemonitor snapshot');

    for (const p of snapshot.processes) {
        const name = NATIVE_PROCESS_NAMES[p.type];
        if (!name) continue;
        if (![p.pid, p.start_time_ms, p.sampled_at_ms].every(v => Number.isSafeInteger(v) && v > 0)) {
            throw new Error('Invalid Daemonitor process identity');
        }
        if (p.sampled_at_ms < startedAtMs) continue;

        const previous = seen.get(p.pid);
        if (previous && previous.start !== p.start_time_ms) {
            console.warn(
                `Daemonitor skipped reused PID ${p.pid} (start_time_ms changed from ${previous.start} to ${p.start_time_ms})`
            );
            incomplete++;
            continue;
        }
        if (previous && p.sampled_at_ms <= previous.at) continue;
        seen.set(p.pid, { start: p.start_time_ms, at: p.sampled_at_ms });

        const rss = isNonNegativeNumber(p.resident_bytes) ? p.resident_bytes / 1048576 : p.rss_memory_mb;
        // The current backend requires numeric heap. Keep pending/unavailable rows in raw capture only.
        if (!p.heap_available || ![p.heap_used_mb, p.heap_committed_mb, rss].every(isNonNegativeNumber)) {
            incomplete++;
            continue;
        }

        const seconds = Math.floor((p.sampled_at_ms - startedAtMs) / 1000);
        const elapsed = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
            .map(v => String(v).padStart(2, '0'))
            .join(':');
        const mem = (v: unknown) => (isNonNegativeNumber(v) ? `${v.toFixed(1)}MB` : 'N/A');
        const opt = (v: unknown) => (isNonNegativeNumber(v) ? String(v) : 'N/A');
        const gcSeconds =
            isNonNegativeNumber(p.young_gc_time_seconds) && isNonNegativeNumber(p.full_gc_time_seconds)
                ? p.young_gc_time_seconds + p.full_gc_time_seconds
                : isNonNegativeNumber(p.total_gc_time_seconds)
                  ? p.total_gc_time_seconds
                  : null;
        const gc = gcSeconds !== null ? `${gcSeconds.toFixed(3)}s` : 'N/A';

        lines.push(
            [
                elapsed,
                p.pid,
                name,
                mem(p.heap_used_mb),
                mem(p.heap_committed_mb),
                mem(rss),
                gc,
                opt(p.jit?.compiled_count),
                opt(p.jit?.failed_count),
                opt(p.jit?.invalid_count),
                opt(p.jit?.compilation_time_seconds),
                opt(p.classes?.loaded),
                opt(p.classes?.unloaded_total),
                opt(p.classes?.time_seconds),
            ].join(' | ')
        );

        const times = p.jvm_sampled_at_ms;
        measurements.push({
            process_start_time_ms: p.start_time_ms,
            ...(isMetricTimestamp(times?.jit) ? { jit_sampled_at_ms: times.jit } : {}),
            ...(isMetricTimestamp(times?.classes) ? { classes_sampled_at_ms: times.classes } : {}),
        });
    }
    return { lines, incomplete, measurements };
}

export interface MetricRequest {
    run_id: string;
    data: string;
    metric_measurements?: MetricMeasurements;
    freshness?: { sample_id: string; sequence: number; collected_at_unix_ms: number };
}

export function metricRequests(
    runId: string,
    lines: string[],
    freshness?: { startedAtMs: number; collectedAtMs: number; sequence: number },
    measurements?: MetricMeasurements[]
): MetricRequest[] {
    if (!lines.length) return [];
    if (measurements && measurements.length !== lines.length) {
        throw new Error('Metric measurement count must match sample count');
    }
    if (!freshness && !measurements) return [{ run_id: runId, data: lines.join('\n') }];
    // The backend accepts freshness and measurement metadata for one sample per request.
    return lines.map((data, index) => {
        const sequence = (freshness?.sequence ?? 0) + index + 1;
        return {
            run_id: runId,
            data,
            ...(measurements ? { metric_measurements: measurements[index] } : {}),
            ...(freshness
                ? {
                      freshness: {
                          sample_id: `${freshness.startedAtMs}-${sequence}`,
                          sequence,
                          collected_at_unix_ms: freshness.collectedAtMs,
                      },
                  }
                : {}),
        };
    });
}

export interface FlagMetadata {
    availability: string;
    flags: Record<string, { type: string; value: string }>;
    [key: string]: unknown;
}

export function vmFlags(metadata: FlagMetadata): string[] {
    if (metadata.availability !== 'available') return [];
    return Object.entries(metadata.flags).flatMap(([name, flag]) => {
        if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(name)) return [];
        if (flag.type === 'bool' && ['true', 'false'].includes(flag.value)) {
            return [`-XX:${flag.value === 'true' ? '+' : '-'}${name}`];
        }
        if (
            flag.type !== 'bool' &&
            flag.type !== 'ccstr' &&
            /^[+-]?[0-9]+(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?$/.test(flag.value)
        ) {
            return [`-XX:${name}=${flag.value}`];
        }
        return [];
    });
}
