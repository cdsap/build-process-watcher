import * as fs from 'fs';
import * as http from 'http';
import * as os from 'os';
import * as path from 'path';
import { createHash } from 'crypto';
import { ChildProcess, execFileSync, spawn } from 'child_process';
import { createInterface } from 'readline';
import {
    DAEMONITOR_HEADER,
    FlagMetadata,
    NATIVE_PROCESS_NAMES,
    NativeProcess,
    NativeSnapshot,
    bazelObservations,
    daemonitorBinaryNames,
    encodeSnapshot,
    isNonNegativeNumber,
    metricRequests,
    vmFlags,
    xcodeObservations,
} from './daemonitor_codec';
import {
    BackendTransport,
    DaemonitorConfig,
    flushOutbox,
    readJson,
    writeJsonAtomic,
} from './daemonitor_outbox';
import { resolveProcessInfoPath } from './report';

const pause = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
const MAX_FLAG_FETCH_ATTEMPTS = 5;

export function nativeRequest<T>(socketPath: string, route: string, signal?: AbortSignal): Promise<T> {
    return new Promise((resolve, reject) => {
        if (signal?.aborted) {
            reject(new Error('Daemonitor request aborted'));
            return;
        }
        const request = http.get({ socketPath, path: route, timeout: 5000 }, response => {
            let body = '';
            response.on('data', data => {
                body += data;
                if (body.length > 2 * 1024 * 1024) request.destroy(new Error('Daemonitor response too large'));
            });
            response.on('error', reject);
            response.on('end', () => {
                try {
                    if (response.statusCode !== 200) throw new Error(`Daemonitor HTTP ${response.statusCode}`);
                    resolve(JSON.parse(body));
                } catch (error) {
                    reject(error);
                }
            });
        });
        const onAbort = () => request.destroy(new Error('Daemonitor request aborted'));
        signal?.addEventListener('abort', onAbort, { once: true });
        request.on('close', () => signal?.removeEventListener('abort', onAbort));
        request.on('timeout', () => request.destroy(new Error('Daemonitor request timed out')));
        request.on('error', reject);
    });
}

export async function startDaemonitor(config: Omit<DaemonitorConfig, 'stateDir'>, entry: string): Promise<string> {
    if (!isNonNegativeNumber(config.interval) || config.interval <= 0) throw new Error('interval must be positive');
    const binaryHashes = Object.fromEntries(
        daemonitorBinaryNames().map(name => [
            name,
            createHash('sha256').update(fs.readFileSync(path.join(config.binDir, name))).digest('hex'),
        ])
    );
    if (config.sourceCommit) {
        const info = readJson<{ source_commit: string; binary_sha256: Record<string, string> }>(
            path.join(config.binDir, 'build-info.json')
        );
        if (
            !/^[a-f0-9]{40}$/.test(config.sourceCommit) ||
            info.source_commit !== config.sourceCommit ||
            !Object.entries(binaryHashes).every(([name, hash]) => info.binary_sha256[name] === hash)
        ) {
            throw new Error('Daemonitor source commit / binary hashes do not match build-info.json');
        }
    }

    const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bpw-dm-'));
    fs.chmodSync(stateDir, 0o700);
    const full: DaemonitorConfig = { ...config, logFile: path.resolve(config.logFile), stateDir };
    writeJsonAtomic(path.join(stateDir, 'config.json'), full);
    writeJsonAtomic(path.join(stateDir, 'collector.json'), {
        collector: 'daemonitor',
        sourceCommit: config.sourceCommit ?? null,
        binaryHashes,
        heap: 'complete used/committed heap including survivor spaces',
        gc: 'young plus full seconds (fallback to total_gc_time_seconds)',
        jvmProbeBudget: '5s',
    });

    const log = fs.openSync(path.join(stateDir, 'monitor.log'), 'a', 0o600);
    const child = spawn(process.execPath, [entry, path.join(stateDir, 'config.json')], {
        detached: true,
        stdio: ['ignore', log, log],
    });
    fs.closeSync(log);
    let spawnError: Error | undefined;
    child.on('error', error => {
        spawnError = error;
    });
    writeJsonAtomic(path.join(stateDir, 'worker.json'), { pid: child.pid });

    const startupTimeoutMs = Math.max(15000, config.interval * 1000 + 10000);
    const deadline = Date.now() + startupTimeoutMs;
    while (Date.now() < deadline) {
        if (spawnError || child.exitCode !== null || fs.existsSync(path.join(stateDir, 'done.json'))) break;
        if (fs.existsSync(path.join(stateDir, 'ready.json'))) {
            child.unref();
            return stateDir;
        }
        await pause(100);
    }

    fs.writeFileSync(path.join(stateDir, 'stop'), '');
    child.unref();
    await stopDaemonitor(stateDir);
    throw new Error(
        `Daemonitor did not start: ${spawnError?.message ?? fs.readFileSync(path.join(stateDir, 'monitor.log'), 'utf8').slice(-1500)}`
    );
}

export async function stopDaemonitor(stateDir: string): Promise<{ config: DaemonitorConfig; complete: boolean; error?: string }> {
    const config = readJson<DaemonitorConfig>(path.join(stateDir, 'config.json'));
    fs.writeFileSync(path.join(stateDir, 'stop'), '');
    const deadline = Date.now() + 25000;
    const done = path.join(stateDir, 'done.json');
    while (!fs.existsSync(done) && Date.now() < deadline) {
        const worker = readJson<{ pid?: number }>(path.join(stateDir, 'worker.json'));
        try {
            if (!worker.pid) break;
            process.kill(worker.pid, 0);
        } catch {
            break;
        }
        await pause(100);
    }

    if (!fs.existsSync(done)) {
        const { pid } = readJson<{ pid?: number }>(path.join(stateDir, 'worker.json'));
        if (pid && process.platform === 'win32') {
            killRecordedProcess(pid);
            if (fs.existsSync(path.join(stateDir, 'ready.json'))) {
                const ready = readJson<{ corePid?: number }>(path.join(stateDir, 'ready.json'));
                killRecordedProcess(ready.corePid);
            }
        } else if (pid) {
            // The unique config argument prevents signalling a different process after PID reuse.
            try {
                const command = execFileSync('ps', ['-o', 'command=', '-p', String(pid)], { encoding: 'utf8' });
                if (command.includes(path.join(stateDir, 'config.json'))) process.kill(-pid, 'SIGKILL');
            } catch {
                /* An already exited worker needs no signal. */
            }
            if (fs.existsSync(path.join(stateDir, 'ready.json'))) {
                const ready = readJson<{ corePid?: number }>(path.join(stateDir, 'ready.json'));
                try {
                    if (ready.corePid) {
                        const command = execFileSync('ps', ['-o', 'command=', '-p', String(ready.corePid)], { encoding: 'utf8' });
                        const group = execFileSync('ps', ['-o', 'pgid=', '-p', String(ready.corePid)], { encoding: 'utf8' }).trim();
                        if (command.includes(path.join(stateDir, 'core.sock')) && group === String(pid)) {
                            process.kill(-pid, 'SIGKILL');
                        }
                    }
                } catch {
                    /* An orphaned core may have already exited. */
                }
            }
        }
    }

    const complete = await flushOutbox(config);
    const status = fs.existsSync(done) ? readJson<{ error?: string }>(done) : { error: 'Collector did not shut down cleanly' };
    return { config, complete, error: status.error };
}

async function terminate(child: ChildProcess | undefined): Promise<void> {
    if (!child?.pid || child.exitCode !== null || child.signalCode !== null) return;
    const exited = new Promise<void>(resolve => child.once('exit', () => resolve()));
    child.kill('SIGTERM');
    const timer = setTimeout(() => {
        if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    }, 3000);
    await exited;
    clearTimeout(timer);
}

function coreEndpoint(stateDir: string): string {
    if (process.platform === 'win32') {
        const name = path.basename(stateDir).replace(/[^a-zA-Z0-9_-]/g, '') || 'bpw';
        return `\\\\.\\pipe\\bpw-${name}`;
    }
    return path.join(stateDir, 'core.sock');
}

function killRecordedProcess(pid: number | undefined): void {
    if (!pid || process.platform !== 'win32') return;
    try {
        process.kill(pid);
    } catch {
        /* An already exited process needs no signal. */
    }
}

export async function runDaemonitor(config: DaemonitorConfig): Promise<void> {
    const socket = coreEndpoint(config.stateDir);
    const [cliName, coreName] = daemonitorBinaryNames();
    const database = path.join(config.stateDir, 'watcher.db');
    const processInfoFile = resolveProcessInfoPath(config.logFile);
    let stopped = false;
    const flagAbort = new AbortController();
    const flagTasks: Promise<void>[] = [];
    let failure: string | undefined;
    let coreProcess: ChildProcess | undefined;
    let watcher: ChildProcess | undefined;
    let uploading: Promise<boolean> | undefined;
    let incomplete = 0;
    let samples = 0;
    let sequence = 0;
    const flagState = new Map<string, { nextAt: number; attempts: number; lastAvailability?: string }>();
    const bazelSeen = new Map<number, { start: number; at: number }>();
    const xcodeSeen = new Map<number, { start: number; at: number }>();
    const invocationFile = path.join(config.stateDir, 'bazel-invocations.jsonl');
    const readInvocations = () => fs.existsSync(invocationFile)
        ? fs.readFileSync(invocationFile, 'utf8').split('\n').slice(0, -1).filter(Boolean).map(line => JSON.parse(line))
        : [];
    let latestSnapshot = 0;
    const seen = new Map<number, { start: number; at: number }>();
    const transport = new BackendTransport(config);

    const spool = (payload: unknown) => {
        if (config.backendUrl) {
            fs.appendFileSync(path.join(config.stateDir, 'outbox.jsonl'), JSON.stringify(payload) + '\n');
        }
    };
    const pump = () => {
        if (!uploading && config.backendUrl) {
            uploading = flushOutbox(config, 5000, transport).finally(() => {
                uploading = undefined;
            });
        }
    };

    const stopFile = path.join(config.stateDir, 'stop');
    const shutdownRequested = () => stopped || flagAbort.signal.aborted || fs.existsSync(stopFile);
    process.on('SIGTERM', () => {
        stopped = true;
        flagAbort.abort();
    });
    process.on('SIGINT', () => {
        stopped = true;
        flagAbort.abort();
    });

    fs.mkdirSync(path.dirname(config.logFile), { recursive: true });
    fs.writeFileSync(config.logFile, `Session started: ${new Date().toISOString()}\n${DAEMONITOR_HEADER}\n`);
    fs.writeFileSync(processInfoFile, '');
    fs.writeFileSync(config.logFile + '.measurements.jsonl', '');
    fs.writeFileSync(config.logFile + '.bazel.jsonl', '');
    if (process.platform === 'darwin') {
        fs.writeFileSync(config.logFile + '.xcode.jsonl', '');
    }
    const startedAt = Date.now();
    const storeBazelSnapshot = (snapshot: NativeSnapshot) => {
        if (typeof snapshot.sampled_at_ms === 'number') latestSnapshot = Math.max(latestSnapshot, snapshot.sampled_at_ms);
        for (const observation of bazelObservations(snapshot.processes ?? [], readInvocations(), startedAt, bazelSeen)) {
            fs.appendFileSync(config.logFile + '.bazel.jsonl', JSON.stringify(observation) + '\n');
            spool({ run_id: config.runId, bazel_observation: observation });
            samples++;
        }
    };
    const storeXcodeSnapshot = (snapshot: NativeSnapshot) => {
        if (process.platform !== 'darwin') return;
        for (const observation of xcodeObservations(snapshot.processes ?? [], startedAt, xcodeSeen)) {
            fs.appendFileSync(config.logFile + '.xcode.jsonl', JSON.stringify(observation) + '\n');
            spool({ run_id: config.runId, xcode_observation: observation });
            samples++;
        }
    };

    try {
        coreProcess = spawn(
            path.join(config.binDir, coreName),
            [
                '-socket',
                socket,
                '-db',
                database,
                '-interval',
                `${config.interval}s`,
                '-jvm-probe-budget',
                '5s',
                '-gradle-user-home',
                process.env.GRADLE_USER_HOME || path.join(os.homedir(), '.gradle'),
            ],
            { stdio: ['ignore', 'inherit', 'inherit'] }
        );
        coreProcess.on('error', error => {
            failure = error.message;
            stopped = true;
        });

        let healthy = false;
        const deadline = Date.now() + 10000;
        while (!stopped && Date.now() < deadline) {
            try {
                const h = await nativeRequest<{ pid: number; db_path: string }>(socket, '/v1/health');
                if (h.pid !== coreProcess.pid || h.db_path !== database) {
                    throw new Error('Unexpected Daemonitor core ownership');
                }
                healthy = true;
                break;
            } catch {
                if (coreProcess.exitCode !== null) break;
                await pause(100);
            }
        }
        if (!healthy) throw new Error('Daemonitor core health check failed');

        watcher = spawn(
            path.join(config.binDir, cliName),
            ['ps', '--watch', '--format', 'jsonl', '--poll-interval', `${config.interval}s`, '--socket', socket, '--no-autostart'],
            { stdio: ['ignore', 'pipe', 'inherit'] }
        );
        watcher.on('error', error => {
            failure = error.message;
            stopped = true;
        });

        // Give the watcher a brief moment to catch immediate exec/flag failures before marking ready.
        await pause(100);
        if (stopped || watcher.exitCode !== null || coreProcess.exitCode !== null) {
            throw new Error(failure || 'Daemonitor watcher failed to start');
        }
        writeJsonAtomic(path.join(config.stateDir, 'ready.json'), {
            pid: process.pid,
            corePid: coreProcess.pid,
            startedAt,
        });

        const lines = createInterface({ input: watcher.stdout! });
        const reader = (async () => {
            for await (const line of lines) {
                const snapshot = JSON.parse(line) as NativeSnapshot;
                storeBazelSnapshot(snapshot);
                storeXcodeSnapshot(snapshot);
                snapshot.processes = snapshot.processes?.filter(p => NATIVE_PROCESS_NAMES[p.type]) ?? [];
                const raw = {
                    sampled_at_ms: snapshot.sampled_at_ms,
                    processes: snapshot.processes.map(p => {
                        const { command_line, working_directory, project_path, ...metrics } = p as NativeProcess &
                            Record<string, unknown>;
                        return metrics;
                    }),
                };
                fs.appendFileSync(path.join(config.stateDir, 'raw.jsonl'), JSON.stringify(raw) + '\n');

                const encoded = encodeSnapshot(snapshot, startedAt, seen);
                incomplete += encoded.incomplete;
                samples += encoded.lines.length;
                if (encoded.lines.length) {
                    fs.appendFileSync(config.logFile, encoded.lines.join('\n') + '\n');
                    const requests = metricRequests(
                        config.runId,
                        encoded.lines,
                        config.freshnessDiagnostics ? { startedAtMs: startedAt, collectedAtMs: Date.now(), sequence } : undefined,
                        encoded.measurements
                    );
                    for (const request of requests) {
                        fs.appendFileSync(
                            config.logFile + '.measurements.jsonl',
                            JSON.stringify({ data: request.data, metric_measurements: request.metric_measurements }) + '\n'
                        );
                        spool(request);
                    }
                    sequence += requests.length;
                }

                for (const p of snapshot.processes ?? []) {
                    if (shutdownRequested()) break;
                    const known = seen.get(p.pid);
                    if (known && known.start !== p.start_time_ms) continue;
                    const identity = `${p.pid}:${p.start_time_ms}`;
                    const state = flagState.get(identity) ?? { nextAt: 0, attempts: 0 };
                    if (!p.heap_available || state.attempts >= MAX_FLAG_FETCH_ATTEMPTS || Date.now() < state.nextAt) continue;
                    const nextAttempt = state.attempts + 1;
                    const previousAvailability = state.lastAvailability;
                    flagState.set(identity, { nextAt: Date.now() + 10000, attempts: nextAttempt, lastAvailability: previousAvailability });
                    flagTasks.push((async () => {
                        try {
                            const flags = await nativeRequest<FlagMetadata>(
                                socket,
                                `/v1/processes/jvm-flags?pid=${p.pid}&start_time_ms=${p.start_time_ms}`,
                                flagAbort.signal
                            );
                            if (shutdownRequested()) return;
                            if (flags.availability !== previousAvailability || nextAttempt === MAX_FLAG_FETCH_ATTEMPTS) {
                                fs.appendFileSync(path.join(config.stateDir, 'metadata.jsonl'), JSON.stringify(flags) + '\n');
                            }
                            if (flags.availability !== 'available') {
                                flagState.set(identity, { nextAt: Date.now() + 10000, attempts: nextAttempt, lastAvailability: flags.availability });
                                return;
                            }
                            flagState.set(identity, { nextAt: Infinity, attempts: MAX_FLAG_FETCH_ATTEMPTS, lastAvailability: 'available' });
                            const values = vmFlags(flags);
                            fs.appendFileSync(processInfoFile, `${p.pid}\t${NATIVE_PROCESS_NAMES[p.type]}\t${JSON.stringify(values)}\n`);
                            spool({
                                run_id: config.runId,
                                data: '',
                                process_info: { pid: String(p.pid), name: NATIVE_PROCESS_NAMES[p.type], vm_flags: values },
                            });
                            pump();
                        } catch (error) {
                            if (flagAbort.signal.aborted) return;
                            console.error(`VM flags unavailable: ${String(error)}`);
                        }
                    })());
                }
                pump();
            }
            if (shutdownRequested()) flagAbort.abort();
            await Promise.allSettled(flagTasks);
        })().catch(error => {
            failure = String(error);
            stopped = true;
        });

        while (!shutdownRequested()) {
            if (watcher.exitCode !== null || coreProcess.exitCode !== null) {
                failure = 'Daemonitor exited during collection';
                break;
            }
            pump();
            await pause(250);
        }
        // An incremental Bazel build may finish before the next collector poll.
        const requestedSample = fs.existsSync(stopFile) && readInvocations().at(-1)?.startedAtMs;
        const finalPollDeadline = Date.now() + Math.min(6500, config.interval * 1000 + 1000);
        while (!stopped && requestedSample && latestSnapshot < requestedSample &&
            watcher.exitCode === null && coreProcess.exitCode === null && Date.now() < finalPollDeadline) {
            // The CLI watcher may poll just before the core publishes its next snapshot.
            try {
                storeBazelSnapshot(await nativeRequest<NativeSnapshot>(socket, '/v1/processes'));
            } catch (error) {
                console.warn(`Could not read final Bazel snapshot: ${String(error)}`);
                break;
            }
            if (latestSnapshot < requestedSample) await pause(250);
        }
        stopped = true;
        flagAbort.abort();
        await terminate(watcher);
        await reader;
    } catch (error) {
        failure = String(error);
    } finally {
        await terminate(watcher);
        await terminate(coreProcess);
        if (uploading) await uploading;
        const uploaded = await flushOutbox(config, 10000, transport);
        writeJsonAtomic(path.join(config.stateDir, 'done.json'), {
            collector: 'daemonitor',
            samples,
            incomplete,
            uploaded,
            error: failure,
            finishedAt: Date.now(),
        });
        console.log(JSON.stringify({ samples, incomplete, uploaded, error: failure }));
    }
}
